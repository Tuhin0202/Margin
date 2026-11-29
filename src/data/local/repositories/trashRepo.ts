import { MarginDB, db as defaultDb } from '../db';
import {
  LOCAL_NAMESPACE,
  LocalSemester,
  LocalSubject,
  TxResult,
} from '../../../domain/types';
import {
  evaluateSemesterLifecycle,
  isTrashExpired,
} from '../../../domain/semester/lifecycle';
import { DomainTxError, runLocalTx } from './tx';
import { SETTING_KEYS } from './settingsRepo';

async function hardDeleteSubjectGraph(
  subjectId: string,
  database: MarginDB
): Promise<void> {
  const [slots, occurrences, history] = await Promise.all([
    database.recurringSlots.where('subjectId').equals(subjectId).toArray(),
    database.occurrences.where('subjectId').equals(subjectId).toArray(),
    database.attendanceHistory.where('subjectId').equals(subjectId).toArray(),
  ]);

  if (history.length > 0) {
    await database.attendanceHistory.bulkDelete(history.map((h) => h.id));
  }
  if (occurrences.length > 0) {
    await database.occurrences.bulkDelete(occurrences.map((o) => o.id));
  }
  if (slots.length > 0) {
    await database.recurringSlots.bulkDelete(slots.map((s) => s.id));
  }
  await database.subjects.delete(subjectId);
}

async function hardDeleteSemesterGraph(
  semesterId: string,
  database: MarginDB
): Promise<void> {
  const [subjects, slots, occurrences, history] = await Promise.all([
    database.subjects.where('semesterId').equals(semesterId).toArray(),
    database.recurringSlots.where('semesterId').equals(semesterId).toArray(),
    database.occurrences.where('semesterId').equals(semesterId).toArray(),
    database.attendanceHistory.where('semesterId').equals(semesterId).toArray(),
  ]);

  if (history.length > 0) {
    await database.attendanceHistory.bulkDelete(history.map((h) => h.id));
  }
  if (occurrences.length > 0) {
    await database.occurrences.bulkDelete(occurrences.map((o) => o.id));
  }
  if (slots.length > 0) {
    await database.recurringSlots.bulkDelete(slots.map((s) => s.id));
  }
  if (subjects.length > 0) {
    await database.subjects.bulkDelete(subjects.map((s) => s.id));
  }
  await database.semesters.delete(semesterId);
}

/**
 * Purge trashed subjects and semesters older than 90 days.
 */
export async function purgeExpiredTrash(
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<{ purgedSemesters: number; purgedSubjects: number }>> {
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.subjects,
      database.recurringSlots,
      database.occurrences,
      database.attendanceHistory,
    ],
    async () => {
      const semesters = await database.semesters.toArray();
      let purgedSemesters = 0;

      for (const sem of semesters) {
        if (sem.deletedAt && isTrashExpired(sem.deletedAt, now)) {
          await hardDeleteSemesterGraph(sem.id, database);
          purgedSemesters += 1;
        }
      }

      const subjects = await database.subjects.toArray();
      let purgedSubjects = 0;

      for (const sub of subjects) {
        if (sub.deletedAt && isTrashExpired(sub.deletedAt, now)) {
          await hardDeleteSubjectGraph(sub.id, database);
          purgedSubjects += 1;
        }
      }

      return { purgedSemesters, purgedSubjects };
    }
  );
}

/**
 * Restore a subject from Trash: restores subject and attendance history,
 * explicitly keeping old recurring slots deleted.
 */
export async function restoreSubject(
  subjectId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSubject>> {
  return runLocalTx(
    database,
    'rw',
    [database.subjects, database.semesters],
    async () => {
      const subject = await database.subjects.get(subjectId);
      if (!subject || subject.deletedAt === null) {
        throw new DomainTxError('NOT_FOUND', 'Trashed subject not found.');
      }

      if (isTrashExpired(subject.deletedAt, now)) {
        throw new DomainTxError(
          'CONFLICT',
          'Subject retention period (90 days) has expired.'
        );
      }

      const parentSemester = await database.semesters.get(subject.semesterId);
      if (!parentSemester || parentSemester.deletedAt !== null) {
        throw new DomainTxError(
          'CONFLICT',
          'Restore the parent semester first before restoring this subject.'
        );
      }

      const restored: LocalSubject = {
        ...subject,
        deletedAt: null,
        updatedAt: now.toISOString(),
      };
      await database.subjects.put(restored);
      return restored;
    }
  );
}

/**
 * Restore a semester from Trash and apply normal lifecycle rules.
 */
export async function restoreSemester(
  semesterId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSemester>> {
  return runLocalTx(
    database,
    'rw',
    [database.semesters, database.settings],
    async () => {
      const semester = await database.semesters.get(semesterId);
      if (!semester || semester.deletedAt === null) {
        throw new DomainTxError('NOT_FOUND', 'Trashed semester not found.');
      }

      if (isTrashExpired(semester.deletedAt, now)) {
        throw new DomainTxError(
          'CONFLICT',
          'Semester retention period (90 days) has expired.'
        );
      }

      const nowIso = now.toISOString();
      const restored: LocalSemester = {
        ...semester,
        deletedAt: null,
        status: 'active',
        reopenedAt: null,
        archivedAt: null,
        updatedAt: nowIso,
      };

      const lifecycle = evaluateSemesterLifecycle(restored, now);
      if (lifecycle.shouldAutoArchive) {
        restored.status = 'archived';
        restored.archivedAt = nowIso;
      }

      await database.semesters.put(restored);

      const activeKey = `${LOCAL_NAMESPACE}:${SETTING_KEYS.ACTIVE_SEMESTER_ID}`;
      const activeSetting = await database.settings.get(activeKey);
      if (!activeSetting?.value) {
        await database.settings.put({
          key: activeKey,
          namespace: LOCAL_NAMESPACE,
          settingKey: SETTING_KEYS.ACTIVE_SEMESTER_ID,
          value: restored.id,
          updatedAt: nowIso,
        });
      }

      return restored;
    }
  );
}

export async function permanentlyDeleteSubject(
  subjectId: string,
  confirmation: boolean,
  database: MarginDB = defaultDb
): Promise<TxResult<void>> {
  if (!confirmation) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Explicit confirmation is required for permanent deletion.',
    };
  }
  return runLocalTx(
    database,
    'rw',
    [
      database.subjects,
      database.recurringSlots,
      database.occurrences,
      database.attendanceHistory,
    ],
    async () => {
      const subject = await database.subjects.get(subjectId);
      if (!subject) {
        throw new DomainTxError('NOT_FOUND', 'Subject not found.');
      }
      await hardDeleteSubjectGraph(subjectId, database);
    }
  );
}

export async function permanentlyDeleteSemester(
  semesterId: string,
  confirmation: boolean,
  database: MarginDB = defaultDb
): Promise<TxResult<void>> {
  if (!confirmation) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Explicit confirmation is required for permanent deletion.',
    };
  }
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.subjects,
      database.recurringSlots,
      database.occurrences,
      database.attendanceHistory,
    ],
    async () => {
      const semester = await database.semesters.get(semesterId);
      if (!semester) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }
      await hardDeleteSemesterGraph(semesterId, database);
    }
  );
}

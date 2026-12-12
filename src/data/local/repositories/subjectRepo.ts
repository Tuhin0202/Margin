import { MarginDB, db as defaultDb } from '../db';
import {
  LOCAL_NAMESPACE,
  LocalSubject,
  SubjectLectureType,
  TxResult,
} from '../../../domain/types';
import { createUuid } from '../../../domain/recurrence/engine';
import { getLocalDateInTimezone } from '../../../domain/semester/lifecycle';
import { DomainTxError, runLocalTx } from './tx';
import { pruneOccurrencesOnDelete } from './occurrenceRepo';

export interface CreateSubjectInput {
  semesterId: string;
  name: string;
  code?: string | null;
  teacher?: string | null;
  room?: string | null;
  notes?: string | null;
  targetPct?: number | null;
  lectureType?: SubjectLectureType;
}

export interface UpdateSubjectInput {
  name?: string;
  code?: string | null;
  teacher?: string | null;
  room?: string | null;
  notes?: string | null;
  targetPct?: number | null;
  lectureType?: SubjectLectureType;
}

function validateTarget(targetPct: number | null | undefined): void {
  if (targetPct === null || targetPct === undefined) return;
  if (Number.isNaN(targetPct) || targetPct < 0 || targetPct > 100) {
    throw new DomainTxError(
      'VALIDATION_ERROR',
      'Subject target must be between 0 and 100.'
    );
  }
}

export async function createSubject(
  input: CreateSubjectInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSubject>> {
  return runLocalTx(
    database,
    'rw',
    [database.semesters, database.subjects],
    async () => {
      const semester = await database.semesters.get(input.semesterId);
      if (!semester || semester.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const trimmedName = input.name.trim();
      if (!trimmedName) {
        throw new DomainTxError('VALIDATION_ERROR', 'Subject name is required.');
      }

      const targetPct = input.targetPct ?? null;
      validateTarget(targetPct);

      const nowIso = now.toISOString();
      const subject: LocalSubject = {
        id: createUuid(),
        namespace: LOCAL_NAMESPACE,
        semesterId: input.semesterId,
        name: trimmedName,
        code: input.code?.trim() || null,
        teacher: input.teacher?.trim() || null,
        room: input.room?.trim() || null,
        notes: input.notes?.trim() || null,
        targetPct,
        lectureType: input.lectureType === 'lab' ? 'lab' : 'lec',
        attendedOffset: 0,
        missedOffset: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      await database.subjects.add(subject);
      return subject;
    }
  );
}

export async function updateSubject(
  subjectId: string,
  patch: UpdateSubjectInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSubject>> {
  return runLocalTx(database, 'rw', [database.subjects], async () => {
    const existing = await database.subjects.get(subjectId);
    if (!existing || existing.deletedAt !== null) {
      throw new DomainTxError('NOT_FOUND', 'Subject not found.');
    }

    const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
    if (!nextName) {
      throw new DomainTxError('VALIDATION_ERROR', 'Subject name is required.');
    }

    const nextTarget =
      patch.targetPct !== undefined ? patch.targetPct : existing.targetPct;
    validateTarget(nextTarget);

    const updated: LocalSubject = {
      ...existing,
      name: nextName,
      code:
        patch.code !== undefined ? patch.code?.trim() || null : existing.code,
      teacher:
        patch.teacher !== undefined
          ? patch.teacher?.trim() || null
          : existing.teacher,
      room:
        patch.room !== undefined ? patch.room?.trim() || null : existing.room,
      notes:
        patch.notes !== undefined ? patch.notes?.trim() || null : existing.notes,
      targetPct: nextTarget,
      lectureType:
        patch.lectureType !== undefined
          ? patch.lectureType === 'lab'
            ? 'lab'
            : 'lec'
          : existing.lectureType ?? 'lec',
      updatedAt: now.toISOString(),
    };

    await database.subjects.put(updated);
    return updated;
  });
}

export interface SetSubjectAttendanceCountsInput {
  attended: number;
  missed: number;
}

/**
 * Customize a subject's displayed Attended and Missed counts without mutating
 * or fabricating dated calendar occurrences: stores the delta from recorded
 * non-deleted occurrences on the subject record.
 */
export async function setSubjectAttendanceCounts(
  subjectId: string,
  counts: SetSubjectAttendanceCountsInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSubject>> {
  return runLocalTx(
    database,
    'rw',
    [database.subjects, database.occurrences],
    async () => {
      const existing = await database.subjects.get(subjectId);
      if (!existing || existing.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Subject not found.');
      }

      if (
        !Number.isInteger(counts.attended) ||
        !Number.isInteger(counts.missed) ||
        counts.attended < 0 ||
        counts.missed < 0
      ) {
        throw new DomainTxError(
          'VALIDATION_ERROR',
          'Attended and Missed counts must be non-negative whole numbers.'
        );
      }

      const subjectOccs = await database.occurrences
        .where('subjectId')
        .equals(subjectId)
        .toArray();
      let rawAttended = 0;
      let rawMissed = 0;
      for (const occ of subjectOccs) {
        if (occ.deletedAt !== null) continue;
        if (occ.status === 'Attended') rawAttended += 1;
        else if (occ.status === 'Missed') rawMissed += 1;
      }

      const updated: LocalSubject = {
        ...existing,
        attendedOffset: counts.attended - rawAttended,
        missedOffset: counts.missed - rawMissed,
        updatedAt: now.toISOString(),
      };

      await database.subjects.put(updated);
      return updated;
    }
  );
}

/**
 * Soft-delete subject to Trash:
 * - Marks subject deletedAt
 * - Deactivates recurring slots so no new occurrences are generated
 * - Soft-removes future and unmarked Pending occurrences; preserves marked records
 *   (classDate <= todayLocal && status !== 'Pending') tagged 'Deleted' for history.
 */
export async function softDeleteSubject(
  subjectId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<{ subject: LocalSubject; deactivatedSlotsCount: number }>> {
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.subjects,
      database.recurringSlots,
      database.occurrences,
    ],
    async () => {
      const existing = await database.subjects.get(subjectId);
      if (!existing || existing.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Subject not found.');
      }

      const semester = await database.semesters.get(existing.semesterId);
      if (!semester) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const todayLocal = getLocalDateInTimezone(semester.timezone, now);
      const nowIso = now.toISOString();
      const updatedSubject: LocalSubject = {
        ...existing,
        deletedAt: nowIso,
        updatedAt: nowIso,
      };
      await database.subjects.put(updatedSubject);

      const slots = await database.recurringSlots
        .where('subjectId')
        .equals(subjectId)
        .toArray();
      let deactivatedSlotsCount = 0;

      for (const slot of slots) {
        if (slot.deletedAt === null) {
          await database.recurringSlots.put({
            ...slot,
            deletedAt: nowIso,
            updatedAt: nowIso,
          });
          deactivatedSlotsCount += 1;
        }
      }

      const subjectOccurrences = await database.occurrences
        .where('subjectId')
        .equals(subjectId)
        .toArray();
      await pruneOccurrencesOnDelete(
        subjectOccurrences,
        todayLocal,
        nowIso,
        database
      );

      return { subject: updatedSubject, deactivatedSlotsCount };
    }
  );
}

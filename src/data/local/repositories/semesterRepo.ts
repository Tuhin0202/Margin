import { MarginDB, db as defaultDb } from '../db';
import {
  LOCAL_NAMESPACE,
  LocalOccurrence,
  LocalRecurringSlot,
  LocalSemester,
  LocalSubject,
  TxResult,
} from '../../../domain/types';
import {
  evaluateSemesterLifecycle,
  isValidTimezone,
} from '../../../domain/semester/lifecycle';
import {
  createUuid,
  DateRangeReconciliationPlan,
  generateOccurrencesForSlot,
  reconcileOccurrencesForDateRange,
} from '../../../domain/recurrence/engine';
import { DomainTxError, runLocalTx } from './tx';
import { SETTING_KEYS } from './settingsRepo';

export interface CreateSemesterInput {
  name: string;
  startDate: string;
  endDate: string;
  timezone: string;
  defaultTargetPct?: number;
  overallTargetPct?: number | null;
}

export interface UpdateSemesterInput {
  name?: string;
  startDate?: string;
  endDate?: string;
  timezone?: string;
  defaultTargetPct?: number;
  overallTargetPct?: number | null;
}

export interface DuplicateSemesterInput {
  name: string;
  startDate: string;
  endDate: string;
  timezone: string;
}

function validateSemesterFields(fields: {
  name: string;
  startDate: string;
  endDate: string;
  timezone: string;
  defaultTargetPct: number;
  overallTargetPct: number | null;
}): void {
  if (!fields.name.trim()) {
    throw new DomainTxError('VALIDATION_ERROR', 'Semester name is required.');
  }
  if (!fields.startDate || !fields.endDate || fields.startDate > fields.endDate) {
    throw new DomainTxError(
      'VALIDATION_ERROR',
      'End date must be on or after start date.'
    );
  }
  if (!isValidTimezone(fields.timezone)) {
    throw new DomainTxError('VALIDATION_ERROR', 'Invalid IANA timezone.');
  }
  if (
    Number.isNaN(fields.defaultTargetPct) ||
    fields.defaultTargetPct < 0 ||
    fields.defaultTargetPct > 100
  ) {
    throw new DomainTxError(
      'VALIDATION_ERROR',
      'Default target must be between 0 and 100.'
    );
  }
  if (
    fields.overallTargetPct !== null &&
    (Number.isNaN(fields.overallTargetPct) ||
      fields.overallTargetPct < 0 ||
      fields.overallTargetPct > 100)
  ) {
    throw new DomainTxError(
      'VALIDATION_ERROR',
      'Overall target must be between 0 and 100.'
    );
  }
}

export async function createSemester(
  input: CreateSemesterInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSemester>> {
  return runLocalTx(
    database,
    'rw',
    [database.semesters, database.settings],
    async () => {
      const defaultTargetPct = input.defaultTargetPct ?? 75;
      const overallTargetPct = input.overallTargetPct ?? null;

      validateSemesterFields({
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        timezone: input.timezone,
        defaultTargetPct,
        overallTargetPct,
      });

      const nowIso = now.toISOString();
      const semester: LocalSemester = {
        id: createUuid(),
        namespace: LOCAL_NAMESPACE,
        name: input.name.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        timezone: input.timezone,
        status: 'active',
        archivedAt: null,
        reopenedAt: null,
        defaultTargetPct,
        overallTargetPct,
        sourceSemesterId: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      const lifecycle = evaluateSemesterLifecycle(semester, now);
      if (lifecycle.shouldAutoArchive) {
        semester.status = 'archived';
        semester.archivedAt = nowIso;
      }

      await database.semesters.add(semester);
      await database.settings.put({
        key: `${LOCAL_NAMESPACE}:${SETTING_KEYS.ACTIVE_SEMESTER_ID}`,
        namespace: LOCAL_NAMESPACE,
        settingKey: SETTING_KEYS.ACTIVE_SEMESTER_ID,
        value: semester.id,
        updatedAt: nowIso,
      });

      return semester;
    }
  );
}

export async function previewDateRangeReconciliation(
  semesterId: string,
  newStartDate: string,
  newEndDate: string,
  database: MarginDB = defaultDb
): Promise<TxResult<DateRangeReconciliationPlan>> {
  return runLocalTx(
    database,
    'r',
    [
      database.semesters,
      database.recurringSlots,
      database.occurrences,
      database.attendanceHistory,
    ],
    async () => {
      const semester = await database.semesters.get(semesterId);
      if (!semester || semester.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }
      if (!newStartDate || !newEndDate || newStartDate > newEndDate) {
        throw new DomainTxError(
          'VALIDATION_ERROR',
          'End date must be on or after start date.'
        );
      }

      const [slots, occurrences, history] = await Promise.all([
        database.recurringSlots.where('semesterId').equals(semesterId).toArray(),
        database.occurrences.where('semesterId').equals(semesterId).toArray(),
        database.attendanceHistory.where('semesterId').equals(semesterId).toArray(),
      ]);

      const historyIds = new Set(history.map((h) => h.occurrenceId));
      return reconcileOccurrencesForDateRange(
        semester,
        newStartDate,
        newEndDate,
        slots,
        occurrences,
        historyIds
      );
    }
  );
}

export async function updateSemesterWithReconciliation(
  semesterId: string,
  patch: UpdateSemesterInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<
  TxResult<{
    semester: LocalSemester;
    reconciliation: DateRangeReconciliationPlan['summary'];
  }>
> {
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.recurringSlots,
      database.occurrences,
      database.attendanceHistory,
    ],
    async () => {
      const existing = await database.semesters.get(semesterId);
      if (!existing || existing.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const nextName = patch.name !== undefined ? patch.name : existing.name;
      const nextStartDate = patch.startDate ?? existing.startDate;
      const nextEndDate = patch.endDate ?? existing.endDate;
      const nextTimezone = patch.timezone ?? existing.timezone;
      const nextDefaultTarget =
        patch.defaultTargetPct !== undefined
          ? patch.defaultTargetPct
          : existing.defaultTargetPct;
      const nextOverallTarget =
        patch.overallTargetPct !== undefined
          ? patch.overallTargetPct
          : existing.overallTargetPct;

      validateSemesterFields({
        name: nextName,
        startDate: nextStartDate,
        endDate: nextEndDate,
        timezone: nextTimezone,
        defaultTargetPct: nextDefaultTarget,
        overallTargetPct: nextOverallTarget,
      });

      const nowIso = now.toISOString();
      const datesChanged =
        nextStartDate !== existing.startDate || nextEndDate !== existing.endDate;

      let summary: DateRangeReconciliationPlan['summary'] = {
        added: 0,
        removedUntouched: 0,
        preservedOutOfRange: 0,
      };

      if (datesChanged) {
        const [slots, occurrences, history] = await Promise.all([
          database.recurringSlots.where('semesterId').equals(semesterId).toArray(),
          database.occurrences.where('semesterId').equals(semesterId).toArray(),
          database.attendanceHistory.where('semesterId').equals(semesterId).toArray(),
        ]);

        const historyIds = new Set(history.map((h) => h.occurrenceId));
        const plan = reconcileOccurrencesForDateRange(
          existing,
          nextStartDate,
          nextEndDate,
          slots,
          occurrences,
          historyIds,
          nowIso
        );

        if (plan.toAdd.length > 0) {
          await database.occurrences.bulkAdd(plan.toAdd);
        }
        if (plan.toRemoveIds.length > 0) {
          await database.occurrences.bulkDelete(plan.toRemoveIds);
        }
        summary = plan.summary;
      }

      const updated: LocalSemester = {
        ...existing,
        name: nextName.trim(),
        startDate: nextStartDate,
        endDate: nextEndDate,
        timezone: nextTimezone,
        defaultTargetPct: nextDefaultTarget,
        overallTargetPct: nextOverallTarget,
        updatedAt: nowIso,
      };

      const lifecycle = evaluateSemesterLifecycle(updated, now);
      if (lifecycle.shouldAutoArchive) {
        updated.status = 'archived';
        updated.archivedAt = nowIso;
        updated.reopenedAt = null;
      }

      await database.semesters.put(updated);
      return { semester: updated, reconciliation: summary };
    }
  );
}

export async function archiveSemester(
  semesterId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSemester>> {
  return runLocalTx(database, 'rw', [database.semesters], async () => {
    const existing = await database.semesters.get(semesterId);
    if (!existing || existing.deletedAt !== null) {
      throw new DomainTxError('NOT_FOUND', 'Semester not found.');
    }
    if (existing.status === 'archived') return existing;

    const nowIso = now.toISOString();
    const updated: LocalSemester = {
      ...existing,
      status: 'archived',
      archivedAt: nowIso,
      reopenedAt: null,
      updatedAt: nowIso,
    };
    await database.semesters.put(updated);
    return updated;
  });
}

export async function reopenSemester(
  semesterId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSemester>> {
  return runLocalTx(database, 'rw', [database.semesters], async () => {
    const existing = await database.semesters.get(semesterId);
    if (!existing) {
      throw new DomainTxError('NOT_FOUND', 'Semester not found.');
    }
    if (existing.status === 'trash' || existing.deletedAt !== null) {
      throw new DomainTxError(
        'CONFLICT',
        'Cannot reopen a semester currently in Trash. Restore it first.'
      );
    }

    const nowIso = now.toISOString();
    const updated: LocalSemester = {
      ...existing,
      status: 'active',
      reopenedAt: nowIso,
      archivedAt: null,
      updatedAt: nowIso,
    };
    await database.semesters.put(updated);
    return updated;
  });
}

/**
 * Evaluate active semesters against end_date and 24-hour reopen windows.
 */
export async function syncSemesterLifecycles(
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<number>> {
  return runLocalTx(database, 'rw', [database.semesters], async () => {
    const semesters = await database.semesters.toArray();
    const nowIso = now.toISOString();
    let updatedCount = 0;

    for (const sem of semesters) {
      if (sem.status !== 'active' || sem.deletedAt !== null) continue;
      const evalResult = evaluateSemesterLifecycle(sem, now);
      if (evalResult.shouldAutoArchive) {
        await database.semesters.put({
          ...sem,
          status: 'archived',
          archivedAt: nowIso,
          reopenedAt: null,
          updatedAt: nowIso,
        });
        updatedCount += 1;
      }
    }

    return updatedCount;
  });
}

/**
 * Duplicate a semester's setup only: subjects, targets, and recurring slots + fresh Pending occurrences.
 * Never copies attendance history or prior occurrence statuses.
 */
export async function duplicateSemester(
  sourceSemesterId: string,
  input: DuplicateSemesterInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<
  TxResult<{
    semester: LocalSemester;
    copiedSubjects: number;
    copiedSlots: number;
    generatedOccurrences: number;
  }>
> {
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.subjects,
      database.recurringSlots,
      database.occurrences,
      database.settings,
    ],
    async () => {
      const source = await database.semesters.get(sourceSemesterId);
      if (!source || source.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Source semester not found.');
      }

      validateSemesterFields({
        name: input.name,
        startDate: input.startDate,
        endDate: input.endDate,
        timezone: input.timezone,
        defaultTargetPct: source.defaultTargetPct,
        overallTargetPct: source.overallTargetPct,
      });

      const nowIso = now.toISOString();
      const newSemesterId = createUuid();

      const newSemester: LocalSemester = {
        id: newSemesterId,
        namespace: LOCAL_NAMESPACE,
        name: input.name.trim(),
        startDate: input.startDate,
        endDate: input.endDate,
        timezone: input.timezone,
        status: 'active',
        archivedAt: null,
        reopenedAt: null,
        defaultTargetPct: source.defaultTargetPct,
        overallTargetPct: source.overallTargetPct,
        sourceSemesterId: source.id,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      const lifecycle = evaluateSemesterLifecycle(newSemester, now);
      if (lifecycle.shouldAutoArchive) {
        newSemester.status = 'archived';
        newSemester.archivedAt = nowIso;
      }

      const sourceSubjects = (
        await database.subjects.where('semesterId').equals(sourceSemesterId).toArray()
      ).filter((s) => s.deletedAt === null);

      const subjectIdMap = new Map<string, string>();
      const newSubjects: LocalSubject[] = sourceSubjects.map((sub) => {
        const newSubId = createUuid();
        subjectIdMap.set(sub.id, newSubId);
        return {
          ...sub,
          id: newSubId,
          semesterId: newSemesterId,
          lectureType: sub.lectureType ?? 'lec',
          attendedOffset: 0,
          missedOffset: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
        };
      });

      const sourceSlots = (
        await database.recurringSlots
          .where('semesterId')
          .equals(sourceSemesterId)
          .toArray()
      ).filter((sl) => sl.deletedAt === null && subjectIdMap.has(sl.subjectId));

      const newSlots: LocalRecurringSlot[] = sourceSlots.map((sl) => ({
        ...sl,
        id: createUuid(),
        semesterId: newSemesterId,
        subjectId: subjectIdMap.get(sl.subjectId)!,
        effectiveFrom: input.startDate,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      }));

      const newOccurrences: LocalOccurrence[] = [];
      for (const slot of newSlots) {
        const generated = generateOccurrencesForSlot(slot, newSemester, [], nowIso).map(
          (occ) => ({
            ...occ,
            provenanceTag: null,
          })
        );
        newOccurrences.push(...generated);
      }

      await database.semesters.add(newSemester);
      if (newSubjects.length > 0) await database.subjects.bulkAdd(newSubjects);
      if (newSlots.length > 0) await database.recurringSlots.bulkAdd(newSlots);
      if (newOccurrences.length > 0) await database.occurrences.bulkAdd(newOccurrences);

      await database.settings.put({
        key: `${LOCAL_NAMESPACE}:${SETTING_KEYS.ACTIVE_SEMESTER_ID}`,
        namespace: LOCAL_NAMESPACE,
        settingKey: SETTING_KEYS.ACTIVE_SEMESTER_ID,
        value: newSemester.id,
        updatedAt: nowIso,
      });

      return {
        semester: newSemester,
        copiedSubjects: newSubjects.length,
        copiedSlots: newSlots.length,
        generatedOccurrences: newOccurrences.length,
      };
    }
  );
}

export async function softDeleteSemester(
  semesterId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalSemester>> {
  return runLocalTx(
    database,
    'rw',
    [database.semesters, database.settings],
    async () => {
      const existing = await database.semesters.get(semesterId);
      if (!existing || existing.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const nowIso = now.toISOString();
      const updated: LocalSemester = {
        ...existing,
        status: 'trash',
        deletedAt: nowIso,
        updatedAt: nowIso,
      };
      await database.semesters.put(updated);

      // Switch active semester pointer if this was active
      const activeKey = `${LOCAL_NAMESPACE}:${SETTING_KEYS.ACTIVE_SEMESTER_ID}`;
      const activeSetting = await database.settings.get(activeKey);
      if (activeSetting?.value === semesterId) {
        const remaining = (await database.semesters.toArray()).filter(
          (s) => s.id !== semesterId && s.deletedAt === null
        );
        await database.settings.put({
          key: activeKey,
          namespace: LOCAL_NAMESPACE,
          settingKey: SETTING_KEYS.ACTIVE_SEMESTER_ID,
          value: remaining[0]?.id ?? null,
          updatedAt: nowIso,
        });
      }

      return updated;
    }
  );
}

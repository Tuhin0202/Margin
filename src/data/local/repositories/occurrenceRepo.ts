import { MarginDB, db as defaultDb } from '../db';
import {
  AttendanceStatus,
  LOCAL_NAMESPACE,
  LocalAttendanceHistory,
  LocalOccurrence,
  TxResult,
} from '../../../domain/types';
import { getLocalDateInTimezone } from '../../../domain/semester/lifecycle';
import {
  createUuid,
  shouldRetainOccurrenceOnDelete,
} from '../../../domain/recurrence/engine';
import { DomainTxError, runLocalTx } from './tx';

/**
 * Set or toggle attendance status on an occurrence:
 * - Selecting the currently active status toggles back to 'Pending'.
 * - Selecting another status replaces it.
 * - Appends an audit row in attendanceHistory in the same IndexedDB transaction.
 */
export async function setOccurrenceStatus(
  occurrenceId: string,
  requestedStatus: AttendanceStatus,
  note: string | null = null,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalOccurrence>> {
  return runLocalTx(
    database,
    'rw',
    [database.occurrences, database.attendanceHistory],
    async () => {
      const existing = await database.occurrences.get(occurrenceId);
      if (!existing || existing.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Class occurrence not found.');
      }

      const nextStatus: AttendanceStatus =
        existing.status === requestedStatus ? 'Pending' : requestedStatus;

      if (nextStatus === existing.status) {
        return existing;
      }

      const nowIso = now.toISOString();
      const updated: LocalOccurrence = {
        ...existing,
        status: nextStatus,
        isUserModified: true,
        updatedAt: nowIso,
      };

      const historyEntry: LocalAttendanceHistory = {
        id: createUuid(),
        namespace: existing.namespace || LOCAL_NAMESPACE,
        semesterId: existing.semesterId,
        subjectId: existing.subjectId,
        occurrenceId: existing.id,
        oldStatus: existing.status,
        newStatus: nextStatus,
        changedAt: nowIso,
        note: note?.trim() || null,
      };

      await database.occurrences.put(updated);
      await database.attendanceHistory.add(historyEntry);
      return updated;
    }
  );
}

export interface AddExtraOccurrenceInput {
  semesterId: string;
  subjectId: string;
  classDate?: string; // If provided, must equal today in semester timezone
  initialStatus?: AttendanceStatus;
}

/**
 * Add a one-time Extra class for the current day only in the semester's timezone.
 */
export async function addExtraOccurrenceToday(
  input: AddExtraOccurrenceInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<LocalOccurrence>> {
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.subjects,
      database.occurrences,
      database.attendanceHistory,
    ],
    async () => {
      const semester = await database.semesters.get(input.semesterId);
      if (!semester || semester.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const subject = await database.subjects.get(input.subjectId);
      if (
        !subject ||
        subject.deletedAt !== null ||
        subject.semesterId !== input.semesterId
      ) {
        throw new DomainTxError('NOT_FOUND', 'Subject not found in semester.');
      }

      const todayLocal = getLocalDateInTimezone(semester.timezone, now);
      if (input.classDate && input.classDate !== todayLocal) {
        throw new DomainTxError(
          'VALIDATION_ERROR',
          `Extra classes can only be added for today (${todayLocal}).`
        );
      }

      const todayOccurrences = (
        await database.occurrences
          .where('[semesterId+classDate]')
          .equals([input.semesterId, todayLocal])
          .toArray()
      ).filter((o) => o.deletedAt === null);

      const nextOrder =
        todayOccurrences.length > 0
          ? Math.max(...todayOccurrences.map((o) => o.orderSnapshot)) + 1
          : 0;

      const status: AttendanceStatus = input.initialStatus ?? 'Pending';
      const nowIso = now.toISOString();

      const occurrence: LocalOccurrence = {
        id: createUuid(),
        namespace: LOCAL_NAMESPACE,
        semesterId: input.semesterId,
        subjectId: input.subjectId,
        recurringSlotId: null,
        classDate: todayLocal,
        status,
        origin: 'extra',
        provenanceTag: 'Extra',
        orderSnapshot: nextOrder,
        isUserModified: status !== 'Pending',
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      await database.occurrences.add(occurrence);

      if (status !== 'Pending') {
        await database.attendanceHistory.add({
          id: createUuid(),
          namespace: LOCAL_NAMESPACE,
          semesterId: input.semesterId,
          subjectId: input.subjectId,
          occurrenceId: occurrence.id,
          oldStatus: 'Pending',
          newStatus: status,
          changedAt: nowIso,
          note: 'Initial status on Extra class',
        });
      }

      return occurrence;
    }
  );
}

/**
 * Delete an Extra class occurrence (and its audit history).
 * Recurring classes cannot be deleted here — use Safe Delete in Timetable instead.
 */
export async function deleteExtraOccurrence(
  occurrenceId: string,
  database: MarginDB = defaultDb
): Promise<TxResult<LocalOccurrence>> {
  return runLocalTx(
    database,
    'rw',
    [database.occurrences, database.attendanceHistory],
    async () => {
      const existing = await database.occurrences.get(occurrenceId);
      if (!existing || existing.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Class occurrence not found.');
      }
      if (existing.origin !== 'extra') {
        throw new DomainTxError(
          'VALIDATION_ERROR',
          'Only Extra classes can be deleted directly. Use Safe Delete in Timetable for recurring classes.'
        );
      }

      await database.attendanceHistory
        .where('occurrenceId')
        .equals(occurrenceId)
        .delete();
      await database.occurrences.delete(occurrenceId);
      return existing;
    }
  );
}

/**
 * Shared deletion cleanup for Safe Delete (slot) and Soft Delete (subject):
 * - Retains marked occurrences on classDate <= todayLocal, tagging them 'Deleted'
 *   and detaching recurringSlotId so counts and history remain intact.
 * - Soft-deletes future occurrences (classDate > todayLocal) and unmarked Pending ones.
 */
export async function pruneOccurrencesOnDelete(
  occurrences: readonly LocalOccurrence[],
  todayLocal: string,
  nowIso: string,
  database: MarginDB
): Promise<{ removedCount: number; retainedCount: number }> {
  let removedCount = 0;
  let retainedCount = 0;

  for (const occ of occurrences) {
    if (occ.deletedAt !== null) continue;
    if (shouldRetainOccurrenceOnDelete(occ, todayLocal)) {
      await database.occurrences.put({
        ...occ,
        recurringSlotId: null,
        provenanceTag: 'Deleted',
        updatedAt: nowIso,
      });
      retainedCount += 1;
    } else {
      await database.occurrences.put({
        ...occ,
        deletedAt: nowIso,
        updatedAt: nowIso,
      });
      removedCount += 1;
    }
  }

  return { removedCount, retainedCount };
}

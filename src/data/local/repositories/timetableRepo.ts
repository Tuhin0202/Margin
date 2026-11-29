import { MarginDB, db as defaultDb } from '../db';
import {
  IsoWeekday,
  LOCAL_NAMESPACE,
  LocalRecurringSlot,
  TxResult,
} from '../../../domain/types';
import { getLocalDateInTimezone } from '../../../domain/semester/lifecycle';
import {
  createUuid,
  generateOccurrencesForSlot,
} from '../../../domain/recurrence/engine';
import { DomainTxError, runLocalTx } from './tx';

export interface AddRecurringSlotInput {
  semesterId: string;
  subjectId: string;
  weekday: IsoWeekday;
  roomOverride?: string | null;
  teacherOverride?: string | null;
}

/**
 * Add a recurring weekly slot and generate occurrences across the entire semester
 * [startDate, endDate], including past dates, tagged 'Added' and 'Pending'.
 */
export async function addRecurringSlot(
  input: AddRecurringSlotInput,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<{ slot: LocalRecurringSlot; generatedCount: number }>> {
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

      const weekdaySlots = (
        await database.recurringSlots
          .where('semesterId')
          .equals(input.semesterId)
          .toArray()
      ).filter((s) => s.deletedAt === null && s.weekday === input.weekday);

      const nextOrderIndex =
        weekdaySlots.length > 0
          ? Math.max(...weekdaySlots.map((s) => s.orderIndex)) + 1
          : 0;

      const nowIso = now.toISOString();
      const slot: LocalRecurringSlot = {
        id: createUuid(),
        namespace: LOCAL_NAMESPACE,
        semesterId: input.semesterId,
        subjectId: input.subjectId,
        weekday: input.weekday,
        orderIndex: nextOrderIndex,
        effectiveFrom: semester.startDate,
        roomOverride: input.roomOverride?.trim() || null,
        teacherOverride: input.teacherOverride?.trim() || null,
        createdAt: nowIso,
        updatedAt: nowIso,
        deletedAt: null,
      };

      const existingOccurrences = await database.occurrences
        .where('semesterId')
        .equals(input.semesterId)
        .toArray();

      const generated = generateOccurrencesForSlot(
        slot,
        semester,
        existingOccurrences,
        nowIso
      );

      await database.recurringSlots.add(slot);
      if (generated.length > 0) {
        await database.occurrences.bulkAdd(generated);
      }

      return { slot, generatedCount: generated.length };
    }
  );
}

/**
 * Safe Delete:
 * - Soft-deletes the recurring slot from active timetable.
 * - Soft-removes strictly future occurrences (classDate > todayInSemesterTz) from active Calendar.
 * - Preserves historical occurrences (classDate <= todayInSemesterTz), tagging them 'Deleted'
 *   and keeping all attendance statuses, history, and subject counts intact.
 */
export async function safeDeleteRecurringSlot(
  slotId: string,
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<{ removedFuture: number; retainedHistory: number }>> {
  return runLocalTx(
    database,
    'rw',
    [database.semesters, database.recurringSlots, database.occurrences],
    async () => {
      const slot = await database.recurringSlots.get(slotId);
      if (!slot || slot.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Timetable slot not found.');
      }

      const semester = await database.semesters.get(slot.semesterId);
      if (!semester) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const todayLocal = getLocalDateInTimezone(semester.timezone, now);
      const nowIso = now.toISOString();

      await database.recurringSlots.put({
        ...slot,
        deletedAt: nowIso,
        updatedAt: nowIso,
      });

      const slotOccurrences = (
        await database.occurrences
          .where('recurringSlotId')
          .equals(slotId)
          .toArray()
      ).filter((o) => o.deletedAt === null);

      let removedFuture = 0;
      let retainedHistory = 0;

      for (const occ of slotOccurrences) {
        if (occ.classDate > todayLocal) {
          await database.occurrences.put({
            ...occ,
            deletedAt: nowIso,
            updatedAt: nowIso,
          });
          removedFuture += 1;
        } else {
          await database.occurrences.put({
            ...occ,
            recurringSlotId: null,
            provenanceTag: 'Deleted',
            updatedAt: nowIso,
          });
          retainedHistory += 1;
        }
      }

      return { removedFuture, retainedHistory };
    }
  );
}

/**
 * Reorder recurring slots for a weekday:
 * - Updates orderIndex and effectiveFrom = todayLocal on active slots.
 * - Updates orderSnapshot on non-deleted occurrences from todayLocal forward.
 * - Historical occurrences (< todayLocal) keep their stored orderSnapshot.
 */
export async function reorderWeekdaySlots(
  semesterId: string,
  weekday: IsoWeekday,
  orderedSlotIds: string[],
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<TxResult<{ updatedSlots: number; updatedOccurrences: number }>> {
  return runLocalTx(
    database,
    'rw',
    [database.semesters, database.recurringSlots, database.occurrences],
    async () => {
      const semester = await database.semesters.get(semesterId);
      if (!semester || semester.deletedAt !== null) {
        throw new DomainTxError('NOT_FOUND', 'Semester not found.');
      }

      const weekdaySlots = (
        await database.recurringSlots
          .where('semesterId')
          .equals(semesterId)
          .toArray()
      ).filter((s) => s.deletedAt === null && s.weekday === weekday);

      const slotMap = new Map(weekdaySlots.map((s) => [s.id, s]));
      if (
        orderedSlotIds.length !== weekdaySlots.length ||
        orderedSlotIds.some((id) => !slotMap.has(id))
      ) {
        throw new DomainTxError(
          'VALIDATION_ERROR',
          'Ordered slot IDs must match active slots for this weekday.'
        );
      }

      const todayLocal = getLocalDateInTimezone(semester.timezone, now);
      const nowIso = now.toISOString();
      const newOrderBySlotId = new Map<string, number>();

      for (let i = 0; i < orderedSlotIds.length; i++) {
        const id = orderedSlotIds[i];
        newOrderBySlotId.set(id, i);
        const existingSlot = slotMap.get(id)!;
        await database.recurringSlots.put({
          ...existingSlot,
          orderIndex: i,
          effectiveFrom: todayLocal,
          updatedAt: nowIso,
        });
      }

      const occurrences = (
        await database.occurrences
          .where('semesterId')
          .equals(semesterId)
          .toArray()
      ).filter(
        (o) =>
          o.deletedAt === null &&
          o.classDate >= todayLocal &&
          o.recurringSlotId !== null &&
          newOrderBySlotId.has(o.recurringSlotId)
      );

      let updatedOccurrences = 0;
      for (const occ of occurrences) {
        const nextOrder = newOrderBySlotId.get(occ.recurringSlotId!)!;
        if (occ.orderSnapshot !== nextOrder) {
          await database.occurrences.put({
            ...occ,
            orderSnapshot: nextOrder,
            updatedAt: nowIso,
          });
          updatedOccurrences += 1;
        }
      }

      return {
        updatedSlots: orderedSlotIds.length,
        updatedOccurrences,
      };
    }
  );
}

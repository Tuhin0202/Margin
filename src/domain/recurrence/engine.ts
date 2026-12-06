import {
  LOCAL_NAMESPACE,
  LocalOccurrence,
  LocalRecurringSlot,
  LocalSemester,
} from '../types';
import { enumerateDatesInRange, getIsoWeekday } from '../semester/lifecycle';

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC-4122 v4 generator for constrained environments
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generate Pending occurrences tagged 'Added' for matching weekdays inside
 * [max(semester.startDate, slot.effectiveFrom), semester.endDate].
 * Skips any date that already has a non-deleted occurrence for this slot.
 */
export function generateOccurrencesForSlot(
  slot: LocalRecurringSlot,
  semester: Pick<LocalSemester, 'id' | 'startDate' | 'endDate' | 'namespace'>,
  existingOccurrences: readonly LocalOccurrence[],
  nowIso: string = new Date().toISOString()
): LocalOccurrence[] {
  const existingDates = new Set(
    existingOccurrences
      .filter(
        (o) =>
          o.deletedAt === null &&
          o.recurringSlotId === slot.id
      )
      .map((o) => o.classDate)
  );

  const rangeStart =
    slot.effectiveFrom && slot.effectiveFrom > semester.startDate
      ? slot.effectiveFrom
      : semester.startDate;
  const dates =
    rangeStart <= semester.endDate
      ? enumerateDatesInRange(rangeStart, semester.endDate)
      : [];
  const created: LocalOccurrence[] = [];

  for (const classDate of dates) {
    if (getIsoWeekday(classDate) !== slot.weekday) continue;
    if (existingDates.has(classDate)) continue;

    created.push({
      id: createUuid(),
      namespace: semester.namespace || LOCAL_NAMESPACE,
      semesterId: semester.id,
      subjectId: slot.subjectId,
      recurringSlotId: slot.id,
      classDate,
      status: 'Pending',
      origin: 'recurring',
      provenanceTag: 'Added',
      orderSnapshot: slot.orderIndex,
      isUserModified: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      deletedAt: null,
    });
  }

  return created;
}

export interface DateRangeReconciliationPlan {
  toAdd: LocalOccurrence[];
  toRemoveIds: string[];
  summary: {
    added: number;
    removedUntouched: number;
    preservedOutOfRange: number;
  };
}

/**
 * Reconcile occurrences when a semester's startDate/endDate changes:
 * - Add missing occurrences for active recurring slots inside the new range.
 * - Remove only untouched generated occurrences outside the new range
 *   (origin === 'recurring', status === 'Pending', !isUserModified, no edit history).
 * - Preserve marked/edited occurrences, history-bearing occurrences, and all Extra classes.
 */
export function reconcileOccurrencesForDateRange(
  semester: Pick<LocalSemester, 'id' | 'namespace'>,
  newStartDate: string,
  newEndDate: string,
  activeSlots: readonly LocalRecurringSlot[],
  existingOccurrences: readonly LocalOccurrence[],
  historyOccurrenceIds: ReadonlySet<string>,
  nowIso: string = new Date().toISOString()
): DateRangeReconciliationPlan {
  const nonDeleted = existingOccurrences.filter(
    (o) => o.semesterId === semester.id && o.deletedAt === null
  );

  const toAdd: LocalOccurrence[] = [];
  for (const slot of activeSlots) {
    if (slot.deletedAt !== null || slot.semesterId !== semester.id) continue;
    const generated = generateOccurrencesForSlot(
      slot,
      {
        id: semester.id,
        namespace: semester.namespace,
        startDate: newStartDate,
        endDate: newEndDate,
      },
      nonDeleted,
      nowIso
    );
    toAdd.push(...generated);
  }

  const toRemoveIds: string[] = [];
  let preservedOutOfRange = 0;

  for (const occ of nonDeleted) {
    const outOfRange = occ.classDate < newStartDate || occ.classDate > newEndDate;
    if (!outOfRange) continue;

    const isUntouchedGenerated =
      occ.origin === 'recurring' &&
      occ.status === 'Pending' &&
      !occ.isUserModified &&
      !historyOccurrenceIds.has(occ.id);

    if (isUntouchedGenerated) {
      toRemoveIds.push(occ.id);
    } else {
      preservedOutOfRange += 1;
    }
  }

  return {
    toAdd,
    toRemoveIds,
    summary: {
      added: toAdd.length,
      removedUntouched: toRemoveIds.length,
      preservedOutOfRange,
    },
  };
}

/**
 * Determine whether an occurrence should be kept (tagged 'Deleted') when its
 * recurring slot or subject is deleted: keep only up to todayLocal when marked
 * (Attended, Missed, or Off); remove all future or unmarked Pending classes.
 */
export function shouldRetainOccurrenceOnDelete(
  occurrence: Pick<LocalOccurrence, 'classDate' | 'status'>,
  todayLocal: string
): boolean {
  return occurrence.classDate <= todayLocal && occurrence.status !== 'Pending';
}

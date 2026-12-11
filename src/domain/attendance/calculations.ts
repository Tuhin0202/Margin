import { LocalOccurrence, LocalSemester, LocalSubject } from '../types';

export interface AttendanceCountAdjustments {
  attendedOffset?: number | null;
  missedOffset?: number | null;
}

export interface AttendanceSummary {
  attended: number;
  missed: number;
  off: number;
  pending: number;
  total: number; // A + M
  percentage: number | null; // null when total === 0
  meetsTarget: boolean | null; // null when total === 0
  state: 'ok' | 'no_counted_classes';
  targetPct: number;
}

export interface ClassesNeededResult {
  possible: boolean;
  needed: number | null;
  alreadyMet: boolean;
  reason?: 'impossible_with_misses';
}

export interface AbsencesAllowedResult {
  state: 'ok' | 'below_target' | 'no_counted_classes' | 'unbounded';
  allowed: number | null;
}

export interface WhatIfScenarioResult {
  projectedAttended: number;
  projectedMissed: number;
  projectedTotal: number;
  projectedPercentage: number | null;
  meetsTarget: boolean | null;
}

/**
 * Scale a percentage (0..100, up to 2 decimal places) to an integer out of 10,000
 * so target comparisons never suffer from floating-point rounding drift.
 */
function scaleTarget(targetPct: number): number {
  const clamped = Math.min(100, Math.max(0, targetPct));
  return Math.round(clamped * 100);
}

export function meetsTargetExact(
  attended: number,
  total: number,
  targetPct: number
): boolean | null {
  if (total <= 0) return null;
  const tScaled = scaleTarget(targetPct);
  return 10000 * attended >= tScaled * total;
}

export function formatAttendancePercentage(percentage: number | null): string {
  if (percentage === null) return '—';
  return `${percentage.toFixed(2)}%`;
}

export function resolveSubjectTarget(
  subject: Pick<LocalSubject, 'targetPct'>,
  semester: Pick<LocalSemester, 'defaultTargetPct'>
): number {
  return subject.targetPct ?? semester.defaultTargetPct;
}

export function resolveOverallTarget(
  semester: Pick<LocalSemester, 'defaultTargetPct' | 'overallTargetPct'>
): number {
  return semester.overallTargetPct ?? semester.defaultTargetPct;
}

/**
 * Compute attendance summary from occurrences plus optional manual subject offsets.
 * Only Attended and Missed count in numerator/denominator; Off and Pending are excluded.
 */
export function calculateAttendanceSummary(
  occurrences: readonly Pick<LocalOccurrence, 'status' | 'deletedAt'>[],
  targetPct: number,
  adjustments?: AttendanceCountAdjustments
): AttendanceSummary {
  let rawAttended = 0;
  let rawMissed = 0;
  let off = 0;
  let pending = 0;

  for (const occ of occurrences) {
    if (occ.deletedAt !== null) continue;
    switch (occ.status) {
      case 'Attended':
        rawAttended += 1;
        break;
      case 'Missed':
        rawMissed += 1;
        break;
      case 'Off':
        off += 1;
        break;
      case 'Pending':
        pending += 1;
        break;
    }
  }

  const attended = Math.max(
    0,
    rawAttended + Math.trunc(adjustments?.attendedOffset ?? 0)
  );
  const missed = Math.max(
    0,
    rawMissed + Math.trunc(adjustments?.missedOffset ?? 0)
  );

  const total = attended + missed;
  if (total === 0) {
    return {
      attended: 0,
      missed: 0,
      off,
      pending,
      total: 0,
      percentage: null,
      meetsTarget: null,
      state: 'no_counted_classes',
      targetPct,
    };
  }

  const percentage = (100 * attended) / total;
  return {
    attended,
    missed,
    off,
    pending,
    total,
    percentage,
    meetsTarget: meetsTargetExact(attended, total, targetPct),
    state: 'ok',
    targetPct,
  };
}

/**
 * Aggregate overall semester attendance across all active (non-trashed) subjects.
 * Never averages subject percentages; sums per-subject Attended and Missed counts.
 */
export function calculateSemesterOverall(
  subjects: readonly LocalSubject[],
  occurrences: readonly LocalOccurrence[],
  semester: Pick<LocalSemester, 'defaultTargetPct' | 'overallTargetPct'>
): AttendanceSummary {
  const activeSubjects = subjects.filter((s) => s.deletedAt === null);
  const activeSubjectIds = new Set(activeSubjects.map((s) => s.id));
  const occsBySubject = new Map<string, LocalOccurrence[]>();
  let off = 0;
  let pending = 0;

  for (const occ of occurrences) {
    if (occ.deletedAt !== null || !activeSubjectIds.has(occ.subjectId)) {
      continue;
    }
    if (occ.status === 'Off') off += 1;
    else if (occ.status === 'Pending') pending += 1;
    const list = occsBySubject.get(occ.subjectId);
    if (list) list.push(occ);
    else occsBySubject.set(occ.subjectId, [occ]);
  }

  const targetPct = resolveOverallTarget(semester);
  let attended = 0;
  let missed = 0;

  for (const sub of activeSubjects) {
    const subSummary = calculateAttendanceSummary(
      occsBySubject.get(sub.id) ?? [],
      targetPct,
      sub
    );
    attended += subSummary.attended;
    missed += subSummary.missed;
  }

  const total = attended + missed;
  if (total === 0) {
    return {
      attended: 0,
      missed: 0,
      off,
      pending,
      total: 0,
      percentage: null,
      meetsTarget: null,
      state: 'no_counted_classes',
      targetPct,
    };
  }

  return {
    attended,
    missed,
    off,
    pending,
    total,
    percentage: (100 * attended) / total,
    meetsTarget: meetsTargetExact(attended, total, targetPct),
    state: 'ok',
    targetPct,
  };
}

/**
 * Find smallest integer x >= 0 such that (A + x) / (A + M + x) >= targetPct / 100.
 */
export function calculateClassesNeeded(
  attended: number,
  missed: number,
  targetPct: number
): ClassesNeededResult {
  const A = Math.max(0, Math.floor(attended));
  const M = Math.max(0, Math.floor(missed));
  const N = A + M;
  const tScaled = scaleTarget(targetPct);

  if (tScaled === 0) {
    return { possible: true, needed: 0, alreadyMet: true };
  }

  if (N === 0) {
    // Any target > 0 requires at least 1 attended class to establish a non-zero denominator
    return { possible: true, needed: 1, alreadyMet: false };
  }

  if (10000 * A >= tScaled * N) {
    return { possible: true, needed: 0, alreadyMet: true };
  }

  if (tScaled === 10000 && M > 0) {
    return {
      possible: false,
      needed: null,
      alreadyMet: false,
      reason: 'impossible_with_misses',
    };
  }

  const numerator = tScaled * N - 10000 * A;
  const denominator = 10000 - tScaled;
  let x = Math.max(0, Math.ceil(numerator / denominator));

  // Exact integer verification & boundary adjustment
  while (10000 * (A + x) < tScaled * (N + x)) {
    x += 1;
  }
  while (x > 0 && 10000 * (A + (x - 1)) >= tScaled * (N + (x - 1))) {
    x -= 1;
  }

  return { possible: true, needed: x, alreadyMet: false };
}

/**
 * Find largest integer x >= 0 such that A / (A + M + x) >= targetPct / 100.
 */
export function calculateAbsencesAllowed(
  attended: number,
  missed: number,
  targetPct: number
): AbsencesAllowedResult {
  const A = Math.max(0, Math.floor(attended));
  const M = Math.max(0, Math.floor(missed));
  const N = A + M;
  const tScaled = scaleTarget(targetPct);

  if (N === 0) {
    return { state: 'no_counted_classes', allowed: null };
  }

  if (tScaled === 0) {
    return { state: 'unbounded', allowed: null };
  }

  if (10000 * A < tScaled * N) {
    return { state: 'below_target', allowed: 0 };
  }

  let x = Math.max(0, Math.floor((10000 * A - tScaled * N) / tScaled));

  // Exact integer verification & boundary adjustment
  while (x > 0 && 10000 * A < tScaled * (N + x)) {
    x -= 1;
  }
  while (10000 * A >= tScaled * (N + x + 1)) {
    x += 1;
  }

  return { state: 'ok', allowed: x };
}

/**
 * Project outcome for user-specified future attended (x) and missed (y) classes.
 */
export function simulateWhatIfScenario(
  attended: number,
  missed: number,
  futureAttended: number,
  futureMissed: number,
  targetPct: number
): WhatIfScenarioResult {
  const A = Math.max(0, Math.floor(attended));
  const M = Math.max(0, Math.floor(missed));
  const x = Math.max(0, Math.floor(futureAttended));
  const y = Math.max(0, Math.floor(futureMissed));

  const projectedAttended = A + x;
  const projectedMissed = M + y;
  const projectedTotal = projectedAttended + projectedMissed;

  if (projectedTotal === 0) {
    return {
      projectedAttended: 0,
      projectedMissed: 0,
      projectedTotal: 0,
      projectedPercentage: null,
      meetsTarget: null,
    };
  }

  return {
    projectedAttended,
    projectedMissed,
    projectedTotal,
    projectedPercentage: (100 * projectedAttended) / projectedTotal,
    meetsTarget: meetsTargetExact(projectedAttended, projectedTotal, targetPct),
  };
}

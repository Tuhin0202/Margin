import { describe, it, expect } from 'vitest';
import {
  calculateAbsencesAllowed,
  calculateAttendanceSummary,
  calculateClassesNeeded,
  calculateSemesterOverall,
  formatAttendancePercentage,
  simulateWhatIfScenario,
} from '../../domain/attendance/calculations';
import { LocalOccurrence, LocalSemester, LocalSubject } from '../../domain/types';

function makeOccurrence(
  status: LocalOccurrence['status'],
  subjectId = 'sub-1',
  deletedAt: string | null = null
): LocalOccurrence {
  return {
    id: `occ-${Math.random()}`,
    namespace: 'local',
    semesterId: 'sem-1',
    subjectId,
    recurringSlotId: null,
    classDate: '2026-09-01',
    status,
    origin: 'recurring',
    provenanceTag: null,
    orderSnapshot: 0,
    isUserModified: false,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z',
    deletedAt,
  };
}

describe('attendance calculations', () => {
  it('returns no_counted_classes when denominator is zero (Pending/Off excluded)', () => {
    const summary = calculateAttendanceSummary(
      [makeOccurrence('Pending'), makeOccurrence('Off')],
      75
    );
    expect(summary.total).toBe(0);
    expect(summary.percentage).toBeNull();
    expect(summary.meetsTarget).toBeNull();
    expect(summary.state).toBe('no_counted_classes');
    expect(summary.off).toBe(1);
    expect(summary.pending).toBe(1);
    expect(formatAttendancePercentage(summary.percentage)).toBe('—');
  });

  it('calculates exact percentage without pre-rounding before target checks', () => {
    // 299 / 400 = 74.75% (below 75%), 300 / 400 = 75.00%
    const occs = [
      ...Array.from({ length: 299 }, () => makeOccurrence('Attended')),
      ...Array.from({ length: 101 }, () => makeOccurrence('Missed')),
    ];
    const summary = calculateAttendanceSummary(occs, 75);
    expect(summary.percentage).toBeCloseTo(74.75, 6);
    expect(summary.meetsTarget).toBe(false);
    expect(formatAttendancePercentage(summary.percentage)).toBe('74.75%');

    // 7499 / 10000 = 74.99% (< 75%), must still be false even if rounded to 75
    const occsBoundary = [
      ...Array.from({ length: 7499 }, () => makeOccurrence('Attended')),
      ...Array.from({ length: 2501 }, () => makeOccurrence('Missed')),
    ];
    expect(calculateAttendanceSummary(occsBoundary, 75).meetsTarget).toBe(false);
  });

  it('aggregates raw counts across non-trashed subjects rather than averaging percentages', () => {
    const semester: LocalSemester = {
      id: 'sem-1',
      namespace: 'local',
      name: 'Odd',
      startDate: '2026-08-01',
      endDate: '2027-01-31',
      timezone: 'Asia/Kolkata',
      status: 'active',
      archivedAt: null,
      reopenedAt: null,
      defaultTargetPct: 75,
      overallTargetPct: 80,
      sourceSemesterId: null,
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
    };
    const subjects: LocalSubject[] = [
      {
        id: 'sub-1',
        namespace: 'local',
        semesterId: 'sem-1',
        name: 'Math',
        code: null,
        teacher: null,
        room: null,
        notes: null,
        targetPct: 75,
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
      },
      {
        id: 'sub-2',
        namespace: 'local',
        semesterId: 'sem-1',
        name: 'Lab',
        code: null,
        teacher: null,
        room: null,
        notes: null,
        targetPct: 90,
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
      },
      {
        id: 'sub-trashed',
        namespace: 'local',
        semesterId: 'sem-1',
        name: 'Old',
        code: null,
        teacher: null,
        room: null,
        notes: null,
        targetPct: null,
        createdAt: '',
        updatedAt: '',
        deletedAt: '2026-09-10T00:00:00Z',
      },
    ];

    const occs = [
      makeOccurrence('Attended', 'sub-1'),
      makeOccurrence('Missed', 'sub-1'),
      makeOccurrence('Attended', 'sub-2'),
      makeOccurrence('Attended', 'sub-2'),
      makeOccurrence('Attended', 'sub-2'),
      makeOccurrence('Missed', 'sub-trashed'), // ignored
    ];

    // Total active: 4 Attended / 5 Total = 80.00%, meets custom overall target 80%
    const overall = calculateSemesterOverall(subjects, occs, semester);
    expect(overall.attended).toBe(4);
    expect(overall.total).toBe(5);
    expect(overall.percentage).toBe(80);
    expect(overall.meetsTarget).toBe(true);
    expect(overall.targetPct).toBe(80);
  });

  it('computes classes needed including 100% impossible case', () => {
    expect(calculateClassesNeeded(2, 2, 75)).toEqual({
      possible: true,
      needed: 4, // (2+4)/(4+4) = 6/8 = 75%
      alreadyMet: false,
    });
    expect(calculateClassesNeeded(3, 1, 75)).toEqual({
      possible: true,
      needed: 0,
      alreadyMet: true,
    });
    expect(calculateClassesNeeded(5, 1, 100)).toEqual({
      possible: false,
      needed: null,
      alreadyMet: false,
      reason: 'impossible_with_misses',
    });
    expect(calculateClassesNeeded(0, 0, 75)).toEqual({
      possible: true,
      needed: 1,
      alreadyMet: false,
    });
  });

  it('computes absences allowed including 0% unbounded and N=0 states', () => {
    expect(calculateAbsencesAllowed(0, 0, 75)).toEqual({
      state: 'no_counted_classes',
      allowed: null,
    });
    expect(calculateAbsencesAllowed(3, 1, 0)).toEqual({
      state: 'unbounded',
      allowed: null,
    });
    // 9 attended, 1 missed -> 9/10 = 90%; can miss 2 -> 9/12 = 75%
    expect(calculateAbsencesAllowed(9, 1, 75)).toEqual({
      state: 'ok',
      allowed: 2,
    });
    expect(calculateAbsencesAllowed(2, 2, 75)).toEqual({
      state: 'below_target',
      allowed: 0,
    });
  });

  it('simulates future attended and missed sequences accurately', () => {
    const sim = simulateWhatIfScenario(6, 4, 4, 0, 75);
    expect(sim.projectedAttended).toBe(10);
    expect(sim.projectedTotal).toBe(14);
    expect(sim.projectedPercentage).toBeCloseTo(71.42857, 4);
    expect(sim.meetsTarget).toBe(false);
  });

  it('applies manual subject attended/missed offsets in subject and overall summaries', () => {
    const semester: LocalSemester = {
      id: 'sem-offset',
      namespace: 'local',
      name: 'Odd 2026',
      startDate: '2026-08-01',
      endDate: '2026-12-10',
      timezone: 'UTC',
      status: 'active',
      archivedAt: null,
      reopenedAt: null,
      defaultTargetPct: 75,
      overallTargetPct: null,
      sourceSemesterId: null,
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
    };

    const subjects: LocalSubject[] = [
      {
        id: 'sub-1',
        namespace: 'local',
        semesterId: 'sem-offset',
        name: 'DSA',
        code: null,
        teacher: null,
        room: null,
        notes: null,
        targetPct: null,
        attendedOffset: 8,
        missedOffset: 1,
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
      },
      {
        id: 'sub-2',
        namespace: 'local',
        semesterId: 'sem-offset',
        name: 'OS',
        code: null,
        teacher: null,
        room: null,
        notes: null,
        targetPct: null,
        attendedOffset: -5, // clamps to 0 when raw is 1
        missedOffset: 0,
        createdAt: '',
        updatedAt: '',
        deletedAt: null,
      },
    ];

    const occs = [
      makeOccurrence('Attended', 'sub-1'),
      makeOccurrence('Missed', 'sub-1'),
      makeOccurrence('Attended', 'sub-2'),
    ];

    const sub1 = calculateAttendanceSummary(
      occs.filter((o) => o.subjectId === 'sub-1'),
      75,
      subjects[0]
    );
    expect(sub1.attended).toBe(9);
    expect(sub1.missed).toBe(2);
    expect(sub1.total).toBe(11);

    const sub2 = calculateAttendanceSummary(
      occs.filter((o) => o.subjectId === 'sub-2'),
      75,
      subjects[1]
    );
    expect(sub2.attended).toBe(0);
    expect(sub2.total).toBe(0);

    const overall = calculateSemesterOverall(subjects, occs, semester);
    expect(overall.attended).toBe(9);
    expect(overall.missed).toBe(2);
    expect(overall.total).toBe(11);
  });
});

import { describe, it, expect } from 'vitest';
import {
  enumerateDatesInRange,
  evaluateSemesterLifecycle,
  getIsoWeekday,
  getLocalDateInTimezone,
  getRemainingTrashDays,
  isTrashExpired,
  isValidTimezone,
  normalizeTimezoneId,
} from '../../domain/semester/lifecycle';
import {
  formatTimezoneLocalPreview,
  getAvailableTimezones,
  getTimezoneOptions,
  getUtcOffsetInfo,
} from '../../domain/semester/timezones';
import {
  generateOccurrencesForSlot,
  reconcileOccurrencesForDateRange,
} from '../../domain/recurrence/engine';
import { LocalOccurrence, LocalRecurringSlot, LocalSemester } from '../../domain/types';

function makeSemester(overrides: Partial<LocalSemester> = {}): LocalSemester {
  return {
    id: 'sem-1',
    namespace: 'local',
    name: 'Odd 2026',
    startDate: '2026-08-01',
    endDate: '2026-08-15',
    timezone: 'Asia/Kolkata',
    status: 'active',
    archivedAt: null,
    reopenedAt: null,
    defaultTargetPct: 75,
    overallTargetPct: null,
    sourceSemesterId: null,
    createdAt: '2026-08-01T00:00:00Z',
    updatedAt: '2026-08-01T00:00:00Z',
    deletedAt: null,
    ...overrides,
  };
}

describe('semester lifecycle and timezone rules', () => {
  it('computes semester-local dates and ISO weekdays accurately', () => {
    // 2026-08-01T20:00:00Z is 2026-08-02 01:30 IST in Asia/Kolkata
    const instant = new Date('2026-08-01T20:00:00Z');
    expect(getLocalDateInTimezone('UTC', instant)).toBe('2026-08-01');
    expect(getLocalDateInTimezone('Asia/Kolkata', instant)).toBe('2026-08-02');
    expect(getIsoWeekday('2026-08-03')).toBe(1); // Monday
    expect(getIsoWeekday('2026-08-02')).toBe(7); // Sunday
  });

  it('handles leap year date enumeration', () => {
    const feb2024 = enumerateDatesInRange('2024-02-28', '2024-03-01');
    expect(feb2024).toEqual(['2024-02-28', '2024-02-29', '2024-03-01']);
  });

  it('auto-archives after endDate passes and enforces 24-hour reopen window', () => {
    const sem = makeSemester({ endDate: '2026-08-15' });
    expect(
      evaluateSemesterLifecycle(sem, new Date('2026-08-15T12:00:00Z')).shouldAutoArchive
    ).toBe(false);
    expect(
      evaluateSemesterLifecycle(sem, new Date('2026-08-16T00:00:00Z'))
    ).toMatchObject({ shouldAutoArchive: true, reason: 'end_date_passed' });

    const reopened = makeSemester({
      endDate: '2026-08-15',
      reopenedAt: '2026-08-20T10:00:00Z',
    });
    expect(
      evaluateSemesterLifecycle(reopened, new Date('2026-08-21T09:59:59Z')).shouldAutoArchive
    ).toBe(false);
    expect(
      evaluateSemesterLifecycle(reopened, new Date('2026-08-21T10:00:00Z'))
    ).toMatchObject({ shouldAutoArchive: true, reason: 'reopen_expired' });
  });

  it('calculates 90-day Trash retention expiry cleanly', () => {
    const deletedAt = '2026-08-01T00:00:00Z';
    expect(isTrashExpired(deletedAt, new Date('2026-10-29T23:59:59Z'))).toBe(false);
    expect(getRemainingTrashDays(deletedAt, new Date('2026-10-29T00:00:00Z'))).toBe(1);
    expect(isTrashExpired(deletedAt, new Date('2026-10-30T00:00:00Z'))).toBe(true);
  });
});

describe('recurrence generation and date-range reconciliation', () => {
  it('generates occurrences across entire semester including past dates idempotently', () => {
    const semester = makeSemester({ startDate: '2026-08-01', endDate: '2026-08-17' });
    const slot: LocalRecurringSlot = {
      id: 'slot-1',
      namespace: 'local',
      semesterId: 'sem-1',
      subjectId: 'sub-1',
      weekday: 1, // Mondays in Aug 1..17, 2026: Aug 3, Aug 10, Aug 17
      orderIndex: 0,
      effectiveFrom: '2026-08-01',
      roomOverride: null,
      teacherOverride: null,
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
    };

    const generated = generateOccurrencesForSlot(slot, semester, []);
    expect(generated.map((g) => g.classDate)).toEqual([
      '2026-08-03',
      '2026-08-10',
      '2026-08-17',
    ]);
    expect(generated.every((g) => g.provenanceTag === 'Added' && g.status === 'Pending')).toBe(
      true
    );

    // Re-running generation is idempotent
    expect(generateOccurrencesForSlot(slot, semester, generated)).toEqual([]);
  });

  it('reconciles date ranges without erasing marked, history-bearing, or Extra occurrences', () => {
    const semester = makeSemester({ startDate: '2026-08-01', endDate: '2026-08-17' });
    const slot: LocalRecurringSlot = {
      id: 'slot-1',
      namespace: 'local',
      semesterId: 'sem-1',
      subjectId: 'sub-1',
      weekday: 1,
      orderIndex: 0,
      effectiveFrom: '2026-08-01',
      roomOverride: null,
      teacherOverride: null,
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
    };

    const occAug3Marked: LocalOccurrence = {
      id: 'occ-1',
      namespace: 'local',
      semesterId: 'sem-1',
      subjectId: 'sub-1',
      recurringSlotId: 'slot-1',
      classDate: '2026-08-03',
      status: 'Attended',
      origin: 'recurring',
      provenanceTag: 'Added',
      orderSnapshot: 0,
      isUserModified: true,
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
    };
    const occAug10Pending: LocalOccurrence = {
      ...occAug3Marked,
      id: 'occ-2',
      classDate: '2026-08-10',
      status: 'Pending',
      isUserModified: false,
    };
    const occAug17Untouched: LocalOccurrence = {
      ...occAug3Marked,
      id: 'occ-3',
      classDate: '2026-08-17',
      status: 'Pending',
      isUserModified: false,
    };
    const occAug18Extra: LocalOccurrence = {
      ...occAug3Marked,
      id: 'occ-extra',
      recurringSlotId: null,
      classDate: '2026-08-18',
      status: 'Pending',
      origin: 'extra',
      provenanceTag: 'Extra',
      isUserModified: false,
    };

    // Shrink range to Aug 8..Aug 12: Aug 3 is marked (preserved), Aug 18 is Extra (preserved), Aug 17 is untouched (removed)
    const plan = reconcileOccurrencesForDateRange(
      semester,
      '2026-08-08',
      '2026-08-12',
      [slot],
      [occAug3Marked, occAug10Pending, occAug17Untouched, occAug18Extra],
      new Set()
    );

    expect(plan.toRemoveIds).toEqual(['occ-3']);
    expect(plan.summary).toEqual({
      added: 0,
      removedUntouched: 1,
      preservedOutOfRange: 2,
    });
  });

  it('lists real IANA timezones with normalized UTC offsets and previews', () => {
    const zones = getAvailableTimezones(['Asia/Kolkata']);
    expect(zones).toContain('UTC');
    expect(zones).toContain('Asia/Kolkata');

    const kolkata = getUtcOffsetInfo(
      'Asia/Kolkata',
      new Date('2026-08-01T12:00:00Z')
    );
    expect(kolkata.offsetLabel).toBe('UTC+05:30');
    expect(kolkata.offsetMinutes).toBe(330);

    const utc = getUtcOffsetInfo('UTC', new Date('2026-08-01T12:00:00Z'));
    expect(utc.offsetLabel).toBe('UTC+00:00');
    expect(utc.offsetMinutes).toBe(0);

    const options = getTimezoneOptions(['Asia/Kolkata']);
    expect(options.length).toBeGreaterThanOrEqual(50);
    const india = options.find((o) => o.id === 'Asia/Kolkata');
    expect(india).toBeDefined();
    expect(india?.label).toBe('Chennai, Kolkata, Mumbai, New Delhi');
    expect(india?.offsetLabel).toBe('UTC+05:30');
    expect(india?.searchText).toContain('chennai');
    expect(india?.searchText).toContain('mumbai');
    expect(india?.searchText).toContain('new delhi');
    expect(india?.searchText).toContain('india');
    expect(india?.searchText).toContain('calcutta');

    expect(normalizeTimezoneId('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(options.every((o) => isValidTimezone(o.id))).toBe(true);
    expect(
      options.some(
        (o) => o.id === 'Asia/Colombo' && o.label === 'Sri Jayawardenepura'
      )
    ).toBe(true);
    expect(
      options.some((o) => o.id === 'Asia/Kathmandu' && o.label === 'Kathmandu')
    ).toBe(true);
    expect(
      options.some((o) => o.id === 'Asia/Dhaka' && o.label === 'Dhaka')
    ).toBe(true);
    expect(formatTimezoneLocalPreview('Asia/Kolkata')).not.toBe('');
  });
});

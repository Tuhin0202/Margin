import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  buildSemesterCsv,
  sanitizeAndQuoteCsvCell,
} from '../../services/csv/exporter';
import { checkAndMarkDailyReminder } from '../../services/reminders/catchUpReminder';
import { MarginDB } from '../../data/local/db';
import { createSemester } from '../../data/local/repositories/semesterRepo';
import { createSubject } from '../../data/local/repositories/subjectRepo';
import { addRecurringSlot } from '../../data/local/repositories/timetableRepo';
import { LocalOccurrence, LocalSemester, LocalSubject } from '../../domain/types';

describe('CSV export and formula-injection protection', () => {
  it('neutralizes leading formula characters and quotes RFC-4180 cells', () => {
    expect(sanitizeAndQuoteCsvCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeAndQuoteCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeAndQuoteCsvCell('-SUM(A1)')).toBe("'-SUM(A1)");
    expect(sanitizeAndQuoteCsvCell('@ADMIN')).toBe("'@ADMIN");
    expect(sanitizeAndQuoteCsvCell('Math, "Advanced"')).toBe('"Math, ""Advanced"""');
  });

  it('builds valid semester CSV with summary and occurrence rows offline', () => {
    const sem: LocalSemester = {
      id: 'sem-1',
      namespace: 'local',
      name: '=Odd Semester, 2026',
      startDate: '2026-08-01',
      endDate: '2026-08-10',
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
    const sub: LocalSubject = {
      id: 'sub-1',
      namespace: 'local',
      semesterId: 'sem-1',
      name: 'Algorithms',
      code: 'CS-201',
      teacher: null,
      room: null,
      notes: null,
      targetPct: null,
      createdAt: '',
      updatedAt: '',
      deletedAt: null,
    };
    const occ: LocalOccurrence = {
      id: 'occ-1',
      namespace: 'local',
      semesterId: 'sem-1',
      subjectId: 'sub-1',
      recurringSlotId: null,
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

    const csv = buildSemesterCsv(sem, [sub], [occ]);
    const rows = csv.trim().split('\r\n');
    expect(rows.length).toBe(4); // header + overall summary + 1 subject summary + 1 occurrence
    expect(rows[1]).toContain('"\'=Odd Semester, 2026"');
    expect(rows[2]).toContain('100.00');
    expect(rows[3]).toContain('Added');
    expect(rows[3]).toContain('Attended');
  });
});

describe('in-app catch-up reminder', () => {
  let testDb: MarginDB;

  beforeEach(() => {
    testDb = new MarginDB(`test-reminder-${Math.random()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('triggers at most once per local calendar day when unresolved Pending classes exist', async () => {
    const day1 = new Date('2026-08-12T09:00:00Z');
    const semRes = await createSemester(
      {
        name: 'Odd',
        startDate: '2026-08-01',
        endDate: '2026-08-20',
        timezone: 'UTC',
      },
      testDb,
      day1
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject({ semesterId: semRes.data.id, name: 'OS' }, testDb, day1);
    if (!subRes.ok) throw new Error('failed');
    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 3 },
      testDb,
      day1
    );

    const occs = await testDb.occurrences.toArray();
    // First check on Aug 12 -> shows (Aug 5 and Aug 12 are <= today and Pending)
    const first = await checkAndMarkDailyReminder(
      semRes.data,
      [subRes.data],
      occs,
      testDb,
      day1
    );
    expect(first).toEqual({ show: true, pendingCount: 2, localDate: '2026-08-12' });

    // Second check same local day -> suppressed
    const second = await checkAndMarkDailyReminder(
      semRes.data,
      [subRes.data],
      occs,
      testDb,
      new Date('2026-08-12T18:00:00Z')
    );
    expect(second.show).toBe(false);

    // Next local day -> allowed again
    const nextDay = await checkAndMarkDailyReminder(
      semRes.data,
      [subRes.data],
      occs,
      testDb,
      new Date('2026-08-13T08:00:00Z')
    );
    expect(nextDay.show).toBe(true);
  });
});

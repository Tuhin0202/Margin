import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MarginDB } from '../../data/local/db';
import {
  createSemester,
  duplicateSemester,
  reopenSemester,
  syncSemesterLifecycles,
  updateSemesterWithReconciliation,
} from '../../data/local/repositories/semesterRepo';
import {
  createSubject,
  setSubjectAttendanceCounts,
  softDeleteSubject,
} from '../../data/local/repositories/subjectRepo';
import {
  addRecurringSlot,
  reorderWeekdaySlots,
  safeDeleteRecurringSlot,
} from '../../data/local/repositories/timetableRepo';
import {
  addExtraOccurrenceToday,
  deleteExtraOccurrence,
  setOccurrenceStatus,
} from '../../data/local/repositories/occurrenceRepo';
import {
  permanentlyDeleteSubject,
  purgeExpiredTrash,
  restoreSemester,
  restoreSubject,
} from '../../data/local/repositories/trashRepo';
import {
  resetAllLocalData,
  setStudentName,
} from '../../data/local/repositories/settingsRepo';
import { calculateAttendanceSummary } from '../../domain/attendance/calculations';
import { normalizeStorageError } from '../../data/local/repositories/tx';

describe('Dexie local repositories and invariants', () => {
  let testDb: MarginDB;

  beforeEach(() => {
    testDb = new MarginDB(`test-margin-${Math.random()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('normalizes QuotaExceededError without claiming saved', () => {
    const err = new DOMException('Quota exceeded', 'QuotaExceededError');
    const normalized = normalizeStorageError(err);
    expect(normalized.code).toBe('QUOTA_EXCEEDED');
    expect(normalized.message).toContain('not saved');
  });

  it('handles Add Slot (all semester dates), Status Toggle, Reorder, and Safe Delete', async () => {
    const now = new Date('2026-08-12T10:00:00Z'); // Wednesday
    const semRes = await createSemester(
      {
        name: 'Odd 2026',
        startDate: '2026-08-01',
        endDate: '2026-08-25',
        timezone: 'UTC',
      },
      testDb,
      now
    );
    expect(semRes.ok).toBe(true);
    if (!semRes.ok) return;
    const semId = semRes.data.id;

    const sub1Res = await createSubject({ semesterId: semId, name: 'Algorithms' }, testDb, now);
    const sub2Res = await createSubject({ semesterId: semId, name: 'Databases' }, testDb, now);
    expect(sub1Res.ok && sub2Res.ok).toBe(true);
    if (!sub1Res.ok || !sub2Res.ok) return;

    // Add two Wednesday slots (Aug 5, 12, 19)
    const slot1 = await addRecurringSlot(
      { semesterId: semId, subjectId: sub1Res.data.id, weekday: 3 },
      testDb,
      now
    );
    const slot2 = await addRecurringSlot(
      { semesterId: semId, subjectId: sub2Res.data.id, weekday: 3 },
      testDb,
      now
    );
    expect(slot1.ok && slot1.data.generatedCount).toBe(3);
    expect(slot2.ok && slot2.data.generatedCount).toBe(3);
    if (!slot1.ok || !slot2.ok) return;

    // Mark Aug 5 (past) and Aug 12 (today) for slot1 as Attended, then toggle Aug 12 back to Pending
    const allOccs = await testDb.occurrences.toArray();
    const aug5Slot1 = allOccs.find(
      (o) => o.recurringSlotId === slot1.data.slot.id && o.classDate === '2026-08-05'
    )!;
    const aug12Slot1 = allOccs.find(
      (o) => o.recurringSlotId === slot1.data.slot.id && o.classDate === '2026-08-12'
    )!;

    await setOccurrenceStatus(aug5Slot1.id, 'Attended', null, testDb, now);
    const toggleOn = await setOccurrenceStatus(aug12Slot1.id, 'Attended', null, testDb, now);
    expect(toggleOn.ok && toggleOn.data.status).toBe('Attended');
    const toggleOff = await setOccurrenceStatus(aug12Slot1.id, 'Attended', null, testDb, now);
    expect(toggleOff.ok && toggleOff.data.status).toBe('Pending');

    const history = await testDb.attendanceHistory
      .where('occurrenceId')
      .equals(aug12Slot1.id)
      .toArray();
    expect(history).toHaveLength(2);

    // Reorder Wednesday slots: put slot2 first, slot1 second (on Aug 12)
    const reorderRes = await reorderWeekdaySlots(
      semId,
      3,
      [slot2.data.slot.id, slot1.data.slot.id],
      testDb,
      now
    );
    expect(reorderRes.ok).toBe(true);

    const afterReorder = await testDb.occurrences.toArray();
    const pastSlot1 = afterReorder.find((o) => o.id === aug5Slot1.id)!;
    const todaySlot1 = afterReorder.find((o) => o.id === aug12Slot1.id)!;
    expect(pastSlot1.orderSnapshot).toBe(0); // historical preserved
    expect(todaySlot1.orderSnapshot).toBe(1); // today/future updated

    // Safe delete slot1 on Aug 12: Aug 12 (toggled back to Pending) & Aug 19 (future) removed;
    // Aug 5 (Attended) preserved + tagged Deleted
    const safeDelRes = await safeDeleteRecurringSlot(slot1.data.slot.id, testDb, now);
    expect(safeDelRes.ok).toBe(true);
    if (!safeDelRes.ok) return;
    expect(safeDelRes.data).toEqual({ removedFuture: 2, retainedHistory: 1 });

    const sub1Occs = (await testDb.occurrences.where('subjectId').equals(sub1Res.data.id).toArray()).filter(
      (o) => o.deletedAt === null
    );
    expect(sub1Occs.map((o) => o.classDate).sort()).toEqual(['2026-08-05']);
    expect(sub1Occs.every((o) => o.provenanceTag === 'Deleted')).toBe(true);
    expect(calculateAttendanceSummary(sub1Occs, 75).attended).toBe(1);
  });

  it('supports startFrom=today on addRecurringSlot, cleans unmarked deletes, and keeps marked Today', async () => {
    const now = new Date('2026-08-12T10:00:00Z'); // Wednesday
    const semRes = await createSemester(
      {
        name: 'StartFrom Sem',
        startDate: '2026-08-01',
        endDate: '2026-08-20',
        timezone: 'UTC',
      },
      testDb,
      now
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject(
      { semesterId: semRes.data.id, name: 'Networks' },
      testDb,
      now
    );
    if (!subRes.ok) throw new Error('failed');

    // startFrom: 'today' creates Aug 12 & Aug 19 only (not Aug 5)
    const todaySlot = await addRecurringSlot(
      {
        semesterId: semRes.data.id,
        subjectId: subRes.data.id,
        weekday: 3,
        startFrom: 'today',
      },
      testDb,
      now
    );
    expect(todaySlot.ok).toBe(true);
    if (!todaySlot.ok) return;
    expect(todaySlot.data.generatedCount).toBe(2);

    // Deleting immediately while all Pending leaves 0 active occurrences
    const immediateDel = await safeDeleteRecurringSlot(todaySlot.data.slot.id, testDb, now);
    expect(immediateDel.ok && immediateDel.data).toEqual({
      removedFuture: 2,
      retainedHistory: 0,
    });

    // Add from semester_start, mark today (Aug 12) Missed, leave Aug 5 Pending, then Safe Delete
    const fullSlot = await addRecurringSlot(
      {
        semesterId: semRes.data.id,
        subjectId: subRes.data.id,
        weekday: 3,
        startFrom: 'semester_start',
      },
      testDb,
      now
    );
    expect(fullSlot.ok && fullSlot.data.generatedCount).toBe(3);
    if (!fullSlot.ok) return;

    const aug12Occ = (await testDb.occurrences.toArray()).find(
      (o) =>
        o.recurringSlotId === fullSlot.data.slot.id && o.classDate === '2026-08-12'
    )!;
    await setOccurrenceStatus(aug12Occ.id, 'Missed', null, testDb, now);

    const delWithMarkedToday = await safeDeleteRecurringSlot(
      fullSlot.data.slot.id,
      testDb,
      now
    );
    expect(delWithMarkedToday.ok && delWithMarkedToday.data).toEqual({
      removedFuture: 2, // Aug 5 (Pending) + Aug 19 (future)
      retainedHistory: 1, // Aug 12 (Missed) stays
    });

    const activeOccs = (
      await testDb.occurrences.where('subjectId').equals(subRes.data.id).toArray()
    ).filter((o) => o.deletedAt === null);
    expect(activeOccs.map((o) => o.classDate)).toEqual(['2026-08-12']);
    expect(activeOccs[0].status).toBe('Missed');
    expect(activeOccs[0].provenanceTag).toBe('Deleted');
  });

  it('enforces Extra today-only guard and duplicates semester without history', async () => {
    const now = new Date('2026-08-12T10:00:00Z');
    const semRes = await createSemester(
      {
        name: 'Odd 2026',
        startDate: '2026-08-01',
        endDate: '2026-08-20',
        timezone: 'UTC',
      },
      testDb,
      now
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject({ semesterId: semRes.data.id, name: 'Physics' }, testDb, now);
    if (!subRes.ok) throw new Error('failed');

    const badExtra = await addExtraOccurrenceToday(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, classDate: '2026-08-13' },
      testDb,
      now
    );
    expect(badExtra.ok).toBe(false);

    const goodExtra = await addExtraOccurrenceToday(
      {
        semesterId: semRes.data.id,
        subjectId: subRes.data.id,
        classDate: '2026-08-12',
        initialStatus: 'Attended',
      },
      testDb,
      now
    );
    expect(goodExtra.ok).toBe(true);
    if (!goodExtra.ok) return;
    expect(goodExtra.data.provenanceTag).toBe('Extra');

    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 3 },
      testDb,
      now
    );

    const dup = await duplicateSemester(
      semRes.data.id,
      {
        name: 'Odd 2027',
        startDate: '2027-08-01',
        endDate: '2027-08-20',
        timezone: 'UTC',
      },
      testDb,
      now
    );
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.data.copiedSubjects).toBe(1);
    expect(dup.data.copiedSlots).toBe(1);
    expect(dup.data.generatedOccurrences).toBeGreaterThan(0);

    const dupOccs = await testDb.occurrences
      .where('semesterId')
      .equals(dup.data.semester.id)
      .toArray();
    expect(dupOccs.every((o) => o.status === 'Pending')).toBe(true);
  });

  it('restores subject without restoring slots and enforces permanent deletion confirmation', async () => {
    const now = new Date('2026-08-12T10:00:00Z');
    const semRes = await createSemester(
      { name: 'Sem', startDate: '2026-08-01', endDate: '2026-08-20', timezone: 'UTC' },
      testDb,
      now
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject({ semesterId: semRes.data.id, name: 'OS' }, testDb, now);
    if (!subRes.ok) throw new Error('failed');
    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 3 },
      testDb,
      now
    );

    const del = await softDeleteSubject(subRes.data.id, testDb, now);
    expect(del.ok && del.data.deactivatedSlotsCount).toBe(1);

    const restored = await restoreSubject(subRes.data.id, testDb, now);
    expect(restored.ok).toBe(true);

    const activeSlots = (await testDb.recurringSlots.where('subjectId').equals(subRes.data.id).toArray()).filter(
      (s) => s.deletedAt === null
    );
    expect(activeSlots).toHaveLength(0);

    // Permanent delete without confirmation is rejected
    const unconfirmed = await permanentlyDeleteSubject(subRes.data.id, false, testDb);
    expect(unconfirmed.ok).toBe(false);

    // Expired trash purge after 91 days
    await softDeleteSubject(subRes.data.id, testDb, now);
    const future91Days = new Date(now.getTime() + 91 * 24 * 60 * 60 * 1000);
    const purge = await purgeExpiredTrash(testDb, future91Days);
    expect(purge.ok && purge.data.purgedSubjects).toBe(1);
  });

  it('reconciles date changes and auto-archives/reopens semesters', async () => {
    const start = new Date('2026-08-01T10:00:00Z');
    const semRes = await createSemester(
      { name: 'Sem', startDate: '2026-08-01', endDate: '2026-08-10', timezone: 'UTC' },
      testDb,
      start
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject({ semesterId: semRes.data.id, name: 'Chem' }, testDb, start);
    if (!subRes.ok) throw new Error('failed');
    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 1 },
      testDb,
      start
    );

    // Extend to Aug 20 -> adds Aug 17 Monday
    const upd = await updateSemesterWithReconciliation(
      semRes.data.id,
      { endDate: '2026-08-20' },
      testDb,
      start
    );
    expect(upd.ok && upd.data.reconciliation.added).toBe(1);

    // Past endDate -> auto-archives
    await syncSemesterLifecycles(testDb, new Date('2026-08-21T00:00:00Z'));
    let sem = (await testDb.semesters.get(semRes.data.id))!;
    expect(sem.status).toBe('archived');

    // Reopen -> stays active for 24h, then auto-archives again
    const reopenTime = new Date('2026-08-22T12:00:00Z');
    await reopenSemester(semRes.data.id, testDb, reopenTime);
    await syncSemesterLifecycles(testDb, new Date('2026-08-23T11:00:00Z'));
    sem = (await testDb.semesters.get(semRes.data.id))!;
    expect(sem.status).toBe('active');

    await syncSemesterLifecycles(testDb, new Date('2026-08-23T12:00:01Z'));
    sem = (await testDb.semesters.get(semRes.data.id))!;
    expect(sem.status).toBe('archived');

    // Restoring trashed semester past endDate applies archived lifecycle
    await testDb.semesters.put({
      ...sem,
      status: 'trash',
      deletedAt: '2026-08-24T00:00:00Z',
    });
    const restoredSem = await restoreSemester(
      semRes.data.id,
      testDb,
      new Date('2026-08-25T00:00:00Z')
    );
    expect(restoredSem.ok && restoredSem.data.status).toBe('archived');
  });

  it('allows deleting Extra occurrences while rejecting recurring occurrences', async () => {
    const now = new Date('2026-08-12T10:00:00Z');
    const semRes = await createSemester(
      {
        name: 'Extra Delete Sem',
        startDate: '2026-08-01',
        endDate: '2026-08-20',
        timezone: 'UTC',
      },
      testDb,
      now
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject(
      { semesterId: semRes.data.id, name: 'OS' },
      testDb,
      now
    );
    if (!subRes.ok) throw new Error('failed');

    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 3 },
      testDb,
      now
    );
    const extraRes = await addExtraOccurrenceToday(
      {
        semesterId: semRes.data.id,
        subjectId: subRes.data.id,
        classDate: '2026-08-12',
        initialStatus: 'Attended',
      },
      testDb,
      now
    );
    expect(extraRes.ok).toBe(true);
    if (!extraRes.ok) return;

    const recurringOcc = (await testDb.occurrences.toArray()).find(
      (o) => o.origin === 'recurring'
    )!;
    const rejectRecurring = await deleteExtraOccurrence(recurringOcc.id, testDb);
    expect(rejectRecurring.ok).toBe(false);
    if (!rejectRecurring.ok) {
      expect(rejectRecurring.code).toBe('VALIDATION_ERROR');
    }

    const delRes = await deleteExtraOccurrence(extraRes.data.id, testDb);
    expect(delRes.ok).toBe(true);
    expect(await testDb.occurrences.get(extraRes.data.id)).toBeUndefined();
    expect(
      await testDb.attendanceHistory
        .where('occurrenceId')
        .equals(extraRes.data.id)
        .count()
    ).toBe(0);
  });

  it('resetAllLocalData erases all IndexedDB tables cleanly in one transaction', async () => {
    const now = new Date('2026-08-12T10:00:00Z');
    const semRes = await createSemester(
      { name: 'Sem', startDate: '2026-08-01', endDate: '2026-08-20', timezone: 'UTC' },
      testDb,
      now
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject({ semesterId: semRes.data.id, name: 'OS' }, testDb, now);
    if (!subRes.ok) throw new Error('failed');
    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 3 },
      testDb,
      now
    );
    await setStudentName('Tuhin', testDb);

    const resetRes = await resetAllLocalData(testDb);
    expect(resetRes.ok).toBe(true);
    expect(await testDb.semesters.count()).toBe(0);
    expect(await testDb.subjects.count()).toBe(0);
    expect(await testDb.recurringSlots.count()).toBe(0);
    expect(await testDb.occurrences.count()).toBe(0);
    expect(await testDb.attendanceHistory.count()).toBe(0);
    expect(await testDb.settings.count()).toBe(0);
  });

  it('setSubjectAttendanceCounts stores offsets relative to recorded occurrences and resets on duplicateSemester', async () => {
    const now = new Date('2026-08-12T10:00:00Z');
    const semRes = await createSemester(
      { name: 'Fall 2026', startDate: '2026-08-01', endDate: '2026-08-20', timezone: 'UTC' },
      testDb,
      now
    );
    if (!semRes.ok) throw new Error('failed');
    const subRes = await createSubject({ semesterId: semRes.data.id, name: 'DBMS' }, testDb, now);
    if (!subRes.ok) throw new Error('failed');
    await addRecurringSlot(
      { semesterId: semRes.data.id, subjectId: subRes.data.id, weekday: 3 },
      testDb,
      now
    );

    const occs = await testDb.occurrences.where('subjectId').equals(subRes.data.id).toArray();
    await setOccurrenceStatus(occs[0].id, 'Attended', null, testDb, now);
    await setOccurrenceStatus(occs[1].id, 'Missed', null, testDb, now);

    const customRes = await setSubjectAttendanceCounts(
      subRes.data.id,
      { attended: 10, missed: 3 },
      testDb,
      now
    );
    expect(customRes.ok).toBe(true);
    if (customRes.ok) {
      expect(customRes.data.attendedOffset).toBe(9);
      expect(customRes.data.missedOffset).toBe(2);
    }

    const downRes = await setSubjectAttendanceCounts(
      subRes.data.id,
      { attended: 0, missed: 0 },
      testDb,
      now
    );
    expect(downRes.ok).toBe(true);
    if (downRes.ok) {
      expect(downRes.data.attendedOffset).toBe(-1);
      expect(downRes.data.missedOffset).toBe(-1);
    }

    const dupRes = await duplicateSemester(
      semRes.data.id,
      { name: 'Spring 2027', startDate: '2027-01-05', endDate: '2027-01-20', timezone: 'UTC' },
      testDb,
      now
    );
    expect(dupRes.ok).toBe(true);
    if (dupRes.ok) {
      const dupSubjects = await testDb.subjects
        .where('semesterId')
        .equals(dupRes.data.semester.id)
        .toArray();
      expect(dupSubjects[0].attendedOffset).toBe(0);
      expect(dupSubjects[0].missedOffset).toBe(0);
    }
  });
});

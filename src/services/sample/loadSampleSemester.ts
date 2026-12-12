import { db, MarginDB } from '../../data/local/db';
import { createSemester } from '../../data/local/repositories/semesterRepo';
import { createSubject } from '../../data/local/repositories/subjectRepo';
import { addRecurringSlot } from '../../data/local/repositories/timetableRepo';
import { setOccurrenceStatus } from '../../data/local/repositories/occurrenceRepo';
import {
  addDaysToDateStr,
  detectDeviceTimezone,
  getIsoWeekday,
  getLocalDateInTimezone,
} from '../../domain/semester/lifecycle';
import { IsoWeekday, LocalSemester, TxResult } from '../../domain/types';

/**
 * Optional demo loader triggered explicitly by the user from Settings or Onboarding.
 * Never auto-runs on first launch.
 */
export async function loadSampleSemester(
  database: MarginDB = db,
  now: Date = new Date()
): Promise<TxResult<LocalSemester>> {
  const tz = detectDeviceTimezone();
  const today = getLocalDateInTimezone(tz, now);
  const startDate = addDaysToDateStr(today, -28);
  const endDate = addDaysToDateStr(today, 90);

  const semRes = await createSemester(
    {
      name: 'Sample Semester',
      startDate,
      endDate,
      timezone: tz,
      defaultTargetPct: 75,
      overallTargetPct: null,
    },
    database,
    now
  );
  if (!semRes.ok) return semRes;

  const semId = semRes.data.id;
  const subSpecs = [
    { name: 'Data Structures & Algorithms', code: 'CS-201', teacher: 'Dr. Rivera', room: 'Lab A', targetPct: 75, lectureType: 'lab' as const },
    { name: 'Database Systems', code: 'CS-302', teacher: 'Prof. Codd', room: 'Room 204', targetPct: 75, lectureType: 'lec' as const },
    { name: 'Operating Systems', code: 'CS-301', teacher: 'Dr. Tanenbaum', room: 'Lab C', targetPct: 80, lectureType: 'lab' as const },
    { name: 'Discrete Mathematics', code: 'MA-202', teacher: 'Prof. Lovelace', room: 'Room 101', targetPct: 75, lectureType: 'lec' as const },
  ];

  const subjectIds: string[] = [];
  for (const spec of subSpecs) {
    const res = await createSubject({ semesterId: semId, ...spec }, database, now);
    if (!res.ok) {
      return { ok: false, code: res.code, message: res.message };
    }
    subjectIds.push(res.data.id);
  }

  // Ensure today's weekday has at least 2 classes so Dashboard/Timetable look populated right away
  const todayWd = getIsoWeekday(today);
  const nextWd = ((todayWd % 7) + 1) as IsoWeekday;
  const altWd = (((todayWd + 1) % 7) + 1) as IsoWeekday;

  await addRecurringSlot({ semesterId: semId, subjectId: subjectIds[0], weekday: todayWd }, database, now);
  await addRecurringSlot({ semesterId: semId, subjectId: subjectIds[1], weekday: todayWd }, database, now);
  await addRecurringSlot({ semesterId: semId, subjectId: subjectIds[2], weekday: nextWd }, database, now);
  await addRecurringSlot({ semesterId: semId, subjectId: subjectIds[3], weekday: altWd }, database, now);

  // Mark past occurrences (< today) with realistic statuses; leave today Pending
  const occs = await database.occurrences.where('semesterId').equals(semId).toArray();
  const pastOccs = occs.filter((o) => o.classDate < today).sort((a, b) => a.classDate.localeCompare(b.classDate));

  for (let i = 0; i < pastOccs.length; i++) {
    const occ = pastOccs[i];
    const status = i % 5 === 0 ? 'Missed' : i % 9 === 0 ? 'Off' : 'Attended';
    await setOccurrenceStatus(occ.id, status, null, database, now);
  }

  return semRes;
}

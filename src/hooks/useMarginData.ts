import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../data/local/db';
import {
  getActiveSemesterId,
  SETTING_KEYS,
} from '../data/local/repositories/settingsRepo';
import { detectDeviceTimezone } from '../domain/semester/lifecycle';
import {
  LOCAL_NAMESPACE,
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalRecurringSlot,
  LocalSemester,
  LocalSubject,
} from '../domain/types';

export function useMarginData() {
  const allSemesters = useLiveQuery(
    async () => {
      const list = await db.semesters.toArray();
      return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    [],
    [] as LocalSemester[]
  );

  const activeSemesterIdSetting = useLiveQuery(
    () => getActiveSemesterId(db),
    [],
    null
  );

  const defaultTimezoneSetting = useLiveQuery(async () => {
    const row = await db.settings.get(
      `${LOCAL_NAMESPACE}:${SETTING_KEYS.DEFAULT_TIMEZONE}`
    );
    return typeof row?.value === 'string' ? row.value : detectDeviceTimezone();
  }, [], detectDeviceTimezone());

  const studentNameEntry = useLiveQuery(async () => {
    const row = await db.settings.get(
      `${LOCAL_NAMESPACE}:${SETTING_KEYS.STUDENT_NAME}`
    );
    const saved =
      typeof row?.value === 'string' && row.value.trim() ? row.value.trim() : null;
    return {
      loaded: true,
      name: saved ?? 'Student',
      hasName: saved !== null,
    };
  }, []);

  const nonTrashedSemesters = allSemesters.filter((s) => s.deletedAt === null);
  const trashedSemesters = allSemesters.filter((s) => s.deletedAt !== null);

  const activeSemester =
    nonTrashedSemesters.find((s) => s.id === activeSemesterIdSetting) ??
    nonTrashedSemesters.find((s) => s.status === 'active') ??
    nonTrashedSemesters[0] ??
    null;

  const activeSemesterId = activeSemester?.id ?? null;

  const allSubjects = useLiveQuery(
    () =>
      activeSemesterId
        ? db.subjects.where('semesterId').equals(activeSemesterId).toArray()
        : Promise.resolve([] as LocalSubject[]),
    [activeSemesterId],
    [] as LocalSubject[]
  );

  const trashedSubjects = useLiveQuery(
    async () => {
      const subs = await db.subjects.toArray();
      return subs.filter((s) => s.deletedAt !== null);
    },
    [],
    [] as LocalSubject[]
  );

  const allSlots = useLiveQuery(
    () =>
      activeSemesterId
        ? db.recurringSlots.where('semesterId').equals(activeSemesterId).toArray()
        : Promise.resolve([] as LocalRecurringSlot[]),
    [activeSemesterId],
    [] as LocalRecurringSlot[]
  );

  const allOccurrences = useLiveQuery(
    () =>
      activeSemesterId
        ? db.occurrences.where('semesterId').equals(activeSemesterId).toArray()
        : Promise.resolve([] as LocalOccurrence[]),
    [activeSemesterId],
    [] as LocalOccurrence[]
  );

  const attendanceHistory = useLiveQuery(
    () =>
      activeSemesterId
        ? db.attendanceHistory
            .where('semesterId')
            .equals(activeSemesterId)
            .toArray()
        : Promise.resolve([] as LocalAttendanceHistory[]),
    [activeSemesterId],
    [] as LocalAttendanceHistory[]
  );

  return {
    semesters: nonTrashedSemesters,
    trashedSemesters,
    trashedSubjects,
    activeSemester,
    subjects: allSubjects.filter((s) => s.deletedAt === null),
    allSemesterSubjects: allSubjects,
    recurringSlots: allSlots.filter((s) => s.deletedAt === null),
    occurrences: allOccurrences.filter((o) => o.deletedAt === null),
    attendanceHistory,
    defaultTimezone: defaultTimezoneSetting,
    studentName: studentNameEntry?.name ?? 'Student',
    hasStudentName: studentNameEntry?.hasName,
  };
}

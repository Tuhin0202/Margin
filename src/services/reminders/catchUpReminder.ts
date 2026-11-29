import { db as defaultDb, MarginDB } from '../../data/local/db';
import {
  getSetting,
  setSetting,
  SETTING_KEYS,
} from '../../data/local/repositories/settingsRepo';
import { getLocalDateInTimezone } from '../../domain/semester/lifecycle';
import {
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
} from '../../domain/types';

export interface DailyReminderCheck {
  show: boolean;
  pendingCount: number;
  localDate: string;
}

/**
 * Show an in-app catch-up reminder at most once per local calendar day
 * when the app opens and unresolved Pending occurrences exist up to today.
 */
export async function checkAndMarkDailyReminder(
  semester: LocalSemester,
  subjects: readonly LocalSubject[],
  occurrences: readonly LocalOccurrence[],
  database: MarginDB = defaultDb,
  now: Date = new Date()
): Promise<DailyReminderCheck> {
  const localDate = getLocalDateInTimezone(semester.timezone, now);
  const activeSubjectIds = new Set(
    subjects.filter((s) => s.deletedAt === null).map((s) => s.id)
  );

  const pendingCount = occurrences.filter(
    (o) =>
      o.deletedAt === null &&
      o.semesterId === semester.id &&
      activeSubjectIds.has(o.subjectId) &&
      o.status === 'Pending' &&
      o.classDate <= localDate
  ).length;

  if (pendingCount === 0) {
    return { show: false, pendingCount: 0, localDate };
  }

  const lastReminderDate = await getSetting<string>(
    SETTING_KEYS.LAST_REMINDER_DATE,
    database
  );

  if (lastReminderDate === localDate) {
    return { show: false, pendingCount, localDate };
  }

  await setSetting(SETTING_KEYS.LAST_REMINDER_DATE, localDate, database);
  return { show: true, pendingCount, localDate };
}

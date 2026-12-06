import { MarginDB, db as defaultDb } from '../db';
import { LOCAL_NAMESPACE, LocalSetting, TxResult } from '../../../domain/types';
import { detectDeviceTimezone, isValidTimezone } from '../../../domain/semester/lifecycle';
import { runLocalTx } from './tx';

export const SETTING_KEYS = {
  DEFAULT_TIMEZONE: 'default_timezone',
  ACTIVE_SEMESTER_ID: 'active_semester_id',
  LAST_REMINDER_DATE: 'last_reminder_local_date',
  STUDENT_NAME: 'student_name',
} as const;

function makeKey(settingKey: string, namespace: string = LOCAL_NAMESPACE): string {
  return `${namespace}:${settingKey}`;
}

export async function getSetting<T>(
  settingKey: string,
  database: MarginDB = defaultDb
): Promise<T | null> {
  const row = await database.settings.get(makeKey(settingKey));
  return row ? (row.value as T) : null;
}

export async function setSetting<T>(
  settingKey: string,
  value: T,
  database: MarginDB = defaultDb
): Promise<TxResult<LocalSetting>> {
  return runLocalTx(database, 'rw', [database.settings], async () => {
    const entry: LocalSetting = {
      key: makeKey(settingKey),
      namespace: LOCAL_NAMESPACE,
      settingKey,
      value,
      updatedAt: new Date().toISOString(),
    };
    await database.settings.put(entry);
    return entry;
  });
}

/**
 * On first launch, detect device timezone and store as initial app default.
 */
export async function ensureDefaultTimezone(
  database: MarginDB = defaultDb
): Promise<string> {
  const existing = await getSetting<string>(SETTING_KEYS.DEFAULT_TIMEZONE, database);
  if (existing && isValidTimezone(existing)) return existing;
  const detected = detectDeviceTimezone();
  await setSetting(SETTING_KEYS.DEFAULT_TIMEZONE, detected, database);
  return detected;
}

export async function updateDefaultTimezone(
  timezone: string,
  database: MarginDB = defaultDb
): Promise<TxResult<LocalSetting>> {
  if (!isValidTimezone(timezone)) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Please provide a valid IANA timezone identifier.',
    };
  }
  return setSetting(SETTING_KEYS.DEFAULT_TIMEZONE, timezone, database);
}

export async function getActiveSemesterId(
  database: MarginDB = defaultDb
): Promise<string | null> {
  return getSetting<string>(SETTING_KEYS.ACTIVE_SEMESTER_ID, database);
}

export async function setActiveSemesterId(
  semesterId: string | null,
  database: MarginDB = defaultDb
): Promise<TxResult<LocalSetting>> {
  return setSetting(SETTING_KEYS.ACTIVE_SEMESTER_ID, semesterId, database);
}

export async function setStudentName(
  name: string,
  database: MarginDB = defaultDb
): Promise<TxResult<LocalSetting>> {
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Please enter a student name.',
    };
  }
  return setSetting(SETTING_KEYS.STUDENT_NAME, trimmed, database);
}

/**
 * Permanently erases all local semesters, subjects, timetable slots, occurrences,
 * attendance history, and settings from IndexedDB in a single atomic transaction.
 */
export async function resetAllLocalData(
  database: MarginDB = defaultDb
): Promise<TxResult<void>> {
  return runLocalTx(
    database,
    'rw',
    [
      database.semesters,
      database.subjects,
      database.recurringSlots,
      database.occurrences,
      database.attendanceHistory,
      database.settings,
    ],
    async () => {
      await database.semesters.clear();
      await database.subjects.clear();
      await database.recurringSlots.clear();
      await database.occurrences.clear();
      await database.attendanceHistory.clear();
      await database.settings.clear();
    }
  );
}

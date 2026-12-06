import { IsoWeekday, LocalSemester, SemesterStatus } from '../types';

export const REOPEN_AUTO_ARCHIVE_MS = 24 * 60 * 60 * 1000;
export const TRASH_RETENTION_DAYS = 90;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const IANA_TIMEZONE_ALIASES: Readonly<Record<string, string>> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Dacca': 'Asia/Dhaka',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Asia/Ashkhabad': 'Asia/Ashgabat',
  'Asia/Chungking': 'Asia/Shanghai',
  'Asia/Chongqing': 'Asia/Shanghai',
  'Asia/Harbin': 'Asia/Shanghai',
  'Asia/Kashgar': 'Asia/Urumqi',
  'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
  'Asia/Macao': 'Asia/Macau',
  'Asia/Thimbu': 'Asia/Thimphu',
  'Asia/Ujung_Pandang': 'Asia/Makassar',
  'Asia/Tel_Aviv': 'Asia/Jerusalem',
  'Europe/Kiev': 'Europe/Kyiv',
  'Europe/Uzhgorod': 'Europe/Kyiv',
  'Europe/Zaporozhye': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Godthab': 'America/Nuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Enderbury': 'Pacific/Kanton',
  'Pacific/Samoa': 'Pacific/Pago_Pago',
  'Etc/UTC': 'UTC',
  'Etc/UCT': 'UTC',
  'Etc/GMT': 'UTC',
  GMT: 'UTC',
};

export function normalizeTimezoneId(tz: string): string {
  const trimmed = tz.trim();
  if (!trimmed) return 'UTC';
  return IANA_TIMEZONE_ALIASES[trimmed] ?? trimmed;
}

export function isValidTimezone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function detectDeviceTimezone(): string {
  try {
    const raw = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (raw) {
      const normalized = normalizeTimezoneId(raw);
      if (isValidTimezone(normalized)) return normalized;
      if (isValidTimezone(raw)) return raw;
    }
  } catch {
    // Fallback below
  }
  return 'UTC';
}

/**
 * Format an instant into a YYYY-MM-DD calendar date in the given IANA timezone.
 */
export function getLocalDateInTimezone(
  timezone: string,
  now: Date = new Date()
): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function parseDateStrUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatDateStrUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * ISO weekday: Monday=1 .. Sunday=7, using UTC calendar math (DST-safe).
 */
export function getIsoWeekday(dateStr: string): IsoWeekday {
  const day = parseDateStrUTC(dateStr).getUTCDay(); // Sun=0 .. Sat=6
  return (day === 0 ? 7 : day) as IsoWeekday;
}

export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const dt = parseDateStrUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatDateStrUTC(dt);
}

export function enumerateDatesInRange(
  startDate: string,
  endDate: string
): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const dates: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = addDaysToDateStr(cursor, 1);
  }
  return dates;
}

export interface SemesterPreset {
  id: 'odd' | 'even';
  label: string;
  defaultName: string;
  startDate: string;
  endDate: string;
}

/**
 * Odd semester preset: 1 August - 31 January.
 * Even semester preset: 1 February - 31 July.
 */
export function getSemesterPresets(
  timezone: string,
  now: Date = new Date()
): SemesterPreset[] {
  const today = getLocalDateInTimezone(timezone, now);
  const [yearStr, monthStr] = today.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);

  // If currently Jan, the active Odd term started in year - 1
  const oddStartYear = month === 1 ? year - 1 : year;
  const evenYear = month >= 8 ? year + 1 : year;

  return [
    {
      id: 'odd',
      label: 'Odd Semester (Aug 1 – Jan 31)',
      defaultName: `Odd Semester ${oddStartYear}-${String(oddStartYear + 1).slice(-2)}`,
      startDate: `${oddStartYear}-08-01`,
      endDate: `${oddStartYear + 1}-01-31`,
    },
    {
      id: 'even',
      label: 'Even Semester (Feb 1 – Jul 31)',
      defaultName: `Even Semester ${evenYear}`,
      startDate: `${evenYear}-02-01`,
      endDate: `${evenYear}-07-31`,
    },
  ];
}

export function getReopenAutoArchiveAt(reopenedAtIso: string): string {
  const reopenedMs = Date.parse(reopenedAtIso);
  return new Date(reopenedMs + REOPEN_AUTO_ARCHIVE_MS).toISOString();
}

export interface SemesterLifecycleEvaluation {
  effectiveStatus: SemesterStatus;
  shouldAutoArchive: boolean;
  autoArchiveAt: string | null;
  reason: 'end_date_passed' | 'reopen_expired' | null;
}

export function evaluateSemesterLifecycle(
  semester: Pick<
    LocalSemester,
    'status' | 'endDate' | 'timezone' | 'reopenedAt' | 'deletedAt'
  >,
  now: Date = new Date()
): SemesterLifecycleEvaluation {
  if (semester.status === 'trash' || semester.deletedAt !== null) {
    return {
      effectiveStatus: 'trash',
      shouldAutoArchive: false,
      autoArchiveAt: null,
      reason: null,
    };
  }

  if (semester.status === 'archived') {
    return {
      effectiveStatus: 'archived',
      shouldAutoArchive: false,
      autoArchiveAt: null,
      reason: null,
    };
  }

  if (semester.reopenedAt) {
    const autoArchiveAt = getReopenAutoArchiveAt(semester.reopenedAt);
    if (now.getTime() >= Date.parse(autoArchiveAt)) {
      return {
        effectiveStatus: 'archived',
        shouldAutoArchive: true,
        autoArchiveAt,
        reason: 'reopen_expired',
      };
    }
    return {
      effectiveStatus: 'active',
      shouldAutoArchive: false,
      autoArchiveAt,
      reason: null,
    };
  }

  const todayInSemesterTz = getLocalDateInTimezone(semester.timezone, now);
  if (todayInSemesterTz > semester.endDate) {
    return {
      effectiveStatus: 'archived',
      shouldAutoArchive: true,
      autoArchiveAt: null,
      reason: 'end_date_passed',
    };
  }

  return {
    effectiveStatus: 'active',
    shouldAutoArchive: false,
    autoArchiveAt: null,
    reason: null,
  };
}

export function getTrashDeadlineIso(deletedAtIso: string): string {
  return new Date(Date.parse(deletedAtIso) + TRASH_RETENTION_MS).toISOString();
}

export function isTrashExpired(
  deletedAtIso: string,
  now: Date = new Date()
): boolean {
  return now.getTime() >= Date.parse(deletedAtIso) + TRASH_RETENTION_MS;
}

export function getRemainingTrashDays(
  deletedAtIso: string,
  now: Date = new Date()
): number {
  const remainingMs = Date.parse(deletedAtIso) + TRASH_RETENTION_MS - now.getTime();
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
}

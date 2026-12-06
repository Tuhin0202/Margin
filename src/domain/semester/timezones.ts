import { detectDeviceTimezone, isValidTimezone } from './lifecycle';

export interface TimezoneOption {
  id: string;
  city: string;
  region: string;
  offsetLabel: string;
  offsetMinutes: number;
  searchText: string;
}

const FALLBACK_TIMEZONES: readonly string[] = [
  'UTC',
  'Pacific/Honolulu',
  'America/Anchorage',
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Zurich',
  'Europe/Athens',
  'Europe/Moscow',
  'Africa/Cairo',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Kathmandu',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Perth',
  'Australia/Sydney',
  'Pacific/Auckland',
];

function getSupportedIntlTimezones(): string[] {
  const intlWithSupported = Intl as unknown as {
    supportedValuesOf?: (key: string) => string[];
  };
  if (typeof intlWithSupported.supportedValuesOf === 'function') {
    try {
      const supported = intlWithSupported.supportedValuesOf('timeZone');
      if (Array.isArray(supported) && supported.length > 0) {
        return supported;
      }
    } catch {
      // Fallback below
    }
  }
  return [...FALLBACK_TIMEZONES];
}

export function getAvailableTimezones(
  extraZones: readonly string[] = []
): string[] {
  const set = new Set<string>(getSupportedIntlTimezones());
  set.add('UTC');
  const detected = detectDeviceTimezone();
  if (isValidTimezone(detected)) {
    set.add(detected);
  }
  for (const tz of extraZones) {
    if (tz && isValidTimezone(tz)) {
      set.add(tz);
    }
  }
  return [...set];
}

export function getUtcOffsetInfo(
  timezone: string,
  now: Date = new Date()
): { offsetLabel: string; offsetMinutes: number } {
  if (!isValidTimezone(timezone)) {
    return { offsetLabel: 'UTC+00:00', offsetMinutes: 0 };
  }
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      timeZoneName: 'shortOffset',
    }).formatToParts(now);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    if (raw === 'GMT' || raw === 'UTC') {
      return { offsetLabel: 'UTC+00:00', offsetMinutes: 0 };
    }
    const match = raw.match(/^(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?$/);
    if (match) {
      const sign = match[1] === '-' ? -1 : 1;
      const hours = Number(match[2]);
      const mins = Number(match[3] ?? '0');
      const offsetMinutes = sign * (hours * 60 + mins);
      const offsetLabel = `UTC${match[1]}${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
      return { offsetLabel, offsetMinutes };
    }
  } catch {
    // Fallback below
  }
  return { offsetLabel: 'UTC+00:00', offsetMinutes: 0 };
}

export function buildTimezoneOption(
  timezone: string,
  now: Date = new Date()
): TimezoneOption {
  const slashIdx = timezone.indexOf('/');
  const region = slashIdx > 0 ? timezone.slice(0, slashIdx) : 'Global';
  const cityRaw = slashIdx > 0 ? timezone.slice(slashIdx + 1) : timezone;
  const city = cityRaw.replace(/\//g, ' · ').replace(/_/g, ' ');
  const { offsetLabel, offsetMinutes } = getUtcOffsetInfo(timezone, now);
  const searchText = `${timezone} ${city} ${region} ${offsetLabel}`.toLowerCase();
  return {
    id: timezone,
    city,
    region,
    offsetLabel,
    offsetMinutes,
    searchText,
  };
}

let cachedBaseOptions: TimezoneOption[] | null = null;

function getBaseTimezoneOptions(now: Date): TimezoneOption[] {
  if (cachedBaseOptions) {
    return cachedBaseOptions;
  }
  cachedBaseOptions = getAvailableTimezones()
    .map((tz) => buildTimezoneOption(tz, now))
    .sort((a, b) => a.offsetMinutes - b.offsetMinutes || a.id.localeCompare(b.id));
  return cachedBaseOptions;
}

export function getTimezoneOptions(
  extraZones: readonly string[] = [],
  now: Date = new Date()
): TimezoneOption[] {
  const base = getBaseTimezoneOptions(now);
  const existingIds = new Set(base.map((opt) => opt.id));
  const additions: TimezoneOption[] = [];
  for (const tz of extraZones) {
    if (tz && isValidTimezone(tz) && !existingIds.has(tz)) {
      existingIds.add(tz);
      additions.push(buildTimezoneOption(tz, now));
    }
  }
  if (additions.length === 0) {
    return base;
  }
  return [...base, ...additions].sort(
    (a, b) => a.offsetMinutes - b.offsetMinutes || a.id.localeCompare(b.id)
  );
}

export function formatTimezoneLocalPreview(
  timezone: string,
  now: Date = new Date()
): string {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: safeTz,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(now);
  } catch {
    return '';
  }
}

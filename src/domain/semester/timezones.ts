import {
  detectDeviceTimezone,
  isValidTimezone,
  normalizeTimezoneId,
} from './lifecycle';

export interface TimezoneOption {
  id: string;
  label: string;
  city: string;
  region: string;
  offsetLabel: string;
  offsetMinutes: number;
  searchText: string;
}

  interface StandardTimezoneEntry {
    id: string;
    label: string;
    keywords?: string;
  }

/**
 * Curated Windows 11-style standard timezone groupings mapped cleanly to
 * canonical IANA timezone identifiers (UTC-12:00 through UTC+14:00).
 */
export const STANDARD_TIMEZONE_ENTRIES: readonly StandardTimezoneEntry[] = [
  { id: 'Etc/GMT+12', label: 'International Date Line West', keywords: 'Dateline' },
  { id: 'Etc/GMT+11', label: 'Coordinated Universal Time-11', keywords: 'UTC-11 Pago Pago' },
  { id: 'America/Adak', label: 'Aleutian Islands', keywords: 'Alaska Hawaii' },
  { id: 'Pacific/Honolulu', label: 'Hawaii', keywords: 'US United States Honolulu' },
  { id: 'Pacific/Marquesas', label: 'Marquesas Islands', keywords: 'French Polynesia' },
  { id: 'America/Anchorage', label: 'Alaska', keywords: 'US United States Anchorage' },
  { id: 'Etc/GMT+9', label: 'Coordinated Universal Time-09', keywords: 'UTC-09' },
  { id: 'America/Tijuana', label: 'Baja California', keywords: 'Mexico Tijuana' },
  { id: 'America/Los_Angeles', label: 'Pacific Time (US & Canada)', keywords: 'US Canada San Francisco Seattle Los Angeles PST PDT' },
  { id: 'Etc/GMT+8', label: 'Coordinated Universal Time-08', keywords: 'UTC-08' },
  { id: 'America/Phoenix', label: 'Arizona', keywords: 'US Phoenix Mountain Standard' },
  { id: 'America/Mazatlan', label: 'Chihuahua, La Paz, Mazatlan', keywords: 'Mexico' },
  { id: 'America/Denver', label: 'Mountain Time (US & Canada)', keywords: 'US Canada Denver Salt Lake City MST MDT' },
  { id: 'America/Whitehorse', label: 'Yukon', keywords: 'Canada Whitehorse' },
  { id: 'America/Guatemala', label: 'Central America', keywords: 'Guatemala Costa Rica' },
  { id: 'America/Chicago', label: 'Central Time (US & Canada)', keywords: 'US Canada Chicago Dallas Houston Austin CST CDT' },
  { id: 'Pacific/Easter', label: 'Easter Island', keywords: 'Chile' },
  { id: 'America/Mexico_City', label: 'Guadalajara, Mexico City, Monterrey', keywords: 'Mexico' },
  { id: 'America/Regina', label: 'Saskatchewan', keywords: 'Canada' },
  { id: 'America/Bogota', label: 'Bogota, Lima, Quito, Rio Branco', keywords: 'Colombia Peru Ecuador' },
  { id: 'America/Cancun', label: 'Chetumal', keywords: 'Mexico Cancun' },
  { id: 'America/New_York', label: 'Eastern Time (US & Canada)', keywords: 'US Canada New York Boston Miami Toronto Washington EST EDT' },
  { id: 'America/Port-au-Prince', label: 'Haiti', keywords: 'Port au Prince' },
  { id: 'America/Havana', label: 'Havana', keywords: 'Cuba' },
  { id: 'America/Indiana/Indianapolis', label: 'Indiana (East)', keywords: 'US Indianapolis' },
  { id: 'America/Grand_Turk', label: 'Turks and Caicos', keywords: 'Caribbean' },
  { id: 'America/Asuncion', label: 'Asuncion', keywords: 'Paraguay' },
  { id: 'America/Halifax', label: 'Atlantic Time (Canada)', keywords: 'Halifax Canada' },
  { id: 'America/Caracas', label: 'Caracas', keywords: 'Venezuela' },
  { id: 'America/Cuiaba', label: 'Cuiaba', keywords: 'Brazil' },
  { id: 'America/La_Paz', label: 'Georgetown, La Paz, Manaus, San Juan', keywords: 'Bolivia Guyana Puerto Rico Brazil' },
  { id: 'America/Santiago', label: 'Santiago', keywords: 'Chile' },
  { id: 'America/St_Johns', label: 'Newfoundland', keywords: 'Canada St Johns' },
  { id: 'America/Araguaina', label: 'Araguaina', keywords: 'Brazil' },
  { id: 'America/Sao_Paulo', label: 'Brasilia', keywords: 'Brazil Sao Paulo Rio de Janeiro' },
  { id: 'America/Cayenne', label: 'Cayenne, Fortaleza', keywords: 'French Guiana Brazil' },
  { id: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires', keywords: 'Argentina' },
  { id: 'America/Nuuk', label: 'Greenland', keywords: 'Nuuk Godthab' },
  { id: 'America/Montevideo', label: 'Montevideo', keywords: 'Uruguay' },
  { id: 'America/Punta_Arenas', label: 'Punta Arenas', keywords: 'Chile' },
  { id: 'America/Miquelon', label: 'Saint Pierre and Miquelon', keywords: 'France' },
  { id: 'America/Bahia', label: 'Salvador', keywords: 'Brazil Bahia' },
  { id: 'Etc/GMT+2', label: 'Coordinated Universal Time-02', keywords: 'UTC-02' },
  { id: 'Atlantic/Azores', label: 'Azores', keywords: 'Portugal' },
  { id: 'Atlantic/Cape_Verde', label: 'Cabo Verde Is.', keywords: 'Cape Verde' },
  { id: 'UTC', label: 'Coordinated Universal Time', keywords: 'GMT Greenwich' },
  { id: 'Europe/London', label: 'Dublin, Edinburgh, Lisbon, London', keywords: 'UK United Kingdom Ireland Portugal GMT BST' },
  { id: 'Atlantic/Reykjavik', label: 'Monrovia, Reykjavik', keywords: 'Iceland Liberia' },
  { id: 'Africa/Sao_Tome', label: 'Sao Tome', keywords: 'Africa' },
  { id: 'Africa/Casablanca', label: 'Casablanca', keywords: 'Morocco' },
  { id: 'Europe/Berlin', label: 'Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna', keywords: 'Germany Netherlands Switzerland Italy Sweden Austria Zurich Milan CET CEST' },
  { id: 'Europe/Budapest', label: 'Belgrade, Bratislava, Budapest, Ljubljana, Prague', keywords: 'Hungary Serbia Slovakia Slovenia Czechia CET' },
  { id: 'Europe/Paris', label: 'Brussels, Copenhagen, Madrid, Paris', keywords: 'France Belgium Denmark Spain Barcelona CET' },
  { id: 'Europe/Warsaw', label: 'Sarajevo, Skopje, Warsaw, Zagreb', keywords: 'Poland Croatia Bosnia North Macedonia CET' },
  { id: 'Africa/Lagos', label: 'West Central Africa', keywords: 'Nigeria Lagos WAT' },
  { id: 'Asia/Amman', label: 'Amman', keywords: 'Jordan' },
  { id: 'Europe/Athens', label: 'Athens, Bucharest', keywords: 'Greece Romania EET' },
  { id: 'Asia/Beirut', label: 'Beirut', keywords: 'Lebanon' },
  { id: 'Africa/Cairo', label: 'Cairo', keywords: 'Egypt' },
  { id: 'Europe/Chisinau', label: 'Chisinau', keywords: 'Moldova' },
  { id: 'Asia/Damascus', label: 'Damascus', keywords: 'Syria' },
  { id: 'Asia/Gaza', label: 'Gaza, Hebron', keywords: 'Palestine' },
  { id: 'Africa/Johannesburg', label: 'Harare, Pretoria', keywords: 'South Africa Zimbabwe Cape Town SAST' },
  { id: 'Europe/Helsinki', label: 'Helsinki, Kyiv, Riga, Sofia, Tallinn, Vilnius', keywords: 'Finland Ukraine Kiev Latvia Bulgaria Estonia Lithuania EET' },
  { id: 'Asia/Jerusalem', label: 'Jerusalem', keywords: 'Israel Tel Aviv' },
  { id: 'Africa/Juba', label: 'Juba', keywords: 'South Sudan' },
  { id: 'Europe/Kaliningrad', label: 'Kaliningrad', keywords: 'Russia' },
  { id: 'Africa/Khartoum', label: 'Khartoum', keywords: 'Sudan' },
  { id: 'Africa/Tripoli', label: 'Tripoli', keywords: 'Libya' },
  { id: 'Africa/Windhoek', label: 'Windhoek', keywords: 'Namibia' },
  { id: 'Asia/Baghdad', label: 'Baghdad', keywords: 'Iraq' },
  { id: 'Europe/Istanbul', label: 'Istanbul', keywords: 'Turkey Turkiye Ankara' },
  { id: 'Asia/Riyadh', label: 'Kuwait, Riyadh', keywords: 'Saudi Arabia Qatar Doha Bahrain' },
  { id: 'Europe/Minsk', label: 'Minsk', keywords: 'Belarus' },
  { id: 'Europe/Moscow', label: 'Moscow, St. Petersburg', keywords: 'Russia MSK' },
  { id: 'Africa/Nairobi', label: 'Nairobi', keywords: 'Kenya Ethiopia Tanzania EAT' },
  { id: 'Europe/Volgograd', label: 'Volgograd', keywords: 'Russia' },
  { id: 'Asia/Tehran', label: 'Tehran', keywords: 'Iran' },
  { id: 'Asia/Dubai', label: 'Abu Dhabi, Muscat', keywords: 'UAE United Arab Emirates Oman Dubai GST' },
  { id: 'Europe/Astrakhan', label: 'Astrakhan, Ulyanovsk', keywords: 'Russia' },
  { id: 'Asia/Baku', label: 'Baku', keywords: 'Azerbaijan' },
  { id: 'Europe/Samara', label: 'Izhevsk, Samara', keywords: 'Russia' },
  { id: 'Indian/Mauritius', label: 'Port Louis', keywords: 'Mauritius' },
  { id: 'Europe/Saratov', label: 'Saratov', keywords: 'Russia' },
  { id: 'Asia/Tbilisi', label: 'Tbilisi', keywords: 'Georgia' },
  { id: 'Asia/Yerevan', label: 'Yerevan', keywords: 'Armenia' },
  { id: 'Asia/Kabul', label: 'Kabul', keywords: 'Afghanistan' },
  { id: 'Asia/Tashkent', label: 'Ashgabat, Tashkent', keywords: 'Uzbekistan Turkmenistan' },
  { id: 'Asia/Yekaterinburg', label: 'Ekaterinburg', keywords: 'Russia' },
  { id: 'Asia/Karachi', label: 'Islamabad, Karachi', keywords: 'Pakistan PKT Lahore' },
  { id: 'Asia/Qyzylorda', label: 'Qyzylorda', keywords: 'Kazakhstan' },
  {
    id: 'Asia/Kolkata',
    label: 'Chennai, Kolkata, Mumbai, New Delhi',
    keywords: 'India IST Calcutta Delhi Bombay Madras Bengaluru Bangalore Hyderabad Pune Ahmedabad',
  },
  { id: 'Asia/Colombo', label: 'Sri Jayawardenepura', keywords: 'Sri Lanka Colombo Kotte' },
  { id: 'Asia/Kathmandu', label: 'Kathmandu', keywords: 'Nepal Katmandu' },
  { id: 'Asia/Almaty', label: 'Astana', keywords: 'Kazakhstan Almaty' },
  { id: 'Asia/Bishkek', label: 'Bishkek', keywords: 'Kyrgyzstan' },
  { id: 'Asia/Dhaka', label: 'Dhaka', keywords: 'Bangladesh Dacca BST' },
  { id: 'Asia/Omsk', label: 'Omsk', keywords: 'Russia' },
  { id: 'Asia/Yangon', label: 'Yangon (Rangoon)', keywords: 'Myanmar Burma' },
  { id: 'Asia/Bangkok', label: 'Bangkok, Hanoi, Jakarta', keywords: 'Thailand Vietnam Indonesia Ho Chi Minh ICT WIB' },
  { id: 'Asia/Barnaul', label: 'Barnaul, Gorno-Altaysk', keywords: 'Russia' },
  { id: 'Asia/Hovd', label: 'Hovd', keywords: 'Mongolia' },
  { id: 'Asia/Krasnoyarsk', label: 'Krasnoyarsk', keywords: 'Russia' },
  { id: 'Asia/Novosibirsk', label: 'Novosibirsk', keywords: 'Russia' },
  { id: 'Asia/Tomsk', label: 'Tomsk', keywords: 'Russia' },
  { id: 'Asia/Shanghai', label: 'Beijing, Chongqing, Hong Kong, Urumqi', keywords: 'China Hong Kong HK CST' },
  { id: 'Asia/Irkutsk', label: 'Irkutsk', keywords: 'Russia' },
  { id: 'Asia/Singapore', label: 'Kuala Lumpur, Singapore', keywords: 'Malaysia Singapore SGT MYT' },
  { id: 'Australia/Perth', label: 'Perth', keywords: 'Australia AWST' },
  { id: 'Asia/Taipei', label: 'Taipei', keywords: 'Taiwan' },
  { id: 'Asia/Ulaanbaatar', label: 'Ulaanbaatar', keywords: 'Mongolia Ulan Bator' },
  { id: 'Australia/Eucla', label: 'Eucla', keywords: 'Australia' },
  { id: 'Asia/Chita', label: 'Chita', keywords: 'Russia' },
  { id: 'Asia/Tokyo', label: 'Osaka, Sapporo, Tokyo', keywords: 'Japan JST Kyoto' },
  { id: 'Asia/Pyongyang', label: 'Pyongyang', keywords: 'North Korea' },
  { id: 'Asia/Seoul', label: 'Seoul', keywords: 'South Korea KST Busan' },
  { id: 'Asia/Yakutsk', label: 'Yakutsk', keywords: 'Russia' },
  { id: 'Australia/Adelaide', label: 'Adelaide', keywords: 'Australia ACST' },
  { id: 'Australia/Darwin', label: 'Darwin', keywords: 'Australia ACST' },
  { id: 'Australia/Brisbane', label: 'Brisbane', keywords: 'Australia AEST' },
  { id: 'Australia/Sydney', label: 'Canberra, Melbourne, Sydney', keywords: 'Australia AEST AEDT' },
  { id: 'Pacific/Port_Moresby', label: 'Guam, Port Moresby', keywords: 'Papua New Guinea Guam' },
  { id: 'Australia/Hobart', label: 'Hobart', keywords: 'Australia Tasmania' },
  { id: 'Asia/Vladivostok', label: 'Vladivostok', keywords: 'Russia' },
  { id: 'Australia/Lord_Howe', label: 'Lord Howe Island', keywords: 'Australia' },
  { id: 'Pacific/Bougainville', label: 'Bougainville Island', keywords: 'Papua New Guinea' },
  { id: 'Asia/Srednekolymsk', label: 'Chokurdakh', keywords: 'Russia' },
  { id: 'Asia/Magadan', label: 'Magadan', keywords: 'Russia' },
  { id: 'Pacific/Norfolk', label: 'Norfolk Island', keywords: 'Australia' },
  { id: 'Asia/Sakhalin', label: 'Sakhalin', keywords: 'Russia' },
  { id: 'Pacific/Guadalcanal', label: 'Solomon Is., New Caledonia', keywords: 'Solomon Islands Noumea' },
  { id: 'Asia/Kamchatka', label: 'Anadyr, Petropavlovsk-Kamchatsky', keywords: 'Russia' },
  { id: 'Pacific/Auckland', label: 'Auckland, Wellington', keywords: 'New Zealand NZST NZDT' },
  { id: 'Etc/GMT-12', label: 'Coordinated Universal Time+12', keywords: 'UTC+12' },
  { id: 'Pacific/Fiji', label: 'Fiji', keywords: 'Suva' },
  { id: 'Pacific/Chatham', label: 'Chatham Islands', keywords: 'New Zealand' },
  { id: 'Etc/GMT-13', label: 'Coordinated Universal Time+13', keywords: 'UTC+13' },
  { id: 'Pacific/Tongatapu', label: "Nuku'alofa", keywords: 'Tonga' },
  { id: 'Pacific/Apia', label: 'Samoa', keywords: 'Apia' },
  { id: 'Pacific/Kiritimati', label: 'Kiritimati Island', keywords: 'Kiribati Line Islands UTC+14' },
];

const STANDARD_ENTRY_MAP = new Map<string, StandardTimezoneEntry>(
  STANDARD_TIMEZONE_ENTRIES.map((entry) => [entry.id, entry])
);

export function getAvailableTimezones(
  extraZones: readonly string[] = []
): string[] {
  const set = new Set<string>();
  for (const entry of STANDARD_TIMEZONE_ENTRIES) {
    if (isValidTimezone(entry.id)) {
      set.add(entry.id);
    }
  }
  set.add('UTC');
  const detected = normalizeTimezoneId(detectDeviceTimezone());
  if (isValidTimezone(detected)) {
    set.add(detected);
  }
      for (const rawTz of extraZones) {
        if (!rawTz) continue;
        const tz = normalizeTimezoneId(rawTz);
        if (isValidTimezone(tz)) {
          set.add(tz);
        } else if (isValidTimezone(rawTz)) {
          set.add(rawTz);
        }
      }
      return [...set];
    }

    export function getUtcOffsetInfo(
      timezone: string,
      now: Date = new Date()
    ): { offsetLabel: string; offsetMinutes: number } {
        const canonical = normalizeTimezoneId(timezone);
        const safeTz = isValidTimezone(canonical) ? canonical : timezone;
        if (!isValidTimezone(safeTz)) {
          return { offsetLabel: 'UTC+00:00', offsetMinutes: 0 };
        }
        try {
          const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: safeTz,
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
        const canonical = normalizeTimezoneId(timezone);
        const id = isValidTimezone(canonical) ? canonical : timezone;
        const standard = STANDARD_ENTRY_MAP.get(id);
        const slashIdx = id.indexOf('/');
        const region = slashIdx > 0 ? id.slice(0, slashIdx) : 'Global';
        const cityRaw = slashIdx > 0 ? id.slice(slashIdx + 1) : id;
        const fallbackCity = cityRaw.replace(/\//g, ' · ').replace(/_/g, ' ');
        const label = standard?.label ?? fallbackCity;
        const { offsetLabel, offsetMinutes } = getUtcOffsetInfo(id, now);
        const searchText =
          `${id} ${label} ${fallbackCity} ${region} ${offsetLabel} ${standard?.keywords ?? ''}`.toLowerCase();

        return {
          id,
          label,
          city: label,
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
    .sort(
            (a, b) =>
              a.offsetMinutes - b.offsetMinutes ||
              a.label.localeCompare(b.label) ||
              a.id.localeCompare(b.id)
          );
        return cachedBaseOptions;
      }

      export function getTimezoneOptions(
        extraZones: readonly string[] = [],
        now: Date = new Date()
      ): TimezoneOption[] {
        const base = getBaseTimezoneOptions(now);
        const existingIds = new Set(base.map((opt) => opt.id));
        const additions: TimezoneOption[] = [];
            for (const rawTz of extraZones) {
              if (!rawTz) continue;
              const tz = normalizeTimezoneId(rawTz);
              const resolved = isValidTimezone(tz) ? tz : rawTz;
              if (resolved && isValidTimezone(resolved) && !existingIds.has(resolved)) {
                existingIds.add(resolved);
                additions.push(buildTimezoneOption(resolved, now));
              }
            }
            if (additions.length === 0) {
              return base;
            }
            return [...base, ...additions].sort(
                (a, b) =>
              a.offsetMinutes - b.offsetMinutes ||
              a.label.localeCompare(b.label) ||
              a.id.localeCompare(b.id)
            );
          }

          export function formatTimezoneLocalPreview(
            timezone: string,
            now: Date = new Date()
          ): string {
            const canonical = normalizeTimezoneId(timezone);
            const safeTz = isValidTimezone(canonical)
              ? canonical
              : isValidTimezone(timezone)
                ? timezone
                : 'UTC';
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

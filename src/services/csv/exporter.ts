import {
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
} from '../../domain/types';
import {
  calculateAttendanceSummary,
  calculateSemesterOverall,
  formatAttendancePercentage,
  resolveOverallTarget,
  resolveSubjectTarget,
} from '../../domain/attendance/calculations';
import { getLocalDateInTimezone } from '../../domain/semester/lifecycle';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralize spreadsheet formula injection and apply RFC-4180 quoting.
 */
export function sanitizeAndQuoteCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);

  if (str.length > 0 && FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

function csvRow(cells: unknown[]): string {
  return cells.map(sanitizeAndQuoteCsvCell).join(',');
}

const CSV_HEADERS = [
  'record_type',
  'semester_id',
  'semester_name',
  'subject_id',
  'subject_name',
  'subject_code',
  'occurrence_id',
  'class_date',
  'origin',
  'provenance_tag',
  'status',
  'attended_count',
  'missed_count',
  'off_count',
  'pending_count',
  'total_counted',
  'attendance_pct',
  'target_pct',
];

/**
 * Generate an offline UTF-8 RFC-4180 CSV export for a single selected semester.
 */
export function buildSemesterCsv(
  semester: LocalSemester,
  subjects: readonly LocalSubject[],
  occurrences: readonly LocalOccurrence[]
): string {
  const activeSubjects = subjects.filter(
    (s) => s.semesterId === semester.id && s.deletedAt === null
  );
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const nonDeletedOccs = occurrences
    .filter((o) => o.semesterId === semester.id && o.deletedAt === null)
    .sort(
      (a, b) =>
        a.classDate.localeCompare(b.classDate) ||
        a.orderSnapshot - b.orderSnapshot
    );

  const lines: string[] = [csvRow(CSV_HEADERS)];

  // Overall semester summary row
  const overall = calculateSemesterOverall(activeSubjects, nonDeletedOccs, semester);
  lines.push(
    csvRow([
      'summary',
      semester.id,
      semester.name,
      '',
      'ALL ACTIVE SUBJECTS (OVERALL)',
      '',
      '',
      '',
      '',
      '',
      overall.state === 'no_counted_classes' ? 'no_counted_classes' : 'ok',
      overall.attended,
      overall.missed,
      overall.off,
      overall.pending,
      overall.total,
      overall.percentage === null ? '' : overall.percentage.toFixed(2),
      resolveOverallTarget(semester).toFixed(2),
    ])
  );

  // Per-subject summary rows
  for (const sub of activeSubjects) {
    const subOccs = nonDeletedOccs.filter((o) => o.subjectId === sub.id);
    const target = resolveSubjectTarget(sub, semester);
    const summary = calculateAttendanceSummary(subOccs, target, sub);
    lines.push(
      csvRow([
        'summary',
        semester.id,
        semester.name,
        sub.id,
        sub.name,
        sub.code ?? '',
        '',
        '',
        '',
        '',
        summary.state === 'no_counted_classes' ? 'no_counted_classes' : 'ok',
        summary.attended,
        summary.missed,
        summary.off,
        summary.pending,
        summary.total,
        summary.percentage === null ? '' : summary.percentage.toFixed(2),
        target.toFixed(2),
      ])
    );
  }

  // Individual dated occurrence rows
  for (const occ of nonDeletedOccs) {
    const sub = subjectMap.get(occ.subjectId);
    lines.push(
      csvRow([
        'occurrence',
        semester.id,
        semester.name,
        occ.subjectId,
        sub?.name ?? 'Deleted Subject',
        sub?.code ?? '',
        occ.id,
        occ.classDate,
        occ.origin,
        occ.provenanceTag ?? '',
        occ.status,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
      ])
    );
  }

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadSemesterCsv(
  semester: LocalSemester,
  subjects: readonly LocalSubject[],
  occurrences: readonly LocalOccurrence[]
): void {
  const csvContent = buildSemesterCsv(semester, subjects, occurrences);
  const blob = new Blob(['\uFEFF', csvContent], {
    type: 'text/csv;charset=utf-8;',
  });
  const slug = semester.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'semester';
  const today = getLocalDateInTimezone(semester.timezone);
  const filename = `${slug}-attendance-${today}.csv`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export { formatAttendancePercentage };

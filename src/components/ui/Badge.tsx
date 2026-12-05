import { ProvenanceTag, AttendanceStatus } from '../../domain/types';

export function ProvenanceBadge({ tag }: { tag: ProvenanceTag }) {
  if (!tag) return null;
  const styles: Record<Exclude<ProvenanceTag, null>, string> = {
    Added: 'text-sky-700 dark:text-sky-400',
    Deleted: 'text-text-secondary',
    Extra: 'text-violet-700 dark:text-violet-400',
  };
  return (
    <span
      className={`text-[11px] font-mono font-semibold uppercase tracking-wider ${styles[tag]}`}
    >
      {tag}
    </span>
  );
}

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const styles: Record<AttendanceStatus, string> = {
    Attended: 'text-emerald-700 dark:text-emerald-400',
    Missed: 'text-red-700 dark:text-red-400',
    Off: 'text-text-secondary',
    Pending: 'text-amber-700 dark:text-amber-400',
  };
  return (
    <span
      className={`text-[11px] font-mono font-semibold uppercase tracking-wider ${styles[status]}`}
    >
      {status}
    </span>
  );
}

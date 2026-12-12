import {
  AttendanceStatus,
  ProvenanceTag,
  SubjectLectureType,
} from '../../domain/types';

export function LectureTypeBadge({
  type = 'lec',
}: {
  type?: SubjectLectureType;
}) {
  const isLab = type === 'lab';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider ${
        isLab
          ? 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/35 dark:bg-violet-950/50 dark:text-violet-300'
          : 'border-border-default bg-bg-secondary text-text-secondary'
      }`}
    >
      {isLab ? 'LAB' : 'LEC'}
    </span>
  );
}

export function LectureTypeSelector({
  value,
  onChange,
  labelId,
  compact = false,
}: {
  value: SubjectLectureType;
  onChange: (next: SubjectLectureType) => void;
  labelId?: string;
  compact?: boolean;
}) {
  const options: { value: SubjectLectureType; label: string }[] = [
    { value: 'lec', label: 'Lec' },
    { value: 'lab', label: 'Lab' },
  ];
  return (
    <div
      role="group"
      aria-labelledby={labelId}
      className="grid grid-cols-2 gap-1.5"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`rounded-lg border font-mono font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
              compact ? 'py-1.5 text-[11px]' : 'py-2 text-xs'
            } ${
              active
                ? 'border-[#111315] bg-[#111315] text-white dark:border-[#F3F4F6] dark:bg-[#F3F4F6] dark:text-[#111315]'
                : 'border-border-default bg-bg-secondary text-text-secondary hover:border-border-heavy hover:text-text-primary'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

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

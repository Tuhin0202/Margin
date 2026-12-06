export function SuperscriptPercent({
  percentage,
  sizeClass = 'text-5xl md:text-6xl',
  supClass = 'text-2xl',
}: {
  percentage: number | null;
  sizeClass?: string;
  supClass?: string;
}) {
  if (percentage === null) {
    return (
      <span className="text-2xl md:text-3xl font-bold tracking-tight text-text-secondary">
        No counted classes yet
      </span>
    );
  }
  return (
    <span
      className={`${sizeClass} font-page-title tracking-tight tabular-nums text-text-primary inline-flex items-start leading-none`}
    >
      {percentage.toFixed(2)}
      <sup className={`${supClass} font-sans font-normal ml-1 mt-1 text-text-secondary`}>
        %
      </sup>
    </span>
  );
}

/**
 * Horizontal segmented tick-bar meter matching the reference bento KPI cards.
 */
export function SegmentedTickBar({
  valuePct,
  targetPct,
}: {
  valuePct: number;
  targetPct?: number;
}) {
  const clamped = Math.min(100, Math.max(0, valuePct));
  const ticks = 40;

  return (
    <div className="relative w-full h-9 rounded-md bg-bg-secondary border border-border-default overflow-hidden flex items-center px-2">
      {/* Subtle vertical tick marks */}
      <div
        className="absolute inset-0 flex items-center justify-between px-2 pointer-events-none"
        aria-hidden="true"
      >
        {Array.from({ length: ticks }).map((_, idx) => (
          <span
            key={idx}
            className="w-[1px] h-4 bg-black/10 dark:bg-white/12 rounded-full"
          />
        ))}
      </div>

      {/* Mint highlight wash + obsidian bar */}
      {clamped > 0 && (
        <div
          className="relative h-6 rounded bg-[#86EFAC]/70 dark:bg-[#4ADE80]/85 dark:shadow-[0_0_14px_-2px_rgba(74,222,128,0.32)] transition-all duration-500 flex items-center"
          style={{ width: `${Math.max(4, clamped)}%` }}
        >
          <span className="h-full w-3 rounded bg-[#111315] dark:bg-[#F3F4F6] shrink-0" />
        </div>
      )}

      {/* Target line marker */}
      {targetPct !== undefined && (
        <div
          className="absolute top-1 bottom-1 w-[2px] bg-[#111315]/50 dark:bg-white/50 z-10"
          style={{ left: `${Math.min(99, Math.max(1, targetPct))}%` }}
          title={`Target ${targetPct}%`}
        />
      )}
    </div>
  );
}

/**
 * Semi-circular arc gauge for attendance vs target or missed-class visualization.
 */
export function SemiCircleGauge({
  percentage,
  meetsTarget,
  label,
}: {
  percentage: number | null;
  meetsTarget: boolean | null;
  label?: string;
}) {
  const clamped = percentage === null ? 0 : Math.min(100, Math.max(0, percentage));
  const radius = 56;
  const circumference = Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    meetsTarget === false ? '#EF4444' : 'currentColor';

  return (
    <div className="relative w-36 h-20 flex items-end justify-center shrink-0 text-[#111315] dark:text-[#F3F4F6]">
      <svg
        viewBox="0 0 140 78"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <path
          d="M 14 70 A 56 56 0 0 1 126 70"
          fill="none"
          className="stroke-black/10 dark:stroke-white/15"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {percentage !== null && clamped > 0 && (
          <path
            d="M 14 70 A 56 56 0 0 1 126 70"
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
        )}
      </svg>
      <div className="absolute bottom-0 flex flex-col items-center leading-tight text-center">
        <span className="text-sm font-sans font-medium tabular-nums text-text-secondary">
          {percentage === null ? '—' : `${percentage.toFixed(2)}%`}
        </span>
        {label && (
          <span className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}

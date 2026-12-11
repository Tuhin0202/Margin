import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { LocalOccurrence, LocalSemester, LocalSubject } from '../../domain/types';
import {
  calculateAbsencesAllowed,
  calculateAttendanceSummary,
  calculateClassesNeeded,
  calculateSemesterOverall,
  formatAttendancePercentage,
  meetsTargetExact,
  resolveOverallTarget,
  resolveSubjectTarget,
  simulateWhatIfScenario,
} from '../../domain/attendance/calculations';
import {
  SegmentedTickBar,
  SuperscriptPercent,
} from '../../components/ui/BentoMetrics';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';

interface SimulatorNumberInputProps {
  id: string;
  value: number;
  max?: number;
  onValueChange: (val: number) => void;
  className?: string;
}

function SimulatorNumberInput({
  id,
  value,
  max = 1000,
  onValueChange,
  className,
}: SimulatorNumberInputProps) {
  const [rawText, setRawText] = useState(() => String(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setRawText(String(value));
    } else if (value === 0 && rawText !== '' && rawText !== '0') {
      setRawText('0');
    }
  }, [value, rawText]);

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      value={rawText}
      onFocus={(e) => {
        isFocusedRef.current = true;
        e.currentTarget.select();
      }}
      onBlur={() => {
        isFocusedRef.current = false;
        setRawText(String(value));
      }}
      onChange={(e) => {
        let digits = e.target.value.replace(/\D/g, '');
        if (digits === '') {
          setRawText('');
          onValueChange(0);
          return;
        }
        if (rawText === '0' && digits.length === 2) {
          digits = digits[0] === '0' ? digits.slice(1) : digits[0];
        } else {
          digits = digits.replace(/^0+(?=\d)/, '');
        }
        const clamped = Math.min(max, Math.max(0, Number(digits)));
        setRawText(String(clamped));
        onValueChange(clamped);
      }}
      className={className}
    />
  );
}

interface CounterRowProps {
  id: string;
  label: string;
  shortLabel: string;
  hint: string;
  value: number;
  sequenceBonus: number;
  max?: number;
  accentClass: string;
  onChange: (next: number) => void;
}

function CounterRow({
  id,
  label,
  shortLabel,
  hint,
  value,
  sequenceBonus,
  max = 1000,
  accentClass,
  onChange,
}: CounterRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border-default bg-bg-secondary px-3.5 py-2.5">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className={`block text-xs font-sans font-semibold ${accentClass}`}
        >
          {label}
        </label>
        <span className="block text-[11px] font-mono text-text-tertiary">
          {hint}
          {sequenceBonus > 0 ? ` (+${sequenceBonus} in sequence)` : ''}
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          aria-label={`Decrement ${shortLabel}`}
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
          className="flex size-8 items-center justify-center rounded-full border border-border-default bg-bg-secondary-surface text-text-primary transition-colors hover:border-border-heavy disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <Minus size={14} />
        </button>
        <SimulatorNumberInput
          id={id}
          value={value}
          max={max}
          onValueChange={onChange}
          className="w-12 bg-transparent text-center font-mono text-lg font-bold tabular-nums text-text-primary focus:outline-none"
        />
        <button
          type="button"
          aria-label={`Increment ${shortLabel}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex size-8 items-center justify-center rounded-full border border-border-default bg-bg-secondary-surface text-text-primary transition-colors hover:border-border-heavy disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  );
}

interface WhatIfViewProps {
  semester: LocalSemester;
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
}

export default function WhatIfView({
  semester,
  subjects,
  occurrences,
}: WhatIfViewProps) {
  const [scope, setScope] = useState<'overall' | string>('overall');
  const [futureAttended, setFutureAttended] = useState(0);
  const [futureMissed, setFutureMissed] = useState(0);
  const [futureOff, setFutureOff] = useState(0);
  const [sequence, setSequence] = useState<('Attended' | 'Missed' | 'Off')[]>([]);
  const [showSequence, setShowSequence] = useState(false);
  const [customTargetOverride, setCustomTargetOverride] = useState<string>('');

  const activeSubjectIds = useMemo(
    () => new Set(subjects.map((s) => s.id)),
    [subjects]
  );

  const activeOccurrences = useMemo(
    () => occurrences.filter((o) => activeSubjectIds.has(o.subjectId)),
    [occurrences, activeSubjectIds]
  );

  const selectedSubject = subjects.find((s) => s.id === scope) ?? null;
  const resolvedScope = selectedSubject ? selectedSubject.id : 'overall';

  const overallSummary = useMemo(
    () => calculateSemesterOverall(subjects, activeOccurrences, semester),
    [subjects, activeOccurrences, semester]
  );

  const subjectSummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateAttendanceSummary>>();
    for (const sub of subjects) {
      const target = resolveSubjectTarget(sub, semester);
      map.set(
        sub.id,
        calculateAttendanceSummary(
          activeOccurrences.filter((o) => o.subjectId === sub.id),
          target
        )
      );
    }
    return map;
  }, [subjects, activeOccurrences, semester]);

  const baseSummary = useMemo(() => {
      if (resolvedScope === 'overall' || !selectedSubject) {
        return overallSummary;
      }
    return (
        subjectSummaries.get(selectedSubject.id) ??
        calculateAttendanceSummary([], resolveSubjectTarget(selectedSubject, semester))
      );
}, [resolvedScope, selectedSubject, overallSummary, subjectSummaries, semester]);

const defaultTarget =
  resolvedScope === 'overall'
    ? resolveOverallTarget(semester)
    : baseSummary.targetPct;

const parsedOverride =
  customTargetOverride.trim() === ''
    ? Number.NaN
    : Number(customTargetOverride);
const effectiveTarget = Number.isFinite(parsedOverride)
  ? Math.min(100, Math.max(0, parsedOverride))
  : defaultTarget;
const baseMeetsTarget = meetsTargetExact(
  baseSummary.attended,
  baseSummary.total,
  effectiveTarget
);

const seqAttended = sequence.filter((s) => s === 'Attended').length;
const seqMissed = sequence.filter((s) => s === 'Missed').length;
const seqOff = sequence.filter((s) => s === 'Off').length;

const totalFutureAttended = futureAttended + seqAttended;
const totalFutureMissed = futureMissed + seqMissed;
const totalFutureOff = futureOff + seqOff;
const hasSimulation =
  totalFutureAttended > 0 || totalFutureMissed > 0 || totalFutureOff > 0;

const classesNeeded = calculateClassesNeeded(
  baseSummary.attended,
  baseSummary.missed,
  effectiveTarget
);
const absencesAllowed = calculateAbsencesAllowed(
  baseSummary.attended,
  baseSummary.missed,
  effectiveTarget
);
const projection = simulateWhatIfScenario(
  baseSummary.attended,
  baseSummary.missed,
  totalFutureAttended,
  totalFutureMissed,
  effectiveTarget
);
const projectedNeeded = calculateClassesNeeded(
  projection.projectedAttended,
  projection.projectedMissed,
  effectiveTarget
);
const projectedAllowed = calculateAbsencesAllowed(
  projection.projectedAttended,
  projection.projectedMissed,
  effectiveTarget
);

const displayPercentage = hasSimulation
  ? projection.projectedPercentage
  : baseSummary.percentage;
const pctDelta =
  hasSimulation &&
    baseSummary.percentage !== null &&
    projection.projectedPercentage !== null
    ? projection.projectedPercentage - baseSummary.percentage
    : null;

const resetSimulation = () => {
  setFutureAttended(0);
  setFutureMissed(0);
  setFutureOff(0);
  setSequence([]);
};

const scopeItems = useMemo(
  () => [
    {
      value: 'overall',
      label: `Overall Semester (${formatAttendancePercentage(overallSummary.percentage)})`,
    },
    ...subjects.map((sub) => ({
      value: sub.id,
      label: `${sub.name} (${formatAttendancePercentage(
        subjectSummaries.get(sub.id)?.percentage ?? null
      )})`,
    })),
  ],
  [overallSummary.percentage, subjects, subjectSummaries]
);

return (
      <div className="flex flex-col gap-3">
        <div className="px-1">
          <span className="text-xs font-mono text-text-secondary">
            Simulate future attendance without altering saved records
          </span>
          <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
            What-If Calculator
          </h1>
        </div>

              {/* Compact Scope Dropdown & Target Override */}
              <div className="flex flex-wrap items-end justify-between gap-3 px-1">
                <div className="flex flex-col gap-1.5 w-full max-w-xs">
                  <label
                    htmlFor="whatif-scope-select"
                    className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
                  >
                    Calculation Scope
          </label>
                  <Select
                    value={resolvedScope}
                    onValueChange={setScope}
                    items={scopeItems}
                  >
                    <SelectTrigger
                      id="whatif-scope-select"
                      className="bg-bg-secondary-surface"
                    >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Scope</SelectLabel>
                  <SelectItem value="overall">
                    <span className="inline-flex items-baseline gap-2 min-w-0">
                      <span className="font-medium truncate">Overall Semester</span>
                      <span className="text-[11px] font-mono text-text-tertiary shrink-0 tabular-nums">
                        {formatAttendancePercentage(overallSummary.percentage)}
                      </span>
                    </span>
                  </SelectItem>
                  {subjects.map((sub) => (
                    <SelectItem key={sub.id} value={sub.id}>
                      <span className="inline-flex items-baseline gap-2 min-w-0">
                        <span className="font-medium truncate">{sub.name}</span>
                        <span className="text-[11px] font-mono text-text-tertiary shrink-0 tabular-nums">
                          {formatAttendancePercentage(
                            subjectSummaries.get(sub.id)?.percentage ?? null
                          )}
                        </span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

        <div className="flex items-center gap-2">
              <label
                htmlFor="whatif-target"
                className="text-xs font-mono text-text-secondary"
              >
                Target %
          </label>
            <input
              id="whatif-target"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={customTargetOverride}
              placeholder={String(defaultTarget)}
              onChange={(e) => setCustomTargetOverride(e.target.value)}
              className="w-20 bg-bg-secondary-surface border border-border-default rounded-full px-3 py-1.5 text-xs font-mono text-text-primary focus:outline-none focus:border-text-primary"
            />
            {customTargetOverride.trim() !== '' && (
              <button
                type="button"
                onClick={() => setCustomTargetOverride('')}
                className="text-xs font-mono text-text-secondary hover:text-text-primary underline underline-offset-4 cursor-pointer"
              >
                Default
              </button>
          )}
          </div>
        </div>

              {/* Main Split: Live Outcome on top on mobile, sticky right column on desktop */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                {/* Unified Live Result Card */}
                <section className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-20 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
                      {hasSimulation ? 'Projected Outcome' : 'Current Standing'}
                    </span>
                    <span className="text-[11px] font-mono text-text-secondary tabular-nums">
                      Target {effectiveTarget.toFixed(2)}%
                    </span>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <SuperscriptPercent
                        percentage={displayPercentage}
                        sizeClass="text-4xl md:text-5xl"
                        supClass="text-xl"
                      />
                      {pctDelta !== null && Math.abs(pctDelta) >= 0.005 && (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-mono font-semibold tabular-nums ${pctDelta >= 0
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/15 text-red-700 dark:text-red-300'
                            }`}
                        >
                          {pctDelta >= 0 ? '+' : ''}
                          {pctDelta.toFixed(2)}%
                        </span>
                      )}
                    </div>

                    <div className="text-xs font-mono text-text-secondary mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>
                        {hasSimulation
                          ? `${projection.projectedAttended} Attended / ${projection.projectedTotal} Total`
                          : `${baseSummary.attended} Attended / ${baseSummary.total} Total`}
                      </span>
                      {hasSimulation && baseSummary.percentage !== null && (
                        <span className="text-text-tertiary">
                          • From {baseSummary.percentage.toFixed(2)}%
                        </span>
                      )}
                      {totalFutureOff > 0 && (
                        <span className="text-text-tertiary">
                          • {totalFutureOff} Off excluded
                        </span>
                      )}
                    </div>
                  </div>

                    <SegmentedTickBar
                      valuePct={displayPercentage ?? 0}
                      targetPct={effectiveTarget}
                    />

                    <div className="bg-bg-secondary border border-border-default rounded-lg p-3.5 flex items-start gap-2.5 text-xs">
                      {displayPercentage === null ? (
                        <span className="text-text-secondary">
                          Mark or simulate at least one Attended or Missed class to calculate attendance.
                        </span>
                      ) : (hasSimulation ? projection.meetsTarget : baseMeetsTarget) ? (
                        <>
                          <CheckCircle
                            size={16}
                            className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                          />
                          <span className="text-emerald-800 dark:text-emerald-300">
                            {(() => {
                              const allowed = hasSimulation ? projectedAllowed : absencesAllowed;
                              if (allowed.state === 'unbounded') {
                                return 'Target is 0% (no minimum attendance requirement).';
                              }
                              if (allowed.state === 'ok') {
                                return hasSimulation
                                  ? `Meets ${effectiveTarget.toFixed(2)}% target · ${allowed.allowed} absence(s) allowed afterwards.`
                                  : `On track · you can miss up to ${allowed.allowed} more class(es) and stay ≥ ${effectiveTarget.toFixed(2)}%.`;
                              }
                              return `Meets ${effectiveTarget.toFixed(2)}% target.`;
                            })()}
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle
                            size={16}
                            className="text-red-600 dark:text-red-400 shrink-0 mt-0.5"
                          />
                          <span className="text-red-700 dark:text-red-300">
                            {(() => {
                              const needed = hasSimulation ? projectedNeeded : classesNeeded;
                              return needed.possible
                                ? `Below ${effectiveTarget.toFixed(2)}% · attend ${needed.needed} consecutive class(es) ${hasSimulation ? 'afterwards ' : ''}to recover.`
                                : 'Target of 100% cannot be reached once missed classes exist.';
                            })()}
                          </span>
                        </>
                      )}
                    </div>
              </section>

                      {/* Intuitive Controls Card */}
                      <section className="order-2 lg:order-1 lg:col-span-7 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-sans text-lg font-bold text-text-primary flex items-center gap-1.5">
                            <Calculator size={17} />
                            Simulate Future Classes
                          </h2>
                              {hasSimulation && (
              <button
                type="button"
                onClick={resetSimulation}
                className="text-xs font-mono text-text-secondary hover:text-text-primary flex items-center gap-1 cursor-pointer"
              >
                          <RotateCcw size={12} />
                          Reset
                        </button>
            )}
                      </div>

                          {/* One-Tap Quick Scenarios */}
                          <div className="flex flex-wrap gap-1.5">
                            {baseMeetsTarget === false &&
                              classesNeeded.possible &&
                              (classesNeeded.needed ?? 0) > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFutureAttended(classesNeeded.needed ?? 0);
                                    setFutureMissed(0);
                                    setFutureOff(0);
                                    setSequence([]);
                                  }}
                                  className="px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-mono font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                                >
                                  To reach target (+{classesNeeded.needed} Attended)
                                </button>
                              )}
                            {absencesAllowed.state === 'ok' &&
                              (absencesAllowed.allowed ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFutureAttended(0);
                    setFutureMissed(absencesAllowed.allowed ?? 0);
                    setFutureOff(0);
                    setSequence([]);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] text-xs font-mono font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Max I can miss (+{absencesAllowed.allowed} Missed)
                </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setFutureAttended((v) => Math.min(1000, v + 5))}
                          className="px-3 py-1.5 rounded-full bg-bg-secondary border border-border-default hover:border-border-heavy text-xs font-mono text-text-primary cursor-pointer"
                        >
                          +5 Attended
                        </button>
                        <button
                          type="button"
                          onClick={() => setFutureMissed((v) => Math.min(1000, v + 1))}
                          className="px-3 py-1.5 rounded-full bg-bg-secondary border border-border-default hover:border-border-heavy text-xs font-mono text-text-primary cursor-pointer"
                        >
                          +1 Missed
                        </button>
                        <button
                          type="button"
                          onClick={() => setFutureMissed((v) => Math.min(1000, v + 3))}
                          className="px-3 py-1.5 rounded-full bg-bg-secondary border border-border-default hover:border-border-heavy text-xs font-mono text-text-primary cursor-pointer"
                        >
                          +3 Missed
                        </button>
                      </div>

                            {/* Tactile Steppers + Typeable Counts */}
                            <div className="flex flex-col gap-2">
                              <CounterRow
                                id="whatif-future-attended"
                                label="Future Attended"
                                shortLabel="attended count"
                                hint="Increases attended & total"
                                value={futureAttended}
                                sequenceBonus={seqAttended}
                                accentClass="text-emerald-700 dark:text-emerald-400"
                                onChange={setFutureAttended}
                              />
                              <CounterRow
                                id="whatif-future-missed"
                                label="Future Missed"
                                shortLabel="missed count"
                                hint="Increases missed & total"
                                value={futureMissed}
                                sequenceBonus={seqMissed}
                                accentClass="text-red-600 dark:text-red-400"
                                onChange={setFutureMissed}
                              />
                              <CounterRow
                                id="whatif-future-off"
                                label="Future Off"
                                shortLabel="off count"
                                hint="Excluded from percentage"
                                value={futureOff}
                                sequenceBonus={seqOff}
                                accentClass="text-text-secondary"
                                onChange={setFutureOff}
                              />
                            </div>

                            {/* Collapsible Class-by-Class Sequence Builder */}
                            <div className="pt-1 border-t border-border-default">
                              <button
                                type="button"
                                aria-expanded={showSequence}
                                onClick={() => setShowSequence((s) => !s)}
                                className="flex w-full items-center justify-between py-1.5 text-xs font-mono text-text-secondary hover:text-text-primary cursor-pointer"
                              >
                                <span className="flex items-center gap-2">
                                  <span>Step-by-step sequence</span>
                                  {sequence.length > 0 && (
                                    <span className="rounded-full bg-bg-secondary border border-border-default px-2 py-0.5 text-[10px] font-bold text-text-primary tabular-nums">
                                      {sequence.length}
                                    </span>
                                  )}
                                </span>
                            {showSequence ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>

                          {showSequence && (
                            <div className="mt-2 flex flex-col gap-2">
                              <div className="flex flex-wrap gap-3">
                                <button
                                  type="button"
                                  onClick={() => setSequence((s) => [...s, 'Attended'])}
                                  className="px-1.5 py-1 text-xs font-mono font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline underline-offset-4 transition-colors cursor-pointer"
                                >
                                  + Attended
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSequence((s) => [...s, 'Missed'])}
                                  className="px-1.5 py-1 text-xs font-mono font-semibold text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 hover:underline underline-offset-4 transition-colors cursor-pointer"
                                >
                                  + Missed
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSequence((s) => [...s, 'Off'])}
                                  className="px-1.5 py-1 text-xs font-mono font-semibold text-text-secondary hover:text-text-primary hover:underline underline-offset-4 transition-colors cursor-pointer"
                                >
                                  + Off
                                </button>
                              </div>

                              {sequence.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {sequence.map((item, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      title="Click to remove"
                                      onClick={() =>
                                        setSequence((s) => s.filter((_, i) => i !== idx))
                                      }
                                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono border cursor-pointer ${item === 'Attended'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-500/35'
                                          : item === 'Missed'
                                            ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-500/35'
                                            : 'bg-bg-secondary text-text-secondary border-border-default'
                                        }`}
                                    >
                                      {item} ×
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                    </section>
                  </div>
                </div>
                );
}

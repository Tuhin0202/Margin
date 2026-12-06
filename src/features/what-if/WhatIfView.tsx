import { useEffect, useMemo, useRef, useState } from 'react';
import { Calculator, CheckCircle, AlertTriangle, RotateCcw } from 'lucide-react';
import { LocalOccurrence, LocalSemester, LocalSubject } from '../../domain/types';
import {
  calculateAbsencesAllowed,
  calculateAttendanceSummary,
  calculateClassesNeeded,
  calculateSemesterOverall,
  resolveOverallTarget,
  resolveSubjectTarget,
  simulateWhatIfScenario,
} from '../../domain/attendance/calculations';
import {
  SegmentedTickBar,
  SuperscriptPercent,
} from '../../components/ui/BentoMetrics';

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

  const baseSummary = useMemo(() => {
    if (scope === 'overall' || !selectedSubject) {
      return calculateSemesterOverall(subjects, activeOccurrences, semester);
    }
    const target = resolveSubjectTarget(selectedSubject, semester);
    return calculateAttendanceSummary(
      activeOccurrences.filter((o) => o.subjectId === selectedSubject.id),
      target
    );
  }, [scope, selectedSubject, subjects, activeOccurrences, semester]);

  const effectiveTarget =
    customTargetOverride.trim() !== ''
      ? Math.min(100, Math.max(0, Number(customTargetOverride)))
      : scope === 'overall'
        ? resolveOverallTarget(semester)
        : baseSummary.targetPct;

  const totalFutureAttended =
    futureAttended + sequence.filter((s) => s === 'Attended').length;
  const totalFutureMissed =
    futureMissed + sequence.filter((s) => s === 'Missed').length;
  const totalFutureOff = futureOff + sequence.filter((s) => s === 'Off').length;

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

  return (
    <div className="flex flex-col gap-2">
      <div className="px-1 pb-1">
        <span className="text-xs font-mono text-text-secondary">
          Uses exact semester rules without altering saved records
        </span>
        <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
          What-If Calculator
        </h1>
      </div>

      {/* Unboxed Calculation Scope Controls directly on canvas */}
      <div className="flex flex-col gap-2.5 px-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-mono uppercase tracking-widest text-text-secondary">
            Calculation Scope
          </span>
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="whatif-target"
              className="text-xs font-mono text-text-secondary"
            >
              Target %:
            </label>
            <input
              id="whatif-target"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={customTargetOverride}
              placeholder={String(
                scope === 'overall'
                  ? resolveOverallTarget(semester)
                  : baseSummary.targetPct
              )}
              onChange={(e) => setCustomTargetOverride(e.target.value)}
              className="w-24 bg-bg-secondary-surface border border-border-default rounded-full px-3 py-1 text-xs font-mono text-text-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setScope('overall')}
            className={`px-4 py-2 rounded-full border text-xs font-mono cursor-pointer ${scope === 'overall'
              ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6] font-bold'
              : 'bg-bg-secondary-surface text-text-secondary border-border-default hover:text-text-primary'
              }`}
          >
            Overall Semester
          </button>
          {subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setScope(sub.id)}
              className={`px-4 py-2 rounded-full border text-xs font-mono cursor-pointer ${scope === sub.id
                ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6] font-bold'
                : 'bg-bg-secondary-surface text-text-secondary border-border-default hover:text-text-primary'
                }`}
            >
              {sub.name}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row: Current, Needed, Allowed */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
            Current Standing
          </div>
          <div className="mt-2">
            <SuperscriptPercent
              percentage={baseSummary.percentage}
              sizeClass="text-4xl"
              supClass="text-lg"
            />
          </div>
          <div className="text-xs font-mono text-text-secondary mt-2">
            {baseSummary.attended} Attended / {baseSummary.missed} Missed (Target{' '}
            {effectiveTarget.toFixed(2)}%)
          </div>
        </div>

        <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
            Classes Needed to Reach Target
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary mt-2">
            {classesNeeded.alreadyMet
              ? '0 (Target met)'
              : !classesNeeded.possible
                ? 'Impossible'
                : `${classesNeeded.needed} consecutive`}
          </div>
          <div className="text-xs text-text-secondary mt-2">
            {!classesNeeded.possible
              ? '100% target cannot be reached once a class has been missed.'
              : classesNeeded.alreadyMet
                ? `Already at or above ${effectiveTarget.toFixed(2)}%.`
                : `Attend ${classesNeeded.needed} straight counted classes.`}
          </div>
        </div>

        <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
            Absences Allowed
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary mt-2">
            {absencesAllowed.state === 'no_counted_classes'
              ? 'No counted classes'
              : absencesAllowed.state === 'unbounded'
                ? 'Unbounded (0% target)'
                : absencesAllowed.state === 'below_target'
                  ? '0 (Below target)'
                  : `${absencesAllowed.allowed} allowed`}
          </div>
          <div className="text-xs text-text-secondary mt-2">
            {absencesAllowed.state === 'no_counted_classes'
              ? 'Mark at least one Attended or Missed class first.'
              : absencesAllowed.state === 'unbounded'
                ? '0% target imposes no minimum attendance requirement.'
                : absencesAllowed.state === 'ok'
                  ? `You can miss ${absencesAllowed.allowed} more and stay ≥ ${effectiveTarget.toFixed(2)}%.`
                  : 'Cannot miss any class until target is recovered.'}
          </div>
        </div>
      </div>

      {/* Future Scenario Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        <div className="lg:col-span-7 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <h2 className="font-sans text-lg font-bold text-text-primary flex items-center gap-1">
              <Calculator size={17} />
              Future Scenario Simulator
            </h2>
            <button
              type="button"
              onClick={() => {
                setFutureAttended(0);
                setFutureMissed(0);
                setFutureOff(0);
                setSequence([]);
              }}
              className="text-xs font-mono text-text-secondary hover:text-text-primary flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={12} />
              Reset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="bg-bg-secondary border border-border-default rounded-lg p-3.5 flex flex-col gap-1">
              <label
                htmlFor="whatif-future-attended"
                className="text-[10px] font-mono uppercase text-text-secondary"
              >
                Future Attended
              </label>
              <SimulatorNumberInput
                id="whatif-future-attended"
                value={futureAttended}
                onValueChange={setFutureAttended}
                className="bg-transparent text-xl font-mono font-bold text-text-primary focus:outline-none"
              />
            </div>
            <div className="bg-bg-secondary border border-border-default rounded-lg p-3.5 flex flex-col gap-1">
              <label
                htmlFor="whatif-future-missed"
                className="text-[10px] font-mono uppercase text-text-secondary"
              >
                Future Missed
              </label>
              <SimulatorNumberInput
                id="whatif-future-missed"
                value={futureMissed}
                onValueChange={setFutureMissed}
                className="bg-transparent text-xl font-mono font-bold text-text-primary focus:outline-none"
              />
            </div>
            <div className="bg-bg-secondary border border-border-default rounded-lg p-3.5 flex flex-col gap-1">
              <label
                htmlFor="whatif-future-off"
                className="text-[10px] font-mono uppercase text-text-secondary"
              >
                Future Off (Excluded)
              </label>
              <SimulatorNumberInput
                id="whatif-future-off"
                value={futureOff}
                onValueChange={setFutureOff}
                className="bg-transparent text-xl font-mono font-bold text-text-secondary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
              Or build a class-by-class sequence
            </span>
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
                <div className="flex flex-wrap gap-1.5 mt-1">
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
          </div>

          {/* Projected Result Card */}
          <div className="lg:col-span-5 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col justify-between gap-4">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
                Projected Outcome
              </span>
              <div className="mt-2">
                <SuperscriptPercent
                  percentage={projection.projectedPercentage}
                  sizeClass="text-4xl md:text-5xl"
                  supClass="text-xl"
                />
              </div>
              <div className="text-xs font-mono text-text-secondary mt-2">
                {projection.projectedAttended} Attended /{' '}
                {projection.projectedTotal} Total
                {totalFutureOff > 0 ? ` (${totalFutureOff} Off excluded)` : ''}
              </div>
            </div>

            <SegmentedTickBar
              valuePct={projection.projectedPercentage ?? 0}
              targetPct={effectiveTarget}
            />

            <div className="bg-bg-secondary border border-border-default rounded-lg p-4 flex items-start gap-2.5 text-xs">
              {projection.meetsTarget === null ? (
                <span className="text-text-secondary">
                  Add at least one Attended or Missed class to simulate a percentage.
                </span>
              ) : projection.meetsTarget ? (
                <>
                  <CheckCircle size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span className="text-emerald-800 dark:text-emerald-300">
                    Meets {effectiveTarget.toFixed(2)}% target.{' '}
                    {projectedAllowed.state === 'ok' &&
                      `Remaining buffer: ${projectedAllowed.allowed} absence(s).`}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span className="text-red-700 dark:text-red-300">
                    Below {effectiveTarget.toFixed(2)}% target.{' '}
                    {projectedNeeded.possible
                      ? `Need ${projectedNeeded.needed} more consecutive attended class(es) afterwards.`
                      : 'Target of 100% is unreachable with missed classes.'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      );
}

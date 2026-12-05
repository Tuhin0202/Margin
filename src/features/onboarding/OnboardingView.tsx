import React, { useState } from 'react';
import { CalendarRange, Sparkles, ArrowRight } from 'lucide-react';
import { createSemester } from '../../data/local/repositories/semesterRepo';
import { getSemesterPresets } from '../../domain/semester/lifecycle';
import { loadSampleSemester } from '../../services/sample/loadSampleSemester';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';

interface OnboardingViewProps {
  defaultTimezone: string;
  onError: (msg: string) => void;
}

export default function OnboardingView({
  defaultTimezone,
  onError,
}: OnboardingViewProps) {
  const presets = getSemesterPresets(defaultTimezone);
  const [selectedPreset, setSelectedPreset] = useState<'odd' | 'even'>('odd');
  const [name, setName] = useState(presets[0].defaultName);
  const [startDate, setStartDate] = useState(presets[0].startDate);
  const [endDate, setEndDate] = useState(presets[0].endDate);
  const [timezone, setTimezone] = useState(defaultTimezone);
  const [defaultTargetPct, setDefaultTargetPct] = useState(75);
  const [busy, setBusy] = useState(false);
  const createAction = useParticleAction();
  const sampleAction = useParticleAction();

  const applyPreset = (id: 'odd' | 'even') => {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    setSelectedPreset(id);
    setName(preset.defaultName);
    setStartDate(preset.startDate);
    setEndDate(preset.endDate);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createAction.run(async () => {
      setBusy(true);
      const res = await createSemester({
        name,
        startDate,
        endDate,
        timezone,
        defaultTargetPct,
        overallTargetPct: null,
      });
      setBusy(false);
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      return true;
    });
  };

  const handleLoadSample = async () => {
    await sampleAction.run(async () => {
      setBusy(true);
      const res = await loadSampleSemester();
      setBusy(false);
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      return true;
    });
  };

  return (
    <div className="max-w-2xl mx-auto w-full py-4 md:py-8 flex flex-col gap-2">
      <div className="px-1 pb-1">
        <h1 className="font-sans text-3xl md:text-5xl font-bold tracking-tight text-text-primary">
          Create Your First Semester
        </h1>
        <p className="text-sm text-text-secondary font-sans leading-relaxed mt-1.5">
          Set up your semester to start tracking attendance. Nothing is invented or
          automatically marked absent.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-5"
      >
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
            Semester Preset
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${
                  selectedPreset === preset.id
                    ? 'bg-[#111315] border-[#111315] text-white dark:bg-[#F3F4F6] dark:border-[#F3F4F6] dark:text-[#111315]'
                    : 'bg-bg-secondary border-border-default text-text-primary hover:border-border-heavy'
                }`}
              >
                <div className="font-sans font-bold text-sm">{preset.label}</div>
                <div
                  className={`font-mono text-[11px] mt-1 ${
                    selectedPreset === preset.id ? 'text-zinc-300 dark:text-zinc-600' : 'text-text-secondary'
                  }`}
                >
                  {preset.startDate} → {preset.endDate}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="onboard-sem-name"
            className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
          >
            Semester Name
          </label>
          <input
            id="onboard-sem-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Odd Semester 2026-27"
            className="bg-bg-secondary border border-border-default rounded px-4 py-2.5 text-sm text-text-primary focus:outline-none focus:border-text-primary"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="onboard-start"
              className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
            >
              Start Date
            </label>
            <input
              id="onboard-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-bg-secondary border border-border-default rounded px-4 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-text-primary"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="onboard-end"
              className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
            >
              End Date
            </label>
            <input
              id="onboard-end"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-bg-secondary border border-border-default rounded px-4 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-text-primary"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="onboard-tz"
              className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
            >
              Semester Timezone (IANA)
            </label>
            <input
              id="onboard-tz"
              type="text"
              required
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="bg-bg-secondary border border-border-default rounded px-4 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-text-primary"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="onboard-target"
              className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
            >
              Default Target (%)
            </label>
            <input
              id="onboard-target"
              type="number"
              min={0}
              max={100}
              step="0.01"
              required
              value={defaultTargetPct}
              onChange={(e) => setDefaultTargetPct(Number(e.target.value))}
              className="bg-bg-secondary border border-border-default rounded px-4 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-text-primary"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-1 pt-2">
          <ParticleButton
            type="submit"
            status={createAction.status}
            disabled={busy}
            pendingLabel="Creating"
            successLabel="Created"
            errorLabel="Try again"
            className="flex-1 py-3 px-5 font-sans uppercase tracking-wider"
          >
            <CalendarRange size={15} />
            Create Semester
            <ArrowRight size={15} />
          </ParticleButton>
          <ParticleButton
            variant="secondary"
            status={sampleAction.status}
            disabled={busy}
            onClick={handleLoadSample}
            pendingLabel="Loading"
            successLabel="Loaded"
            errorLabel="Try again"
            className="py-3 px-5 font-mono font-normal"
          >
            <Sparkles size={14} />
            Load Sample Semester
          </ParticleButton>
        </div>
      </form>
    </div>
  );
}

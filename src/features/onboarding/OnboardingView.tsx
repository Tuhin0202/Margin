import React, { useEffect, useState } from 'react';
import { CalendarRange, Sparkles, ArrowRight } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { createSemester } from '../../data/local/repositories/semesterRepo';
import { setStudentName } from '../../data/local/repositories/settingsRepo';
import { getSemesterPresets } from '../../domain/semester/lifecycle';
import { loadSampleSemester } from '../../services/sample/loadSampleSemester';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';
import TimezoneSelect from '../../components/ui/TimezoneSelect';

interface OnboardingViewProps {
  defaultTimezone: string;
  hasStudentName?: boolean;
  onError: (msg: string) => void;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export default function OnboardingView({
  defaultTimezone,
  hasStudentName,
  onError,
}: OnboardingViewProps) {
  const presets = getSemesterPresets(defaultTimezone);
  const [profileName, setProfileName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameCompleted, setNameCompleted] = useState(false);

  const [selectedPreset, setSelectedPreset] = useState<'odd' | 'even'>('odd');
  const [name, setName] = useState(presets[0].defaultName);
  const [startDate, setStartDate] = useState(presets[0].startDate);
  const [endDate, setEndDate] = useState(presets[0].endDate);
  const [timezone, setTimezone] = useState(defaultTimezone);
  const [defaultTargetPct, setDefaultTargetPct] = useState(75);
  const [busy, setBusy] = useState(false);
  const createAction = useParticleAction();
  const sampleAction = useParticleAction();

  useEffect(() => {
    if (hasStudentName === false) {
      setNameCompleted(false);
    }
  }, [hasStudentName]);

  const applyPreset = (id: 'odd' | 'even') => {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return;
    setSelectedPreset(id);
    setName(preset.defaultName);
    setStartDate(preset.startDate);
    setEndDate(preset.endDate);
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingName) return;
    setSavingName(true);
    const res = await setStudentName(profileName);
    setSavingName(false);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setNameCompleted(true);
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

  // Wait briefly for IndexedDB check so existing users never see a name prompt flicker
  if (hasStudentName === undefined) {
    return null;
  }

  const showNameStep = !hasStudentName && !nameCompleted;

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {showNameStep ? (
          <motion.div
            key="name-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="max-w-lg mx-auto w-full py-8 md:py-16 flex flex-col gap-3"
          >
            <div className="px-1">
              <h1 className="font-page-title text-[2.5rem] sm:text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary">
                What&apos;s Your Name?
              </h1>
              <p className="text-sm text-text-secondary font-sans leading-relaxed mt-1.5">
                Just a name for your local profile — nothing else.
              </p>
            </div>

            <form
              onSubmit={handleSaveName}
              className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="onboard-profile-name"
                  className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
                >
                  Your Name
                </label>
                <input
                  id="onboard-profile-name"
                  type="text"
                  required
                  autoFocus
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="Enter your name"
                  className="bg-bg-secondary border border-border-default rounded-lg px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-text-primary"
                />
              </div>

              <button
                type="submit"
                disabled={savingName || !profileName.trim()}
                className="flex items-center justify-center gap-2 py-3 px-5 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] font-sans text-xs font-semibold uppercase tracking-wider hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
              >
                Continue
                <ArrowRight size={15} />
              </button>
            </form>
          </motion.div>
        ) : (
          <motion.div
            key="semester-step"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
            className="max-w-2xl mx-auto w-full py-4 md:py-8 flex flex-col gap-2"
          >
            <div className="px-1 pb-1">
              <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary">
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
                  <TimezoneSelect
                    id="onboard-tz"
                    value={timezone}
                    onValueChange={setTimezone}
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
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

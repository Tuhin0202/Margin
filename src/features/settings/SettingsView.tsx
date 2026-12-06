import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  HardDrive,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { LocalSemester } from '../../domain/types';
import {
  archiveSemester,
  createSemester,
  duplicateSemester,
  previewDateRangeReconciliation,
  reopenSemester,
  softDeleteSemester,
  updateSemesterWithReconciliation,
} from '../../data/local/repositories/semesterRepo';
import {
  resetAllLocalData,
  updateDefaultTimezone,
} from '../../data/local/repositories/settingsRepo';
import {
  evaluateSemesterLifecycle,
  getSemesterPresets,
} from '../../domain/semester/lifecycle';
import { loadSampleSemester } from '../../services/sample/loadSampleSemester';
import { Modal } from '../../components/ui/Modal';
import { SmoothDrawer } from '../../components/ui/SmoothDrawer';
import { HoldToDeleteButton } from '../../components/ui/HoldToDeleteButton';
import DetentDial from '../../components/ui/DetentDial';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';
import SwitchButton from '../../components/ui/SwitchButton';
import TimezoneSelect from '../../components/ui/TimezoneSelect';
import UndoButton from '../../components/ui/UndoButton';

interface SettingsViewProps {
  semesters: LocalSemester[];
  activeSemester: LocalSemester | null;
  defaultTimezone: string;
  studentName?: string;
  onSelectSemester: (id: string) => void;
  onExportCsv: (semesterId: string) => void;
  onResetAllData?: () => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function SettingsView({
  semesters,
  activeSemester,
  defaultTimezone,
  studentName = 'Student',
  onSelectSemester,
  onExportCsv,
  onResetAllData,
  onError,
  onNotice,
}: SettingsViewProps) {
  const presets = getSemesterPresets(defaultTimezone);

  const [editName, setEditName] = useState(activeSemester?.name ?? '');
  const [editStart, setEditStart] = useState(activeSemester?.startDate ?? '');
  const [editEnd, setEditEnd] = useState(activeSemester?.endDate ?? '');
  const [editTz, setEditTz] = useState(activeSemester?.timezone ?? defaultTimezone);
  const [editDefaultTarget, setEditDefaultTarget] = useState(
    activeSemester?.defaultTargetPct ?? 75
  );
  const [hasCustomOverall, setHasCustomOverall] = useState(
    activeSemester?.overallTargetPct !== null &&
    activeSemester?.overallTargetPct !== undefined
  );
  const [editOverallTarget, setEditOverallTarget] = useState(
    activeSemester?.overallTargetPct ?? 75
  );

  const [appDefaultTz, setAppDefaultTz] = useState(defaultTimezone);

  const [storageInfo, setStorageInfo] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState(presets[0].defaultName);
  const [newStart, setNewStart] = useState(presets[0].startDate);
  const [newEnd, setNewEnd] = useState(presets[0].endDate);
  const [newTz, setNewTz] = useState(defaultTimezone);
  const [newTarget, setNewTarget] = useState(75);

  const [isDuplicateOpen, setIsDuplicateOpen] = useState(false);
  const [dupName, setDupName] = useState('');
  const [dupStart, setDupStart] = useState(presets[1].startDate);
  const [dupEnd, setDupEnd] = useState(presets[1].endDate);
  const [dupTz, setDupTz] = useState(defaultTimezone);

  const [isResetOpen, setIsResetOpen] = useState(false);
  const [resetConfirmName, setResetConfirmName] = useState('');
  const [isTrashSemOpen, setIsTrashSemOpen] = useState(false);

  const [reconcilePreview, setReconcilePreview] = useState<{
    added: number;
    removedUntouched: number;
    preservedOutOfRange: number;
  } | null>(null);
  const saveSemAction = useParticleAction();
  const createSemAction = useParticleAction();
  const duplicateSemAction = useParticleAction();
  const timezoneAction = useParticleAction();
  const trashAction = useParticleAction();

  useEffect(() => {
    if (!activeSemester) return;
    setEditName(activeSemester.name);
    setEditStart(activeSemester.startDate);
    setEditEnd(activeSemester.endDate);
    setEditTz(activeSemester.timezone);
    setEditDefaultTarget(activeSemester.defaultTargetPct);
    const custom =
      activeSemester.overallTargetPct !== null &&
      activeSemester.overallTargetPct !== undefined;
    setHasCustomOverall(custom);
    setEditOverallTarget(
      activeSemester.overallTargetPct ?? activeSemester.defaultTargetPct
    );
    setReconcilePreview(null);
  }, [activeSemester]);

  useEffect(() => {
    setAppDefaultTz(defaultTimezone);
  }, [defaultTimezone]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          if (est.usage !== undefined && est.quota !== undefined) {
            setStorageInfo({ usageBytes: est.usage, quotaBytes: est.quota });
          }
        })
        .catch(() => { });
    }
  }, [semesters]);

  const datesChanged =
    activeSemester !== null &&
    (editStart !== activeSemester.startDate || editEnd !== activeSemester.endDate);

  const handlePreviewReconciliation = async () => {
    if (!activeSemester) return;
    const res = await previewDateRangeReconciliation(
      activeSemester.id,
      editStart,
      editEnd
    );
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setReconcilePreview(res.data.summary);
  };

  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSemester) return;

    await saveSemAction.run(async () => {
      const res = await updateSemesterWithReconciliation(activeSemester.id, {
        name: editName,
        startDate: editStart,
        endDate: editEnd,
        timezone: editTz,
        defaultTargetPct: editDefaultTarget,
        overallTargetPct: hasCustomOverall ? editOverallTarget : null,
      });

      if (!res.ok) {
        onError(res.message);
        return false;
      }

      if (datesChanged) {
        onNotice(`Semester updated (+${res.data.reconciliation.added}, -${res.data.reconciliation.removedUntouched})`);
      } else {
        onNotice('Semester saved');
      }
      setReconcilePreview(null);
      return true;
    });
  };

  const handleCreateSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    await createSemAction.run(async () => {
      const res = await createSemester({
        name: newName,
        startDate: newStart,
        endDate: newEnd,
        timezone: newTz,
        defaultTargetPct: newTarget,
        overallTargetPct: null,
      });
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Created "${res.data.name}"`);
      setTimeout(() => setIsCreateOpen(false), 360);
      return true;
    });
  };

  const handleDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSemester) return;
    await duplicateSemAction.run(async () => {
      const res = await duplicateSemester(activeSemester.id, {
        name: dupName,
        startDate: dupStart,
        endDate: dupEnd,
        timezone: dupTz,
      });
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Duplicated "${res.data.semester.name}"`);
      setTimeout(() => setIsDuplicateOpen(false), 360);
      return true;
    });
  };

  const handleReopenSemester = async () => {
    if (!activeSemester) return;
    const res = await reopenSemester(activeSemester.id);
    if (!res.ok) {
      onError(res.message);
      throw new Error(res.message);
    }
    onNotice('Reopened for 24 hours');
  };

  const handleCommitArchive = async () => {
    if (!activeSemester) return;
    const res = await archiveSemester(activeSemester.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice('Semester archived');
  };

  const handleMoveToTrash = async () => {
    if (!activeSemester) return;
    const targetId = activeSemester.id;
    const targetName = activeSemester.name;
    await trashAction.run(async () => {
      const res = await softDeleteSemester(targetId);
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      setIsTrashSemOpen(false);
      onNotice(`Moved "${targetName}" to Trash`);
      return true;
    });
  };

  const handleSaveDefaultTimezone = async (e: React.FormEvent) => {
    e.preventDefault();
    await timezoneAction.run(async () => {
      const res = await updateDefaultTimezone(appDefaultTz);
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Default timezone set to ${appDefaultTz}`);
      return true;
    });
  };

  const expectedResetName = studentName.trim() || 'Student';
  const isResetNameMatched =
    resetConfirmName.trim().toLowerCase() === expectedResetName.toLowerCase();

  const handleResetAllData = async () => {
    const res = await resetAllLocalData();
    if (!res.ok) {
      onError(res.message);
      throw new Error(res.message);
    }
    setIsResetOpen(false);
    setResetConfirmName('');
    if (onResetAllData) {
      onResetAllData();
    } else {
      onNotice('All data erased');
    }
  };

  const lifecycle = activeSemester
    ? evaluateSemesterLifecycle(activeSemester)
    : null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1 pb-1">
        <div>
          <span className="text-xs font-mono text-text-secondary">
            Semesters, targets, timezone defaults &amp; backups
          </span>
          <h1 className="font-page-title text-[1.875rem] sm:text-[2.5rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
            Settings
          </h1>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-end">
          <SwitchButton size="default" />
          <button
            type="button"
            onClick={() => {
              createSemAction.reset();
              setNewName(presets[0].defaultName);
              setNewStart(presets[0].startDate);
              setNewEnd(presets[0].endDate);
              setNewTz(defaultTimezone);
              setIsCreateOpen(true);
            }}
            className="flex items-center justify-center gap-1 px-5 py-2.5 bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] rounded-full font-semibold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus size={15} />
            New Semester
          </button>
        </div>
      </div>

      {/* Semester List Card */}
      <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs uppercase tracking-widest text-text-secondary">
            Your Semesters
          </h2>
          <span className="text-xs font-mono text-text-tertiary">
            {semesters.length} total
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {semesters.map((sem) => {
            const isSelected = sem.id === activeSemester?.id;
            return (
              <button
                key={sem.id}
                type="button"
                onClick={() => onSelectSemester(sem.id)}
                className={`p-4 rounded-lg border text-left transition-all cursor-pointer ${isSelected
                  ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6]'
                  : 'bg-bg-secondary border-border-default text-text-primary hover:border-border-heavy'
                  }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-sans font-bold text-sm truncate">
                    {sem.name}
                  </span>
                  <span
                    className={`text-[11px] font-mono font-semibold uppercase tracking-wider ${isSelected
                      ? 'text-zinc-200 dark:text-zinc-600'
                      : sem.status === 'archived'
                        ? 'text-text-secondary'
                        : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                  >
                    {sem.status}
                  </span>
                </div>
                <div
                  className={`text-xs font-mono mt-1 ${isSelected ? 'text-zinc-300 dark:text-zinc-600' : 'text-text-secondary'
                    }`}
                >
                  {sem.startDate} → {sem.endDate} • {sem.timezone}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Semester Editor Card */}
      {activeSemester && (
        <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div>
              <h2 className="font-sans text-lg font-bold text-text-primary">
                Active Semester Configuration
              </h2>
              {lifecycle?.autoArchiveAt && (
                <p className="text-xs font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                  Reopened semester will auto-archive at{' '}
                  {new Date(lifecycle.autoArchiveAt).toLocaleString()}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <ParticleButton
                variant="text"
                onClick={() => onExportCsv(activeSemester.id)}
                pendingLabel="Exporting"
                successLabel="Exported"
                errorLabel="Try again"
                className="text-xs font-sans"
              >
                Export CSV
              </ParticleButton>
              <button
                type="button"
                onClick={() => {
                  duplicateSemAction.reset();
                  setDupName(`${activeSemester.name} (Copy)`);
                  setDupStart(presets[1].startDate);
                  setDupEnd(presets[1].endDate);
                  setDupTz(activeSemester.timezone);
                  setIsDuplicateOpen(true);
                }}
                className="px-1.5 py-1 rounded-md text-xs font-sans font-medium text-text-secondary hover:text-text-primary hover:underline underline-offset-4 transition-colors cursor-pointer"
              >
                Duplicate Setup
              </button>
              {activeSemester.status === 'archived' ? (
                <ParticleButton
                  variant="text"
                  onClick={handleReopenSemester}
                  pendingLabel="Updating"
                  successLabel="Reopened"
                  errorLabel="Try again"
                  className="text-xs font-sans"
                >
                  Reopen (24h)
                </ParticleButton>
              ) : (
                <UndoButton
                  key={activeSemester.id}
                  variant="text"
                  icon={null}
                  label="Archive"
                  doneLabel="Archived"
                  duration={5000}
                  resetAfter={2400}
                  onCommit={handleCommitArchive}
                  onUndo={() => onNotice('Archive cancelled')}
                />
              )}
              <button
                type="button"
                aria-label="Trash semester"
                onClick={() => {
                  trashAction.reset();
                  setIsTrashSemOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 hover:border-red-300 font-mono text-xs font-normal text-red-700 dark:bg-red-950/50 dark:border-red-500/35 dark:hover:bg-red-950/75 dark:hover:border-red-500/50 dark:text-red-300 transition-colors cursor-pointer"
              >
                <Trash2 size={14} />
                Trash
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveSemester} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-name"
                  className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
                >
                  Semester Name
                </label>
                <input
                  id="edit-sem-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-text-primary"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-tz"
                  className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
                >
                  Semester Timezone (IANA)
                </label>
                <TimezoneSelect
                  id="edit-sem-tz"
                  value={editTz}
                  onValueChange={setEditTz}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-start"
                  className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
                >
                  Start Date
                </label>
                <input
                  id="edit-sem-start"
                  type="date"
                  required
                  value={editStart}
                  onChange={(e) => {
                    setEditStart(e.target.value);
                    setReconcilePreview(null);
                  }}
                  className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-text-primary"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-end"
                  className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
                >
                  End Date
                </label>
                <input
                  id="edit-sem-end"
                  type="date"
                  required
                  value={editEnd}
                  onChange={(e) => {
                    setEditEnd(e.target.value);
                    setReconcilePreview(null);
                  }}
                  className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm font-mono text-text-primary focus:outline-none focus:border-text-primary"
                />
              </div>
            </div>

            {datesChanged && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-col gap-1 dark:bg-amber-950/40 dark:border-amber-500/30">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-sans text-amber-900 dark:text-amber-200">
                    Date range changed. Untouched out-of-range classes will be pruned;
                    marked, edited, and Extra classes will be preserved.
                  </span>
                  <button
                    type="button"
                    onClick={handlePreviewReconciliation}
                    className="px-3.5 py-1.5 rounded-full bg-white border border-amber-300 text-amber-900 dark:bg-amber-950/80 dark:border-amber-500/40 dark:text-amber-200 text-xs font-mono shrink-0 cursor-pointer"
                  >
                    Preview impact
                  </button>
                </div>
                {reconcilePreview && (
                  <div className="text-xs font-mono text-amber-900 dark:text-amber-200">
                    Will add <strong>{reconcilePreview.added}</strong>, remove{' '}
                    <strong>{reconcilePreview.removedUntouched}</strong> untouched, and
                    preserve <strong>{reconcilePreview.preservedOutOfRange}</strong>{' '}
                    marked/extra out-of-range classes.
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div className="bg-bg-secondary border border-border-default rounded-lg p-5 flex flex-col items-center justify-between gap-1">
                <div className="w-full flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-text-secondary">
                    Default Subject Target
                  </span>
                  <span className="text-xs font-mono font-semibold text-text-primary">
                    {Math.round(editDefaultTarget)}%
                  </span>
                </div>
                <DetentDial
                  label="Default"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={75}
                  value={Math.round(editDefaultTarget)}
                  onValueChange={(val) => setEditDefaultTarget(val)}
                  formatValue={(v) => `${Math.round(v)}%`}
                  size={204}
                />
                <span className="text-[11px] text-text-tertiary text-center">
                  Drag, scroll when focused, or use arrow keys. Double-click to reset to 75%.
                </span>
              </div>

              <div className="bg-bg-secondary border border-border-default rounded-lg p-5 flex flex-col items-center justify-between gap-1">
                <label className="w-full text-[11px] font-mono uppercase tracking-wider text-text-secondary flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={hasCustomOverall}
                      onChange={(e) => setHasCustomOverall(e.target.checked)}
                      className="accent-[#111315] dark:accent-[#4ADE80]"
                    />
                    Custom Overall Target
                  </span>
                  <span className="text-xs font-mono font-semibold text-text-primary">
                    {hasCustomOverall
                      ? `${Math.round(editOverallTarget)}%`
                      : `Uses ${Math.round(editDefaultTarget)}%`}
                  </span>
                </label>
                <DetentDial
                  label="Overall"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={75}
                  disabled={!hasCustomOverall}
                  value={Math.round(
                    hasCustomOverall ? editOverallTarget : editDefaultTarget
                  )}
                  onValueChange={(val) => setEditOverallTarget(val)}
                  formatValue={(v) => `${Math.round(v)}%`}
                  size={204}
                />
                <span className="text-[11px] text-text-tertiary text-center">
                  Applies to overall summary &amp; overall What-If only.
                </span>
              </div>
            </div>

            <div className="pt-2">
              <ParticleButton
                type="submit"
                status={saveSemAction.status}
                pendingLabel="Saving"
                successLabel="Saved"
                errorLabel="Try again"
                className="px-6 py-2.5 uppercase tracking-wider"
              >
                Save Semester Changes
              </ParticleButton>
            </div>
          </form>
        </section>
      )
      }

      {/* App Defaults & Local Storage Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4">
          <h2 className="font-sans text-base font-bold text-text-primary">
            App Default Timezone
          </h2>
          <p className="text-xs text-text-secondary">
            Used when creating new semesters. Changing this does not affect existing
            semesters.
          </p>
          <form onSubmit={handleSaveDefaultTimezone} className="flex flex-col gap-2.5">
            <TimezoneSelect
              id="app-default-tz"
              ariaLabel="App default timezone"
              value={appDefaultTz}
              onValueChange={setAppDefaultTz}
            />
            <ParticleButton
              type="submit"
              status={timezoneAction.status}
              pendingLabel="Updating"
              successLabel="Updated"
              errorLabel="Try again"
              className="self-start px-4 py-2 font-mono font-normal"
            >
              Update Default Timezone
            </ParticleButton>
          </form>
        </section>

        <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-2">
          <div className="flex items-center gap-1.5">
            <HardDrive size={16} className="text-emerald-600" />
            <h2 className="font-sans text-base font-bold text-text-primary">
              Local Storage
            </h2>
          </div>
          <p className="text-xs text-text-secondary leading-relaxed">
            Data is stored locally in this browser&apos;s IndexedDB. Export CSV
            backups periodically in case browser storage is cleared.
          </p>
          {storageInfo && (
            <div className="text-xs font-mono text-text-primary bg-bg-secondary border border-border-default rounded-lg p-3">
              Used: {(storageInfo.usageBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
              {(storageInfo.quotaBytes / (1024 * 1024)).toFixed(0)} MB quota
            </div>
          )}
          <ParticleButton
            variant="secondary"
            onClick={async () => {
              const res = await loadSampleSemester();
              if (!res.ok) {
                onError(res.message);
                throw new Error(res.message);
              }
              onNotice('Sample semester loaded');
            }}
            pendingLabel="Loading"
            successLabel="Loaded"
            errorLabel="Try again"
            className="self-start px-4 py-2 font-mono font-normal"
          >
            <Sparkles size={13} />
            Load Sample Semester
          </ParticleButton>

          <div className="pt-3 mt-1 border-t border-border-default flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-xs font-semibold text-text-primary">
                Reset All Data
              </div>
              <div className="text-[11px] text-text-secondary">
                Erase all semesters, subjects, timetable slots, and attendance history.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setResetConfirmName('');
                setIsResetOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100/80 dark:border-red-500/35 dark:bg-red-950/35 dark:text-red-300 dark:hover:bg-red-950/60 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Trash2 size={13} />
              Reset All Data
            </button>
          </div>
        </section>
      </div>

      {/* Create Semester Modal */}
      <Modal
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create New Semester"
        subtitle="Use Odd/Even presets or enter custom inclusive dates."
      >
        <form onSubmit={handleCreateSemester} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setNewName(p.defaultName);
                  setNewStart(p.startDate);
                  setNewEnd(p.endDate);
                }}
                className="p-3 rounded bg-bg-secondary border border-border-default hover:border-border-heavy text-left cursor-pointer"
              >
                <div className="text-xs font-bold text-text-primary">{p.label}</div>
                <div className="text-[11px] font-mono text-text-secondary">
                  {p.startDate} → {p.endDate}
                </div>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="create-sem-name"
              className="text-[11px] font-mono uppercase text-text-secondary"
            >
              Name
            </label>
            <input
              id="create-sem-name"
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm text-text-primary"
            />
          </div>
          <div className="grid grid-cols-2 gap-1">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="create-sem-start"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Start Date
              </label>
              <input
                id="create-sem-start"
                type="date"
                required
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm font-mono text-text-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="create-sem-end"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                End Date
              </label>
              <input
                id="create-sem-end"
                type="date"
                required
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm font-mono text-text-primary"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="create-sem-tz"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Timezone
              </label>
              <TimezoneSelect
                id="create-sem-tz"
                value={newTz}
                onValueChange={setNewTz}
                showPreview={false}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="create-sem-target"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Default Target (%)
              </label>
              <input
                id="create-sem-target"
                type="number"
                min={0}
                max={100}
                required
                value={newTarget}
                onChange={(e) => setNewTarget(Number(e.target.value))}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm font-mono text-text-primary"
              />
            </div>
          </div>
          <ParticleButton
            type="submit"
            status={createSemAction.status}
            pendingLabel="Creating"
            successLabel="Created"
            errorLabel="Try again"
            className="w-full py-3 uppercase tracking-wider"
          >
            Create Semester
          </ParticleButton>
        </form>
      </Modal>

      {/* Duplicate Semester Modal */}
      <Modal
        open={isDuplicateOpen}
        onClose={() => setIsDuplicateOpen(false)}
        title="Duplicate Semester Setup"
        subtitle="Copies subjects, targets, and weekly timetable only. Attendance history is never copied."
      >
        <form onSubmit={handleDuplicate} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dup-sem-name"
              className="text-[11px] font-mono uppercase text-text-secondary"
            >
              New Semester Name
            </label>
            <input
              id="dup-sem-name"
              type="text"
              required
              value={dupName}
              onChange={(e) => setDupName(e.target.value)}
              className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm text-text-primary"
            />
          </div>
          <div className="grid grid-cols-2 gap-1">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="dup-sem-start"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Start Date
              </label>
              <input
                id="dup-sem-start"
                type="date"
                required
                value={dupStart}
                onChange={(e) => setDupStart(e.target.value)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm font-mono text-text-primary"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="dup-sem-end"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                End Date
              </label>
              <input
                id="dup-sem-end"
                type="date"
                required
                value={dupEnd}
                onChange={(e) => setDupEnd(e.target.value)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2 text-sm font-mono text-text-primary"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="dup-sem-tz"
              className="text-[11px] font-mono uppercase text-text-secondary"
            >
              Timezone
            </label>
            <TimezoneSelect
              id="dup-sem-tz"
              value={dupTz}
              onValueChange={setDupTz}
              showPreview={false}
            />
          </div>
          <ParticleButton
            type="submit"
            status={duplicateSemAction.status}
            pendingLabel="Duplicating"
            successLabel="Duplicated"
            errorLabel="Try again"
            className="w-full py-3 uppercase tracking-wider"
          >
            Duplicate Setup
          </ParticleButton>
        </form>
      </Modal>

      {/* Move Semester to Trash Modal */}
      <Modal
        open={isTrashSemOpen && activeSemester !== null}
        onClose={() => setIsTrashSemOpen(false)}
        title="Move Semester to Trash"
        subtitle="Preserves your semester and attendance records for 90 days."
        maxWidthClass="max-w-md"
      >
        {activeSemester && (
          <div className="flex flex-col gap-4">
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:bg-amber-950/50 dark:border-amber-500/35 dark:text-amber-200 leading-relaxed">
              <AlertTriangle
                size={16}
                className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400"
              />
              <div>
                Move <strong>{activeSemester.name}</strong> to Trash? It will be
                hidden from active views and can be restored from the{' '}
                <strong>Trash</strong> tab for 90 days.
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsTrashSemOpen(false)}
                className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <ParticleButton
                variant="danger"
                status={trashAction.status}
                onClick={handleMoveToTrash}
                pendingLabel="Moving"
                successLabel="Trashed"
                errorLabel="Try again"
                className="flex-1 py-2.5 uppercase tracking-wider"
              >
                Move to Trash
              </ParticleButton>
            </div>
          </div>
        )}
      </Modal>

      {/* Reset All Data Confirmation (Mobile Drawer / Desktop Modal) */}
      <SmoothDrawer
        open={isResetOpen}
        onOpenChange={(open) => {
          setIsResetOpen(open);
          if (!open) setResetConfirmName('');
        }}
        expanded={false}
        onExpandedChange={() => { }}
        mobileOnly
        title="Reset All Data"
        description="Permanently delete all local semesters, subjects, timetable slots, attendance history, and profile settings from this device."
        headerFooter={
          <div className="flex flex-col gap-3">
            <div className="bg-red-50/80 dark:bg-red-950/40 border border-red-200 dark:border-red-500/35 rounded-lg p-3 flex items-start gap-2 text-xs text-red-900 dark:text-red-200 leading-relaxed">
              <AlertTriangle
                size={15}
                className="shrink-0 mt-0.5 text-red-600 dark:text-red-400"
              />
              <span>
                This action cannot be undone. Export a CSV backup first if you want
                to keep a copy of your records.
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="reset-confirm-name"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Type your name (
                <span className="text-text-primary font-semibold">
                  {expectedResetName}
                </span>
                ) to confirm
              </label>
              <input
                id="reset-confirm-name"
                type="text"
                autoComplete="off"
                value={resetConfirmName}
                onChange={(e) => setResetConfirmName(e.target.value)}
                placeholder={expectedResetName}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-red-500/60"
              />
            </div>
          </div>
        }
        actions={
          <div className="flex flex-col gap-2">
            <HoldToDeleteButton
              variant="danger"
              label="Hold to Reset All Data"
              holdLabel="Hold"
              disabled={!isResetNameMatched}
              disabledHint="Type name first"
              onComplete={handleResetAllData}
            />
            <button
              type="button"
              onClick={() => {
                setIsResetOpen(false);
                setResetConfirmName('');
              }}
              className="w-full py-2.5 rounded-lg border border-border-default text-xs font-mono text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </div>
        }
      />
    </div >
  );
}

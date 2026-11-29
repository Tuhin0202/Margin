import React, { useEffect, useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  HardDrive,
  Plus,
  RotateCcw,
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
import { updateDefaultTimezone } from '../../data/local/repositories/settingsRepo';
import {
  evaluateSemesterLifecycle,
  getSemesterPresets,
} from '../../domain/semester/lifecycle';
import { loadSampleSemester } from '../../services/sample/loadSampleSemester';
import { Modal } from '../../components/ui/Modal';

interface SettingsViewProps {
  semesters: LocalSemester[];
  activeSemester: LocalSemester | null;
  defaultTimezone: string;
  onSelectSemester: (id: string) => void;
  onExportCsv: (semesterId: string) => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function SettingsView({
  semesters,
  activeSemester,
  defaultTimezone,
  onSelectSemester,
  onExportCsv,
  onError,
  onNotice,
}: SettingsViewProps) {
  const presets = getSemesterPresets(defaultTimezone);

  // Edit active semester state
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

  // App default timezone
  const [appDefaultTz, setAppDefaultTz] = useState(defaultTimezone);

  // Storage estimate
  const [storageInfo, setStorageInfo] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);

  // Modals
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

  const [reconcilePreview, setReconcilePreview] = useState<{
    added: number;
    removedUntouched: number;
    preservedOutOfRange: number;
  } | null>(null);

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
    setEditOverallTarget(activeSemester.overallTargetPct ?? activeSemester.defaultTargetPct);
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
        .catch(() => {});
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
      return;
    }

    const r = res.data.reconciliation;
    if (datesChanged) {
      onNotice(
        `Semester updated. Reconciliation: +${r.added} added, ${r.removedUntouched} untouched removed, ${r.preservedOutOfRange} out-of-range records preserved.`
      );
    } else {
      onNotice('Semester settings saved locally.');
    }
    setReconcilePreview(null);
  };

  const handleCreateSemester = async (e: React.FormEvent) => {
    e.preventDefault();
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
      return;
    }
    setIsCreateOpen(false);
    onNotice(`Created semester "${res.data.name}".`);
  };

  const handleDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSemester) return;
    const res = await duplicateSemester(activeSemester.id, {
      name: dupName,
      startDate: dupStart,
      endDate: dupEnd,
      timezone: dupTz,
    });
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setIsDuplicateOpen(false);
    onNotice(
      `Duplicated setup into "${res.data.semester.name}" (${res.data.copiedSubjects} subjects, ${res.data.copiedSlots} slots, ${res.data.generatedOccurrences} Pending classes). Attendance history was not copied.`
    );
  };

  const handleArchiveToggle = async () => {
    if (!activeSemester) return;
    if (activeSemester.status === 'archived') {
      const res = await reopenSemester(activeSemester.id);
      if (!res.ok) {
        onError(res.message);
        return;
      }
      onNotice('Semester reopened. It will automatically re-archive after 24 hours.');
    } else {
      const res = await archiveSemester(activeSemester.id);
      if (!res.ok) {
        onError(res.message);
        return;
      }
      onNotice('Semester archived. It remains viewable, editable, and exportable.');
    }
  };

  const handleMoveToTrash = async () => {
    if (!activeSemester) return;
    if (
      !confirm(
        `Move "${activeSemester.name}" to Trash? It can be restored for 90 days.`
      )
    ) {
      return;
    }
    const res = await softDeleteSemester(activeSemester.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice(`Moved "${activeSemester.name}" to Trash (90-day retention).`);
  };

  const handleSaveDefaultTimezone = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateDefaultTimezone(appDefaultTz);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice(
      `Default timezone for new semesters set to ${appDefaultTz}. Existing semesters were not changed.`
    );
  };

  const lifecycle = activeSemester
    ? evaluateSemesterLifecycle(activeSemester)
    : null;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-white">
            Settings
          </h1>
          <p className="text-sm text-zinc-400 font-sans mt-1">
            Manage semesters, attendance targets, timezone defaults, and offline data.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setNewName(presets[0].defaultName);
            setNewStart(presets[0].startDate);
            setNewEnd(presets[0].endDate);
            setNewTz(defaultTimezone);
            setIsCreateOpen(true);
          }}
          className="flex items-center justify-center gap-2 px-5 py-2.5 bg-white text-black rounded-full font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 transition-colors cursor-pointer"
        >
          <Plus size={15} />
          New Semester
        </button>
      </div>

      {/* Semester List */}
      <section className="bg-bg-secondary-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Your Semesters
          </h2>
          <span className="text-xs font-mono text-zinc-500">
            {semesters.length} total
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {semesters.map((sem) => {
            const isSelected = sem.id === activeSemester?.id;
            return (
              <button
                key={sem.id}
                type="button"
                onClick={() => onSelectSemester(sem.id)}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-bg-secondary border-white'
                    : 'bg-bg-primary border-border-default hover:border-border-heavy'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-sans font-bold text-sm text-white truncate">
                    {sem.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase border ${
                      sem.status === 'archived'
                        ? 'bg-zinc-900 text-zinc-400 border-zinc-700'
                        : 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {sem.status}
                  </span>
                </div>
                <div className="text-xs font-mono text-zinc-400 mt-1">
                  {sem.startDate} → {sem.endDate} • {sem.timezone}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Semester Editor */}
      {activeSemester && (
        <section className="bg-bg-secondary-surface border border-border-default rounded-2xl p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-sans text-lg font-bold text-white">
                Active Semester Configuration
              </h2>
              {lifecycle?.autoArchiveAt && (
                <p className="text-xs font-mono text-amber-400 mt-0.5">
                  Reopened semester will auto-archive at{' '}
                  {new Date(lifecycle.autoArchiveAt).toLocaleString()}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onExportCsv(activeSemester.id)}
                className="px-3.5 py-2 rounded-xl bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setDupName(`${activeSemester.name} (Copy)`);
                  setDupStart(presets[1].startDate);
                  setDupEnd(presets[1].endDate);
                  setDupTz(activeSemester.timezone);
                  setIsDuplicateOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Copy size={14} />
                Duplicate Setup
              </button>
              <button
                type="button"
                onClick={handleArchiveToggle}
                className="px-3.5 py-2 rounded-xl bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-zinc-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                {activeSemester.status === 'archived' ? (
                  <>
                    <RotateCcw size={14} />
                    Reopen (24h)
                  </>
                ) : (
                  <>
                    <Archive size={14} />
                    Archive
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleMoveToTrash}
                className="px-3.5 py-2 rounded-xl bg-red-950/30 border border-red-500/30 hover:bg-red-950/50 text-xs font-mono text-red-300 flex items-center gap-1.5 cursor-pointer"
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
                  className="text-[11px] font-mono uppercase tracking-wider text-zinc-400"
                >
                  Semester Name
                </label>
                <input
                  id="edit-sem-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-tz"
                  className="text-[11px] font-mono uppercase tracking-wider text-zinc-400"
                >
                  Semester Timezone (IANA)
                </label>
                <input
                  id="edit-sem-tz"
                  type="text"
                  required
                  value={editTz}
                  onChange={(e) => setEditTz(e.target.value)}
                  className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-start"
                  className="text-[11px] font-mono uppercase tracking-wider text-zinc-400"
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
                  className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-white"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-sem-end"
                  className="text-[11px] font-mono uppercase tracking-wider text-zinc-400"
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
                  className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-white"
                />
              </div>
            </div>

            {datesChanged && (
              <div className="bg-bg-primary border border-amber-500/30 rounded-xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-sans text-amber-300">
                    Date range changed. Untouched out-of-range classes will be pruned;
                    marked, edited, and Extra classes will be preserved.
                  </span>
                  <button
                    type="button"
                    onClick={handlePreviewReconciliation}
                    className="px-3 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono shrink-0 cursor-pointer"
                  >
                    Preview impact
                  </button>
                </div>
                {reconcilePreview && (
                  <div className="text-xs font-mono text-zinc-300">
                    Will add <strong>{reconcilePreview.added}</strong>, remove{' '}
                    <strong>{reconcilePreview.removedUntouched}</strong> untouched, and
                    preserve <strong>{reconcilePreview.preservedOutOfRange}</strong>{' '}
                    marked/extra out-of-range classes.
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="edit-default-target"
                  className="text-[11px] font-mono uppercase tracking-wider text-zinc-400"
                >
                  Default Subject Target (%)
                </label>
                <input
                  id="edit-default-target"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  required
                  value={editDefaultTarget}
                  onChange={(e) => setEditDefaultTarget(Number(e.target.value))}
                  className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={hasCustomOverall}
                    onChange={(e) => setHasCustomOverall(e.target.checked)}
                    className="accent-white"
                  />
                  Custom Overall Target (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  disabled={!hasCustomOverall}
                  value={hasCustomOverall ? editOverallTarget : editDefaultTarget}
                  onChange={(e) => setEditOverallTarget(Number(e.target.value))}
                  className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-white disabled:opacity-40"
                />
                <span className="text-[11px] text-zinc-500">
                  Applies to overall summary &amp; overall What-If only.
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="px-5 py-2.5 bg-white text-black font-bold text-xs uppercase tracking-wider rounded-full hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Save Semester Changes
              </button>
            </div>
          </form>
        </section>
      )}

      {/* App Defaults & Local-Only Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-bg-secondary-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
          <h2 className="font-sans text-base font-bold text-white">
            App Default Timezone
          </h2>
          <p className="text-xs text-zinc-400">
            Used when creating new semesters. Changing this does not affect existing
            semesters.
          </p>
          <form onSubmit={handleSaveDefaultTimezone} className="flex flex-col gap-3">
            <input
              type="text"
              value={appDefaultTz}
              onChange={(e) => setAppDefaultTz(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-white"
            />
            <button
              type="submit"
              className="self-start px-4 py-2 bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-white rounded-full cursor-pointer"
            >
              Update Default Timezone
            </button>
          </form>
        </section>

        <section className="bg-bg-secondary-surface border border-border-default rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <HardDrive size={16} className="text-emerald-400" />
            <h2 className="font-sans text-base font-bold text-white">
              Local Storage
            </h2>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Data is stored locally in this browser&apos;s IndexedDB. Export CSV
            backups periodically in case browser storage is cleared.
          </p>
          {storageInfo && (
            <div className="text-xs font-mono text-zinc-300 bg-bg-primary border border-border-default rounded-xl p-3">
              Used: {(storageInfo.usageBytes / (1024 * 1024)).toFixed(2)} MB /{' '}
              {(storageInfo.quotaBytes / (1024 * 1024)).toFixed(0)} MB quota
            </div>
          )}
          <button
            type="button"
            onClick={async () => {
              const res = await loadSampleSemester();
              if (!res.ok) onError(res.message);
              else onNotice('Sample semester added and activated.');
            }}
            className="self-start px-4 py-2 bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-zinc-300 hover:text-white rounded-full flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles size={13} />
            Load Sample Semester
          </button>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setNewName(p.defaultName);
                  setNewStart(p.startDate);
                  setNewEnd(p.endDate);
                }}
                className="p-2.5 rounded-xl bg-bg-primary border border-border-default hover:border-white text-left cursor-pointer"
              >
                <div className="text-xs font-bold text-white">{p.label}</div>
                <div className="text-[11px] font-mono text-zinc-400">
                  {p.startDate} → {p.endDate}
                </div>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Name
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Start Date
              </label>
              <input
                type="date"
                required
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                End Date
              </label>
              <input
                type="date"
                required
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Timezone
              </label>
              <input
                type="text"
                required
                value={newTz}
                onChange={(e) => setNewTz(e.target.value)}
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Default Target (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={newTarget}
                onChange={(e) => setNewTarget(Number(e.target.value))}
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-white text-black font-bold text-xs uppercase tracking-wider rounded-full hover:bg-zinc-200 cursor-pointer"
          >
            Create Semester
          </button>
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
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              New Semester Name
            </label>
            <input
              type="text"
              required
              value={dupName}
              onChange={(e) => setDupName(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                Start Date
              </label>
              <input
                type="date"
                required
                value={dupStart}
                onChange={(e) => setDupStart(e.target.value)}
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-mono uppercase text-zinc-400">
                End Date
              </label>
              <input
                type="date"
                required
                value={dupEnd}
                onChange={(e) => setDupEnd(e.target.value)}
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Timezone
            </label>
            <input
              type="text"
              required
              value={dupTz}
              onChange={(e) => setDupTz(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-white text-black font-bold text-xs uppercase tracking-wider rounded-full hover:bg-zinc-200 cursor-pointer"
          >
            Duplicate Setup
          </button>
        </form>
      </Modal>
    </div>
  );
}

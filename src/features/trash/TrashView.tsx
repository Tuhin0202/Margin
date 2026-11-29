import React, { useState } from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { LocalSemester, LocalSubject } from '../../domain/types';
import { getRemainingTrashDays } from '../../domain/semester/lifecycle';
import {
  permanentlyDeleteSemester,
  permanentlyDeleteSubject,
  restoreSemester,
  restoreSubject,
} from '../../data/local/repositories/trashRepo';
import { Modal } from '../../components/ui/Modal';

interface TrashViewProps {
  trashedSubjects: LocalSubject[];
  trashedSemesters: LocalSemester[];
  allSemesters: LocalSemester[];
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

type ConfirmTarget =
  | { kind: 'subject'; item: LocalSubject }
  | { kind: 'semester'; item: LocalSemester };

export default function TrashView({
  trashedSubjects,
  trashedSemesters,
  allSemesters,
  onError,
  onNotice,
}: TrashViewProps) {
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [confirmedChecked, setConfirmedChecked] = useState(false);

  const semesterNameMap = new Map(
    [...allSemesters, ...trashedSemesters].map((s) => [s.id, s.name])
  );

  const handleRestoreSubject = async (sub: LocalSubject) => {
    const res = await restoreSubject(sub.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice(
      `Restored "${sub.name}" and its attendance history. Old recurring timetable slots were not restored.`
    );
  };

  const handleRestoreSemester = async (sem: LocalSemester) => {
    const res = await restoreSemester(sem.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice(
      `Restored semester "${sem.name}" (${res.data.status}).`
    );
  };

  const handlePermanentDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget || !confirmedChecked) return;

    const res =
      confirmTarget.kind === 'subject'
        ? await permanentlyDeleteSubject(confirmTarget.item.id, true)
        : await permanentlyDeleteSemester(confirmTarget.item.id, true);

    if (!res.ok) {
      onError(res.message);
      return;
    }

    onNotice(
      `Permanently deleted ${confirmTarget.kind} "${confirmTarget.item.name}".`
    );
    setConfirmTarget(null);
    setConfirmedChecked(false);
  };

  const isEmpty = trashedSubjects.length === 0 && trashedSemesters.length === 0;

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div>
        <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-white">
          Trash
        </h1>
        <p className="text-sm text-zinc-400 font-sans mt-1">
          Deleted subjects and semesters are retained for 90 days before automatic
          permanent removal.
        </p>
      </div>

      {isEmpty ? (
        <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-8 text-center text-zinc-400 text-sm">
          Trash is empty.
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {trashedSemesters.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-xs font-mono uppercase tracking-widest text-zinc-400">
                Deleted Semesters
              </h2>
              {trashedSemesters.map((sem) => {
                const daysLeft = sem.deletedAt
                  ? getRemainingTrashDays(sem.deletedAt)
                  : 0;
                return (
                  <div
                    key={sem.id}
                    className="bg-bg-secondary-surface border border-border-default rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-sans font-bold text-white">{sem.name}</div>
                      <div className="text-xs font-mono text-zinc-400 mt-0.5">
                        {sem.startDate} → {sem.endDate} • {daysLeft} days left
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestoreSemester(sem)}
                        className="px-3.5 py-2 rounded-xl bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmedChecked(false);
                          setConfirmTarget({ kind: 'semester', item: sem });
                        }}
                        className="px-3.5 py-2 rounded-xl bg-red-950/30 border border-red-500/30 hover:bg-red-950/50 text-xs font-mono text-red-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Delete Forever
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {trashedSubjects.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-xs font-mono uppercase tracking-widest text-zinc-400">
                Deleted Subjects
              </h2>
              {trashedSubjects.map((sub) => {
                const daysLeft = sub.deletedAt
                  ? getRemainingTrashDays(sub.deletedAt)
                  : 0;
                return (
                  <div
                    key={sub.id}
                    className="bg-bg-secondary-surface border border-border-default rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-sans font-bold text-white">
                        {sub.name}{' '}
                        {sub.code && (
                          <span className="text-xs font-mono text-zinc-400">
                            ({sub.code})
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-zinc-400 mt-0.5">
                        Semester: {semesterNameMap.get(sub.semesterId) ?? 'Unknown'} •{' '}
                        {daysLeft} days left • Restoring keeps history, not timetable slots
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestoreSubject(sub)}
                        className="px-3.5 py-2 rounded-xl bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmedChecked(false);
                          setConfirmTarget({ kind: 'subject', item: sub });
                        }}
                        className="px-3.5 py-2 rounded-xl bg-red-950/30 border border-red-500/30 hover:bg-red-950/50 text-xs font-mono text-red-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={13} />
                        Delete Forever
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      <Modal
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        title="Confirm Permanent Deletion"
        subtitle="This action cannot be undone."
      >
        {confirmTarget && (
          <form onSubmit={handlePermanentDelete} className="flex flex-col gap-4">
            <div className="bg-red-950/30 border border-red-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-red-300">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                Permanently deleting{' '}
                <strong>{confirmTarget.item.name}</strong> removes all associated
                occurrences and attendance history from this device immediately.
              </span>
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedChecked}
                onChange={(e) => setConfirmedChecked(e.target.checked)}
                className="accent-red-500"
              />
              I understand this permanently erases all records for this{' '}
              {confirmTarget.kind}.
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!confirmedChecked}
                className="flex-1 py-2.5 rounded-full bg-red-500 text-white font-bold text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

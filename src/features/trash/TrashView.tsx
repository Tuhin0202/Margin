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
import { EmptyState } from '../../components/ui/EmptyState';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';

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
  const deleteAction = useParticleAction();

  const semesterNameMap = new Map(
    [...allSemesters, ...trashedSemesters].map((s) => [s.id, s.name])
  );

  const handleRestoreSubject = async (sub: LocalSubject) => {
    const res = await restoreSubject(sub.id);
    if (!res.ok) {
      onError(res.message);
      throw new Error(res.message);
    }
    onNotice(
      `Restored "${sub.name}" and its attendance history. Old recurring timetable slots were not restored.`
    );
  };

  const handleRestoreSemester = async (sem: LocalSemester) => {
    const res = await restoreSemester(sem.id);
    if (!res.ok) {
      onError(res.message);
      throw new Error(res.message);
    }
    onNotice(`Restored semester "${sem.name}" (${res.data.status}).`);
  };

  const handlePermanentDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget || !confirmedChecked) return;

    await deleteAction.run(async () => {
      const res =
        confirmTarget.kind === 'subject'
          ? await permanentlyDeleteSubject(confirmTarget.item.id, true)
          : await permanentlyDeleteSemester(confirmTarget.item.id, true);

      if (!res.ok) {
        onError(res.message);
        return false;
      }

      onNotice(
        `Permanently deleted ${confirmTarget.kind} "${confirmTarget.item.name}".`
      );
      setTimeout(() => {
        setConfirmTarget(null);
        setConfirmedChecked(false);
      }, 360);
      return true;
    });
  };

  const isEmpty = trashedSubjects.length === 0 && trashedSemesters.length === 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="px-1 pb-1">
        <span className="text-xs font-mono text-text-secondary">
          90-day retention before permanent deletion
        </span>
        <h1 className="font-page-title text-[1.875rem] sm:text-[2.5rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
          Trash
        </h1>
      </div>

      {isEmpty ? (
        <EmptyState
          surface="card"
          icon={<Trash2 size={15} />}
          title="Trash is empty"
          description="Deleted semesters and subjects stay here for 90 days before permanent deletion."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {trashedSemesters.length > 0 && (
            <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-2">
              <h2 className="text-xs font-mono uppercase tracking-widest text-text-secondary">
                Deleted Semesters
              </h2>
              {trashedSemesters.map((sem) => {
                const daysLeft = sem.deletedAt
                  ? getRemainingTrashDays(sem.deletedAt)
                  : 0;
                return (
                  <div
                    key={sem.id}
                    className="bg-bg-secondary border border-border-default rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-sans font-bold text-text-primary">
                        {sem.name}
                      </div>
                      <div className="text-xs font-mono text-text-secondary mt-0.5">
                        {sem.startDate} → {sem.endDate} • {daysLeft} days left
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <ParticleButton
                        onClick={() => handleRestoreSemester(sem)}
                        pendingLabel="Restoring"
                        successLabel="Restored"
                        errorLabel="Try again"
                        className="px-4 py-2 font-mono font-normal"
                      >
                        <RotateCcw size={13} />
                        Restore
                      </ParticleButton>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmedChecked(false);
                          setConfirmTarget({ kind: 'semester', item: sem });
                        }}
                        className="px-4 py-2 rounded-full bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-mono text-red-700 dark:bg-red-950/50 dark:border-red-500/35 dark:hover:bg-red-950/75 dark:text-red-300 flex items-center gap-1.5 cursor-pointer"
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
            <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-2">
              <h2 className="text-xs font-mono uppercase tracking-widest text-text-secondary">
                Deleted Subjects
              </h2>
              {trashedSubjects.map((sub) => {
                const daysLeft = sub.deletedAt
                  ? getRemainingTrashDays(sub.deletedAt)
                  : 0;
                return (
                  <div
                    key={sub.id}
                    className="bg-bg-secondary border border-border-default rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="font-sans font-bold text-text-primary">
                        {sub.name}{' '}
                        {sub.code && (
                          <span className="text-xs font-mono text-text-secondary">
                            ({sub.code})
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-text-secondary mt-0.5">
                        Semester: {semesterNameMap.get(sub.semesterId) ?? 'Unknown'} •{' '}
                        {daysLeft} days left • Restoring keeps history, not timetable slots
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <ParticleButton
                        onClick={() => handleRestoreSubject(sub)}
                        pendingLabel="Restoring"
                        successLabel="Restored"
                        errorLabel="Try again"
                        className="px-4 py-2 font-mono font-normal"
                      >
                        <RotateCcw size={13} />
                        Restore
                      </ParticleButton>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmedChecked(false);
                          setConfirmTarget({ kind: 'subject', item: sub });
                        }}
                        className="px-4 py-2 rounded-full bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-mono text-red-700 dark:bg-red-950/50 dark:border-red-500/35 dark:hover:bg-red-950/75 dark:text-red-300 flex items-center gap-1.5 cursor-pointer"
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
            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-red-800 dark:bg-red-950/50 dark:border-red-500/35 dark:text-red-200">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <span>
                Permanently deleting{' '}
                <strong>{confirmTarget.item.name}</strong> removes all associated
                occurrences and attendance history from this device immediately.
              </span>
            </div>
            <label className="flex items-center gap-1 text-xs text-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedChecked}
                onChange={(e) => setConfirmedChecked(e.target.checked)}
                className="accent-red-600"
              />
              I understand this permanently erases all records for this{' '}
              {confirmTarget.kind}.
            </label>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-text-secondary cursor-pointer"
              >
                Cancel
              </button>
              <ParticleButton
                type="submit"
                variant="danger"
                status={deleteAction.status}
                disabled={!confirmedChecked}
                pendingLabel="Deleting"
                successLabel="Deleted"
                errorLabel="Try again"
                className="flex-1 py-2.5 uppercase tracking-wider"
              >
                Delete Permanently
              </ParticleButton>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

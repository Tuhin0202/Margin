import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  History,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
} from '../../domain/types';
import {
  calculateAbsencesAllowed,
  calculateAttendanceSummary,
  calculateClassesNeeded,
  formatAttendancePercentage,
  resolveSubjectTarget,
} from '../../domain/attendance/calculations';
import {
  createSubject,
  softDeleteSubject,
  updateSubject,
} from '../../data/local/repositories/subjectRepo';
import { Modal } from '../../components/ui/Modal';
import { ProvenanceBadge, StatusBadge } from '../../components/ui/Badge';

interface SubjectsViewProps {
  semester: LocalSemester;
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
  attendanceHistory: LocalAttendanceHistory[];
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function SubjectsView({
  semester,
  subjects,
  occurrences,
  attendanceHistory,
  onError,
  onNotice,
}: SubjectsViewProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [teacher, setTeacher] = useState('');
  const [room, setRoom] = useState('');
  const [notes, setNotes] = useState('');
  const [customTarget, setCustomTarget] = useState('');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedSubject = subjects.find((s) => s.id === selectedId) ?? null;

  // Edit state for selected subject
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editTeacher, setEditTeacher] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editTarget, setEditTarget] = useState('');
  const [showEditAdvanced, setShowEditAdvanced] = useState(false);

  const openDetails = (sub: LocalSubject) => {
    setSelectedId(sub.id);
    setEditName(sub.name);
    setEditCode(sub.code ?? '');
    setEditTeacher(sub.teacher ?? '');
    setEditRoom(sub.room ?? '');
    setEditNotes(sub.notes ?? '');
    setEditTarget(sub.targetPct !== null ? String(sub.targetPct) : '');
    setShowEditAdvanced(Boolean(sub.code || sub.teacher || sub.room || sub.notes));
  };

  const resetAddForm = () => {
    setName('');
    setCode('');
    setTeacher('');
    setRoom('');
    setNotes('');
    setCustomTarget('');
    setShowAdvanced(false);
    setConfirmDuplicate(false);
  };

  const normalizedInput = name.trim().toLowerCase();
  const duplicateExists =
    normalizedInput.length > 0 &&
    subjects.some((s) => s.name.trim().toLowerCase() === normalizedInput);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateExists && !confirmDuplicate) {
      setConfirmDuplicate(true);
      return;
    }

    const parsedTarget =
      customTarget.trim() === '' ? null : Number(customTarget.trim());

    const res = await createSubject({
      semesterId: semester.id,
      name,
      code: code || null,
      teacher: teacher || null,
      room: room || null,
      notes: notes || null,
      targetPct: parsedTarget,
    });

    if (!res.ok) {
      onError(res.message);
      return;
    }

    onNotice(`Added subject "${res.data.name}".`);
    resetAddForm();
    setIsAddOpen(false);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubject) return;
    const parsedTarget =
      editTarget.trim() === '' ? null : Number(editTarget.trim());

    const res = await updateSubject(selectedSubject.id, {
      name: editName,
      code: editCode || null,
      teacher: editTeacher || null,
      room: editRoom || null,
      notes: editNotes || null,
      targetPct: parsedTarget,
    });

    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice(`Updated "${res.data.name}".`);
  };

  const handleMoveToTrash = async (sub: LocalSubject) => {
    if (
      !confirm(
        `Move "${sub.name}" to Trash? Its attendance history is preserved and recurring timetable slots will be deactivated.`
      )
    ) {
      return;
    }
    const res = await softDeleteSubject(sub.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setSelectedId(null);
    onNotice(
      `Moved "${sub.name}" to Trash (${res.data.deactivatedSlotsCount} timetable slot(s) deactivated; history preserved for 90 days).`
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-white">
            Subjects
          </h1>
          <p className="text-sm text-zinc-400 font-sans mt-1">
            Attendance is calculated directly from subject-linked class occurrences.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetAddForm();
            setIsAddOpen(true);
          }}
          className="flex items-center justify-center gap-2 px-5 py-2.5 bg-white text-black rounded-full font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 transition-colors cursor-pointer"
        >
          <Plus size={15} />
          Add Subject
        </button>
      </div>

      {subjects.length === 0 ? (
        <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-8 text-center flex flex-col items-center gap-3">
          <BookOpen size={24} className="text-zinc-500" />
          <div className="text-sm text-zinc-300 font-sans">
            No subjects in <strong>{semester.name}</strong> yet.
          </div>
          <p className="text-xs text-zinc-500 max-w-md">
            Create your subjects manually, then add recurring weekday slots in
            Timetable.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((sub) => {
            const subOccs = occurrences.filter((o) => o.subjectId === sub.id);
            const target = resolveSubjectTarget(sub, semester);
            const summary = calculateAttendanceSummary(subOccs, target);

            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => openDetails(sub)}
                className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default hover:border-border-heavy hover:bg-bg-secondary transition-all text-left flex flex-col gap-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3 w-full">
                  <div className="min-w-0">
                    {sub.code && (
                      <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 block">
                        {sub.code}
                      </span>
                    )}
                    <h3 className="font-sans text-lg font-bold text-white truncate">
                      {sub.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-mono font-bold px-2.5 py-1 rounded-full border ${
                        summary.meetsTarget === null
                          ? 'bg-bg-primary text-zinc-400 border-border-default'
                          : summary.meetsTarget
                            ? 'bg-emerald-950/30 text-emerald-300 border-emerald-500/30'
                            : 'bg-red-950/30 text-red-300 border-red-500/30'
                      }`}
                    >
                      {formatAttendancePercentage(summary.percentage)}
                    </span>
                    <ChevronRight size={16} className="text-zinc-500" />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-mono text-zinc-400 pt-2 border-t border-border-default/60">
                  <span>
                    {summary.total > 0
                      ? `${summary.attended}/${summary.total} counted`
                      : 'No counted classes yet'}
                  </span>
                  <span>Target: {target.toFixed(0)}%</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Add Subject Modal */}
      <Modal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Add Subject"
        subtitle={`Manual subject for ${semester.name}`}
      >
        <form onSubmit={handleAddSubject} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="add-sub-name"
              className="text-[11px] font-mono uppercase text-zinc-400"
            >
              Subject Name *
            </label>
            <input
              id="add-sub-name"
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setConfirmDuplicate(false);
              }}
              placeholder="e.g. Database Systems"
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
            />
          </div>

          {duplicateExists && (
            <div className="bg-amber-950/30 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-300">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>
                An active subject named &ldquo;{name.trim()}&rdquo; already exists in
                this semester. Submitting again will create a separate subject rather
                than merging or resetting history.
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center justify-between px-3 py-2 rounded-xl bg-bg-primary border border-border-default text-xs font-mono text-zinc-300 hover:text-white cursor-pointer"
          >
            <span>Advanced (Target, Code, Teacher, Room, Notes)</span>
            {showAdvanced ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showAdvanced && (
            <div className="flex flex-col gap-3 p-3.5 rounded-xl bg-bg-primary border border-border-default">
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-mono uppercase text-zinc-400">
                    Subject Code
                  </label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Optional"
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-mono uppercase text-zinc-400">
                    Target Override (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.01"
                    value={customTarget}
                    onChange={(e) => setCustomTarget(e.target.value)}
                    placeholder={`Default (${semester.defaultTargetPct}%)`}
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-mono uppercase text-zinc-400">
                    Teacher
                  </label>
                  <input
                    type="text"
                    value={teacher}
                    onChange={(e) => setTeacher(e.target.value)}
                    placeholder="Optional"
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-mono uppercase text-zinc-400">
                    Room
                  </label>
                  <input
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    placeholder="Optional"
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-mono uppercase text-zinc-400">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional course notes"
                  className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white resize-none"
                />
              </div>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
            >
              {duplicateExists ? 'Create Separate Subject' : 'Save Subject'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Subject Details & Attendance History Modal */}
      <Modal
        open={selectedSubject !== null}
        onClose={() => setSelectedId(null)}
        title={selectedSubject?.name ?? 'Subject'}
        subtitle={selectedSubject?.code ?? 'Subject details & attendance history'}
        maxWidthClass="max-w-2xl"
      >
        {selectedSubject && (() => {
          const subOccs = occurrences
            .filter((o) => o.subjectId === selectedSubject.id)
            .sort((a, b) => b.classDate.localeCompare(a.classDate));
          const target = resolveSubjectTarget(selectedSubject, semester);
          const summary = calculateAttendanceSummary(subOccs, target);
          const needed = calculateClassesNeeded(
            summary.attended,
            summary.missed,
            target
          );
          const allowed = calculateAbsencesAllowed(
            summary.attended,
            summary.missed,
            target
          );

          const occMap = new Map(subOccs.map((o) => [o.id, o]));
          const subHistory = attendanceHistory
            .filter((h) => h.subjectId === selectedSubject.id)
            .sort((a, b) => b.changedAt.localeCompare(a.changedAt));

          return (
            <div className="flex flex-col gap-5">
              {/* Derived Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-bg-primary border border-border-default rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Attendance
                  </div>
                  <div className="text-xl font-black font-mono text-white mt-0.5">
                    {formatAttendancePercentage(summary.percentage)}
                  </div>
                </div>
                <div className="bg-bg-primary border border-border-default rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Attended / Missed
                  </div>
                  <div className="text-xl font-bold font-mono text-white mt-0.5">
                    {summary.attended} / {summary.missed}
                  </div>
                </div>
                <div className="bg-bg-primary border border-border-default rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Off / Pending
                  </div>
                  <div className="text-xl font-bold font-mono text-zinc-300 mt-0.5">
                    {summary.off} / {summary.pending}
                  </div>
                </div>
                <div className="bg-bg-primary border border-border-default rounded-xl p-3">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Target
                  </div>
                  <div className="text-xl font-bold font-mono text-white mt-0.5">
                    {target.toFixed(0)}%
                  </div>
                </div>
              </div>

              <div className="bg-bg-primary border border-border-default rounded-xl p-3.5 text-xs text-zinc-300 font-sans">
                {summary.state === 'no_counted_classes' ? (
                  'No counted classes yet. Off and Pending classes do not affect attendance.'
                ) : summary.meetsTarget ? (
                  allowed.state === 'unbounded' ? (
                    'Target is 0% (no minimum attendance constraint).'
                  ) : (
                    `On track: you can miss up to ${allowed.allowed} more class${allowed.allowed === 1 ? '' : 'es'} and stay at or above ${target}%.`
                  )
                ) : !needed.possible ? (
                  `Target of ${target}% cannot be reached because missed classes already exist.`
                ) : (
                  `Below target: attend ${needed.needed} consecutive class${needed.needed === 1 ? '' : 'es'} to reach ${target}%.`
                )}
              </div>

              {/* Edit Subject Metadata */}
              <form onSubmit={handleSaveEdit} className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-mono uppercase text-zinc-400">
                      Subject Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-mono uppercase text-zinc-400">
                      Target % (blank = semester default)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={editTarget}
                      onChange={(e) => setEditTarget(e.target.value)}
                      placeholder={`${semester.defaultTargetPct}%`}
                      className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-sm font-mono text-white"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowEditAdvanced(!showEditAdvanced)}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-bg-primary border border-border-default text-xs font-mono text-zinc-300 cursor-pointer"
                >
                  <span>Advanced Metadata</span>
                  {showEditAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {showEditAdvanced && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-bg-primary border border-border-default">
                    <input
                      type="text"
                      value={editCode}
                      onChange={(e) => setEditCode(e.target.value)}
                      placeholder="Code"
                      className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={editTeacher}
                      onChange={(e) => setEditTeacher(e.target.value)}
                      placeholder="Teacher"
                      className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={editRoom}
                      onChange={(e) => setEditRoom(e.target.value)}
                      placeholder="Room"
                      className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <textarea
                      rows={2}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Notes"
                      className="sm:col-span-3 bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-white resize-none"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleMoveToTrash(selectedSubject)}
                    className="px-3.5 py-2 rounded-xl bg-red-950/30 border border-red-500/30 text-red-300 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    Move to Trash
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>

              {/* Attendance History */}
              <div className="border-t border-border-default pt-4 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-zinc-400">
                  <History size={14} />
                  Recent Attendance Edit History ({subHistory.length})
                </div>
                {subHistory.length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No attendance edits recorded for this subject yet.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto flex flex-col gap-1.5 pr-1">
                    {subHistory.slice(0, 30).map((h) => {
                      const occ = occMap.get(h.occurrenceId);
                      return (
                        <div
                          key={h.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-bg-primary border border-border-default text-xs"
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-zinc-300">
                              {occ?.classDate ?? 'Unknown date'}
                            </span>
                            {occ?.provenanceTag && (
                              <ProvenanceBadge tag={occ.provenanceTag} />
                            )}
                            <StatusBadge status={h.oldStatus} />
                            <span className="text-zinc-500">→</span>
                            <StatusBadge status={h.newStatus} />
                          </div>
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                            {new Date(h.changedAt).toLocaleString()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

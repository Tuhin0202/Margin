import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  Calculator,
  Calendar,
  CalendarDays,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  AttendanceStatus,
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
} from '../../domain/types';
import {
  calculateAttendanceSummary,
  calculateSemesterOverall,
  formatAttendancePercentage,
  resolveOverallTarget,
  resolveSubjectTarget,
} from '../../domain/attendance/calculations';
import { getLocalDateInTimezone } from '../../domain/semester/lifecycle';
import {
  addExtraOccurrenceToday,
  setOccurrenceStatus,
} from '../../data/local/repositories/occurrenceRepo';
import { OccurrenceCard } from '../../components/attendance/OccurrenceCard';
import { Modal } from '../../components/ui/Modal';
import { NavTab } from '../../components/Sidebar';

interface DashboardViewProps {
  semester: LocalSemester;
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
  onNavigate: (tab: NavTab) => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function DashboardView({
  semester,
  subjects,
  occurrences,
  onNavigate,
  onError,
  onNotice,
}: DashboardViewProps) {
  const todayLocal = getLocalDateInTimezone(semester.timezone);
  const [isExtraOpen, setIsExtraOpen] = useState(false);
  const [extraSubjectId, setExtraSubjectId] = useState(subjects[0]?.id ?? '');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('Pending');

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const activeSubjectIds = useMemo(
    () => new Set(subjects.map((s) => s.id)),
    [subjects]
  );

  const activeOccurrences = useMemo(
    () => occurrences.filter((o) => activeSubjectIds.has(o.subjectId)),
    [occurrences, activeSubjectIds]
  );

  const overall = useMemo(
    () => calculateSemesterOverall(subjects, activeOccurrences, semester),
    [subjects, activeOccurrences, semester]
  );

  const overallTarget = resolveOverallTarget(semester);

  const todayOccurrences = useMemo(
    () =>
      activeOccurrences
        .filter((o) => o.classDate === todayLocal)
        .sort((a, b) => a.orderSnapshot - b.orderSnapshot || a.createdAt.localeCompare(b.createdAt)),
    [activeOccurrences, todayLocal]
  );

  const pendingDueCount = useMemo(
    () =>
      activeOccurrences.filter(
        (o) => o.status === 'Pending' && o.classDate <= todayLocal
      ).length,
    [activeOccurrences, todayLocal]
  );

  const handleToggleStatus = async (
    occurrenceId: string,
    status: AttendanceStatus
  ) => {
    const res = await setOccurrenceStatus(occurrenceId, status);
    if (!res.ok) onError(res.message);
  };

  const handleAddExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraSubjectId) return;
    const res = await addExtraOccurrenceToday({
      semesterId: semester.id,
      subjectId: extraSubjectId,
      classDate: todayLocal,
      initialStatus: extraStatus,
    });
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setIsExtraOpen(false);
    onNotice(`Added Extra class for today (${todayLocal}).`);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-zinc-400">
            {semester.name} • {todayLocal} ({semester.timezone})
          </span>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-white mt-1">
            Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="px-3.5 py-2 rounded-full bg-bg-secondary-surface border border-border-default hover:border-white text-xs font-mono text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar size={13} />
            Calendar
          </button>
          <button
            type="button"
            onClick={() => onNavigate('timetable')}
            className="px-3.5 py-2 rounded-full bg-bg-secondary-surface border border-border-default hover:border-white text-xs font-mono text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <CalendarDays size={13} />
            Timetable
          </button>
          <button
            type="button"
            onClick={() => onNavigate('what-if')}
            className="px-3.5 py-2 rounded-full bg-bg-secondary-surface border border-border-default hover:border-white text-xs font-mono text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Calculator size={13} />
            What-If
          </button>
        </div>
      </div>

      {/* Archived Semester Banner */}
      {semester.status === 'archived' && (
        <div className="bg-zinc-900 border border-border-heavy rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-300">
          <div className="flex items-center gap-2.5">
            <Archive size={16} className="text-zinc-400 shrink-0" />
            <span>
              This semester is <strong>Archived</strong>. It remains viewable,
              editable, and exportable. You can reopen it for 24 hours in Settings.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-3 py-1.5 rounded-lg bg-bg-primary border border-border-default text-white font-mono shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </div>
      )}

      {/* Low Attendance Alert (only when counted classes exist and below target) */}
      {overall.meetsTarget === false && (
        <div className="bg-red-950/35 border border-red-500/30 rounded-2xl p-4 flex items-start justify-between gap-3 text-xs text-red-300">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-400" />
            <div>
              <strong className="uppercase tracking-wider block text-[11px] mb-0.5">
                Below Overall Target ({overallTarget.toFixed(2)}%)
              </strong>
              Overall attendance is{' '}
              <span className="font-mono font-bold text-white">
                {formatAttendancePercentage(overall.percentage)}
              </span>{' '}
              ({overall.attended}/{overall.total} counted classes).
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('what-if')}
            className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-white font-mono font-bold shrink-0 cursor-pointer"
          >
            Plan Recovery
          </button>
        </div>
      )}

      {/* Top Bento: Overall + Pending Work */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-bg-secondary-surface border border-border-default rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                Overall Attendance
              </span>
              <p className="text-xs text-zinc-400 mt-1">
                Exact ratio across all non-trashed subjects (Off &amp; Pending excluded)
              </p>
            </div>
            <span className="text-xs font-mono text-zinc-400 bg-bg-primary border border-border-default px-2.5 py-1 rounded-full">
              Target: {overallTarget.toFixed(2)}%
            </span>
          </div>

          <div className="flex items-baseline gap-4 flex-wrap">
            {overall.state === 'no_counted_classes' ? (
              <div className="flex flex-col">
                <span className="text-3xl md:text-4xl font-black text-zinc-300">
                  No counted classes yet
                </span>
                <span className="text-xs text-zinc-500 mt-1">
                  Mark classes Attended or Missed to calculate your percentage.
                </span>
              </div>
            ) : (
              <>
                <span className="text-5xl md:text-6xl font-black tracking-tighter text-white font-mono">
                  {formatAttendancePercentage(overall.percentage)}
                </span>
                <div className="text-xs font-mono text-zinc-400">
                  {overall.attended} attended • {overall.missed} missed •{' '}
                  {overall.off} off
                </div>
              </>
            )}
          </div>

          <div>
            <div className="w-full h-2.5 bg-bg-primary rounded-full relative overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(100, overall.percentage ?? 0)}%`,
                }}
              />
              <div
                className="absolute top-0 bottom-0 w-[2px] bg-red-500"
                style={{ left: `${Math.min(100, overallTarget)}%` }}
                title={`Target ${overallTarget}%`}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-zinc-500 mt-1.5">
              <span>0%</span>
              <span>Target {overallTarget}%</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              Pending Work
            </span>
            <div className="flex items-center gap-3 mt-3">
              <Clock size={22} className="text-amber-400 shrink-0" />
              <div>
                <div className="text-2xl font-black font-mono text-white">
                  {pendingDueCount}
                </div>
                <div className="text-xs text-zinc-400">
                  Unresolved Pending class{pendingDueCount === 1 ? '' : 'es'} up to
                  today
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-3 border-t border-border-default text-xs font-mono">
            <div className="flex justify-between text-zinc-400">
              <span>Today&apos;s classes:</span>
              <span className="text-white font-bold">{todayOccurrences.length}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Active subjects:</span>
              <span className="text-white font-bold">{subjects.length}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="mt-2 w-full py-2 px-3 rounded-xl bg-bg-primary border border-border-default hover:border-white text-white flex items-center justify-center gap-1.5 cursor-pointer"
            >
              Review in Calendar
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>

      {/* Today's Classes */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-sans text-xl md:text-2xl font-black text-white">
            Today&apos;s Classes
          </h2>
          {subjects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setExtraSubjectId(subjects[0]?.id ?? '');
                setExtraStatus('Pending');
                setIsExtraOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-bg-secondary-surface border border-border-default hover:border-white text-xs font-mono text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles size={13} />
              Add Extra Class (Today)
            </button>
          )}
        </div>

        {todayOccurrences.length === 0 ? (
          <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-6 text-sm text-zinc-400">
            No classes scheduled for today ({todayLocal}). You can configure your
            weekly schedule in <strong>Timetable</strong> or add a one-time{' '}
            <strong>Extra</strong> class.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {todayOccurrences.map((occ, idx) => (
              <OccurrenceCard
                key={occ.id}
                occurrence={occ}
                subject={subjectMap.get(occ.subjectId)}
                orderNumber={idx + 1}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>
        )}
      </section>

      {/* Subject Attendance Summary */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-xl md:text-2xl font-black text-white">
            Subject Attendance Summary
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('subjects')}
            className="text-xs font-mono text-zinc-400 hover:text-white cursor-pointer"
          >
            Manage Subjects →
          </button>
        </div>

        {subjects.length === 0 ? (
          <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-6 text-sm text-zinc-400">
            No subjects yet. Head to <strong>Subjects</strong> to add your courses.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((sub) => {
              const target = resolveSubjectTarget(sub, semester);
              const subSummary = calculateAttendanceSummary(
                activeOccurrences.filter((o) => o.subjectId === sub.id),
                target
              );
              return (
                <div
                  key={sub.id}
                  className="bg-bg-secondary-surface border border-border-default rounded-2xl p-4 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans font-bold text-sm text-white truncate">
                      {sub.name}
                    </span>
                    <span
                      className={`text-xs font-mono font-bold ${
                        subSummary.meetsTarget === null
                          ? 'text-zinc-400'
                          : subSummary.meetsTarget
                            ? 'text-emerald-400'
                            : 'text-red-400'
                      }`}
                    >
                      {formatAttendancePercentage(subSummary.percentage)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400 flex justify-between">
                    <span>
                      {subSummary.total > 0
                        ? `${subSummary.attended}/${subSummary.total} counted`
                        : 'No counted classes'}
                    </span>
                    <span>Target {target.toFixed(0)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Extra Class Modal */}
      <Modal
        open={isExtraOpen}
        onClose={() => setIsExtraOpen(false)}
        title="Add Extra Class (Today Only)"
        subtitle={`Creates a one-time occurrence on ${todayLocal} tagged Extra.`}
      >
        <form onSubmit={handleAddExtra} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Subject *
            </label>
            <select
              required
              value={extraSubjectId}
              onChange={(e) => setExtraSubjectId(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm text-white"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Initial Status
            </label>
            <select
              value={extraStatus}
              onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm font-mono text-white"
            >
              <option value="Pending">Pending</option>
              <option value="Attended">Attended</option>
              <option value="Missed">Missed</option>
              <option value="Off">Off</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
          >
            Add Extra Class
          </button>
        </form>
      </Modal>
    </div>
  );
}

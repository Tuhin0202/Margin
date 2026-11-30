import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Clock,
  Sparkles,
  TrendingUp,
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
import {
  SegmentedTickBar,
  SemiCircleGauge,
  SuperscriptPercent,
} from '../../components/ui/BentoMetrics';
import { NavTab } from '../../components/Sidebar';

interface DashboardViewProps {
  semester: LocalSemester;
  semesters: LocalSemester[];
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
  onSelectSemester: (semesterId: string) => void;
  onNavigate: (tab: NavTab) => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function DashboardView({
  semester,
  semesters,
  subjects,
  occurrences,
  onSelectSemester,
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
        .sort(
          (a, b) =>
            a.orderSnapshot - b.orderSnapshot ||
            a.createdAt.localeCompare(b.createdAt)
        ),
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
    <div className="flex flex-col gap-2">
      {/* Hero Header Strip matching reference top area */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2 px-1 pb-1">
        <div>
          <span className="text-xs font-mono text-text-secondary">
            {semester.name} • {todayLocal} ({semester.timezone})
          </span>
          <h1 className="font-display text-[2.8125rem] md:text-[4.5rem] leading-none tracking-tight text-text-primary mt-1">
            Dashboard
          </h1>
        </div>

        {/* Date Range & Semester Selector Pills (Desktop) */}
        <div className="hidden lg:flex items-center gap-1 flex-wrap">
          <div className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-bg-secondary-surface border border-border-default text-xs font-mono text-text-secondary">
            <Calendar size={13} className="text-text-primary" />
            <span>{semester.startDate}</span>
          </div>
          <div className="inline-flex items-center px-3.5 py-2 rounded-full bg-bg-secondary-surface border border-border-default text-xs font-mono text-text-secondary">
            {semester.endDate}
          </div>
          <select
            aria-label="Active semester"
            value={semester.id}
            onChange={(e) => onSelectSemester(e.target.value)}
            className="px-4 py-2 rounded-full bg-bg-secondary-surface border border-border-default text-xs font-sans font-semibold text-text-primary focus:outline-none focus:border-border-heavy cursor-pointer"
          >
            {semesters.map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.name} ({sem.status === 'archived' ? 'Archived' : 'Active'})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Archived Semester Banner */}
      {semester.status === 'archived' && (
        <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-text-secondary">
          <div className="flex items-center gap-2.5">
            <Archive size={16} className="text-text-primary shrink-0" />
            <span>
              This semester is <strong>Archived</strong>. It remains viewable,
              editable, and exportable. You can reopen it for 24 hours in Settings.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-4 py-2 rounded-full bg-[#111315] text-white font-semibold shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </div>
      )}

      {/* Low Attendance Alert */}
      {overall.meetsTarget === false && (
        <div className="bg-bg-secondary-surface border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-700">
          <div className="flex items-start gap-2.5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-red-600" />
            <div>
              <strong className="uppercase tracking-wider block text-[11px] mb-0.5">
                Below Overall Target ({overallTarget.toFixed(2)}%)
              </strong>
              Overall attendance is{' '}
              <span className="font-mono font-bold text-text-primary">
                {formatAttendancePercentage(overall.percentage)}
              </span>{' '}
              ({overall.attended}/{overall.total} counted classes).
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('what-if')}
            className="px-4 py-2 rounded-full bg-red-600 text-white font-semibold shrink-0 cursor-pointer"
          >
            Plan Recovery
          </button>
        </div>
      )}

      {/* Bento Row 1: Large Overall Attendance + Pending Work Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2">
        {/* Overall Attendance Card */}
        <section className="lg:col-span-7 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-1">
              <span className="w-8 h-8 rounded-md bg-bg-secondary border border-border-default flex items-center justify-center text-text-primary">
                <TrendingUp size={15} />
              </span>
              <div>
                <h2 className="font-sans text-sm font-bold text-text-primary">
                  Overall Attendance
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Off &amp; Pending excluded
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-semibold text-text-secondary">
              Target {overallTarget.toFixed(2)}%
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <SuperscriptPercent percentage={overall.percentage} />
              <div className="text-xs font-mono text-text-secondary">
                {overall.state === 'no_counted_classes'
                  ? 'Mark classes Attended or Missed to begin.'
                  : `${overall.attended} attended • ${overall.missed} missed • ${overall.off} off`}
              </div>
            </div>

            <SemiCircleGauge
              percentage={overall.percentage}
              meetsTarget={overall.meetsTarget}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <SegmentedTickBar
              valuePct={overall.percentage ?? 0}
              targetPct={overallTarget}
            />
            <div className="flex justify-between text-[10px] font-mono text-text-tertiary px-1">
              <span>0%</span>
              <span>Target {overallTarget}%</span>
              <span>100%</span>
            </div>
          </div>
        </section>

        {/* Pending Work Card */}
        <section className="lg:col-span-5 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-1">
              <span className="w-8 h-8 rounded-md bg-bg-secondary border border-border-default flex items-center justify-center text-text-primary">
                <Clock size={15} />
              </span>
              <div>
                <h2 className="font-sans text-sm font-bold text-text-primary">
                  Pending Classes
                </h2>
                <p className="text-[11px] text-text-secondary">
                  Unmarked up to today
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              aria-label="Open Calendar"
              className="w-8 h-8 rounded-full border border-border-default hover:border-border-heavy flex items-center justify-center text-text-primary cursor-pointer"
            >
              <ArrowUpRight size={15} />
            </button>
          </div>

          <div className="flex items-baseline justify-between gap-4">
            <div>
              <div className="text-5xl font-display tabular-nums text-text-primary">
                {pendingDueCount}
              </div>
              <p className="text-xs text-text-secondary mt-1">
                Unresolved Pending class{pendingDueCount === 1 ? '' : 'es'}
              </p>
            </div>
            <div className="text-right font-mono text-xs text-text-secondary">
              <div>
                Today: <span className="text-text-primary font-semibold">{todayOccurrences.length}</span>
              </div>
              <div className="mt-1">
                Subjects: <span className="text-text-primary font-semibold">{subjects.length}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1 pt-2 border-t border-border-default">
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="flex-1 py-2.5 px-4 rounded-full bg-[#111315] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
            >
              Review in Calendar
              <ArrowRight size={13} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('what-if')}
              className="py-2.5 px-4 rounded-full bg-bg-secondary border border-border-default hover:border-border-heavy text-xs font-semibold text-text-primary cursor-pointer"
            >
              What-If
            </button>
          </div>
        </section>
      </div>

      {/* Bento Row 2: Large Today's Classes Card */}
      <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-sans text-xl md:text-2xl font-bold text-text-primary">
              Today&apos;s Classes
            </h2>
            <p className="text-xs text-text-secondary mt-0.5">
              Tap an active status again to revert to Pending.
            </p>
          </div>
          {subjects.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setExtraSubjectId(subjects[0]?.id ?? '');
                setExtraStatus('Pending');
                setIsExtraOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-[#111315] text-white text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
            >
              <Sparkles size={13} />
              Add Extra Class (Today)
            </button>
          )}
        </div>

        {todayOccurrences.length === 0 ? (
          <div className="bg-bg-secondary border border-border-default rounded-lg p-5 text-sm text-text-secondary">
            No classes scheduled for today ({todayLocal}). Configure your weekly
            schedule in <strong>Timetable</strong> or add a one-time{' '}
            <strong>Extra</strong> class.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {todayOccurrences.map((occ, idx) => (
              <OccurrenceCard
                key={occ.id}
                occurrence={occ}
                subject={subjectMap.get(occ.subjectId)}
                orderNumber={idx + 1}
                showBadges={false}
                onToggleStatus={handleToggleStatus}
              />
            ))}
          </div>
        )}
      </section>

      {/* Bento Row 3: Large Subject Attendance Summary Card */}
      <section className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-sans text-xl md:text-2xl font-bold text-text-primary">
            Subject Attendance Summary
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('subjects')}
            className="px-3.5 py-1.5 rounded-full bg-bg-secondary border border-border-default hover:border-border-heavy text-xs font-semibold text-text-primary inline-flex items-center gap-1 cursor-pointer"
          >
            Manage Subjects
            <ArrowUpRight size={13} />
          </button>
        </div>

        {subjects.length === 0 ? (
          <div className="bg-bg-secondary border border-border-default rounded-lg p-5 text-sm text-text-secondary">
            No subjects yet. Head to <strong>Subjects</strong> to add your courses.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {subjects.map((sub) => {
              const target = resolveSubjectTarget(sub, semester);
              const subSummary = calculateAttendanceSummary(
                activeOccurrences.filter((o) => o.subjectId === sub.id),
                target
              );
              return (
                <div
                  key={sub.id}
                  className="bg-bg-secondary border border-border-default rounded-lg p-3.5 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-sans font-bold text-sm text-text-primary truncate">
                      {sub.name}
                    </span>
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${subSummary.meetsTarget === null
                        ? 'text-text-secondary'
                        : subSummary.meetsTarget
                          ? 'text-emerald-700'
                          : 'text-red-600'
                        }`}
                    >
                      {formatAttendancePercentage(subSummary.percentage)}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-text-secondary flex justify-between">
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
              <label
                htmlFor="dash-extra-subject"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Subject *
              </label>
              <select
                id="dash-extra-subject"
                required
                value={extraSubjectId}
                onChange={(e) => setExtraSubjectId(e.target.value)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm text-text-primary"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
          </div>
          <div className="flex flex-col gap-1.5">
              <label
                htmlFor="dash-extra-status"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Initial Status
              </label>
              <select
                id="dash-extra-status"
                value={extraStatus}
                onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm font-mono text-text-primary"
              >
                <option value="Pending">Pending</option>
                <option value="Attended">Attended</option>
                <option value="Missed">Missed</option>
                <option value="Off">Off</option>
              </select>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-[#111315] text-white font-semibold text-xs uppercase tracking-wider hover:opacity-90 cursor-pointer"
          >
            Add Extra Class
          </button>
        </form>
      </Modal>
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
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
  calculateClassesNeeded,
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
import { AddExtraClassDrawer } from '../../components/attendance/AddExtraClassDrawer';
import { OccurrenceCard } from '../../components/attendance/OccurrenceCard';
import { useParticleAction } from '../../components/ui/ParticleButton';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';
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

const TERM_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatTermDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return isoDate;
  }
  const [y, m, d] = parts;
  return TERM_DATE_FORMATTER.format(new Date(Date.UTC(y, m - 1, d)));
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
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const [extraSubjectId, setExtraSubjectId] = useState(subjects[0]?.id ?? '');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('Pending');
  const extraAction = useParticleAction();
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsExtraOpen(false);
  }, [semester.id]);

  useEffect(
    () => () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    },
    []
  );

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
    await extraAction.run(async () => {
      const res = await addExtraOccurrenceToday({
        semesterId: semester.id,
        subjectId: extraSubjectId,
        classDate: todayLocal,
        initialStatus: extraStatus,
      });
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Added Extra class for today (${todayLocal}).`);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => setIsExtraOpen(false), 360);
      return true;
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Hero Header Strip matching reference top area */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2 px-1 pb-1">
        <div>
          <span className="text-xs font-mono text-text-secondary">
            {semester.name} • {todayLocal} ({semester.timezone})
          </span>
          <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
            Dashboard
          </h1>
        </div>

        {/* Date Range Text & Semester Selector (Desktop) */}
        <div className="hidden lg:flex items-center gap-3 flex-wrap">
          <span
            className="text-xs font-sans text-text-secondary px-1"
            title={`Semester dates: ${semester.startDate} to ${semester.endDate}`}
          >
            <span className="text-text-tertiary">Term:</span>{' '}
            <span className="font-medium text-text-primary">
              {formatTermDate(semester.startDate)}
            </span>
            <span className="mx-1.5 text-text-tertiary">→</span>
            <span className="font-medium text-text-primary">
              {formatTermDate(semester.endDate)}
            </span>
          </span>
          <Select
            value={semester.id}
            onValueChange={onSelectSemester}
            items={semesters.map((sem) => ({
              label: `${sem.name} (${sem.status === 'archived' ? 'Archived' : 'Active'})`,
              value: sem.id,
            }))}
          >
            <SelectTrigger
              aria-label="Active semester"
              className="w-auto min-w-[175px] px-4 py-2 rounded-full bg-bg-secondary-surface border-border-default text-xs font-sans font-semibold text-text-primary"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end" className="min-w-[220px]">
              <SelectGroup>
                <SelectLabel>Semesters</SelectLabel>
                {semesters.map((sem) => (
                  <SelectItem key={sem.id} value={sem.id}>
                    {sem.name} ({sem.status === 'archived' ? 'Archived' : 'Active'})
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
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
            className="px-4 py-2 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] font-semibold shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </div>
      )}

      {/* Low Attendance Alert */}
      {overall.meetsTarget === false && (() => {
        const recovery = calculateClassesNeeded(
          overall.attended,
          overall.missed,
          overallTarget
        );
        const targetText =
          overallTarget % 1 === 0
            ? overallTarget.toFixed(0)
            : overallTarget.toFixed(2);
        return (
          <div className="self-start sm:self-end w-fit max-w-full rounded-full bg-red-500/[0.06] dark:bg-red-500/10 border border-red-500/20 px-3 py-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-red-700/90 dark:text-red-300/90">
              <AlertTriangle
                size={12}
                className="shrink-0 text-red-600 dark:text-red-400"
              />
              <span>
                <strong className="font-semibold text-red-900 dark:text-red-200">
                  Below {targetText}%
                </strong>
                {' · '}
                {recovery.possible && recovery.needed !== null
                  ? `attend ${recovery.needed} more to recover`
                  : '100% unrecoverable'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('what-if')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:text-red-900 dark:text-red-300 dark:hover:text-red-100 hover:underline underline-offset-4 shrink-0 cursor-pointer"
            >
              Plan recovery
              <ArrowRight size={11} />
            </button>
          </div>
        );
      })()}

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
              percentage={
                overall.total > 0
                  ? (100 * overall.missed) / overall.total
                  : null
              }
              meetsTarget={overall.meetsTarget}
              label="Missed"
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
              className="flex-1 py-2.5 px-4 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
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
                extraAction.reset();
                setExtraSubjectId(subjects[0]?.id ?? '');
                setExtraStatus('Pending');
                setShowExtraDetails(false);
                setIsExtraOpen(true);
              }}
              className="px-4 py-2 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] text-xs font-semibold flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
            >
              <Sparkles size={13} />
              Add Extra Class (Today)
            </button>
          )}
        </div>

        {todayOccurrences.length === 0 ? (
          <EmptyState
            surface="embedded"
            compact
            icon={<CalendarDays size={15} />}
            title={`No classes scheduled for today (${todayLocal})`}
            description="Configure your weekly schedule in Timetable or add a one-time Extra class."
            primaryAction={{
              label: 'Open Timetable',
              icon: <ArrowUpRight size={13} />,
              onClick: () => onNavigate('timetable'),
            }}
            secondaryAction={
              subjects.length > 0
                ? {
                    label: 'Log extra class',
                    icon: <Sparkles size={13} />,
                    onClick: () => {
                      extraAction.reset();
                      setExtraSubjectId(subjects[0]?.id ?? '');
                      setExtraStatus('Pending');
                      setShowExtraDetails(false);
                      setIsExtraOpen(true);
                    },
                  }
                : undefined
            }
          />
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
          <EmptyState
            surface="embedded"
            compact
            icon={<BookOpen size={15} />}
            title="No subjects yet"
            description="Head to Subjects to add your courses and set attendance targets."
            primaryAction={{
              label: 'Add Subjects',
              icon: <ArrowUpRight size={13} />,
              onClick: () => onNavigate('subjects'),
            }}
          />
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
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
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

      {/* Add Extra Class (Smooth Drawer on mobile, Modal on desktop) */}
      <AddExtraClassDrawer
        open={isExtraOpen}
        onOpenChange={setIsExtraOpen}
        expanded={showExtraDetails}
        onExpandedChange={setShowExtraDetails}
        todayLocal={todayLocal}
        timezone={semester.timezone}
        subjects={subjects}
        subjectId={extraSubjectId}
        onSubjectIdChange={setExtraSubjectId}
        status={extraStatus}
        onStatusChange={setExtraStatus}
        actionStatus={extraAction.status}
        onSubmit={handleAddExtra}
        idPrefix="dash"
      />
    </div>
  );
}

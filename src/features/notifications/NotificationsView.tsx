import { useMemo } from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  CheckCircle2,
  Clock,
  ArrowRight,
} from 'lucide-react';
import {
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
import {
  evaluateSemesterLifecycle,
  getLocalDateInTimezone,
} from '../../domain/semester/lifecycle';
import { NavTab } from '../../components/Sidebar';

interface NotificationsViewProps {
  semester: LocalSemester | null;
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
  onNavigate: (tab: NavTab) => void;
}

export default function NotificationsView({
  semester,
  subjects,
  occurrences,
  onNavigate,
}: NotificationsViewProps) {
  const alerts = useMemo(() => {
    if (!semester) return [];
    const list: {
      id: string;
      tone: 'warning' | 'danger' | 'info';
      title: string;
      body: string;
      ctaLabel: string;
      targetTab: NavTab;
    }[] = [];

    const todayLocal = getLocalDateInTimezone(semester.timezone);
    const activeIds = new Set(subjects.map((s) => s.id));
    const activeOccs = occurrences.filter((o) => activeIds.has(o.subjectId));

    const pendingDue = activeOccs.filter(
      (o) => o.status === 'Pending' && o.classDate <= todayLocal
    ).length;

    if (pendingDue > 0) {
      list.push({
        id: 'pending-due',
        tone: 'warning',
        title: `${pendingDue} Pending class${pendingDue === 1 ? '' : 'es'} up to today`,
        body: `Review and mark unresolved Pending occurrences in ${semester.name}. Pending classes do not affect calculations until marked.`,
        ctaLabel: 'Review in Calendar',
        targetTab: 'calendar',
      });
    }

    const overall = calculateSemesterOverall(subjects, activeOccs, semester);
    const overallTarget = resolveOverallTarget(semester);
    if (overall.meetsTarget === false) {
      list.push({
        id: 'overall-low',
        tone: 'danger',
        title: `Overall attendance below ${overallTarget.toFixed(2)}%`,
        body: `Currently at ${formatAttendancePercentage(overall.percentage)} (${overall.attended}/${overall.total} counted classes).`,
        ctaLabel: 'Open What-If',
        targetTab: 'what-if',
      });
    }

    for (const sub of subjects) {
      const target = resolveSubjectTarget(sub, semester);
      const summary = calculateAttendanceSummary(
        activeOccs.filter((o) => o.subjectId === sub.id),
        target
      );
      if (summary.meetsTarget === false) {
        list.push({
          id: `sub-low-${sub.id}`,
          tone: 'danger',
          title: `${sub.name} is below ${target.toFixed(0)}%`,
          body: `Current attendance is ${formatAttendancePercentage(summary.percentage)} (${summary.attended}/${summary.total} counted).`,
          ctaLabel: 'View Subjects',
          targetTab: 'subjects',
        });
      }
    }

    const lifecycle = evaluateSemesterLifecycle(semester);
    if (semester.status === 'archived') {
      list.push({
        id: 'sem-archived',
        tone: 'info',
        title: `${semester.name} is Archived`,
        body: 'Archived semesters remain viewable, editable, and exportable. You can reopen it for 24 hours in Settings.',
        ctaLabel: 'Open Settings',
        targetTab: 'settings',
      });
    } else if (lifecycle.autoArchiveAt) {
      list.push({
        id: 'sem-reopened',
        tone: 'info',
        title: `${semester.name} is in a 24-hour Reopen window`,
        body: `It will automatically re-archive at ${new Date(lifecycle.autoArchiveAt).toLocaleString()}.`,
        ctaLabel: 'Manage in Settings',
        targetTab: 'settings',
      });
    }

    return list;
  }, [semester, subjects, occurrences]);

  return (
    <div className="flex flex-col gap-2">
      <div className="px-1 pb-1">
        <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
          Reminders &amp; Alerts
        </span>
        <h1 className="font-page-title text-[1.875rem] sm:text-[2.5rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
          Notifications
        </h1>
      </div>

      {alerts.length === 0 ? (
        <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-8 flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-lg bg-[#86EFAC]/40 flex items-center justify-center text-text-primary">
            <CheckCircle2 size={22} />
          </div>
          <h2 className="font-sans text-lg font-bold text-text-primary">
            All caught up
          </h2>
          <p className="text-xs text-text-secondary max-w-md">
            No pending catch-up classes or low-attendance alerts right now. More
            notification preferences and history will be added in v2.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {alerts.map((item) => {
            const Icon =
              item.tone === 'warning'
                ? Clock
                : item.tone === 'danger'
                  ? AlertTriangle
                  : item.id === 'sem-archived'
                    ? Archive
                    : Bell;
            const iconClass =
              item.tone === 'danger'
                ? 'bg-red-50 text-red-600 border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-500/35'
                : item.tone === 'warning'
                  ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-500/35'
                  : 'bg-bg-secondary text-text-primary border-border-default';

            return (
              <div
                key={item.id}
                className="bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${iconClass}`}
                  >
                    <Icon size={17} />
                  </div>
                  <div>
                    <h2 className="font-sans text-base font-bold text-text-primary">
                      {item.title}
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.targetTab)}
                  className="px-4 py-2 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-center hover:opacity-90 cursor-pointer"
                >
                  {item.ctaLabel}
                  <ArrowRight size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

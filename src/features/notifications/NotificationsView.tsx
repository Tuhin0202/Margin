import { useMemo } from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  CheckCircle2,
  Clock,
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
import { EmptyState } from '../../components/ui/EmptyState';
import {
  NotificationStack,
  type StackNotification,
} from '../../components/ui/NotificationStack';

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
      timeLabel: string;
      appLabel: string;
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
        appLabel: 'Catch-up',
        timeLabel: 'Today',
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
        appLabel: 'Overall',
        timeLabel: `${overallTarget.toFixed(0)}% goal`,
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
        target,
        sub
      );
      if (summary.meetsTarget === false) {
        list.push({
          id: `sub-low-${sub.id}`,
          tone: 'danger',
          appLabel: 'Subject',
          timeLabel: `${target.toFixed(0)}% goal`,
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
        appLabel: 'Semester',
        timeLabel: 'Archived',
        title: `${semester.name} is Archived`,
        body: 'Archived semesters remain viewable, editable, and exportable. You can reopen it for 24 hours in Settings.',
        ctaLabel: 'Open Settings',
        targetTab: 'settings',
      });
    } else if (lifecycle.autoArchiveAt) {
      list.push({
        id: 'sem-reopened',
        tone: 'info',
        appLabel: 'Semester',
        timeLabel: '24h window',
        title: `${semester.name} is in a 24-hour Reopen window`,
        body: `It will automatically re-archive at ${new Date(lifecycle.autoArchiveAt).toLocaleString()}.`,
        ctaLabel: 'Manage in Settings',
        targetTab: 'settings',
      });
    }

    return list;
  }, [semester, subjects, occurrences]);

  const stackNotifications = useMemo<StackNotification[]>(
    () =>
      alerts.map((item) => {
        const Icon =
          item.tone === 'warning'
            ? Clock
            : item.tone === 'danger'
              ? AlertTriangle
              : item.id === 'sem-archived'
                ? Archive
                : Bell;
        const iconTileClass =
          item.tone === 'danger'
            ? 'bg-red-500 text-white'
            : item.tone === 'warning'
              ? 'bg-amber-500 text-white'
              : 'bg-sky-500 text-white';

        return {
          id: item.id,
          app: item.appLabel,
          title: item.title,
          body: item.body,
          time: item.timeLabel,
          icon: (
            <span
              className={`flex size-8 items-center justify-center rounded-lg ${iconTileClass}`}
            >
              <Icon className="size-4" />
            </span>
          ),
          actionLabel: item.ctaLabel,
          onAction: () => onNavigate(item.targetTab),
        };
      }),
    [alerts, onNavigate]
  );

  const emptyStateNode = (
    <EmptyState
      surface="card"
      icon={<CheckCircle2 size={16} />}
      title="All caught up"
      description="No pending catch-up classes or low-attendance alerts right now. More notification preferences and history will be added in v2."
    />
  );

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
        emptyStateNode
      ) : (
        <NotificationStack
          notifications={stackNotifications}
          heading="Active Alerts"
          emptyState={emptyStateNode}
          className="max-w-2xl"
        />
      )}
    </div>
  );
}

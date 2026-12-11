import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, WifiOff, X } from 'lucide-react';
import Sidebar from './components/Sidebar';
import {
  type AppRoute,
  getRouteDocumentTitle,
  isAppRoute,
  type NavigationHistoryState,
  type NavTab,
  pathToRoute,
  tabToPath,
} from './lib/navigation';
import { Toaster, usePromiseToast } from './components/ui/PromiseToast';
import { useMarginData } from './hooks/useMarginData';
import { db } from './data/local/db';
import {
  ensureDefaultTimezone,
  setActiveSemesterId,
} from './data/local/repositories/settingsRepo';
import { syncSemesterLifecycles } from './data/local/repositories/semesterRepo';
import { purgeExpiredTrash } from './data/local/repositories/trashRepo';
import { downloadSemesterCsv } from './services/csv/exporter';
import { checkAndMarkDailyReminder } from './services/reminders/catchUpReminder';
import { getLocalDateInTimezone } from './domain/semester/lifecycle';
import { calculateSemesterOverall } from './domain/attendance/calculations';
import OnboardingView from './features/onboarding/OnboardingView';
import DashboardView from './features/dashboard/DashboardView';
import CalendarView from './features/calendar/CalendarView';
import SubjectsView from './features/subjects/SubjectsView';
import TimetableView from './features/timetable/TimetableView';
import WhatIfView from './features/what-if/WhatIfView';
import SettingsView from './features/settings/SettingsView';
import TrashView from './features/trash/TrashView';
import ProfileView from './features/profile/ProfileView';
import NotificationsView from './features/notifications/NotificationsView';
import NotFoundView from './features/not-found/NotFoundView';

function getInitialHistoryEntry(): NavigationHistoryState {
  if (typeof window === 'undefined') {
    return { tab: 'dashboard' };
  }
  const state = window.history.state as Partial<NavigationHistoryState> | null;
  if (state && isAppRoute(state.tab)) {
    return {
      tab: state.tab,
      subjectId: state.subjectId ?? null,
      date: state.date ?? null,
    };
  }
  return { tab: pathToRoute(window.location.pathname) };
}

export default function App() {
  const initialHistory = useMemo(() => getInitialHistoryEntry(), []);
  const [activeTab, setActiveTab] = useState<AppRoute>(initialHistory.tab);
  const activeTabRef = useRef<AppRoute>(activeTab);
  activeTabRef.current = activeTab;
  const [notFoundPath, setNotFoundPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  const toaster = usePromiseToast();
  const { notifyError, notifySuccess, clear: clearToasts, show: showToast } = toaster;
  const [reminderBanner, setReminderBanner] = useState<{
    pendingCount: number;
    localDate: string;
  } | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [requestedSubjectId, setRequestedSubjectId] = useState<string | null>(
    initialHistory.subjectId ?? null
  );
  const [requestedDate, setRequestedDate] = useState<string | null>(
    initialHistory.date ?? null
  );

  const reminderCheckedForSemesterRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const state = window.history.state as Partial<NavigationHistoryState> | null;
    if (initialHistory.tab === 'not-found') {
      const currentPath = window.location.pathname || '/';
      setNotFoundPath(currentPath);
      if (!state || !isAppRoute(state.tab)) {
        window.history.replaceState(
          initialHistory,
          '',
          currentPath + window.location.search
        );
      }
      document.title = getRouteDocumentTitle('not-found');
      return;
    }
    const targetPath = tabToPath(initialHistory.tab);
    if (!state || !isAppRoute(state.tab) || window.location.pathname !== targetPath) {
      window.history.replaceState(initialHistory, '', targetPath);
    }
    document.title = getRouteDocumentTitle(initialHistory.tab);
  }, [initialHistory]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as Partial<NavigationHistoryState> | null;
      const nextRoute =
        state && isAppRoute(state.tab)
          ? state.tab
          : pathToRoute(window.location.pathname);
      activeTabRef.current = nextRoute;
      setActiveTab(nextRoute);
      if (nextRoute === 'not-found') {
        setNotFoundPath(window.location.pathname || '/');
      }
      setRequestedSubjectId(state?.subjectId ?? null);
      setRequestedDate(state?.date ?? null);
      document.title = getRouteDocumentTitle(nextRoute);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToTab = useCallback(
    (
      nextTab: NavTab,
      options?: {
        replace?: boolean;
        subjectId?: string | null;
        date?: string | null;
      }
    ) => {
      const nextSubjectId = options?.subjectId ?? null;
      const nextDate = options?.date ?? null;
      if (
        !options?.replace &&
        nextTab === activeTabRef.current &&
        nextSubjectId === null &&
        nextDate === null
      ) {
        return;
      }

      activeTabRef.current = nextTab;
      setActiveTab(nextTab);
      setRequestedSubjectId(nextSubjectId);
      setRequestedDate(nextDate);

      if (typeof window !== 'undefined') {
        const nextState: NavigationHistoryState = {
          tab: nextTab,
          ...(nextSubjectId ? { subjectId: nextSubjectId } : {}),
          ...(nextDate ? { date: nextDate } : {}),
        };
        const targetPath = tabToPath(nextTab);
        if (options?.replace) {
          window.history.replaceState(nextState, '', targetPath);
        } else {
          window.history.pushState(nextState, '', targetPath);
        }
        document.title = getRouteDocumentTitle(nextTab);
      }
    },
    []
  );

  const {
    semesters,
    trashedSemesters,
    trashedSubjects,
    activeSemester,
    subjects,
    recurringSlots,
    occurrences,
    attendanceHistory,
    defaultTimezone,
    studentName,
    hasStudentName,
  } = useMarginData();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureDefaultTimezone(db);
      const lifecycleRes = await syncSemesterLifecycles(db);
      if (!cancelled && !lifecycleRes.ok) {
        notifyError(lifecycleRes.message);
      }
      const trashRes = await purgeExpiredTrash(db);
      if (!cancelled && !trashRes.ok) {
        notifyError(trashRes.message);
      }
    })();

    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [notifyError]);

  useEffect(() => {
    if (!activeSemester) return;
    if (reminderCheckedForSemesterRef.current === activeSemester.id) return;
    if (occurrences.length === 0) return;

    reminderCheckedForSemesterRef.current = activeSemester.id;
    checkAndMarkDailyReminder(activeSemester, subjects, occurrences, db).then(
      (res) => {
        if (res.show) {
          setReminderBanner({
            pendingCount: res.pendingCount,
            localDate: res.localDate,
          });
        }
      }
    );
  }, [activeSemester, subjects, occurrences]);

  const notificationCount = useMemo(() => {
    if (!activeSemester) return 0;
    const todayLocal = getLocalDateInTimezone(activeSemester.timezone);
    const activeIds = new Set(subjects.map((s) => s.id));
    const activeOccs = occurrences.filter((o) => activeIds.has(o.subjectId));
    let count = 0;
    if (
      activeOccs.some(
        (o) => o.status === 'Pending' && o.classDate <= todayLocal
      )
    ) {
      count += 1;
    }
    const overall = calculateSemesterOverall(subjects, activeOccs, activeSemester);
    if (overall.meetsTarget === false) count += 1;
    return count;
  }, [activeSemester, subjects, occurrences]);

  const handleSelectSemester = async (semesterId: string) => {
    reminderCheckedForSemesterRef.current = null;
    const res = await setActiveSemesterId(semesterId, db);
    if (!res.ok) notifyError(res.message);
  };

  const handleExportCsv = async (semesterId: string) => {
    const targetSem = semesters.find((s) => s.id === semesterId);
    if (!targetSem) {
      notifyError('Semester not found for export.');
      return;
    }
    await showToast(
      async (report) => {
        const [semSubjects, semOccs] = await Promise.all([
          db.subjects.where('semesterId').equals(semesterId).toArray(),
          db.occurrences.where('semesterId').equals(semesterId).toArray(),
        ]);
        report(semOccs.length);
        downloadSemesterCsv(targetSem, semSubjects, semOccs);
        return targetSem.name;
      },
      {
        loading: 'Exporting CSV',
        success: (name) => ['CSV exported', name],
        error: (err) => [
          'Export failed',
          err instanceof Error ? err.message : 'Unable to export CSV',
        ],
      }
    );
  };

  const handleQuickJumpSubject = (subjectId: string) => {
    navigateToTab('subjects', { subjectId });
  };

  const handleQuickJumpDate = (dateStr: string) => {
    navigateToTab('calendar', { date: dateStr });
  };

  const trashCount = trashedSemesters.length + trashedSubjects.length;

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={navigateToTab}
        semesters={semesters}
        activeSemester={activeSemester}
        subjects={subjects}
        studentName={studentName}
        onSelectSemester={handleSelectSemester}
        onQuickJumpSubject={handleQuickJumpSubject}
        onQuickJumpDate={handleQuickJumpDate}
        onExportCsv={
          activeSemester ? () => handleExportCsv(activeSemester.id) : undefined
        }
        trashCount={trashCount}
        notificationCount={notificationCount}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-2.5 md:px-4 pt-17 lg:pt-19 pb-22 lg:pb-6 flex flex-col gap-2 min-w-0">
        {isOffline && (
          <div className="bg-bg-secondary-surface border border-border-default rounded-xl px-4 py-3 flex items-center gap-2 text-xs font-mono text-text-secondary">
            <WifiOff size={14} className="text-amber-600 shrink-0" />
            <span>
              Offline mode — you can continue marking attendance and exporting CSVs.
            </span>
          </div>
        )}

        {reminderBanner && activeSemester && (
          <div className="bg-bg-secondary-surface border border-amber-300 dark:border-amber-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
              <Bell size={15} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                Catch-up reminder ({reminderBanner.localDate}): You have{' '}
                <strong>{reminderBanner.pendingCount}</strong> unresolved Pending
                class{reminderBanner.pendingCount === 1 ? '' : 'es'} up to today.
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setReminderBanner(null);
                  navigateToTab('calendar');
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] font-semibold text-[11px] uppercase tracking-wider cursor-pointer"
              >
                Review Pending
              </button>
              <button
                type="button"
                onClick={() => setReminderBanner(null)}
                aria-label="Dismiss reminder"
                className="p-1.5 text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'not-found' ? (
          <NotFoundView
            pathname={notFoundPath}
            onGoHome={() => navigateToTab('dashboard')}
            onGoBack={
              typeof window !== 'undefined' && window.history.length > 1
                ? () => window.history.back()
                : undefined
            }
          />
        ) : activeTab === 'profile' ? (
          <ProfileView
            studentName={studentName}
            onError={notifyError}
            onNotice={notifySuccess}
          />
        ) : activeTab === 'notifications' ? (
          <NotificationsView
            semester={activeSemester}
            subjects={subjects}
            occurrences={occurrences}
            onNavigate={navigateToTab}
          />
        ) : activeTab === 'trash' ? (
          <TrashView
            trashedSubjects={trashedSubjects}
            trashedSemesters={trashedSemesters}
            allSemesters={semesters}
            onError={notifyError}
            onNotice={notifySuccess}
          />
        ) : activeTab === 'settings' && semesters.length > 0 ? (
          <SettingsView
            semesters={semesters}
            activeSemester={activeSemester}
            defaultTimezone={defaultTimezone}
            studentName={studentName}
            onSelectSemester={handleSelectSemester}
            onExportCsv={handleExportCsv}
            onResetAllData={() => {
              reminderCheckedForSemesterRef.current = null;
              setReminderBanner(null);
              clearToasts();
              navigateToTab('dashboard', { replace: true });
              notifySuccess('All data erased');
            }}
            onError={notifyError}
            onNotice={notifySuccess}
          />
        ) : !activeSemester ? (
          <OnboardingView
            defaultTimezone={defaultTimezone}
            hasStudentName={hasStudentName}
            onError={notifyError}
          />
        ) : (
          <>
            {activeTab === 'dashboard' && (
              <DashboardView
                semester={activeSemester}
                semesters={semesters}
                subjects={subjects}
                occurrences={occurrences}
                onSelectSemester={handleSelectSemester}
                onNavigate={navigateToTab}
                onError={notifyError}
                onNotice={notifySuccess}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarView
                semester={activeSemester}
                subjects={subjects}
                occurrences={occurrences}
                attendanceHistory={attendanceHistory}
                requestedDate={requestedDate}
                onError={notifyError}
                onNotice={notifySuccess}
              />
            )}

            {activeTab === 'subjects' && (
              <SubjectsView
                semester={activeSemester}
                subjects={subjects}
                occurrences={occurrences}
                attendanceHistory={attendanceHistory}
                requestedSubjectId={requestedSubjectId}
                onError={notifyError}
                onNotice={notifySuccess}
              />
            )}

            {activeTab === 'timetable' && (
              <TimetableView
                semester={activeSemester}
                subjects={subjects}
                slots={recurringSlots}
                onError={notifyError}
                onNotice={notifySuccess}
              />
            )}

            {activeTab === 'what-if' && (
              <WhatIfView
                semester={activeSemester}
                subjects={subjects}
                occurrences={occurrences}
              />
            )}
          </>
        )}
      </main>
      <Toaster toaster={toaster} />
    </div>
  );
}

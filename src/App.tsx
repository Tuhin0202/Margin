import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bell, CheckCircle, WifiOff, X } from 'lucide-react';
import Sidebar, { NavTab } from './components/Sidebar';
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

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [reminderBanner, setReminderBanner] = useState<{
    pendingCount: number;
    localDate: string;
  } | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [requestedSubjectId, setRequestedSubjectId] = useState<string | null>(null);
  const [requestedDate, setRequestedDate] = useState<string | null>(null);

  const reminderCheckedForSemesterRef = useRef<string | null>(null);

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
  } = useMarginData();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await ensureDefaultTimezone(db);
      const lifecycleRes = await syncSemesterLifecycles(db);
      if (!cancelled && !lifecycleRes.ok) {
        setErrorBanner(lifecycleRes.message);
      }
      const trashRes = await purgeExpiredTrash(db);
      if (!cancelled && !trashRes.ok) {
        setErrorBanner(trashRes.message);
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
  }, []);

  useEffect(() => {
    if (!noticeBanner) return;
    const timer = setTimeout(() => setNoticeBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [noticeBanner]);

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
    if (!res.ok) setErrorBanner(res.message);
  };

  const handleExportCsv = async (semesterId: string) => {
    const targetSem = semesters.find((s) => s.id === semesterId);
    if (!targetSem) {
      setErrorBanner('Semester not found for export.');
      return;
    }
    const [semSubjects, semOccs] = await Promise.all([
      db.subjects.where('semesterId').equals(semesterId).toArray(),
      db.occurrences.where('semesterId').equals(semesterId).toArray(),
    ]);
    downloadSemesterCsv(targetSem, semSubjects, semOccs);
    setNoticeBanner(`Exported CSV for "${targetSem.name}" offline.`);
  };

  const handleQuickJumpSubject = (subjectId: string) => {
    setRequestedSubjectId(subjectId);
    setActiveTab('subjects');
  };

  const handleQuickJumpDate = (dateStr: string) => {
    setRequestedDate(dateStr);
    setActiveTab('calendar');
  };

  const trashCount = trashedSemesters.length + trashedSubjects.length;

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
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

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-2.5 md:px-4 pt-17 lg:pt-19 pb-20 lg:pb-6 flex flex-col gap-2 min-w-0">
        {isOffline && (
          <div className="bg-bg-secondary-surface border border-border-default rounded-xl px-4 py-3 flex items-center gap-2 text-xs font-mono text-text-secondary">
            <WifiOff size={14} className="text-amber-600 shrink-0" />
            <span>
              Offline mode — you can continue marking attendance and exporting CSVs.
            </span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start justify-between gap-2 text-xs text-red-800 dark:bg-red-950/50 dark:border-red-500/35 dark:text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setErrorBanner(null)}
              className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-200 cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {noticeBanner && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start justify-between gap-2 text-xs text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-500/35 dark:text-emerald-200"
          >
            <div className="flex items-center gap-2">
              <CheckCircle size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{noticeBanner}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setNoticeBanner(null)}
              className="text-emerald-700 hover:text-emerald-950 dark:text-emerald-400 dark:hover:text-emerald-200 cursor-pointer"
            >
              <X size={15} />
            </button>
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
                  setActiveTab('calendar');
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

        {activeTab === 'profile' ? (
          <ProfileView
            studentName={studentName}
            onError={setErrorBanner}
            onNotice={setNoticeBanner}
          />
        ) : activeTab === 'notifications' ? (
          <NotificationsView
            semester={activeSemester}
            subjects={subjects}
            occurrences={occurrences}
            onNavigate={setActiveTab}
          />
        ) : activeTab === 'trash' ? (
          <TrashView
            trashedSubjects={trashedSubjects}
            trashedSemesters={trashedSemesters}
            allSemesters={semesters}
            onError={setErrorBanner}
            onNotice={setNoticeBanner}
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
              setErrorBanner(null);
              setActiveTab('dashboard');
              setNoticeBanner('All local data erased.');
            }}
            onError={setErrorBanner}
            onNotice={setNoticeBanner}
          />
        ) : !activeSemester ? (
          <OnboardingView
            defaultTimezone={defaultTimezone}
            onError={setErrorBanner}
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
                onNavigate={setActiveTab}
                onError={setErrorBanner}
                onNotice={setNoticeBanner}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarView
                semester={activeSemester}
                subjects={subjects}
                occurrences={occurrences}
                attendanceHistory={attendanceHistory}
                requestedDate={requestedDate}
                onError={setErrorBanner}
                onNotice={setNoticeBanner}
              />
            )}

            {activeTab === 'subjects' && (
              <SubjectsView
                semester={activeSemester}
                subjects={subjects}
                occurrences={occurrences}
                attendanceHistory={attendanceHistory}
                requestedSubjectId={requestedSubjectId}
                onError={setErrorBanner}
                onNotice={setNoticeBanner}
              />
            )}

            {activeTab === 'timetable' && (
              <TimetableView
                semester={activeSemester}
                subjects={subjects}
                slots={recurringSlots}
                onError={setErrorBanner}
                onNotice={setNoticeBanner}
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
    </div>
  );
}

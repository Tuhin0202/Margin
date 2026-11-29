import React, { useEffect, useRef, useState } from 'react';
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
import OnboardingView from './features/onboarding/OnboardingView';
import DashboardView from './features/dashboard/DashboardView';
import CalendarView from './features/calendar/CalendarView';
import SubjectsView from './features/subjects/SubjectsView';
import TimetableView from './features/timetable/TimetableView';
import WhatIfView from './features/what-if/WhatIfView';
import SettingsView from './features/settings/SettingsView';
import TrashView from './features/trash/TrashView';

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
  } = useMarginData();

  // Boot maintenance: timezone detection, semester lifecycle sweep, 90-day Trash purge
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

  // Auto-dismiss notice banner after 5 seconds
  useEffect(() => {
    if (!noticeBanner) return;
    const timer = setTimeout(() => setNoticeBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [noticeBanner]);

  // Daily catch-up reminder check (at most once per local calendar day)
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

  const trashCount = trashedSemesters.length + trashedSubjects.length;

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col lg:flex-row relative">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#303030_1px,transparent_1px),linear-gradient(to_bottom,#303030_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-[0.12] pointer-events-none" />

      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        semesters={semesters}
        activeSemester={activeSemester}
        onSelectSemester={handleSelectSemester}
        trashCount={trashCount}
      />

      <main className="flex-1 lg:ml-[280px] mt-14 lg:mt-0 p-4 md:p-8 lg:p-10 pb-24 lg:pb-12 min-h-screen flex flex-col gap-5 z-10 min-w-0">
        {/* Offline status pill */}
        {isOffline && (
          <div className="bg-bg-secondary-surface border border-border-default rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs font-mono text-zinc-300">
            <WifiOff size={14} className="text-amber-400 shrink-0" />
            <span>
              Offline mode — you can continue marking attendance and exporting CSVs.
            </span>
          </div>
        )}

        {/* Storage / Validation Error Banner */}
        {errorBanner && (
          <div
            role="alert"
            className="bg-red-950/50 border border-red-500/40 rounded-xl p-4 flex items-start justify-between gap-3 text-xs text-red-200"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setErrorBanner(null)}
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Success / Notice Banner */}
        {noticeBanner && (
          <div
            role="status"
            className="bg-emerald-950/35 border border-emerald-500/30 rounded-xl p-3.5 flex items-start justify-between gap-3 text-xs text-emerald-200"
          >
            <div className="flex items-center gap-2">
              <CheckCircle size={15} className="text-emerald-400 shrink-0" />
              <span>{noticeBanner}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notice"
              onClick={() => setNoticeBanner(null)}
              className="text-emerald-300 hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Daily Catch-Up Reminder (max once per local calendar day) */}
        {reminderBanner && activeSemester && (
          <div className="bg-bg-secondary-surface border border-amber-500/35 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 text-amber-200">
              <Bell size={15} className="text-amber-400 shrink-0 mt-0.5" />
              <span>
                Catch-up reminder ({reminderBanner.localDate}): You have{' '}
                <strong>{reminderBanner.pendingCount}</strong> unresolved Pending
                class{reminderBanner.pendingCount === 1 ? '' : 'es'} up to today.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setReminderBanner(null);
                  setActiveTab('calendar');
                }}
                className="px-3 py-1.5 rounded-lg bg-white text-black font-bold text-[11px] uppercase tracking-wider cursor-pointer"
              >
                Review Pending
              </button>
              <button
                type="button"
                onClick={() => setReminderBanner(null)}
                aria-label="Dismiss reminder"
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Main Screen Router */}
        {activeTab === 'trash' ? (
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
            onSelectSemester={handleSelectSemester}
            onExportCsv={handleExportCsv}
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
                subjects={subjects}
                occurrences={occurrences}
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

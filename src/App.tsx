/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  X, 
  User, 
  Settings, 
  CheckCircle, 
  Flame, 
  AlertTriangle,
  LogOut,
  Info
} from 'lucide-react';
import Sidebar from './components/Sidebar';
import DashboardTab from './components/DashboardTab';
import SubjectsTab from './components/SubjectsTab';
import CalculatorTab from './components/CalculatorTab';
import TimetableTab from './components/TimetableTab';
import CalendarTab from './components/CalendarTab';
import { Subject, ClassSchedule, HistoricalLog, StudentProfile } from './types';
import { 
  INITIAL_PROFILE, 
  INITIAL_SUBJECTS, 
  INITIAL_TODAY_CLASSES, 
  INITIAL_HISTORICAL_LOGS 
} from './initialData';

export default function App() {
  // Navigation State
  const [activeTab, setActiveTab] = useState<'dashboard' | 'subjects' | 'timetable' | 'calculator' | 'calendar'>('dashboard');

  // Core Database States (persisted in LocalStorage)
  const [profile, setProfile] = useState<StudentProfile>(() => {
    const saved = localStorage.getItem('at_profile');
    return saved ? JSON.parse(saved) : INITIAL_PROFILE;
  });

  const [subjects, setSubjects] = useState<Subject[]>(() => {
    const saved = localStorage.getItem('at_subjects');
    return saved ? JSON.parse(saved) : INITIAL_SUBJECTS;
  });

  const [todayClasses, setTodayClasses] = useState<ClassSchedule[]>(() => {
    const saved = localStorage.getItem('at_todayClasses');
    return saved ? JSON.parse(saved) : INITIAL_TODAY_CLASSES;
  });

  const [historicalLogs, setHistoricalLogs] = useState<HistoricalLog[]>(() => {
    const saved = localStorage.getItem('at_historicalLogs');
    return saved ? JSON.parse(saved) : INITIAL_HISTORICAL_LOGS;
  });

  // Modal Dialog UI States
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  // Sync to LocalStorage whenever variables change
  useEffect(() => {
    localStorage.setItem('at_profile', JSON.stringify(profile));
  }, [profile]);

  useEffect(() => {
    localStorage.setItem('at_subjects', JSON.stringify(subjects));
  }, [subjects]);

  useEffect(() => {
    localStorage.setItem('at_todayClasses', JSON.stringify(todayClasses));
  }, [todayClasses]);

  useEffect(() => {
    localStorage.setItem('at_historicalLogs', JSON.stringify(historicalLogs));
  }, [historicalLogs]);

  // Reactive derived state calculations!
  // To keep state safe and elegant, we compute LIVE held and attended hours per subject
  // depending on today's logs:
  const liveSubjects = subjects.map(sub => {
    const todayClass = todayClasses.find(c => c.subjectId === sub.id);
    let extraHeld = 0;
    let extraAttended = 0;

    if (todayClass) {
      if (todayClass.status === 'attended') {
        extraHeld = 1;
        extraAttended = 1;
      } else if (todayClass.status === 'missed') {
        extraHeld = 1;
        extraAttended = 0;
      }
    }

    return {
      ...sub,
      held: sub.held + extraHeld,
      attended: sub.attended + extraAttended
    };
  });

  // Compute live overall attendance average
  const totalHeld = liveSubjects.reduce((acc, s) => acc + s.held, 0);
  const totalAttended = liveSubjects.reduce((acc, s) => acc + s.attended, 0);
  const overallPercent = totalHeld > 0 ? (totalAttended / totalHeld) * 100 : 78.70;

  // Marked classes counts for Today checklist
  const totalTodayClassesCount = todayClasses.length;
  const completedTodayClassesCount = todayClasses.filter(c => c.status !== 'unmarked').length;

  // Action Updaters
  const handleUpdateClassStatus = (classId: string, status: ClassSchedule['status']) => {
    setTodayClasses(prev => prev.map(c => c.id === classId ? { ...c, status } : c));
  };

  const handleAddSubject = (newSub: Omit<Subject, 'id'>) => {
    const subjectWithId: Subject = {
      ...newSub,
      id: `sub-${Date.now()}`
    };
    setSubjects(prev => [...prev, subjectWithId]);
  };

  const handleUpdateSubjectHours = (subjectId: string, held: number, attended: number) => {
    setSubjects(prev => prev.map(s => s.id === subjectId ? { ...s, held, attended } : s));
  };

  const handleUpdateSubject = (updatedSub: Subject) => {
    setSubjects(prev => prev.map(s => s.id === updatedSub.id ? updatedSub : s));
  };

  const handleDeleteSubject = (subjectId: string) => {
    setSubjects(prev => prev.filter(s => s.id !== subjectId));
    // Also remove any associated classes scheduled for today
    setTodayClasses(prev => prev.filter(c => c.subjectId !== subjectId));
  };

  const handleUpdateProfile = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const updated: StudentProfile = {
      name: String(formData.get('profile_name')) || profile.name,
      idCode: String(formData.get('profile_id')) || profile.idCode,
      level: String(formData.get('profile_level')) || profile.level,
      streakDays: Number(formData.get('profile_streak')) || profile.streakDays,
      rank: String(formData.get('profile_rank')) || profile.rank,
    };
    setProfile(updated);
    setIsProfileOpen(false);
  };

  const handleResetData = () => {
    if (confirm('Are you sure you want to restore the default seed academic data? This will overwrite your current settings.')) {
      setProfile(INITIAL_PROFILE);
      setSubjects(INITIAL_SUBJECTS);
      setTodayClasses(INITIAL_TODAY_CLASSES);
      setHistoricalLogs(INITIAL_HISTORICAL_LOGS);
      localStorage.clear();
      setIsProfileOpen(false);
    }
  };

  // Generate some helper alert lists for notifications based on live data
  const notificationsList = [
    ...(overallPercent < 75 
      ? [{ id: 'n-1', type: 'warning', text: `Attendance average (${overallPercent.toFixed(1)}%) has fallen below 75% target.` }] 
      : []),
    { id: 'n-2', type: 'info', text: `Your streak is currently active at ${profile.streakDays} consecutive days!` },
    { id: 'n-3', type: 'success', text: 'All class schedules synchronized with university servers.' }
  ];

  return (
    <div className="min-h-screen bg-bg-primary text-text-primary flex flex-col lg:flex-row relative">
      {/* Dynamic Background Grid Pattern for Monochrome Aesthetic */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#303030_1px,transparent_1px),linear-gradient(to_bottom,#303030_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-[0.15] pointer-events-none" />

      {/* Shared Responsive Navigation Sidebar Component */}
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        profile={profile}
        unreadCount={notificationsList.length}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
      />

      {/* Main Scrollable Content Area */}
      <main className="flex-1 lg:ml-[280px] mt-14 lg:mt-0 p-4 md:p-10 pb-24 lg:pb-12 min-h-screen flex flex-col gap-6 z-10">
        
        {/* Dynamic Critical Overall Warning Banner */}
        {overallPercent < 75 && (
          <div className="bg-red-950/40 border border-red-500/30 p-4 rounded-2xl flex items-start gap-3 text-red-400 text-sm animate-fade-in shadow-lg shadow-red-950/10">
            <AlertTriangle className="shrink-0 mt-0.5" size={16} />
            <div className="flex-1">
              <span className="font-bold uppercase tracking-wider text-xs block mb-0.5">Critical Attendance Alert</span>
              Your total weighted average is currently <span className="font-mono font-bold text-white underline decoration-red-400">{overallPercent.toFixed(2)}%</span>. Tap the **What-If Calculator** or **Subjects** to formulate skip strategies or recovery pathways.
            </div>
            <button 
              onClick={() => setActiveTab('calculator')}
              className="px-3 py-1 bg-red-500/20 hover:bg-red-500/40 text-white rounded-lg text-xs font-mono transition-all font-bold tracking-wider"
            >
              RESOLVE
            </button>
          </div>
        )}

        {/* Tab content router */}
        {activeTab === 'dashboard' && (
          <DashboardTab 
            profile={profile}
            subjects={liveSubjects}
            todayClasses={todayClasses}
            updateClassStatus={handleUpdateClassStatus}
            overallPercent={overallPercent}
            completedClassesCount={completedTodayClassesCount}
            totalClassesCount={totalTodayClassesCount}
          />
        )}

        {activeTab === 'subjects' && (
          <SubjectsTab 
            subjects={subjects}
            onAddSubject={handleAddSubject}
            onUpdateSubjectHours={handleUpdateSubjectHours}
            onDeleteSubject={handleDeleteSubject}
            onUpdateSubject={handleUpdateSubject}
          />
        )}

        {activeTab === 'calculator' && (
          <CalculatorTab 
            subjects={liveSubjects} 
          />
        )}

        {activeTab === 'timetable' && (
          <TimetableTab />
        )}

        {activeTab === 'calendar' && (
          <CalendarTab 
            logs={historicalLogs}
            onUpdateLogs={setHistoricalLogs}
            subjects={subjects}
          />
        )}

      </main>

      {/* Slide-over Notification Center Modal */}
      {isNotificationsOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs flex justify-end z-[100] animate-fade-in">
          <div className="bg-bg-secondary-surface w-full max-w-sm h-full border-l border-border-default p-6 flex flex-col gap-6 relative shadow-2xl">
            <button 
              onClick={() => setIsNotificationsOpen(false)}
              className="absolute top-6 right-6 p-1.5 hover:bg-bg-secondary text-[#8e9192] hover:text-white rounded-full transition-all cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="flex flex-col gap-1 mt-4">
              <h3 className="font-sans text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <Bell size={18} />
                Notifications Center
              </h3>
              <span className="text-xs text-[#8e9192] font-mono uppercase">System logs and warnings</span>
            </div>

            <div className="flex flex-col gap-3 mt-4 overflow-y-auto pr-1">
              {notificationsList.map((notif) => (
                <div 
                  key={notif.id}
                  className={`p-4 rounded-xl text-xs leading-relaxed border ${
                    notif.type === 'warning'
                      ? 'bg-red-950/20 text-red-400 border-red-500/20'
                      : notif.type === 'success'
                        ? 'bg-emerald-950/10 text-emerald-400 border-emerald-500/10'
                        : 'bg-bg-secondary text-white border-border-default'
                  }`}
                >
                  {notif.text}
                </div>
              ))}
            </div>

            <div className="mt-auto pt-4 border-t border-border-default text-center">
              <button 
                onClick={() => setIsNotificationsOpen(false)}
                className="w-full py-2.5 bg-white text-black font-mono font-bold text-xs rounded-xl hover:bg-neutral-200 transition-colors uppercase tracking-wider"
              >
                Mark all as read
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Profile Settings Modal Dialogue */}
      {isProfileOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[100] animate-fade-in">
          <div className="bg-bg-elevated-primary w-full max-w-md rounded-2xl border border-border-default overflow-hidden shadow-2xl relative">
            <button
              onClick={() => setIsProfileOpen(false)}
              className="absolute top-4 right-4 text-[#8e9192] hover:text-white transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <form onSubmit={handleUpdateProfile} className="p-6 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/10 rounded-xl text-white">
                  <User size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white font-sans">Student Profile Settings</h3>
                  <p className="text-xs text-[#8e9192] font-sans mt-0.5">Customize student meta metrics.</p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 mt-2">
                <label className="text-[10px] text-[#8e9192] uppercase font-mono tracking-wider">Student Name</label>
                <input
                  type="text"
                  name="profile_name"
                  defaultValue={profile.name}
                  required
                  className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-white focus:outline-none focus:border-white font-sans text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-[#8e9192] uppercase font-mono tracking-wider">Student ID Code</label>
                  <input
                    type="text"
                    name="profile_id"
                    defaultValue={profile.idCode}
                    required
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-white focus:outline-none focus:border-white font-mono text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-[#8e9192] uppercase font-mono tracking-wider">Enrollment Level</label>
                  <input
                    type="text"
                    name="profile_level"
                    defaultValue={profile.level}
                    required
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-white focus:outline-none focus:border-white font-sans text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-[#8e9192] uppercase font-mono tracking-wider">Streak Days</label>
                  <input
                    type="number"
                    name="profile_streak"
                    defaultValue={profile.streakDays}
                    required
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-white focus:outline-none focus:border-white font-mono text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-[#8e9192] uppercase font-mono tracking-wider">Ranking Info</label>
                  <input
                    type="text"
                    name="profile_rank"
                    defaultValue={profile.rank}
                    required
                    className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-white focus:outline-none focus:border-white font-mono text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-border-default">
                <button
                  type="submit"
                  className="w-full py-2.5 bg-white text-black font-sans font-bold text-xs rounded-xl hover:bg-neutral-200 transition-colors uppercase tracking-wider"
                >
                  Save Profile Change
                </button>
                <button
                  type="button"
                  onClick={handleResetData}
                  className="w-full py-2.5 bg-transparent border border-red-500/30 hover:bg-red-500/10 text-red-400 font-mono text-xs rounded-xl transition-colors uppercase tracking-wider"
                >
                  Reset Tracker Database
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

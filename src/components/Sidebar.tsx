import React from 'react';
import {
  LayoutDashboard,
  Calendar,
  BookOpen,
  CalendarDays,
  Calculator,
  Settings,
  Trash2,
} from 'lucide-react';
import { LocalSemester } from '../domain/types';
import { evaluateSemesterLifecycle } from '../domain/semester/lifecycle';

export type NavTab =
  | 'dashboard'
  | 'calendar'
  | 'subjects'
  | 'timetable'
  | 'what-if'
  | 'settings'
  | 'trash';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  semesters: LocalSemester[];
  activeSemester: LocalSemester | null;
  onSelectSemester: (semesterId: string) => void;
  trashCount: number;
}

const PRIMARY_NAV: { id: NavTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'timetable', label: 'Timetable', icon: CalendarDays },
  { id: 'what-if', label: 'What-If', icon: Calculator },
];

const SECONDARY_NAV: { id: NavTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'trash', label: 'Trash', icon: Trash2 },
];

export default function Sidebar({
  activeTab,
  setActiveTab,
  semesters,
  activeSemester,
  onSelectSemester,
  trashCount,
}: SidebarProps) {
  const lifecycle = activeSemester
    ? evaluateSemesterLifecycle(activeSemester)
    : null;

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        id="desktop-sidebar"
        className="fixed left-0 top-0 h-full w-[280px] bg-black hidden lg:flex flex-col p-6 gap-6 border-r border-border-default z-50"
      >
        <div className="flex flex-col gap-1">
          <span className="font-sans text-2xl font-extrabold tracking-tight text-[#E4E4E7] flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-white" />
            Margin
          </span>
          <span className="text-[11px] tracking-wider text-zinc-500 font-mono uppercase">
            Attendance Tracker
          </span>
        </div>

        {/* Active Semester Switcher */}
        {semesters.length > 0 && activeSemester && (
          <div className="flex flex-col gap-2 bg-bg-secondary-surface p-3 rounded-xl border border-border-default">
            <label
              htmlFor="desktop-semester-select"
              className="text-[10px] font-mono uppercase tracking-wider text-zinc-500"
            >
              Active Semester
            </label>
            <select
              id="desktop-semester-select"
              value={activeSemester.id}
              onChange={(e) => onSelectSemester(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-lg px-2.5 py-1.5 text-xs font-sans font-semibold text-white focus:outline-none focus:border-white"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name} ({sem.status === 'archived' ? 'Archived' : 'Active'})
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
              <span>{activeSemester.startDate} → {activeSemester.endDate}</span>
            </div>
            {lifecycle?.autoArchiveAt && (
              <span className="text-[10px] font-mono text-amber-400">
                Reopened • Auto-archives in 24h window
              </span>
            )}
          </div>
        )}

        <nav className="flex flex-col gap-1.5" aria-label="Main navigation">
          {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                id={`nav-${item.id}`}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center justify-between w-full rounded-full px-4 py-2.5 transition-all text-left font-sans text-sm cursor-pointer ${
                  isActive
                    ? 'bg-bg-secondary text-white font-semibold shadow-md shadow-zinc-950/20'
                    : 'text-zinc-400 hover:bg-bg-secondary-surface hover:text-zinc-200'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={17} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'trash' && trashCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-bg-primary border border-border-default text-zinc-300">
                    {trashCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Top Header */}
      <header
        id="mobile-header"
        className="lg:hidden fixed top-0 left-0 w-full z-40 h-14 bg-black/90 backdrop-blur-md border-b border-border-default flex justify-between items-center px-3 gap-2"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-sans text-base font-extrabold text-[#E4E4E7] flex items-center gap-1.5 shrink-0">
            <span className="w-2 h-2 rounded-full bg-white" />
            Margin
          </span>
          {semesters.length > 0 && activeSemester && (
            <select
              aria-label="Active semester"
              value={activeSemester.id}
              onChange={(e) => onSelectSemester(e.target.value)}
              className="bg-bg-secondary-surface border border-border-default rounded-lg px-2 py-1 text-[11px] text-white max-w-[140px] truncate"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setActiveTab('settings')}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-bg-secondary text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Settings size={18} />
          </button>
          <button
            type="button"
            aria-label="Trash"
            onClick={() => setActiveTab('trash')}
            className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'trash'
                ? 'bg-bg-secondary text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Trash2 size={18} />
            {trashCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        id="mobile-nav"
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 w-full flex justify-around items-center px-1 bg-black/95 backdrop-blur-md border-t border-border-default h-16 z-50"
      >
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              id={`mobile-nav-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 flex-1 transition-all cursor-pointer ${
                isActive ? 'text-white font-semibold' : 'text-zinc-500'
              }`}
            >
              <Icon size={17} />
              <span className="text-[10px] mt-1 font-sans">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}

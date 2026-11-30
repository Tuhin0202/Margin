import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Calendar,
  BookOpen,
  CalendarDays,
  Calculator,
  Settings,
  Trash2,
  Bell,
  Search,
  User,
} from 'lucide-react';
import { LocalSemester, LocalSubject } from '../domain/types';
import { MorphicNavbar } from './ui/MorphicNavbar';

export type NavTab =
  | 'dashboard'
  | 'calendar'
  | 'subjects'
  | 'timetable'
  | 'what-if'
  | 'settings'
  | 'trash'
  | 'notifications'
  | 'profile';

interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  semesters: LocalSemester[];
  activeSemester: LocalSemester | null;
  subjects: LocalSubject[];
  studentName: string;
  onSelectSemester: (semesterId: string) => void;
  onQuickJumpSubject?: (subjectId: string) => void;
  onQuickJumpDate?: (dateStr: string) => void;
  trashCount: number;
  notificationCount: number;
}

const PRIMARY_NAV: {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'timetable', label: 'Timetable', icon: CalendarDays },
  { id: 'what-if', label: 'What-If', icon: Calculator },
];

export default function Sidebar({
  activeTab,
  setActiveTab,
  semesters,
  activeSemester,
  subjects,
  studentName,
  onSelectSemester,
  onQuickJumpSubject,
  onQuickJumpDate,
  trashCount,
  notificationCount,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isDateQuery = /^\d{4}-\d{2}-\d{2}$/.test(trimmedQuery);

  const matchingSubjects = useMemo(() => {
    if (!trimmedQuery) return [];
    return subjects
      .filter(
        (s) =>
          s.name.toLowerCase().includes(trimmedQuery) ||
          (s.code ?? '').toLowerCase().includes(trimmedQuery)
      )
      .slice(0, 5);
  }, [subjects, trimmedQuery]);

  const studentInitial = (studentName.trim() || 'S').charAt(0).toUpperCase();

  return (
    <>
      {/* Desktop Top Navigation Bar */}
      <header
        id="desktop-topbar"
        className="hidden lg:block fixed top-0 left-0 right-0 z-50 bg-bg-primary/90 backdrop-blur-md border-b border-border-default"
      >
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Brand Mark + Primary Pill Navigation */}
          <div className="flex items-center gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#86EFAC] border border-border-default flex items-center justify-center font-display text-base text-[#111315]">
                M
              </span>
              <span className="font-display text-lg tracking-tight text-text-primary">
                Margin
              </span>
            </button>

            <MorphicNavbar
              items={PRIMARY_NAV.map((item) => ({
                id: item.id,
                name: item.label,
                domId: `nav-${item.id}`,
              }))}
              activeId={activeTab}
              onSelect={setActiveTab}
              compact
            />
          </div>

          {/* Right: Search, Utility Icons & Profile */}
          <div className="flex items-center gap-1 shrink-0">
            {/* Quick Search */}
            <div className="relative">
              <div className="flex items-center gap-1 bg-bg-secondary-surface border border-border-default rounded-full px-3.5 py-1.5 w-56 focus-within:border-border-heavy">
                <Search size={14} className="text-text-tertiary shrink-0" />
                <input
                  type="search"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subject or YYYY-MM-DD"
                  aria-label="Search subjects or jump to date"
                  className="bg-transparent text-xs text-text-primary placeholder:text-text-tertiary focus:outline-none w-full"
                />
              </div>

              {searchFocused && trimmedQuery.length > 0 && (
                <div className="absolute right-0 mt-2 w-64 bg-bg-secondary-surface border border-border-default rounded-xl shadow-lg p-1.5 z-50">
                  {isDateQuery && onQuickJumpDate && (
                    <button
                      type="button"
                      onMouseDown={() => {
                        onQuickJumpDate(trimmedQuery);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-md hover:bg-bg-secondary text-xs font-mono text-text-primary cursor-pointer"
                    >
                      Jump to Calendar: {trimmedQuery}
                    </button>
                  )}
                  {matchingSubjects.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onMouseDown={() => {
                        if (onQuickJumpSubject) onQuickJumpSubject(sub.id);
                        else setActiveTab('subjects');
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-md hover:bg-bg-secondary text-xs text-text-primary flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold truncate">{sub.name}</span>
                      {sub.code && (
                        <span className="text-[10px] font-mono text-text-tertiary ml-2">
                          {sub.code}
                        </span>
                      )}
                    </button>
                  ))}
                  {!isDateQuery && matchingSubjects.length === 0 && (
                    <div className="px-3 py-2 text-xs text-text-tertiary">
                      No matching subjects (or enter YYYY-MM-DD).
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Notifications Button */}
            <button
              type="button"
              id="nav-notifications"
              aria-label="Notifications"
              onClick={() => setActiveTab('notifications')}
              className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'notifications'
                  ? 'bg-[#111315] text-white border-[#111315]'
                  : 'bg-bg-secondary-surface text-text-primary border-border-default hover:border-border-heavy'
              }`}
            >
              <Bell size={15} />
              {notificationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#22C55E]" />
              )}
            </button>

            {/* Trash Button */}
            <button
              type="button"
              id="nav-trash"
              aria-label="Trash"
              onClick={() => setActiveTab('trash')}
              className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'trash'
                  ? 'bg-[#111315] text-white border-[#111315]'
                  : 'bg-bg-secondary-surface text-text-primary border-border-default hover:border-border-heavy'
              }`}
            >
              <Trash2 size={15} />
              {trashCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#111315] text-white text-[9px] font-mono flex items-center justify-center">
                  {trashCount}
                </span>
              )}
            </button>

            {/* Settings Button */}
            <button
              type="button"
              id="nav-settings"
              aria-label="Settings"
              onClick={() => setActiveTab('settings')}
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-[#111315] text-white border-[#111315]'
                  : 'bg-bg-secondary-surface text-text-primary border-border-default hover:border-border-heavy'
              }`}
            >
              <Settings size={15} />
            </button>

            {/* Profile Button */}
            <button
              type="button"
              id="nav-profile"
              onClick={() => setActiveTab('profile')}
              className={`flex items-center gap-2.5 pl-1.5 pr-3.5 py-1 rounded-full border transition-colors cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#111315] text-white border-[#111315]'
                  : 'bg-bg-secondary-surface text-text-primary border-border-default hover:border-border-heavy'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  activeTab === 'profile'
                    ? 'bg-white text-[#111315]'
                    : 'bg-[#86EFAC]/60 text-[#111315]'
                }`}
              >
                {studentInitial}
              </span>
              <span className="flex flex-col text-left leading-tight">
                <span className="text-xs font-semibold max-w-[110px] truncate">
                  {studentName}
                </span>
                <span
                  className={`text-[10px] ${
                    activeTab === 'profile'
                      ? 'text-zinc-300'
                      : 'text-text-tertiary'
                  }`}
                >
                  Profile
                </span>
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Top Header */}
      <header
        id="mobile-header"
        className="lg:hidden fixed top-0 left-0 w-full z-40 h-14 bg-bg-secondary-surface/95 backdrop-blur-md border-b border-border-default flex justify-between items-center px-3 gap-1"
      >
        <div className="flex items-center gap-1 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#86EFAC] flex items-center justify-center font-sans font-black text-xs text-[#111315] shrink-0">
            M
          </span>
          <span className="font-sans text-base font-extrabold text-text-primary shrink-0">
            Margin
          </span>
          {semesters.length > 0 && activeSemester && (
            <select
              aria-label="Active semester"
              value={activeSemester.id}
              onChange={(e) => onSelectSemester(e.target.value)}
              className="bg-bg-secondary border border-border-default rounded-full px-2.5 py-1 text-[11px] font-medium text-text-primary max-w-[128px] truncate"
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
            aria-label="Notifications"
            onClick={() => setActiveTab('notifications')}
            className={`relative p-2 rounded-full transition-colors cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-[#111315] text-white'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Bell size={16} />
            {notificationCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
            )}
          </button>
          <button
            type="button"
            aria-label="Trash"
            onClick={() => setActiveTab('trash')}
            className={`relative p-2 rounded-full transition-colors cursor-pointer ${
              activeTab === 'trash'
                ? 'bg-[#111315] text-white'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Trash2 size={16} />
            {trashCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>
          <button
            type="button"
            aria-label="Settings"
            onClick={() => setActiveTab('settings')}
            className={`p-2 rounded-full transition-colors cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-[#111315] text-white'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <Settings size={16} />
          </button>
          <button
            type="button"
            aria-label="Profile"
            onClick={() => setActiveTab('profile')}
            className={`p-2 rounded-full transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[#111315] text-white'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <User size={16} />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar — separate, always visible, compact small icons + small text */}
      <nav
        id="mobile-nav"
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 w-full flex justify-around items-center px-1 bg-bg-secondary-surface/95 backdrop-blur-md border-t border-border-default h-16 z-50 pb-safe"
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
                isActive
                  ? 'text-text-primary font-semibold'
                  : 'text-text-tertiary'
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

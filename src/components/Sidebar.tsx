import React, { useCallback, useMemo } from 'react';
import {
  LayoutDashboard,
  Calendar,
  BookOpen,
  CalendarDays,
  Calculator,
  Settings,
  Trash2,
  Bell,
  User,
  ArrowRightLeft,
  Download,
} from 'lucide-react';
import { LocalSemester, LocalSubject } from '../domain/types';
import { MorphicNavbar } from './ui/MorphicNavbar';
import { ActionSearchBar, type CommandItem } from './ui/ActionSearchBar';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from './ui/select';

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
  onExportCsv?: () => Promise<void>;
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
  onExportCsv,
  trashCount,
  notificationCount,
}: SidebarProps) {
  const commandItems = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      {
        id: 'nav-dashboard',
        label: 'Dashboard',
        icon: <LayoutDashboard className="size-4" />,
        group: 'Navigate',
        keywords: ['home', 'overview', 'today'],
      },
      {
        id: 'nav-calendar',
        label: 'Calendar',
        icon: <Calendar className="size-4" />,
        group: 'Navigate',
        keywords: ['schedule', 'dates', 'month'],
      },
      {
        id: 'nav-subjects',
        label: 'Subjects',
        icon: <BookOpen className="size-4" />,
        group: 'Navigate',
        keywords: ['courses', 'classes', 'target'],
      },
      {
        id: 'nav-timetable',
        label: 'Timetable',
        icon: <CalendarDays className="size-4" />,
        group: 'Navigate',
        keywords: ['weekly', 'slots', 'recurring'],
      },
      {
        id: 'nav-what-if',
        label: 'What-If',
        icon: <Calculator className="size-4" />,
        group: 'Navigate',
        keywords: ['calculator', 'simulate', 'predict'],
      },
      {
        id: 'nav-notifications',
        label: 'Notifications',
        icon: <Bell className="size-4" />,
        group: 'Navigate',
        keywords: ['alerts', 'warnings'],
      },
      {
        id: 'nav-settings',
        label: 'Settings',
        icon: <Settings className="size-4" />,
        group: 'Navigate',
        keywords: ['preferences', 'threshold', 'archive'],
      },
      {
        id: 'nav-trash',
        label: 'Trash',
        icon: <Trash2 className="size-4" />,
        group: 'Navigate',
        keywords: ['deleted', 'restore', 'bin'],
      },
      {
        id: 'nav-profile',
        label: 'Profile',
        icon: <User className="size-4" />,
        group: 'Navigate',
        keywords: ['account', 'student', 'name'],
      },
    ];

    if (subjects.length > 0) {
      items.push({
        id: 'subjects-page',
        label: 'Jump to Subject…',
        icon: <BookOpen className="size-4" />,
        group: 'Jump to',
        keywords: ['course', 'subject', 'code'],
        placeholder: 'Search subjects by name or code…',
        children: subjects.map((sub) => ({
          id: `subject:${sub.id}`,
          label: sub.name,
          icon: <BookOpen className="size-4" />,
          keywords: [sub.code ?? '', 'subject'],
        })),
      });
    }

    if (semesters.length > 0) {
      items.push({
        id: 'semesters-page',
        label: 'Switch Semester…',
        icon: <ArrowRightLeft className="size-4" />,
        group: 'Jump to',
        keywords: ['term', 'semester', 'switch'],
        placeholder: 'Choose active semester…',
        children: semesters.map((sem) => ({
          id: `semester:${sem.id}`,
          label: sem.name,
          icon: <ArrowRightLeft className="size-4" />,
          keywords: [
            sem.startDate,
            sem.endDate,
            activeSemester?.id === sem.id ? 'active current' : '',
          ].filter(Boolean),
        })),
      });
    }

    if (onQuickJumpDate) {
      items.push({
        id: 'action-jump-today',
        label: 'Jump to Today in Calendar',
        icon: <Calendar className="size-4" />,
        group: 'Actions',
        keywords: ['today', 'date', 'calendar'],
      });
    }

    if (activeSemester && onExportCsv) {
      items.push({
        id: 'action-export-csv',
        label: `Export ${activeSemester.name} CSV`,
        icon: <Download className="size-4" />,
        group: 'Actions',
        keywords: ['download', 'backup', 'spreadsheet', 'csv'],
      });
    }

    return items;
  }, [subjects, semesters, activeSemester, onQuickJumpDate, onExportCsv]);

  const dynamicDateItems = useCallback(
    (query: string): CommandItem[] => {
      const trimmed = query.trim();
      if (!onQuickJumpDate || !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return [];
      }
      return [
        {
          id: `date:${trimmed}`,
          label: `Jump to Calendar: ${trimmed}`,
          icon: <Calendar className="size-4" />,
          group: 'Calendar Date',
        },
      ];
    },
    [onQuickJumpDate]
  );

  const handleCommandSelect = useCallback(
    (item: CommandItem) => {
      if (item.id.startsWith('nav-')) {
        const tab = item.id.slice(4) as NavTab;
        setActiveTab(tab);
        return;
      }
      if (item.id.startsWith('subject:')) {
        const subjectId = item.id.slice('subject:'.length);
        if (onQuickJumpSubject) {
          onQuickJumpSubject(subjectId);
        } else {
          setActiveTab('subjects');
        }
        return;
      }
      if (item.id.startsWith('semester:')) {
        const semesterId = item.id.slice('semester:'.length);
        onSelectSemester(semesterId);
        return;
      }
      if (item.id.startsWith('date:') && onQuickJumpDate) {
        onQuickJumpDate(item.id.slice('date:'.length));
        return;
      }
      if (item.id === 'action-jump-today' && onQuickJumpDate) {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        onQuickJumpDate(`${yyyy}-${mm}-${dd}`);
        return;
      }
      if (item.id === 'action-export-csv' && onExportCsv) {
        return onExportCsv();
      }
    },
    [setActiveTab, onQuickJumpSubject, onSelectSemester, onQuickJumpDate, onExportCsv]
  );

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
          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Command Palette */}
            <ActionSearchBar
              items={commandItems}
              dynamicItems={dynamicDateItems}
              defaultRecent={['nav-dashboard', 'nav-subjects', 'action-jump-today']}
              onSelect={handleCommandSelect}
              shortcut
              label="Search commands, subjects, or YYYY-MM-DD"
              placeholder="Search or jump to…"
              className="w-64"
            />

            {/* Notifications Icon */}
            <button
              type="button"
              id="nav-notifications"
              aria-label="Notifications"
              title="Notifications"
              onClick={() => setActiveTab('notifications')}
              className={`relative p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === 'notifications'
                  ? 'text-[#111315] bg-bg-secondary dark:text-white'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Bell size={17} />
              {notificationCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#22C55E]" />
              )}
            </button>

            {/* Trash Icon */}
            <button
              type="button"
              id="nav-trash"
              aria-label="Trash"
              title="Trash"
              onClick={() => setActiveTab('trash')}
              className={`relative p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === 'trash'
                  ? 'text-[#111315] bg-bg-secondary dark:text-white'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Trash2 size={17} />
              {trashCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] text-[9px] font-mono flex items-center justify-center">
                  {trashCount}
                </span>
              )}
            </button>

            {/* Settings Icon */}
            <button
              type="button"
              id="nav-settings"
              aria-label="Settings"
              title="Settings"
              onClick={() => setActiveTab('settings')}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === 'settings'
                  ? 'text-[#111315] bg-bg-secondary dark:text-white'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <Settings size={17} />
            </button>

            {/* Profile Logo */}
            <button
              type="button"
              id="nav-profile"
              aria-label="Profile"
              title={studentName}
              onClick={() => setActiveTab('profile')}
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] ring-2 ring-[#86EFAC]'
                  : 'bg-[#86EFAC]/70 text-[#111315] hover:bg-[#86EFAC] dark:bg-[#4ADE80]/80 dark:hover:bg-[#4ADE80]'
              }`}
            >
              {studentInitial}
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
            <Select
              value={activeSemester.id}
              onValueChange={onSelectSemester}
              items={semesters.map((sem) => ({ label: sem.name, value: sem.id }))}
            >
              <SelectTrigger
                aria-label="Active semester"
                className="w-auto max-w-[138px] rounded-full bg-bg-secondary border-border-default px-2.5 py-1 text-[11px] font-medium text-text-primary"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" className="min-w-[180px]">
                <SelectGroup>
                  <SelectLabel>Semesters</SelectLabel>
                  {semesters.map((sem) => (
                    <SelectItem key={sem.id} value={sem.id}>
                      {sem.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setActiveTab('notifications')}
            className={`relative p-2 rounded-full transition-colors cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315]'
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
                ? 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315]'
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
                ? 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315]'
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
                ? 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315]'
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

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  LayoutDashboard, 
  BookOpen, 
  CalendarDays, 
  Calculator, 
  Calendar, 
  User, 
  Bell 
} from 'lucide-react';
import { StudentProfile } from '../types';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: any) => void;
  profile: StudentProfile;
  unreadCount: number;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  profile,
  unreadCount,
  onOpenNotifications,
  onOpenProfile,
}: SidebarProps) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'subjects', label: 'Subjects', icon: BookOpen },
    { id: 'timetable', label: 'Timetable', icon: CalendarDays },
    { id: 'calculator', label: 'Calculator', icon: Calculator },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
  ];

  return (
    <>
      {/* Desktop Sidebar */}
      <aside 
        id="desktop-sidebar" 
        className="fixed left-0 top-0 h-full w-[280px] bg-black hidden lg:flex flex-col p-6 gap-8 border-r border-border-default z-50"
      >
        <div className="flex flex-col gap-1">
          <span className="font-sans text-2xl font-extrabold tracking-tight text-[#E4E4E7] flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-zinc-350 animate-pulse" />
            Student Portal
          </span>
          <span className="text-xs tracking-wider text-zinc-500 font-mono uppercase">Academic Tracker</span>
        </div>

        <nav className="flex flex-col gap-2 mt-6">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-3 w-full rounded-full px-5 py-3 transition-all duration-200 text-left font-sans text-sm ${
                  isActive
                    ? 'bg-bg-secondary text-white font-semibold scale-[1.02] shadow-md shadow-zinc-950/20'
                    : 'text-zinc-400 hover:bg-bg-secondary-surface hover:text-zinc-200'
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Profile Info & Notification Action */}
        <div className="mt-auto pt-4 flex flex-col gap-4 border-t border-border-default">
          <div className="flex justify-between items-center px-2">
            <button 
              id="desktop-bell" 
              onClick={onOpenNotifications} 
              className="relative p-2 rounded-full hover:bg-bg-secondary text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 bg-zinc-350 rounded-full" />
              )}
            </button>
            <span className="text-xs text-zinc-500 font-mono uppercase">V1.0 Stable</span>
          </div>

          <div 
            onClick={onOpenProfile}
            className="flex items-center gap-3 p-2 rounded-xl hover:bg-bg-secondary-surface cursor-pointer transition-all border border-transparent hover:border-border-default"
          >
            <div className="w-10 h-10 rounded-full bg-bg-secondary-surface flex items-center justify-center border border-border-default">
              <User size={18} className="text-[#E4E4E7]" />
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-sm text-[#E4E4E7]">{profile.name}</span>
              <span className="text-[11px] text-zinc-500 font-mono">{profile.level}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Header Top Bar */}
      <header 
        id="mobile-header" 
        className="lg:hidden fixed top-0 left-0 w-full z-40 h-14 bg-black/80 backdrop-blur-md border-b border-border-default flex justify-between items-center px-4"
      >
        <span className="font-sans text-lg font-bold text-[#E4E4E7] flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-zinc-350" />
          Attendance Tracker
        </span>
        <div className="flex gap-2 items-center">
          <button 
            id="mobile-bell" 
            onClick={onOpenNotifications} 
            className="relative p-2 rounded-full hover:bg-bg-secondary-surface text-[#E4E4E7]"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-zinc-350 border border-black rounded-full" />
            )}
          </button>
          <button 
            id="mobile-profile" 
            onClick={onOpenProfile} 
            className="p-2 rounded-full hover:bg-bg-secondary-surface text-[#E4E4E7]"
          >
            <User size={18} />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav 
        id="mobile-nav" 
        className="lg:hidden fixed bottom-0 left-0 w-full flex justify-around items-center px-2 bg-black/90 backdrop-blur-md border-t border-border-default h-16 z-50 pb-safe"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`mobile-nav-${item.id}`}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1 flex-1 relative transition-all ${
                isActive ? 'text-white' : 'text-zinc-500'
              }`}
            >
              <Icon size={18} className={isActive ? 'scale-110' : ''} />
              <span className="text-[10px] font-medium mt-1 font-sans">{item.label}</span>
              {isActive && (
                <span className="absolute bottom-0 w-1 h-1 bg-zinc-300 rounded-full" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}

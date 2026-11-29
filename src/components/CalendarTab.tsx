/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Info,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { DayClassAttendance, HistoricalLog, Subject } from '../types';
import { buildDayClassesFromTimetable, deriveDayStatus } from '../utils/timetable';
import { TYPE_COLORS } from './SubjectsTab';

interface CalendarTabProps {
  logs: HistoricalLog[];
  onUpdateLogs: React.Dispatch<React.SetStateAction<HistoricalLog[]>>;
  subjects: Subject[];
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_NAMES = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

const formatDateKey = (year: number, monthIdx: number, dayNum: number) =>
  `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;

const parseDateKey = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { year: y, monthIdx: m - 1, day: d, dateObj: new Date(y, m - 1, d) };
};

const shiftDateKey = (dateStr: string, deltaDays: number) => {
  const { year, monthIdx, day } = parseDateKey(dateStr);
  const shifted = new Date(year, monthIdx, day + deltaDays);
  return formatDateKey(shifted.getFullYear(), shifted.getMonth(), shifted.getDate());
};

export default function CalendarTab({ logs, onUpdateLogs, subjects }: CalendarTabProps) {
  const [currentMonthIdx, setCurrentMonthIdx] = useState(6); // July 2026
  const [currentYear, setCurrentYear] = useState(2026);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Add class modal state for the selected day
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<'subject' | 'custom'>('subject');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => subjects[0]?.id || '');
  const [customTitle, setCustomTitle] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [customRoom, setCustomRoom] = useState('');
  const [customProf, setCustomProf] = useState('');
  const [customTime, setCustomTime] = useState('');
  const [customType, setCustomType] = useState<'LEC' | 'LAB' | 'SEM' | 'EXTRA'>('LEC');
  const [initialStatus, setInitialStatus] = useState<DayClassAttendance['status']>('attended');

  // Accurate month length and Monday-first offset (Mon=0 ... Sun=6)
  const daysInMonth = useMemo(
    () => new Date(currentYear, currentMonthIdx + 1, 0).getDate(),
    [currentYear, currentMonthIdx]
  );

  const startDayOffset = useMemo(() => {
    const firstWeekday = new Date(currentYear, currentMonthIdx, 1).getDay();
    return (firstWeekday + 6) % 7;
  }, [currentYear, currentMonthIdx]);

  const logsByDate = useMemo(() => {
    const map = new Map<string, HistoricalLog>();
    logs.forEach((log) => map.set(log.date, log));
    return map;
  }, [logs]);

  const getDayLog = (dateStr: string): HistoricalLog | undefined => logsByDate.get(dateStr);

  const getDayStatus = (dayNum: number): HistoricalLog['status'] => {
    const dateStr = formatDateKey(currentYear, currentMonthIdx, dayNum);
    return getDayLog(dateStr)?.status ?? 'none';
  };

  // Resolve the classes list shown for the currently open date
  const selectedDayClasses: DayClassAttendance[] = useMemo(() => {
    if (!selectedDate) return [];
    const existingLog = logsByDate.get(selectedDate);
    if (existingLog?.classes) {
      return existingLog.classes;
    }
    return buildDayClassesFromTimetable(selectedDate, existingLog?.status);
  }, [selectedDate, logsByDate]);

  const commitDayClasses = (dateStr: string, updatedClasses: DayClassAttendance[]) => {
    const derivedStatus = deriveDayStatus(updatedClasses);
    onUpdateLogs((prev) => {
      const idx = prev.findIndex((l) => l.date === dateStr);
      const nextLog: HistoricalLog = {
        date: dateStr,
        status: derivedStatus,
        classes: updatedClasses,
      };
      if (idx > -1) {
        const next = [...prev];
        next[idx] = nextLog;
        return next;
      }
      return [...prev, nextLog];
    });
  };

  const handleOpenDate = (dayNum: number) => {
    const dateStr = formatDateKey(currentYear, currentMonthIdx, dayNum);
    setSelectedDate(dateStr);
    setIsAddModalOpen(false);
  };

  const handleStepDay = (delta: number) => {
    if (!selectedDate) return;
    const nextKey = shiftDateKey(selectedDate, delta);
    const { year, monthIdx } = parseDateKey(nextKey);
    setCurrentYear(year);
    setCurrentMonthIdx(monthIdx);
    setSelectedDate(nextKey);
    setIsAddModalOpen(false);
  };

  const handleClassStatusToggle = (
    classId: string,
    targetStatus: 'attended' | 'missed' | 'off'
  ) => {
    if (!selectedDate) return;
    const updated: DayClassAttendance[] = selectedDayClasses.map((cls) => {
      if (cls.id !== classId) return cls;
      const nextStatus: DayClassAttendance['status'] =
        cls.status === targetStatus ? 'unmarked' : targetStatus;
      return {
        ...cls,
        status: nextStatus,
      };
    });
    commitDayClasses(selectedDate, updated);
  };

  const handleRemoveClassFromDay = (classId: string) => {
    if (!selectedDate) return;
    const updated = selectedDayClasses.filter((cls) => cls.id !== classId);
    commitDayClasses(selectedDate, updated);
  };

  const handleBulkStatus = (status: DayClassAttendance['status']) => {
    if (!selectedDate || selectedDayClasses.length === 0) return;
    const updated = selectedDayClasses.map((cls) => ({ ...cls, status }));
    commitDayClasses(selectedDate, updated);
  };

  const handleResetToTimetable = () => {
    if (!selectedDate) return;
    const freshFromTimetable = buildDayClassesFromTimetable(selectedDate, 'none');
    commitDayClasses(selectedDate, freshFromTimetable);
  };

  const openAddClassModal = () => {
    setSelectedSubjectId(subjects[0]?.id || '');
    setAddMode(subjects.length > 0 ? 'subject' : 'custom');
    setCustomTitle('');
    setCustomCode('');
    setCustomRoom('');
    setCustomProf('');
    setCustomTime('');
    setCustomType('LEC');
    setInitialStatus('attended');
    setIsAddModalOpen(true);
  };

  const handleAddClassToDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) return;

    let newEntry: DayClassAttendance | null = null;

    if (addMode === 'subject') {
      const subject = subjects.find((s) => s.id === selectedSubjectId);
      if (!subject) return;
      newEntry = {
        id: `${selectedDate}-sub-${subject.id}-${Date.now()}`,
        subjectId: subject.id,
        title: subject.name,
        code: subject.code,
        type: subject.type || 'LEC',
        room: subject.room || 'Room TBD',
        prof: subject.prof || 'Faculty',
        time: customTime.trim() || undefined,
        status: initialStatus,
      };
    } else {
      if (!customTitle.trim()) return;
      newEntry = {
        id: `${selectedDate}-custom-${Date.now()}`,
        title: customTitle.trim(),
        code: customCode.trim().toUpperCase() || 'EXTRA',
        type: customType,
        room: customRoom.trim() || 'Room TBD',
        prof: customProf.trim() || 'Instructor',
        time: customTime.trim() || undefined,
        status: initialStatus,
      };
    }

    if (newEntry) {
      commitDayClasses(selectedDate, [...selectedDayClasses, newEntry]);
      setIsAddModalOpen(false);
    }
  };

  const handlePrevMonth = () => {
    if (currentMonthIdx === 0) {
      setCurrentMonthIdx(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonthIdx(currentMonthIdx - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIdx === 11) {
      setCurrentMonthIdx(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonthIdx(currentMonthIdx + 1);
    }
  };

  // Compute stats for current month
  const currentMonthPrefix = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}`;
  const monthLogs = logs.filter((l) => l.date.startsWith(currentMonthPrefix));

  const fullCount = monthLogs.filter((l) => l.status === 'full').length;
  const partialCount = monthLogs.filter((l) => l.status === 'partial').length;
  const absentCount = monthLogs.filter((l) => l.status === 'absent').length;

  const renderStatusSymbol = (status: HistoricalLog['status']) => {
    switch (status) {
      case 'full':
        return <span className="w-2 h-2 rounded-full bg-zinc-300 block" />;
      case 'partial':
        return <span className="w-2 h-2 rounded-full border border-amber-400 bg-amber-400/20 block" />;
      case 'absent':
        return <span className="w-2 h-2 rounded-full border border-dashed border-red-500 bg-red-500/20 block" />;
      default:
        return null;
    }
  };

  const getStatusLabel = (status: HistoricalLog['status']) => {
    switch (status) {
      case 'full':
        return { text: 'Full Attendance', tone: 'text-emerald-400' };
      case 'partial':
        return { text: 'Partial Attendance', tone: 'text-amber-400' };
      case 'absent':
        return { text: 'Absent / Missed', tone: 'text-red-400' };
      default:
        return { text: 'Not Logged', tone: 'text-zinc-500' };
    }
  };

  // =========================================================================
  // DAY DETAIL & CLASS ATTENDANCE EDITOR VIEW
  // =========================================================================
  if (selectedDate) {
    const { year, monthIdx, day, dateObj } = parseDateKey(selectedDate);
    const weekdayLabel = WEEKDAY_NAMES[dateObj.getDay()];
    const formattedDateTitle = `${weekdayLabel}, ${day} ${MONTHS[monthIdx]} ${year}`;

    const activeClasses = selectedDayClasses.filter((c) => c.status !== 'off');
    const attendedCount = activeClasses.filter((c) => c.status === 'attended').length;
    const missedCount = activeClasses.filter((c) => c.status === 'missed').length;
    const offCount = selectedDayClasses.filter((c) => c.status === 'off').length;
    const currentDayStatus =
      logsByDate.get(selectedDate)?.classes !== undefined
        ? deriveDayStatus(selectedDayClasses)
        : logsByDate.get(selectedDate)?.status ?? deriveDayStatus(selectedDayClasses);
    const statusMeta = getStatusLabel(currentDayStatus);

    return (
      <div className="flex flex-col gap-6">
        {/* Top Navigation Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedDate(null)}
            className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-zinc-400 hover:text-white py-2 px-3.5 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft size={14} />
            Back to Calendar
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStepDay(-1)}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white py-2 px-3 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Previous day"
            >
              <ChevronLeft size={14} />
              Prev Day
            </button>
            <button
              type="button"
              onClick={() => handleStepDay(1)}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 hover:text-white py-2 px-3 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Next day"
            >
              Next Day
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Date Header & Summary */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-border-default">
          <div>
            <h1 className="font-sans text-2xl md:text-4xl font-black tracking-tight text-[#E4E4E7]">
              {formattedDateTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono mt-2 tabular-nums">
              <span className={`font-bold ${statusMeta.tone}`}>{statusMeta.text}</span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span className="text-zinc-400">
                {attendedCount} attended, {missedCount} missed
                {offCount > 0 ? `, ${offCount} class off` : ''}
              </span>
              <span className="text-zinc-600" aria-hidden="true">·</span>
              <span className="text-zinc-500">
                {selectedDayClasses.length} {selectedDayClasses.length === 1 ? 'class' : 'classes'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddClassModal}
              className="inline-flex items-center gap-1.5 bg-white text-black hover:bg-zinc-200 font-sans font-bold text-xs py-2 px-4 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus size={14} className="stroke-[2.5]" />
              Add Class
            </button>
          </div>
        </div>

        {/* Quick Bulk Controls Bar (only when day has classes) */}
        {selectedDayClasses.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-zinc-500 font-sans">
              Select a status for each class below. Click an active option again to clear it.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkStatus('attended')}
                className="py-1.5 px-3 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface text-zinc-300 hover:text-white font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Mark All Attended
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('missed')}
                className="py-1.5 px-3 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface text-zinc-300 hover:text-white font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Mark All Missed
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('unmarked')}
                className="py-1.5 px-3 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface text-zinc-400 hover:text-white font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Clear Day
              </button>
              <button
                type="button"
                onClick={handleResetToTimetable}
                className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-lg border border-border-default hover:border-border-heavy bg-bg-secondary-surface text-zinc-400 hover:text-white font-mono text-[11px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Restore this day's classes from your weekly timetable"
              >
                <RotateCcw size={12} />
                Sync Timetable
              </button>
            </div>
          </div>
        )}

        {/* Classes List or Empty Free-Day State */}
        {selectedDayClasses.length === 0 ? (
          <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-10 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-bg-primary border border-border-default flex items-center justify-center text-zinc-400">
              <CalendarIcon size={20} />
            </div>
            <div className="max-w-md">
              <h2 className="font-sans text-lg font-bold text-[#E4E4E7]">
                No classes scheduled for {weekdayLabel}
              </h2>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                This day is currently free on your weekly timetable. You can still add an extra lecture, lab, or makeup session for this date.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-2">
              <button
                type="button"
                onClick={openAddClassModal}
                className="inline-flex items-center gap-1.5 bg-white text-black hover:bg-zinc-200 font-sans font-bold text-xs py-2.5 px-4 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus size={14} className="stroke-[2.5]" />
                Add Class to {day} {MONTHS[monthIdx]}
              </button>
              <button
                type="button"
                onClick={handleResetToTimetable}
                className="inline-flex items-center gap-1.5 py-2.5 px-4 rounded-lg border border-border-default hover:border-border-heavy text-zinc-400 hover:text-white font-mono text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw size={13} />
                Load Weekly Timetable
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {selectedDayClasses.map((cls, index) => {
              const typeColor = TYPE_COLORS[cls.type]?.text || 'text-zinc-400';

              return (
                <div
                  key={cls.id}
                  className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default hover:border-border-heavy transition-colors flex flex-col justify-between gap-5"
                >
                  {/* Top Info Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                        <span className="text-zinc-500">
                          {cls.time ? cls.time : `Session #${index + 1}`}
                        </span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className={`font-bold ${typeColor}`}>{cls.type}</span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="text-zinc-400">{cls.code}</span>
                      </div>
                      <h3 className="font-sans text-lg font-bold text-[#E4E4E7] mt-1 truncate">
                        {cls.title}
                      </h3>
                      <span className="text-xs text-zinc-400 mt-0.5 font-sans">
                        {cls.room} · {cls.prof}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveClassFromDay(cls.id)}
                      className="p-2 text-zinc-500 hover:text-red-400 hover:bg-bg-primary rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Remove class from this day"
                      aria-label={`Remove ${cls.title} from ${formattedDateTitle}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Attendance Toggles (re-click active button to clear selection) */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleClassStatusToggle(cls.id, 'attended')}
                      aria-pressed={cls.status === 'attended'}
                      title={
                        cls.status === 'attended'
                          ? 'Click again to clear selection'
                          : 'Mark as attended'
                      }
                      className={`flex-1 py-2.5 text-[11px] font-mono tracking-wider font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        cls.status === 'attended'
                          ? 'bg-white text-black shadow-lg shadow-white/5'
                          : 'bg-transparent text-zinc-400 border border-border-default hover:bg-bg-secondary hover:text-[#E4E4E7]'
                      }`}
                    >
                      ATTENDED
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClassStatusToggle(cls.id, 'missed')}
                      aria-pressed={cls.status === 'missed'}
                      title={
                        cls.status === 'missed'
                          ? 'Click again to clear selection'
                          : 'Mark as missed'
                      }
                      className={`flex-1 py-2.5 text-[11px] font-mono tracking-wider font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        cls.status === 'missed'
                          ? 'bg-black text-red-400 border border-red-500/30'
                          : 'bg-transparent text-zinc-400 border border-border-default hover:bg-bg-secondary hover:text-[#E4E4E7]'
                      }`}
                    >
                      MISSED
                    </button>
                    <button
                      type="button"
                      onClick={() => handleClassStatusToggle(cls.id, 'off')}
                      aria-pressed={cls.status === 'off'}
                      title={
                        cls.status === 'off'
                          ? 'Click again to clear selection'
                          : 'Mark class as off'
                      }
                      className={`flex-1 py-2.5 text-[11px] font-mono tracking-wider font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        cls.status === 'off'
                          ? 'bg-bg-secondary text-zinc-300 border border-border-heavy'
                          : 'bg-transparent text-zinc-400 border border-border-default hover:bg-bg-secondary hover:text-[#E4E4E7]'
                      }`}
                    >
                      CLASS OFF
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Add Class to Specific Date Modal */}
        {isAddModalOpen && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[110]">
            <form
              onSubmit={handleAddClassToDay}
              className="bg-bg-elevated-primary border border-border-default rounded-2xl w-full max-w-md p-6 flex flex-col gap-4 shadow-2xl relative"
            >
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="absolute top-5 right-5 p-1 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                aria-label="Close add class dialog"
              >
                <X size={18} />
              </button>

              <div>
                <h3 className="font-sans text-lg font-bold text-white">Add Class to Day</h3>
                <p className="text-xs text-zinc-400 mt-0.5">{formattedDateTitle}</p>
              </div>

              {/* Segmented Source Selector */}
              {subjects.length > 0 && (
                <div className="grid grid-cols-2 gap-1 p-1 bg-bg-primary rounded-lg border border-border-default">
                  <button
                    type="button"
                    onClick={() => setAddMode('subject')}
                    className={`py-1.5 text-xs font-mono font-bold rounded-md transition-colors cursor-pointer ${
                      addMode === 'subject'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    From Subjects
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddMode('custom')}
                    className={`py-1.5 text-xs font-mono font-bold rounded-md transition-colors cursor-pointer ${
                      addMode === 'custom'
                        ? 'bg-white text-black'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Custom Class
                  </button>
                </div>
              )}

              {addMode === 'subject' && subjects.length > 0 ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-mono text-zinc-400">Subject</label>
                    <select
                      value={selectedSubjectId}
                      onChange={(e) => setSelectedSubjectId(e.target.value)}
                      className="bg-bg-primary border border-border-default rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-white cursor-pointer"
                    >
                      {subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name} ({sub.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-mono text-zinc-400">Time Slot (optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. 10:00 - 11:30"
                      value={customTime}
                      onChange={(e) => setCustomTime(e.target.value)}
                      className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                    />
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-mono text-zinc-400">Class Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Linear Algebra Tutorial"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-mono text-zinc-400">Code</label>
                      <input
                        type="text"
                        placeholder="e.g. MA-204"
                        value={customCode}
                        onChange={(e) => setCustomCode(e.target.value)}
                        className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-mono text-zinc-400">Type</label>
                      <select
                        value={customType}
                        onChange={(e) =>
                          setCustomType(e.target.value as 'LEC' | 'LAB' | 'SEM' | 'EXTRA')
                        }
                        className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white cursor-pointer"
                      >
                        <option value="LEC">Lecture (LEC)</option>
                        <option value="LAB">Lab (LAB)</option>
                        <option value="SEM">Seminar (SEM)</option>
                        <option value="EXTRA">Extra (EXTRA)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-mono text-zinc-400">Room</label>
                      <input
                        type="text"
                        placeholder="e.g. Room 204"
                        value={customRoom}
                        onChange={(e) => setCustomRoom(e.target.value)}
                        className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-mono text-zinc-400">Time (optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. 14:00 - 15:00"
                        value={customTime}
                        onChange={(e) => setCustomTime(e.target.value)}
                        className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-mono text-zinc-400">Professor</label>
                    <input
                      type="text"
                      placeholder="e.g. Dr. Patel"
                      value={customProf}
                      onChange={(e) => setCustomProf(e.target.value)}
                      className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
                    />
                  </div>
                </div>
              )}

              {/* Initial Attendance Status */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-mono text-zinc-400">Attendance Status</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['attended', 'missed', 'off', 'unmarked'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setInitialStatus(st)}
                      className={`py-2 text-[10px] font-mono font-bold uppercase rounded-lg border transition-colors cursor-pointer ${
                        initialStatus === st
                          ? 'bg-white text-black border-white'
                          : 'bg-bg-primary text-zinc-400 border-border-default hover:text-white'
                      }`}
                    >
                      {st === 'off' ? 'Class Off' : st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2.5 mt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-2.5 bg-transparent text-zinc-400 hover:text-white border border-border-default hover:border-border-heavy rounded-xl text-xs font-mono font-bold uppercase transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-white text-black hover:bg-zinc-200 rounded-xl text-xs font-mono font-bold uppercase transition-colors cursor-pointer"
                >
                  Add Class
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MONTHLY CALENDAR GRID VIEW
  // =========================================================================
  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-[#E4E4E7] hidden lg:block">
          Historical Log
        </h1>
        <p className="text-sm md:text-base text-zinc-400 font-sans mt-1">
          Select any date to view and edit attendance for each individual class on that day.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-2">
        {/* Calendar Grid Display (7 columns in lg layout) */}
        <div className="lg:col-span-7 bg-bg-secondary-surface p-6 rounded-2xl border border-border-default flex flex-col gap-5">
          {/* Calendar Month Navigation Selector */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-2 hover:bg-bg-primary border border-transparent hover:border-border-default rounded-full text-zinc-400 hover:text-white transition-all cursor-pointer"
            >
              <ChevronLeft size={18} />
            </button>

            <h3 className="font-sans text-lg font-bold text-[#E4E4E7] tracking-tight">
              {MONTHS[currentMonthIdx]} {currentYear}
            </h3>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-2 hover:bg-bg-primary border border-transparent hover:border-border-default rounded-full text-zinc-400 hover:text-white transition-all cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Weekday Labels (Mon-Sun) */}
          <div className="grid grid-cols-7 text-center font-mono text-[11px] font-bold text-zinc-500 uppercase tracking-wider py-1 border-b border-border-default">
            <span>M</span>
            <span>T</span>
            <span>W</span>
            <span>T</span>
            <span>F</span>
            <span>S</span>
            <span>S</span>
          </div>

          {/* Calendar Grid Squares */}
          <div className="grid grid-cols-7 gap-y-2.5 gap-x-1.5 mt-1 text-center font-mono text-sm tabular-nums">
            {/* Blank offset fillers */}
            {Array.from({ length: startDayOffset }).map((_, idx) => (
              <div key={`offset-${idx}`} className="h-12" />
            ))}

            {/* Real Days of the Month */}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dateStr = formatDateKey(currentYear, currentMonthIdx, dayNum);
              const dayLog = getDayLog(dateStr);
              const status = getDayStatus(dayNum);

              return (
                <button
                  key={`day-${dayNum}`}
                  type="button"
                  onClick={() => handleOpenDate(dayNum)}
                  className={`h-12 flex flex-col items-center justify-between py-1.5 px-1 rounded-lg border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${
                    status !== 'none'
                      ? 'bg-bg-primary border-border-heavy font-bold hover:border-white/50'
                      : 'border-transparent hover:border-border-heavy hover:bg-bg-primary'
                  }`}
                  title={`Open ${dayNum} ${MONTHS[currentMonthIdx]} ${currentYear} to edit class attendance`}
                  aria-label={`Open ${dayNum} ${MONTHS[currentMonthIdx]} ${currentYear}`}
                >
                  <span className="text-xs text-zinc-200">
                    {String(dayNum).padStart(2, '0')}
                  </span>
                  <div className="h-3 flex items-center justify-center">
                    {renderStatusSymbol(status)}
                    {status === 'none' && dayLog?.classes && dayLog.classes.length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-600 block" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side: Legend & Statistics Summary (5 columns in lg layout) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <span className="text-xs font-mono uppercase tracking-widest text-zinc-500 lg:mt-2">
            Summary Metrics
          </span>

          {/* Full Attendance */}
          <div className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default flex justify-between items-center group">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-zinc-300 block" />
              <div className="flex flex-col">
                <span className="text-sm font-bold text-[#E4E4E7]">Full Attendance</span>
                <span className="text-xs text-zinc-500">All classes attended</span>
              </div>
            </div>
            <div className="text-3xl font-black text-[#E4E4E7] font-mono tabular-nums">
              {String(fullCount).padStart(2, '0')}
            </div>
          </div>

          {/* Partial / Late Attendance */}
          <div className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default flex justify-between items-center group">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full border-2 border-amber-400 bg-amber-400/20 block" />
              <div className="flex flex-col">
                <span className="text-sm font-bold text-[#E4E4E7]">Partial / Late</span>
                <span className="text-xs text-zinc-500">Attended some classes</span>
              </div>
            </div>
            <div className="text-3xl font-black text-[#E4E4E7] font-mono tabular-nums">
              {String(partialCount).padStart(2, '0')}
            </div>
          </div>

          {/* Absent / Missed Attendance */}
          <div className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default flex justify-between items-center group">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full border-2 border-dashed border-red-500 bg-red-500/20 block" />
              <div className="flex flex-col">
                <span className="text-sm font-bold text-[#E4E4E7]">Absent / Missed</span>
                <span className="text-xs text-zinc-500">Missed entire schedule</span>
              </div>
            </div>
            <div className="text-3xl font-black text-[#E4E4E7] font-mono tabular-nums">
              {String(absentCount).padStart(2, '0')}
            </div>
          </div>

          {/* Legend helper info */}
          <div className="p-4 bg-bg-secondary-surface/50 border border-border-default rounded-2xl text-xs text-zinc-400 leading-relaxed font-sans flex gap-2.5 items-start">
            <Info size={16} className="text-zinc-400 shrink-0 mt-0.5" />
            <div>
              <span className="text-[#E4E4E7] font-semibold">Interactive Calendar:</span> Click any date to open that day&apos;s class list and mark individual sessions as attended, missed, or class off. Monthly indicators update automatically.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

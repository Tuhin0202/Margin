import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  AttendanceStatus,
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
} from '../../domain/types';
import { getLocalDateInTimezone } from '../../domain/semester/lifecycle';
import {
  addExtraOccurrenceToday,
  setOccurrenceStatus,
} from '../../data/local/repositories/occurrenceRepo';
import { OccurrenceCard } from '../../components/attendance/OccurrenceCard';
import { Modal } from '../../components/ui/Modal';

interface CalendarViewProps {
  semester: LocalSemester;
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
  attendanceHistory: LocalAttendanceHistory[];
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function formatDateKey(year: number, monthIdx: number, day: number): string {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export default function CalendarView({
  semester,
  subjects,
  occurrences,
  attendanceHistory,
  onError,
  onNotice,
}: CalendarViewProps) {
  const todayLocal = getLocalDateInTimezone(semester.timezone);
  const initialDate =
    todayLocal >= semester.startDate && todayLocal <= semester.endDate
      ? todayLocal
      : semester.startDate;

  const [initY, initM] = initialDate.split('-').map(Number);
  const [currentYear, setCurrentYear] = useState(initY);
  const [currentMonthIdx, setCurrentMonthIdx] = useState(initM - 1);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);

  const [isExtraOpen, setIsExtraOpen] = useState(false);
  const [extraSubjectId, setExtraSubjectId] = useState(subjects[0]?.id ?? '');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('Pending');

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  // Include occurrences even if their subject was soft-deleted so historical counts stay visible,
  // or filter to semester subjects (active + historical Deleted provenance).
  const occurrencesByDate = useMemo(() => {
    const map = new Map<string, LocalOccurrence[]>();
    for (const occ of occurrences) {
      const list = map.get(occ.classDate) ?? [];
      list.push(occ);
      map.set(occ.classDate, list);
    }
    for (const list of map.values()) {
      list.sort(
        (a, b) =>
          a.orderSnapshot - b.orderSnapshot || a.createdAt.localeCompare(b.createdAt)
      );
    }
    return map;
  }, [occurrences]);

  const historyByOccId = useMemo(() => {
    const map = new Map<string, LocalAttendanceHistory[]>();
    for (const h of attendanceHistory) {
      const list = map.get(h.occurrenceId) ?? [];
      list.push(h);
      map.set(h.occurrenceId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.changedAt.localeCompare(a.changedAt));
    }
    return map;
  }, [attendanceHistory]);

  const daysInMonth = useMemo(
    () => new Date(currentYear, currentMonthIdx + 1, 0).getDate(),
    [currentYear, currentMonthIdx]
  );

  const startDayOffset = useMemo(() => {
    const firstWeekday = new Date(currentYear, currentMonthIdx, 1).getDay();
    return (firstWeekday + 6) % 7; // Mon=0..Sun=6
  }, [currentYear, currentMonthIdx]);

  const selectedOccurrences = occurrencesByDate.get(selectedDate) ?? [];

  const nextPendingDate = useMemo(() => {
    const pendingDates = occurrences
      .filter((o) => o.status === 'Pending' && o.classDate <= todayLocal)
      .map((o) => o.classDate)
      .sort();
    return pendingDates[0] ?? null;
  }, [occurrences, todayLocal]);

  const jumpToDate = (dateStr: string) => {
    const [y, m] = dateStr.split('-').map(Number);
    setCurrentYear(y);
    setCurrentMonthIdx(m - 1);
    setSelectedDate(dateStr);
  };

  const handlePrevMonth = () => {
    if (currentMonthIdx === 0) {
      setCurrentMonthIdx(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonthIdx((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonthIdx === 11) {
      setCurrentMonthIdx(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonthIdx((m) => m + 1);
    }
  };

  const handleToggleStatus = async (
    occurrenceId: string,
    status: AttendanceStatus
  ) => {
    const res = await setOccurrenceStatus(occurrenceId, status);
    if (!res.ok) onError(res.message);
  };

  const handleAddExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraSubjectId) return;
    const res = await addExtraOccurrenceToday({
      semesterId: semester.id,
      subjectId: extraSubjectId,
      classDate: todayLocal,
      initialStatus: extraStatus,
    });
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setIsExtraOpen(false);
    onNotice(`Added Extra class for today (${todayLocal}).`);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-white">
            Calendar
          </h1>
          <p className="text-sm text-zinc-400 font-sans mt-1">
            Select a date to view and mark that day&apos;s scheduled classes.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => jumpToDate(todayLocal)}
            className="px-3.5 py-2 rounded-full bg-bg-secondary-surface border border-border-default hover:border-white text-xs font-mono text-white cursor-pointer"
          >
            Today ({todayLocal})
          </button>
          {nextPendingDate && (
            <button
              type="button"
              onClick={() => jumpToDate(nextPendingDate)}
              className="px-3.5 py-2 rounded-full bg-amber-950/30 border border-amber-500/30 text-xs font-mono text-amber-300 flex items-center gap-1.5 cursor-pointer"
            >
              <Clock size={12} />
              Next Pending ({nextPendingDate})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Month Grid */}
        <div className="lg:col-span-7 bg-bg-secondary-surface border border-border-default rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-2 rounded-xl bg-bg-primary border border-border-default text-zinc-300 hover:text-white cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <h2 className="font-sans text-lg font-bold text-white">
              {MONTHS[currentMonthIdx]} {currentYear}
            </h2>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-2 rounded-xl bg-bg-primary border border-border-default text-zinc-300 hover:text-white cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_HEADERS.map((h) => (
              <div
                key={h}
                className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 py-1"
              >
                {h}
              </div>
            ))}

            {Array.from({ length: startDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} aria-hidden="true" />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const dateKey = formatDateKey(currentYear, currentMonthIdx, day);
              const dayOccs = occurrencesByDate.get(dateKey) ?? [];
              const isSelected = selectedDate === dateKey;
              const isToday = todayLocal === dateKey;
              const inSemester =
                dateKey >= semester.startDate && dateKey <= semester.endDate;

              const attended = dayOccs.filter((o) => o.status === 'Attended').length;
              const missed = dayOccs.filter((o) => o.status === 'Missed').length;
              const pending = dayOccs.filter((o) => o.status === 'Pending').length;

              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDate(dateKey)}
                  aria-pressed={isSelected}
                  aria-label={`${dateKey}: ${dayOccs.length} classes (${attended} attended, ${missed} missed, ${pending} pending)`}
                  className={`min-h-[58px] p-1.5 rounded-xl border flex flex-col items-center justify-between transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white text-black border-white'
                      : isToday
                        ? 'bg-bg-secondary border-zinc-400 text-white'
                        : inSemester
                          ? 'bg-bg-primary border-border-default text-zinc-200 hover:border-border-heavy'
                          : 'bg-bg-primary/40 border-border-light text-zinc-500 hover:border-border-default'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-mono font-bold">{day}</span>
                    {isToday && (
                      <span
                        className={`text-[8px] font-mono uppercase px-1 rounded ${
                          isSelected
                            ? 'bg-black/15 text-black'
                            : 'bg-white/15 text-white'
                        }`}
                      >
                        Today
                      </span>
                    )}
                  </div>

                  {dayOccs.length > 0 && (
                    <div className="flex items-center gap-1 text-[9px] font-mono">
                      {attended > 0 && (
                        <span
                          className={
                            isSelected ? 'text-emerald-800 font-bold' : 'text-emerald-400'
                          }
                        >
                          {attended}A
                        </span>
                      )}
                      {missed > 0 && (
                        <span
                          className={
                            isSelected ? 'text-red-700 font-bold' : 'text-red-400'
                          }
                        >
                          {missed}M
                        </span>
                      )}
                      {pending > 0 && (
                        <span
                          className={
                            isSelected ? 'text-amber-800 font-bold' : 'text-amber-400'
                          }
                        >
                          {pending}P
                        </span>
                      )}
                      {attended === 0 && missed === 0 && pending === 0 && (
                        <span className="text-zinc-500">{dayOccs.length}O</span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected-Date Class List */}
        <div className="lg:col-span-5 bg-bg-secondary-surface border border-border-default rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                Selected Date
              </span>
              <h2 className="font-sans text-xl font-bold text-white mt-0.5">
                {selectedDate}
                {selectedDate === todayLocal && (
                  <span className="ml-2 text-xs font-mono text-emerald-400">
                    (Today)
                  </span>
                )}
              </h2>
            </div>

            {selectedDate === todayLocal && subjects.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setExtraSubjectId(subjects[0]?.id ?? '');
                  setExtraStatus('Pending');
                  setIsExtraOpen(true);
                }}
                className="px-3 py-1.5 rounded-full bg-bg-primary border border-border-default hover:border-white text-xs font-mono text-white flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Sparkles size={12} />
                Add Extra
              </button>
            )}
          </div>

          {selectedOccurrences.length === 0 ? (
            <div className="bg-bg-primary border border-border-default rounded-xl p-6 text-center text-xs text-zinc-400">
              No class occurrences scheduled on {selectedDate}.
              {selectedDate !== todayLocal && (
                <p className="mt-1 text-zinc-500">
                  One-time Extra classes can only be added for today ({todayLocal}).
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {selectedOccurrences.map((occ, idx) => (
                <OccurrenceCard
                  key={occ.id}
                  occurrence={occ}
                  subject={subjectMap.get(occ.subjectId)}
                  orderNumber={idx + 1}
                  history={historyByOccId.get(occ.id) ?? []}
                  showHistoryToggle
                  onToggleStatus={handleToggleStatus}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Today-Only Extra Class Modal */}
      <Modal
        open={isExtraOpen}
        onClose={() => setIsExtraOpen(false)}
        title="Add Extra Class (Today Only)"
        subtitle={`Creates a one-time occurrence on ${todayLocal} tagged Extra.`}
      >
        <form onSubmit={handleAddExtra} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Subject *
            </label>
            <select
              required
              value={extraSubjectId}
              onChange={(e) => setExtraSubjectId(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm text-white"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Initial Status
            </label>
            <select
              value={extraStatus}
              onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm font-mono text-white"
            >
              <option value="Pending">Pending</option>
              <option value="Attended">Attended</option>
              <option value="Missed">Missed</option>
              <option value="Off">Off</option>
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
          >
            Add Extra Class
          </button>
        </form>
      </Modal>
    </div>
  );
}

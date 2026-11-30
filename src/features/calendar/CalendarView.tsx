import React, { useEffect, useMemo, useState } from 'react';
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
  requestedDate?: string | null;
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
  requestedDate,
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

  useEffect(() => {
    if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) return;
    const [y, m] = requestedDate.split('-').map(Number);
    setCurrentYear(y);
    setCurrentMonthIdx(m - 1);
    setSelectedDate(requestedDate);
  }, [requestedDate]);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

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
    return (firstWeekday + 6) % 7;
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
    <div className="flex flex-col gap-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1 pb-1">
        <div>
          <span className="text-xs font-mono text-text-secondary">
            {semester.name} • {semester.startDate} → {semester.endDate}
          </span>
          <h1 className="font-sans text-3xl md:text-5xl font-bold tracking-tight text-text-primary mt-1">
            Calendar
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => jumpToDate(todayLocal)}
            className="px-4 py-2 rounded-full bg-bg-secondary-surface border border-border-default hover:border-border-heavy text-xs font-mono font-semibold text-text-primary cursor-pointer"
          >
            Today ({todayLocal})
          </button>
          {nextPendingDate && (
            <button
              type="button"
              onClick={() => jumpToDate(nextPendingDate)}
              className="px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-xs font-mono font-semibold text-amber-800 flex items-center gap-1.5 cursor-pointer"
            >
              <Clock size={12} />
              Next Pending ({nextPendingDate})
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-start">
        {/* Month Grid Card */}
        <div className="lg:col-span-7 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="p-2.5 rounded-full bg-bg-secondary border border-border-default text-text-primary hover:border-border-heavy cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <h2 className="font-sans text-lg font-bold text-text-primary">
              {MONTHS[currentMonthIdx]} {currentYear}
            </h2>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="p-2.5 rounded-full bg-bg-secondary border border-border-default text-text-primary hover:border-border-heavy cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_HEADERS.map((h) => (
              <div
                key={h}
                className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary py-1"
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
                  className={`min-h-[60px] p-1.5 rounded-lg border flex flex-col items-center justify-between transition-all cursor-pointer ${isSelected
                      ? 'bg-[#111315] text-white border-[#111315]'
                      : isToday
                        ? 'bg-[#86EFAC]/30 border-[#16A34A]/40 text-text-primary'
                        : inSemester
                          ? 'bg-bg-secondary border-border-default text-text-primary hover:border-border-heavy'
                          : 'bg-bg-primary/50 border-border-light text-text-tertiary hover:border-border-default'
                    }`}
                >
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-mono font-bold">{day}</span>
                    {isToday && (
                      <span
                        className={`text-[8px] font-mono uppercase px-1 rounded ${isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-[#111315] text-white'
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
                            isSelected ? 'text-[#86EFAC] font-bold' : 'text-emerald-700 font-bold'
                          }
                        >
                          {attended}A
                        </span>
                      )}
                      {missed > 0 && (
                        <span
                          className={
                            isSelected ? 'text-red-300 font-bold' : 'text-red-600 font-bold'
                          }
                        >
                          {missed}M
                        </span>
                      )}
                      {pending > 0 && (
                        <span
                          className={
                            isSelected ? 'text-amber-300 font-bold' : 'text-amber-700 font-bold'
                          }
                        >
                          {pending}P
                        </span>
                      )}
                      {attended === 0 && missed === 0 && pending === 0 && (
                        <span className={isSelected ? 'text-zinc-300' : 'text-text-tertiary'}>
                          {dayOccs.length}O
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected-Date Focus Card */}
        <div className="lg:col-span-5 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-text-tertiary">
                Selected Date
              </span>
              <h2 className="font-sans text-xl font-bold text-text-primary mt-0.5">
                {selectedDate}
                {selectedDate === todayLocal && (
                  <span className="ml-2 text-xs font-mono text-emerald-700">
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
                className="px-3.5 py-2 rounded-full bg-[#111315] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Sparkles size={12} />
                Add Extra
              </button>
            )}
          </div>

          {selectedOccurrences.length === 0 ? (
            <div className="bg-bg-secondary border border-border-default rounded-lg p-6 text-center text-xs text-text-secondary">
              No class occurrences scheduled on {selectedDate}.
              {selectedDate !== todayLocal && (
                <p className="mt-1 text-text-tertiary">
                  One-time Extra classes can only be added for today ({todayLocal}).
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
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

      <Modal
        open={isExtraOpen}
        onClose={() => setIsExtraOpen(false)}
        title="Add Extra Class (Today Only)"
        subtitle={`Creates a one-time occurrence on ${todayLocal} tagged Extra.`}
      >
        <form onSubmit={handleAddExtra} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cal-extra-subject"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Subject *
              </label>
              <select
                id="cal-extra-subject"
                required
                value={extraSubjectId}
                onChange={(e) => setExtraSubjectId(e.target.value)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm text-text-primary"
              >
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
          </div>
          <div className="flex flex-col gap-1.5">
              <label
                htmlFor="cal-extra-status"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Initial Status
              </label>
              <select
                id="cal-extra-status"
                value={extraStatus}
                onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm font-mono text-text-primary"
              >
                <option value="Pending">Pending</option>
                <option value="Attended">Attended</option>
                <option value="Missed">Missed</option>
                <option value="Off">Off</option>
              </select>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-[#111315] text-white font-semibold text-xs uppercase tracking-wider hover:opacity-90 cursor-pointer"
          >
            Add Extra Class
          </button>
        </form>
      </Modal>
    </div>
  );
}

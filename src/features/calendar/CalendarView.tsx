import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  type AnimationPlaybackControls,
  animate,
  useMotionValue,
} from 'motion/react';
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
  deleteExtraOccurrence,
  setOccurrenceStatus,
} from '../../data/local/repositories/occurrenceRepo';
import { AddExtraClassDrawer } from '../../components/attendance/AddExtraClassDrawer';
import { OccurrenceCard } from '../../components/attendance/OccurrenceCard';
import { useParticleAction } from '../../components/ui/ParticleButton';
import { EmptyState } from '../../components/ui/EmptyState';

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
const SWIPE_VELOCITY = 0.11;
const AXIS_LOCK = 6;
const VELOCITY_WINDOW = 100;
const NEIGHBOUR_OPACITY = 0.35;
const SPRING = { type: 'spring', stiffness: 420, damping: 38 } as const;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface CalendarDrag {
  pointerId: number;
  startX: number;
  startY: number;
  startProgress: number;
  axis: 'x' | 'y' | null;
  width: number;
  samples: { x: number; t: number }[];
}

function shiftMonth(
  year: number,
  monthIdx: number,
  delta: number
): { year: number; monthIdx: number } {
  const total = year * 12 + monthIdx + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12;
  return { year: nextYear, monthIdx: nextMonth };
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);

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

  // SmoothTab continuous swipe track centered on pane 1: [prev, current, next]
  const progress = useMotionValue(1);
  const headerTrackRef = useRef<HTMLDivElement>(null);
  const gridTrackRef = useRef<HTMLDivElement>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const animRef = useRef<AnimationPlaybackControls | null>(null);
  const animRunRef = useRef(0);
  const pendingStepRef = useRef<-1 | 0 | 1>(0);
  const dragRef = useRef<CalendarDrag | null>(null);
  const suppressDateClickRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const [isExtraOpen, setIsExtraOpen] = useState(false);
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const [extraSubjectId, setExtraSubjectId] = useState(subjects[0]?.id ?? '');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('Pending');
  const extraAction = useParticleAction();

  const paint = useCallback(
    (p: number) => {
      const pct = `${(-p * 100) / 3}%`;
      if (gridTrackRef.current) {
        gridTrackRef.current.style.transform = `translate3d(${pct}, 0, 0)`;
      }
      if (headerTrackRef.current) {
        headerTrackRef.current.style.transform = `translate3d(${pct}, 0, 0)`;
      }
      panelRefs.current.forEach((panel, i) => {
        if (panel) {
          const d = Math.min(Math.abs(p - i), 1);
          panel.style.opacity = String(1 - d * (1 - NEIGHBOUR_OPACITY));
        }
      });
    },
    []
  );

  useEffect(() => {
    const unsubscribe = progress.on('change', paint);
    const query =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const sync = () => {
      reducedMotionRef.current = Boolean(query?.matches);
    };
    sync();
    query?.addEventListener?.('change', sync);
    return () => {
      unsubscribe();
      query?.removeEventListener?.('change', sync);
      animRef.current?.stop();
    };
  }, [paint, progress]);

  useLayoutEffect(() => {
    progress.jump(1);
    paint(1);
  }, [currentYear, currentMonthIdx, paint, progress]);

  useEffect(() => {
    if (!requestedDate || !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) return;
    const [y, m] = requestedDate.split('-').map(Number);
    pendingStepRef.current = 0;
    animRef.current?.stop();
    animRunRef.current += 1;
    setCurrentYear(y);
    setCurrentMonthIdx(m - 1);
    setSelectedDate(requestedDate);
}, [requestedDate]);

const subjectMap = useMemo(
  () => new Map(subjects.map((s) => [s.id, s])),
  [subjects]
);

const activeSubjectIds = useMemo(
  () => new Set(subjects.map((s) => s.id)),
  [subjects]
);

const activeOccurrences = useMemo(
  () => occurrences.filter((o) => activeSubjectIds.has(o.subjectId)),
  [occurrences, activeSubjectIds]
);

const occurrencesByDate = useMemo(() => {
  const map = new Map<string, LocalOccurrence[]>();
  for (const occ of activeOccurrences) {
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
}, [activeOccurrences]);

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

  const visibleMonths = useMemo(
    () => [
      shiftMonth(currentYear, currentMonthIdx, -1),
      { year: currentYear, monthIdx: currentMonthIdx },
      shiftMonth(currentYear, currentMonthIdx, 1),
    ],
    [currentYear, currentMonthIdx]
  );

const selectedOccurrences = occurrencesByDate.get(selectedDate) ?? [];

const nextPendingDate = useMemo(() => {
  const pendingDates = activeOccurrences
    .filter((o) => o.status === 'Pending' && o.classDate <= todayLocal)
    .map((o) => o.classDate)
    .sort();
  return pendingDates[0] ?? null;
}, [activeOccurrences, todayLocal]);

const jumpToDate = (dateStr: string) => {
  const [y, m] = dateStr.split('-').map(Number);
  pendingStepRef.current = 0;
  animRef.current?.stop();
  animRunRef.current += 1;
  setCurrentYear(y);
  setCurrentMonthIdx(m - 1);
  setSelectedDate(dateStr);
};

const commitMonthStep = useCallback((step: -1 | 1) => {
  setCurrentYear((y) => {
    const next = shiftMonth(y, currentMonthIdx, step);
    return next.year;
  });
  setCurrentMonthIdx((m) => shiftMonth(currentYear, m, step).monthIdx);
}, [currentYear, currentMonthIdx]);

const settleMonthPane = useCallback(
  (targetPane: 0 | 1 | 2, opts: { velocity?: number } = {}) => {
    animRef.current?.stop();
    animRunRef.current += 1;
    const runId = animRunRef.current;

      if (targetPane === 1) {
        pendingStepRef.current = 0;
        animRef.current = reducedMotionRef.current
          ? animate(progress, 1, { duration: 0.15, ease: EASE_OUT })
          : animate(progress, 1, { ...SPRING, velocity: opts.velocity ?? 0 });
        return;
      }

      const step: -1 | 1 = targetPane === 2 ? 1 : -1;
      pendingStepRef.current = step;
      const ctrl = reducedMotionRef.current
        ? animate(progress, targetPane, { duration: 0.15, ease: EASE_OUT })
        : animate(progress, targetPane, {
          ...SPRING,
          velocity: opts.velocity ?? 0,
        });
      animRef.current = ctrl;
      ctrl.then(() => {
        if (animRunRef.current !== runId) return;
        pendingStepRef.current = 0;
        animRef.current = null;
        commitMonthStep(step);
      });
    },
      [commitMonthStep, progress]
  );

const stepMonthAnimated = useCallback(
  (step: -1 | 1) => {
    if (pendingStepRef.current !== 0) {
      // Flush in-flight month step immediately if user clicks rapidly.
      const flushed = pendingStepRef.current;
      pendingStepRef.current = 0;
      animRef.current?.stop();
      animRunRef.current += 1;
      const base = shiftMonth(currentYear, currentMonthIdx, flushed);
      const next = shiftMonth(base.year, base.monthIdx, step);
      setCurrentYear(next.year);
      setCurrentMonthIdx(next.monthIdx);
      return;
    }
    settleMonthPane(step === 1 ? 2 : 0);
  },
  [currentMonthIdx, currentYear, settleMonthPane]
);

const handlePrevMonth = () => stepMonthAnimated(-1);
const handleNextMonth = () => stepMonthAnimated(1);

const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
    if(pendingStepRef.current !== 0) {
    const flushed = pendingStepRef.current;
    pendingStepRef.current = 0;
    animRef.current?.stop();
    animRunRef.current += 1;
    progress.jump(1);
    paint(1);
    commitMonthStep(flushed);
  }
  dragRef.current = {
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    startProgress: progress.get(),
    axis: null,
    width: e.currentTarget.clientWidth || 1,
    samples: [{ x: e.clientX, t: e.timeStamp }],
  };
};

    const lockAxis = (current: CalendarDrag, e: React.PointerEvent<HTMLDivElement>) => {
      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK) {
        return;
      }
      current.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (current.axis === 'x') {
        animRef.current?.stop();
        animRunRef.current += 1;
        current.startProgress = progress.get();
        current.startX = e.clientX;
        current.samples = [{ x: e.clientX, t: e.timeStamp }];
        e.currentTarget.setPointerCapture?.(e.pointerId);
        e.currentTarget.dataset.dragging = '';
      }
    };

      const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const current = dragRef.current;
        if (!current || current.pointerId !== e.pointerId) return;
        if (current.axis === null) {
          lockAxis(current, e);
        }
        if (current.axis !== 'x') return;

          current.samples.push({ x: e.clientX, t: e.timeStamp });
          while (
            current.samples.length > 2 &&
            e.timeStamp - current.samples[0].t > VELOCITY_WINDOW
          ) {
            current.samples.shift();
          }
          const raw =
            current.startProgress - (e.clientX - current.startX) / current.width;
          progress.set(clamp(raw, 0, 2));
        };

        const endDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
          const current = dragRef.current;
          if (!current || current.pointerId !== e.pointerId) return;
          dragRef.current = null;
          delete e.currentTarget.dataset.dragging;
          if (current.axis !== 'x') return;

          if (!cancelled) {
            suppressDateClickRef.current = true;
            window.setTimeout(() => {
              suppressDateClickRef.current = false;
            }, 0);
          }
          const first = current.samples[0];
          const vx = (e.clientX - first.x) / Math.max(e.timeStamp - first.t, 1);
          const p = progress.get();
          let next = Math.round(p);
          if (!cancelled && Math.abs(vx) > SWIPE_VELOCITY) {
            next = vx < 0 ? Math.floor(p) + 1 : Math.ceil(p) - 1;
          }
          const nextPane = clamp(next, 0, 2) as 0 | 1 | 2;
          settleMonthPane(nextPane, { velocity: (-vx * 1000) / current.width });
        };

        const handleToggleStatus = async (
          occurrenceId: string,
          status: AttendanceStatus
        ) => {
          const res = await setOccurrenceStatus(occurrenceId, status);
          if (!res.ok) onError(res.message);
        };

        const handleDeleteExtra = async (occurrenceId: string) => {
          const res = await deleteExtraOccurrence(occurrenceId);
          if (!res.ok) {
            onError(res.message);
            return;
          }
          onNotice('Extra class deleted');
        };

        const handleAddExtra = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!extraSubjectId) return;
          await extraAction.run(async () => {
            const res = await addExtraOccurrenceToday({
              semesterId: semester.id,
              subjectId: extraSubjectId,
              classDate: todayLocal,
              initialStatus: extraStatus,
            });
            if (!res.ok) {
              onError(res.message);
              return false;
            }
            onNotice(`Added extra class (${todayLocal})`);
            setTimeout(() => setIsExtraOpen(false), 360);
            return true;
          });
        };

        return (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1 pb-1">
              <div>
                <span className="text-xs font-mono text-text-secondary">
                  {semester.name} • {semester.startDate} → {semester.endDate}
                </span>
                <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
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
                    className="px-4 py-2 rounded-full bg-amber-50 border border-amber-200 text-xs font-mono font-semibold text-amber-800 dark:bg-amber-950/50 dark:border-amber-500/35 dark:text-amber-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Clock size={12} />
                    Next Pending ({nextPendingDate})
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                {/* Month Grid Card (SmoothTab continuous swipe & spring slide) */}
                <div className="lg:col-span-7 bg-bg-secondary-surface border border-border-default rounded-xl p-3.5 md:p-5 flex flex-col gap-3 md:gap-4 overflow-hidden">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      aria-label="Previous month"
                      className="p-2.5 rounded-full bg-bg-secondary border border-border-default text-text-primary hover:border-border-heavy cursor-pointer shrink-0"
                    >
                      <ChevronLeft size={16} />
                    </button>
                      <div className="relative flex-1 overflow-hidden">
                        <div
                          ref={headerTrackRef}
                          className="flex will-change-transform"
                          style={{
                            width: '300%',
                            transform: 'translate3d(-33.3333%, 0, 0)',
                          }}
                        >
                          {visibleMonths.map((vm, paneIdx) => (
                            <div
                              key={`${vm.year}-${vm.monthIdx}-title`}
                              aria-hidden={paneIdx !== 1 || undefined}
                              className="w-1/3 text-center"
                            >
                              <h2 className="font-sans text-lg font-bold text-text-primary">
                                {MONTHS[vm.monthIdx]} {vm.year}
                              </h2>
                            </div>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleNextMonth}
                        aria-label="Next month"
                        className="p-2.5 rounded-full bg-bg-secondary border border-border-default text-text-primary hover:border-border-heavy cursor-pointer shrink-0"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>

                            < div
            className="relative touch-pan-y select-none overflow-hidden data-dragging:cursor-grabbing"
                        onClickCapture={(e) => {
                          if (suppressDateClickRef.current) {
                            suppressDateClickRef.current = false;
                            e.preventDefault();
                            e.stopPropagation();
                          }
                        }}
                        onLostPointerCapture={(e) => endDrag(e, false)}
                        onPointerCancel={(e) => endDrag(e, true)}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={(e) => endDrag(e, false)}
                      >
                        <div
                          ref={gridTrackRef}
                          className="flex will-change-transform"
                          style={{
                            width: '300%',
                            transform: 'translate3d(-33.3333%, 0, 0)',
                          }}
                        >
                          {visibleMonths.map((vm, paneIdx) => {
                            const daysCount = new Date(vm.year, vm.monthIdx + 1, 0).getDate();
                            const offsetDays =
                              (new Date(vm.year, vm.monthIdx, 1).getDay() + 6) % 7;
                            const isActivePane = paneIdx === 1;

                            return (
                              <div
                                key={`${vm.year}-${vm.monthIdx}-pane`}
                                ref={(el) => {
                                  panelRefs.current[paneIdx] = el;
                                }}
                                inert={!isActivePane || undefined}
                                aria-hidden={!isActivePane || undefined}
                                className="w-1/3 grid grid-cols-7 gap-1 md:gap-1.5 text-center shrink-0"
                                style={{
                                  opacity: isActivePane ? 1 : NEIGHBOUR_OPACITY,
                                }}
                              >
                                {WEEKDAY_HEADERS.map((h) => (
                                  <div
                                    key={h}
                                    className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary py-1"
                                  >
                                    {h}
                                  </div>
                                ))}

                                  {
                                    Array.from({ length: offsetDays }).map((_, i) => (
                                      <div key={`empty-${i}`} aria-hidden="true" />
                                    ))
                                  }

                                  {
                                    Array.from({ length: daysCount }, (_, i) => i + 1).map(
                                      (day) => {
                                        const dateKey = formatDateKey(vm.year, vm.monthIdx, day);
                                        const dayOccs = occurrencesByDate.get(dateKey) ?? [];
                                        const isSelected = selectedDate === dateKey;
                                        const isToday = todayLocal === dateKey;
                                        const inSemester =
                                          dateKey >= semester.startDate &&
                                          dateKey <= semester.endDate;

                        const attended = dayOccs.filter(
                          (o) => o.status === 'Attended'
                                              ).length;
                                              const missed = dayOccs.filter(
                          (o) => o.status === 'Missed'
                                              ).length;
                                              const pending = dayOccs.filter(
                          (o) => o.status === 'Pending'
                                              ).length;

                                              return (
                                              <button
                                                key={dateKey}
                                                type="button"
                                                tabIndex={isActivePane ? 0 : -1}
                                                onClick={() => setSelectedDate(dateKey)}
                                                aria-pressed={isSelected}
                                                aria-label={`${dateKey}: ${dayOccs.length} classes (${attended} attended, ${missed} missed, ${pending} pending)`}
                                                className={`min-h-[60px] p-1.5 rounded-lg border flex flex-col items-center justify-between transition-all cursor-pointer ${isSelected
                                                    ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6]'
                                                    : isToday
                                                      ? 'bg-[#86EFAC]/30 border-[#16A34A]/40 text-text-primary dark:bg-[#4ADE80]/20 dark:border-[#4ADE80]/45'
                                                      : inSemester
                                                        ? 'bg-bg-secondary border-border-default text-text-primary hover:border-border-heavy'
                                                        : 'bg-bg-primary/50 border-border-light text-text-tertiary hover:border-border-default'
                                                  }`}
                                              >
                                                <div className="flex items-center gap-1">
                                                  <span className="text-xs font-mono font-bold">
                                                    {day}
                                                  </span>
                                                  {isToday && (
                                                    <span
                                                      className={`text-[8px] font-mono uppercase px-1 rounded ${isSelected
                                                          ? 'bg-white/20 text-white dark:bg-black/15 dark:text-[#111315]'
                                                          : 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315]'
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
                                                          isSelected
                                                            ? 'text-[#86EFAC] dark:text-emerald-700 font-bold'
                                                            : 'text-emerald-700 dark:text-emerald-400 font-bold'
                                                        }
                                                      >
                                                        {attended}A
                                                      </span>
                                                    )}
                                                    {missed > 0 && (
                                                      <span
                                                        className={
                                                          isSelected
                                                            ? 'text-red-300 dark:text-red-700 font-bold'
                                                            : 'text-red-600 dark:text-red-400 font-bold'
                                                        }
                                                      >
                                                        {missed}M
                                                      </span>
                                                    )}
                                                    {pending > 0 && (
                                                      <span
                                                        className={
                                                          isSelected
                                                            ? 'text-amber-300 dark:text-amber-700 font-bold'
                                                            : 'text-amber-700 dark:text-amber-400 font-bold'
                                                        }
                                                      >
                                                        {pending}P
                                                      </span>
                                                    )}
                                                    {attended === 0 &&
                                                      missed === 0 &&
                                                      pending === 0 && (
                                                        <span
                                                          className={
                                                            isSelected
                                                              ? 'text-zinc-300 dark:text-zinc-600'
                                                              : 'text-text-tertiary'
                                                          }
                                                        >
                                                          {dayOccs.length}O
                                                        </span>
                                                      )}
                                                  </div>
                                                )}
                                              </button>
                                              );
                      }
                    )}
                                            </div>
                        );
              })}
                      </div>
                  </div>
                </div>

                {/* Selected-Date Panel (directly on canvas background, cards only for classes/EmptyState) */}
                <div className="lg:col-span-5 flex flex-col gap-3 pt-1 lg:pt-0">
                  <div className="flex items-start justify-between gap-2 px-1">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-widest text-text-tertiary">
                        Selected Date
                      </span>
                      <h2 className="font-sans text-xl font-bold text-text-primary mt-0.5">
                        {selectedDate}
                        {selectedDate === todayLocal && (
                          <span className="ml-2 text-xs font-mono text-emerald-700 dark:text-emerald-400">
                            (Today)
                          </span>
                        )}
                      </h2>
                    </div>

                    {selectedDate === todayLocal && subjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          extraAction.reset();
                          setExtraSubjectId(subjects[0]?.id ?? '');
                          setExtraStatus('Pending');
                          setShowExtraDetails(false);
                          setIsExtraOpen(true);
                        }}
                        className="px-3.5 py-2 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Sparkles size={12} />
                        Add Extra
                      </button>
                    )}
                  </div>

                  {selectedOccurrences.length === 0 ? (
                    <EmptyState
                      surface="card"
                      compact
                      icon={<CalendarDays size={15} />}
                      title={`No class occurrences scheduled on ${selectedDate}`}
                      description={
                        selectedDate !== todayLocal
                          ? `One-time Extra classes can only be added for today (${todayLocal}).`
                          : 'No recurring or extra classes scheduled for today yet.'
                      }
                      primaryAction={
                        selectedDate === todayLocal && subjects.length > 0
                          ? {
                            label: 'Log extra class today',
                            icon: <Sparkles size={13} />,
                            onClick: () => {
                              extraAction.reset();
                              setExtraSubjectId(subjects[0]?.id ?? '');
                              setExtraStatus('Pending');
                              setShowExtraDetails(false);
                              setIsExtraOpen(true);
                            },
                          }
                          : undefined
                      }
                    />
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
                          onDeleteExtra={handleDeleteExtra}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <AddExtraClassDrawer
                open={isExtraOpen}
                onOpenChange={setIsExtraOpen}
                expanded={showExtraDetails}
                onExpandedChange={setShowExtraDetails}
                todayLocal={todayLocal}
                timezone={semester.timezone}
                subjects={subjects}
                subjectId={extraSubjectId}
                onSubjectIdChange={setExtraSubjectId}
                status={extraStatus}
                onStatusChange={setExtraStatus}
                actionStatus={extraAction.status}
                onSubmit={handleAddExtra}
                idPrefix="cal"
              />
            </div>
            );
}

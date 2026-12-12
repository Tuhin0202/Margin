'use client';

import React, {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  History,
  Minus,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  animate,
  LayoutGroup,
  motion,
  type Transition,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import {
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
  SubjectLectureType,
} from '../../domain/types';
import {
  calculateAbsencesAllowed,
  calculateAttendanceSummary,
  calculateClassesNeeded,
  formatAttendancePercentage,
  meetsTargetExact,
  resolveSubjectTarget,
} from '../../domain/attendance/calculations';
import {
  setSubjectAttendanceCounts,
  softDeleteSubject,
  updateSubject,
} from '../../data/local/repositories/subjectRepo';
import { CountNumberInput } from '../../components/ui/CountNumberInput';
import {
  LectureTypeBadge,
  LectureTypeSelector,
  ProvenanceBadge,
  StatusBadge,
} from '../../components/ui/Badge';
import { cn } from '../../lib/utils';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';
import { HoldToDeleteButton } from '../../components/ui/HoldToDeleteButton';
import { EmptyState } from '../../components/ui/EmptyState';

type Phase = 'closed' | 'open' | 'closing';
type Page = 'overview' | 'attendance' | 'edit' | 'history';

const RADIUS = 12;
const SPRING: Transition = { type: 'spring', duration: 0.3, bounce: 0 };
const INSTANT: Transition = { duration: 0 };
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const isMobileViewport = () =>
  typeof window !== 'undefined' &&
  (typeof window.matchMedia === 'function'
    ? window.matchMedia('(max-width: 1023px)').matches
    : window.innerWidth < 1024);

const ITEM_CLASS =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-sans text-text-primary outline-none transition-colors duration-100 hover:bg-bg-secondary focus-visible:bg-bg-secondary';

interface SubjectTileProps {
  subject: LocalSubject;
  semester: LocalSemester;
  occurrences: LocalOccurrence[];
  attendanceHistory: LocalAttendanceHistory[];
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
  onPanelHeightChange?: (
    subjectId: string,
    panelHeight: number | null,
    tileEl: HTMLDivElement | null
  ) => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export function SubjectTile({
  subject,
  semester,
  occurrences,
  attendanceHistory,
  autoOpen = false,
  onAutoOpenHandled,
  onPanelHeightChange,
  onError,
  onNotice,
}: SubjectTileProps) {
  const uid = useId();
  const reduced = useReducedMotion() === true;

  const [phase, setPhase] = useState<Phase>('closed');
  const [instant, setInstant] = useState(false);
  const [page, setPage] = useState<Page>('overview');
  const [openSeq, setOpenSeq] = useState(0);
  const [alignRight, setAlignRight] = useState(false);
  const [panelWidth, setPanelWidth] = useState(360);

  // Edit form state
  const [editName, setEditName] = useState(subject.name);
  const [editCode, setEditCode] = useState(subject.code ?? '');
  const [editTeacher, setEditTeacher] = useState(subject.teacher ?? '');
  const [editRoom, setEditRoom] = useState(subject.room ?? '');
  const [editNotes, setEditNotes] = useState(subject.notes ?? '');
  const [editTarget, setEditTarget] = useState(
    subject.targetPct !== null ? String(subject.targetPct) : ''
  );
  const [editLectureType, setEditLectureType] = useState<SubjectLectureType>(
    subject.lectureType ?? 'lec'
  );
  const [showEditAdvanced, setShowEditAdvanced] = useState(
    Boolean(subject.code || subject.teacher || subject.room || subject.notes)
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);
  const attendanceRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const phaseRef = useRef<Phase>('closed');
  phaseRef.current = phase;
  const openResumeRef = useRef(false);
  const closeSeq = useRef(0);
  const targetH = useRef(0);
  const stopScrollGuardRef = useRef<(() => void) | null>(null);

  const w = useMotionValue(0);
  const h = useMotionValue(0);
  const pageX = useMotionValue(0);
  const bodyOpacity = useMotionValue(1);

  const outerClipRight = useMotionTemplate`inset(0px 0px calc(100% - ${h}px) calc(100% - ${w}px) round ${RADIUS}px)`;
  const outerClipLeft = useMotionTemplate`inset(0px calc(100% - ${w}px) calc(100% - ${h}px) 0px round ${RADIUS}px)`;
  const innerClipRight = useMotionTemplate`inset(1px 1px calc(100% - ${h}px + 1px) calc(100% - ${w}px + 1px) round ${RADIUS - 1}px)`;
  const innerClipLeft = useMotionTemplate`inset(1px calc(100% - ${w}px + 1px) calc(100% - ${h}px + 1px) 1px round ${RADIUS - 1}px)`;
  const outerClip = alignRight ? outerClipRight : outerClipLeft;
  const innerClip = alignRight ? innerClipRight : innerClipLeft;
  const pageTransform = useMotionTemplate`translate3d(${pageX}px, 0, 0)`;

  const sharedTransition = instant ? INSTANT : SPRING;
  const sharedInPanel = phase === 'open';

  const subOccs = occurrences
    .filter((o) => o.subjectId === subject.id)
    .sort((a, b) => b.classDate.localeCompare(a.classDate));
  const target = resolveSubjectTarget(subject, semester);
  const rawSummary = calculateAttendanceSummary(subOccs, target);
  const summary = calculateAttendanceSummary(subOccs, target, subject);
  const [editAttendedCount, setEditAttendedCount] = useState(summary.attended);
  const [editMissedCount, setEditMissedCount] = useState(summary.missed);
  const needed = calculateClassesNeeded(summary.attended, summary.missed, target);
  const allowed = calculateAbsencesAllowed(
    summary.attended,
    summary.missed,
    target
  );
  const occMap = new Map(subOccs.map((o) => [o.id, o]));
  const subHistory = attendanceHistory
    .filter((item) => item.subjectId === subject.id)
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt));

  const syncFormToSubject = () => {
    setEditName(subject.name);
    setEditCode(subject.code ?? '');
    setEditTeacher(subject.teacher ?? '');
    setEditRoom(subject.room ?? '');
    setEditNotes(subject.notes ?? '');
    setEditTarget(subject.targetPct !== null ? String(subject.targetPct) : '');
    setEditLectureType(subject.lectureType ?? 'lec');
    setShowEditAdvanced(
      Boolean(subject.code || subject.teacher || subject.room || subject.notes)
    );
    setEditAttendedCount(summary.attended);
    setEditMissedCount(summary.missed);
  };

  const pageEl = (p: Page) =>
    p === 'overview'
      ? overviewRef.current
      : p === 'attendance'
        ? attendanceRef.current
        : p === 'edit'
          ? editRef.current
          : historyRef.current;

  const preserveMobileScroll = (durationMs = 380) => {
    stopScrollGuardRef.current?.();
    if (typeof window === 'undefined' || !isMobileViewport()) return;
    const targetX = window.scrollX;
    const targetY = window.scrollY;
    let cancelled = false;
    let rafId = 0;

    const cleanup = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('touchmove', cancel, true);
      window.removeEventListener('wheel', cancel, true);
      if (stopScrollGuardRef.current === cleanup) {
        stopScrollGuardRef.current = null;
      }
    };
    const cancel = () => {
      cancelled = true;
      cleanup();
    };

    stopScrollGuardRef.current = cleanup;
    window.addEventListener('touchmove', cancel, { capture: true, passive: true });
    window.addEventListener('wheel', cancel, { capture: true, passive: true });

    const deadline =
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) +
      durationMs;
    const tick = () => {
      if (cancelled) return;
      if (window.scrollX !== targetX || window.scrollY !== targetY) {
        window.scrollTo(targetX, targetY);
      }
      const now =
        typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now < deadline) {
        rafId = requestAnimationFrame(tick);
      } else {
        cleanup();
      }
    };
    rafId = requestAnimationFrame(tick);
  };

  useEffect(() => () => stopScrollGuardRef.current?.(), []);

  const openTile = (viaKeyboard = false) => {
    if (phaseRef.current === 'open') return;
    if (!viaKeyboard) {
      preserveMobileScroll(200);
    }
    syncFormToSubject();
    const trigger = triggerRef.current;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const triggerW = trigger?.offsetWidth || 320;
    const nextPanelW = Math.max(triggerW, Math.min(380, viewportW - 24));
    const rect = trigger?.getBoundingClientRect();
    const shouldAlignRight = rect
      ? rect.left + nextPanelW > viewportW - 12
      : false;

    setPanelWidth(nextPanelW);
    setAlignRight(shouldAlignRight);
    openResumeRef.current = phaseRef.current === 'closing';
    closeSeq.current += 1;
    setInstant(viaKeyboard || reduced);
    setPage('overview');
    setPhase('open');
    setOpenSeq((seq) => seq + 1);
  };

  const closeTile = (viaKeyboard = false, returnFocus = true) => {
    if (phaseRef.current !== 'open') return;
    if (!viaKeyboard) {
      preserveMobileScroll(380);
    }
    const trigger = triggerRef.current;
    if (returnFocus && (viaKeyboard || !isMobileViewport())) {
      trigger?.focus({ preventScroll: true });
    } else if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      wrapperRef.current?.contains(document.activeElement)
    ) {
      document.activeElement.blur();
    }
    if (viaKeyboard || reduced || !trigger) {
      setInstant(true);
      setPhase('closed');
      return;
    }
    setInstant(false);
    setPhase('closing');
    const seq = ++closeSeq.current;
    animate(bodyOpacity, 0, { duration: 0.12, ease: EASE_OUT });
    animate(w, trigger.offsetWidth || panelWidth, SPRING);
    animate(h, trigger.offsetHeight || 120, SPRING).then(() => {
      if (closeSeq.current === seq) {
        setPhase('closed');
      }
    });
  };

  useEffect(() => {
    if (!autoOpen) return;
    openTile(false);
    onAutoOpenHandled?.();
  }, [autoOpen]);

  // Opening clip-path morph
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const overview = overviewRef.current;
    if (openSeq === 0 || phaseRef.current !== 'open' || !trigger || !overview) {
      return;
    }
    pageX.jump(0);
    targetH.current = overview.offsetHeight;
    onPanelHeightChange?.(subject.id, targetH.current, wrapperRef.current);
    if (instant) {
      w.jump(panelWidth);
      h.jump(targetH.current);
      bodyOpacity.jump(1);
    } else {
      if (!openResumeRef.current) {
        w.jump(trigger.offsetWidth || panelWidth);
        h.jump(trigger.offsetHeight || 120);
        bodyOpacity.jump(0);
      }
      animate(w, panelWidth, SPRING);
      animate(h, targetH.current, SPRING);
      animate(bodyOpacity, 1, { duration: 0.2, delay: 0.05, ease: EASE_OUT });
    }
  }, [openSeq, panelWidth]);

  // Sideways slide between Overview, Edit Attendance, Edit Subject, and History pages
  useEffect(() => {
    const el = pageEl(page);
    if (phaseRef.current !== 'open' || !el) return;
    const offsetIndex =
      page === 'overview'
        ? 0
        : page === 'attendance'
          ? 1
          : page === 'edit'
            ? 2
            : 3;
    const x = -offsetIndex * panelWidth;
    targetH.current = el.offsetHeight;
    onPanelHeightChange?.(subject.id, targetH.current, wrapperRef.current);
    if (reduced) {
      pageX.jump(x);
      h.jump(targetH.current);
    } else {
      animate(pageX, x, SPRING);
      animate(h, targetH.current, SPRING);
    }
  }, [page, panelWidth, reduced]);

  // Keep height synced when Advanced Metadata toggles on Edit page
  useEffect(() => {
    if (phase !== 'open' || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const el = pageEl(page);
      if (!el || phaseRef.current !== 'open') return;
      const next = el.offsetHeight;
      if (Math.abs(next - targetH.current) < 0.5) return;
      targetH.current = next;
      onPanelHeightChange?.(subject.id, next, wrapperRef.current);
      animate(h, next, reduced ? INSTANT : SPRING);
    });
    for (const el of [
      overviewRef.current,
      attendanceRef.current,
      editRef.current,
      historyRef.current,
    ]) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [phase, page, reduced]);

  useEffect(() => {
    if (phase === 'closed') {
      onPanelHeightChange?.(subject.id, null, null);
    }
  }, [phase, subject.id, onPanelHeightChange]);

  useEffect(
    () => () => onPanelHeightChange?.(subject.id, null, null),
    [subject.id, onPanelHeightChange]
  );

  // Click outside closes with morph
  useEffect(() => {
    if (phase !== 'open') return;
    const onDown = (event: globalThis.PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        closeTile(false, false);
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [phase]);

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeTile(true, true);
    } else if (
      event.key === 'Backspace' &&
      page !== 'overview' &&
      !(
        document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement
      )
    ) {
      event.preventDefault();
      setPage('overview');
    }
  };

  const editAction = useParticleAction();
  const attendanceAction = useParticleAction();

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    await attendanceAction.run(async () => {
      const res = await setSubjectAttendanceCounts(subject.id, {
        attended: editAttendedCount,
        missed: editMissedCount,
      });

      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Updated attendance for "${res.data.name}"`);
      setTimeout(() => setPage('overview'), 360);
      return true;
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    await editAction.run(async () => {
      const parsedTarget =
        editTarget.trim() === '' ? null : Number(editTarget.trim());

      const res = await updateSubject(subject.id, {
        name: editName,
        code: editCode || null,
        teacher: editTeacher || null,
        room: editRoom || null,
        notes: editNotes || null,
        targetPct: parsedTarget,
        lectureType: editLectureType,
      });

      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Updated "${res.data.name}"`);
      setTimeout(() => setPage('overview'), 360);
      return true;
    });
  };

  const handleMoveToTrash = async () => {
    const res = await softDeleteSubject(subject.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setPhase('closed');
    onNotice(`Moved "${subject.name}" to Trash`);
  };

  const pctColorClass =
    summary.meetsTarget === null
      ? 'text-text-secondary'
      : summary.meetsTarget
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-red-700 dark:text-red-400';

  return (
    <LayoutGroup id={uid}>
      <div
        ref={wrapperRef}
        className={cn(
          'relative isolate [overflow-anchor:none]',
          phase !== 'closed' && 'z-40'
        )}
      >
      {/* Contracted Trigger Tile (exact original contracted size) */}
      <button
        ref={triggerRef}
        type="button"
        data-card-trigger="true"
        aria-expanded={sharedInPanel}
        onClick={(e: MouseEvent) => openTile(e.detail === 0)}
        className="w-full bg-bg-secondary-surface p-4 md:p-5 rounded-xl border border-border-default hover:border-border-heavy transition-colors text-left flex flex-col justify-between gap-4 cursor-pointer"
      >
        <div className="flex items-start justify-between gap-1 w-full">
          <div className={cn('min-w-0', sharedInPanel && 'invisible')}>
            <div className="flex items-center gap-1.5">
              {subject.code && (
                <motion.span
                  layoutId={!sharedInPanel ? `${uid}-code` : undefined}
                  transition={sharedTransition}
                  className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary"
                >
                  {subject.code}
                </motion.span>
              )}
              <LectureTypeBadge type={subject.lectureType} />
            </div>
            <motion.h3
              layoutId={!sharedInPanel ? `${uid}-name` : undefined}
              transition={sharedTransition}
              className="font-sans text-lg font-bold text-text-primary truncate"
            >
              {subject.name}
            </motion.h3>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <motion.span
              layoutId={!sharedInPanel ? `${uid}-pct` : undefined}
              transition={sharedTransition}
              className={cn(
                'text-sm font-mono font-bold tabular-nums',
                pctColorClass,
                sharedInPanel && 'invisible'
              )}
            >
              {formatAttendancePercentage(summary.percentage)}
            </motion.span>
            <ChevronRight
              size={16}
              className={cn(
                'text-text-tertiary transition-opacity duration-150',
                phase !== 'closed' && 'opacity-0'
              )}
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs font-mono text-text-secondary pt-3 border-t border-border-default w-full">
          <span>
            {summary.total > 0
              ? `${summary.attended}/${summary.total} counted`
              : 'No counted classes yet'}
          </span>
          <span>Target {target.toFixed(0)}%</span>
        </div>
      </button>

      {/* Morphing Expanded Panel */}
      {phase !== 'closed' && (
        <div
          className={cn(
            'pointer-events-none absolute top-0 z-20',
            alignRight ? 'right-0' : 'left-0'
          )}
          style={{ width: panelWidth }}
        >
          {/* Border + Fill clipped wrapper */}
          <div
            aria-hidden="true"
            className="absolute inset-0"
          >
            <motion.div
              className="absolute inset-0 bg-black/15 dark:bg-white/15"
              style={{ clipPath: outerClip }}
            />
            <motion.div
              className="absolute inset-0 bg-bg-secondary-surface"
              style={{ clipPath: innerClip }}
            />
          </div>

          <motion.div
            onKeyDown={handlePanelKeyDown}
            className={cn(
              'relative overflow-hidden',
              sharedInPanel && 'pointer-events-auto'
            )}
            style={{ clipPath: innerClip }}
          >
            <motion.div
              className="flex w-max items-start"
              style={{ transform: pageTransform }}
            >
              {/* PAGE 1: Overview */}
              <div
                ref={overviewRef}
                inert={page !== 'overview'}
                className={cn(
                  'shrink-0 p-5 flex flex-col gap-3 transition-opacity duration-200',
                  page !== 'overview' && 'opacity-0 pointer-events-none'
                )}
                style={{ width: panelWidth }}
              >
                <button
                  type="button"
                  data-card-trigger="true"
                  aria-label="Close subject details"
                  onClick={(e: MouseEvent) => closeTile(e.detail === 0, true)}
                  className="-mx-2 -mt-2 flex w-[calc(100%+1rem)] items-start justify-between gap-2 rounded-lg p-2 text-left transition-colors hover:bg-bg-secondary/60 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {subject.code && (
                        <motion.span
                          layoutId={sharedInPanel ? `${uid}-code` : undefined}
                          transition={sharedTransition}
                          className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary"
                        >
                          {subject.code}
                        </motion.span>
                      )}
                      <LectureTypeBadge type={subject.lectureType} />
                    </div>
                    <motion.h3
                      layoutId={sharedInPanel ? `${uid}-name` : undefined}
                      transition={sharedTransition}
                      className="font-sans text-lg font-bold text-text-primary break-words"
                    >
                      {subject.name}
                    </motion.h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <motion.span
                      layoutId={sharedInPanel ? `${uid}-pct` : undefined}
                      transition={sharedTransition}
                      className={cn(
                        'text-sm font-mono font-bold tabular-nums',
                        pctColorClass
                      )}
                    >
                      {formatAttendancePercentage(summary.percentage)}
                    </motion.span>
                    <span
                      aria-hidden="true"
                      className="p-1 rounded-full text-text-tertiary group-hover:text-text-primary"
                    >
                      <X size={15} />
                    </span>
                  </div>
                </button>

                <motion.div
                  style={{ opacity: bodyOpacity }}
                  className="flex flex-col gap-2.5"
                >
                  <div className="grid grid-cols-4 gap-1.5">
                    <div className="bg-bg-secondary border border-border-default rounded-lg p-2.5">
                      <div className="text-[10px] font-mono uppercase text-text-tertiary">
                        Attended
                      </div>
                      <div className="text-base font-bold font-mono text-text-primary tabular-nums">
                        {summary.attended}
                      </div>
                    </div>
                    <div className="bg-bg-secondary border border-border-default rounded-lg p-2.5">
                      <div className="text-[10px] font-mono uppercase text-text-tertiary">
                        Missed
                      </div>
                      <div className="text-base font-bold font-mono text-text-primary tabular-nums">
                        {summary.missed}
                      </div>
                    </div>
                    <div className="bg-bg-secondary border border-border-default rounded-lg p-2.5">
                      <div className="text-[10px] font-mono uppercase text-text-tertiary">
                        Off
                      </div>
                      <div className="text-base font-bold font-mono text-text-secondary tabular-nums">
                        {summary.off}
                      </div>
                    </div>
                    <div className="bg-bg-secondary border border-border-default rounded-lg p-2.5">
                      <div className="text-[10px] font-mono uppercase text-text-tertiary">
                        Pending
                      </div>
                      <div className="text-base font-bold font-mono text-text-secondary tabular-nums">
                        {summary.pending}
                      </div>
                    </div>
                  </div>

                  <div className="bg-bg-secondary border border-border-default rounded-lg p-3 text-xs text-text-secondary leading-relaxed">
                    {summary.state === 'no_counted_classes'
                      ? 'No counted classes yet. Off and Pending classes do not affect attendance.'
                      : summary.meetsTarget
                        ? allowed.state === 'unbounded'
                          ? 'Target is 0% (no minimum attendance constraint).'
                          : `On track: you can miss up to ${allowed.allowed} more class${allowed.allowed === 1 ? '' : 'es'} and stay ≥ ${target}%.`
                        : !needed.possible
                          ? `Target of ${target}% cannot be reached because missed classes exist.`
                          : `Below target: attend ${needed.needed} consecutive class${needed.needed === 1 ? '' : 'es'} to reach ${target}%.`}
                  </div>

                  <hr className="border-border-default" />

                  <div className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditAttendedCount(summary.attended);
                        setEditMissedCount(summary.missed);
                        attendanceAction.reset();
                        setPage('attendance');
                      }}
                      className={ITEM_CLASS}
                    >
                      <SlidersHorizontal size={14} className="text-text-tertiary shrink-0" />
                      <span className="flex-1 font-medium">
                        Edit Attendance
                      </span>
                      <span className="text-[11px] font-mono text-text-tertiary tabular-nums">
                        {summary.attended}A / {summary.missed}M
                      </span>
                      <ChevronRight size={14} className="text-text-tertiary" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        editAction.reset();
                        setPage('edit');
                      }}
                      className={ITEM_CLASS}
                    >
                      <Edit3 size={14} className="text-text-tertiary shrink-0" />
                      <span className="flex-1 font-medium">
                        Edit Subject &amp; Target
                      </span>
                      <span className="text-[11px] font-mono text-text-tertiary">
                        {target.toFixed(0)}%
                      </span>
                      <ChevronRight size={14} className="text-text-tertiary" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPage('history')}
                      className={ITEM_CLASS}
                    >
                      <History size={14} className="text-text-tertiary shrink-0" />
                      <span className="flex-1 font-medium">
                        Attendance History
                      </span>
                      <span className="text-[11px] font-mono text-text-tertiary">
                        {subHistory.length}
                      </span>
                      <ChevronRight size={14} className="text-text-tertiary" />
                    </button>
                  </div>

                  <hr className="border-border-default" />

                  <HoldToDeleteButton
                    label="Move to Trash"
                    onComplete={handleMoveToTrash}
                  />
                </motion.div>
              </div>

              {/* PAGE 2: Edit Attendance Counts */}
              <div
                ref={attendanceRef}
                inert={page !== 'attendance'}
                className={cn(
                  'shrink-0 p-5 flex flex-col gap-3 transition-opacity duration-200',
                  page !== 'attendance' && 'opacity-0 pointer-events-none'
                )}
                style={{ width: panelWidth }}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-default">
                  <button
                    type="button"
                    onClick={() => setPage('overview')}
                    className="flex items-center gap-1.5 text-xs font-medium text-text-primary hover:opacity-80 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                    <span>Edit Attendance</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close subject details"
                    onClick={() => closeTile(false, true)}
                    className="p-1 rounded-full text-text-tertiary hover:text-text-primary cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                {(() => {
                  const previewTotal = editAttendedCount + editMissedCount;
                  const previewPct =
                    previewTotal > 0 ? (100 * editAttendedCount) / previewTotal : null;
                  const previewMeets = meetsTargetExact(
                    editAttendedCount,
                    previewTotal,
                    target
                  );
                  const previewColor =
                    previewMeets === null
                      ? 'text-text-secondary'
                      : previewMeets
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400';
                  const hasCustomCounts =
                    editAttendedCount !== rawSummary.attended ||
                    editMissedCount !== rawSummary.missed;

                  return (
                    <form onSubmit={handleSaveAttendance} className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between rounded-lg bg-bg-secondary border border-border-default px-3 py-2 text-xs">
                        <span className="font-mono text-text-secondary tabular-nums">
                          {editAttendedCount}/{previewTotal} counted
                        </span>
                        <span className={cn('font-mono font-bold tabular-nums', previewColor)}>
                          {formatAttendancePercentage(previewPct)}
                        </span>
                      </div>

                      {[
                        {
                          id: `${uid}-edit-attended`,
                          label: 'Attended',
                          shortLabel: 'attended classes',
                          accentClass: 'text-emerald-700 dark:text-emerald-400',
                          val: editAttendedCount,
                          setVal: setEditAttendedCount,
                        },
                        {
                          id: `${uid}-edit-missed`,
                          label: 'Missed',
                          shortLabel: 'missed classes',
                          accentClass: 'text-red-600 dark:text-red-400',
                          val: editMissedCount,
                          setVal: setEditMissedCount,
                        },
                      ].map((row) => (
                        <div
                          key={row.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border-default bg-bg-secondary px-3 py-2"
                        >
                          <label
                            htmlFor={row.id}
                            className={cn('text-xs font-sans font-semibold', row.accentClass)}
                          >
                            {row.label}
                          </label>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Decrement ${row.shortLabel}`}
                              disabled={row.val <= 0}
                              onClick={() => row.setVal((v) => Math.max(0, v - 1))}
                              className="flex size-7 items-center justify-center rounded-full border border-border-default bg-bg-secondary-surface text-text-primary hover:border-border-heavy disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                            >
                              <Minus size={13} />
                            </button>
                            <CountNumberInput
                              id={row.id}
                              value={row.val}
                              max={9999}
                              onValueChange={row.setVal}
                              className="w-12 bg-transparent text-center font-mono text-base font-bold tabular-nums text-text-primary focus:outline-none"
                            />
                            <button
                              type="button"
                              aria-label={`Increment ${row.shortLabel}`}
                              disabled={row.val >= 9999}
                              onClick={() => row.setVal((v) => Math.min(9999, v + 1))}
                              className="flex size-7 items-center justify-center rounded-full border border-border-default bg-bg-secondary-surface text-text-primary hover:border-border-heavy disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
                            >
                              <Plus size={13} />
                            </button>
                          </div>
                        </div>
                      ))}

                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-text-tertiary px-0.5">
                        <span>
                          Recorded: {rawSummary.attended}A · {rawSummary.missed}M
                        </span>
                        {hasCustomCounts && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditAttendedCount(rawSummary.attended);
                              setEditMissedCount(rawSummary.missed);
                            }}
                            className="text-text-secondary hover:text-text-primary underline underline-offset-4 cursor-pointer"
                          >
                            Reset to recorded
                          </button>
                        )}
                      </div>

                      <ParticleButton
                        type="submit"
                        status={attendanceAction.status}
                        pendingLabel="Saving"
                        successLabel="Saved"
                        errorLabel="Try again"
                        className="mt-1 w-full py-2.5 uppercase tracking-wider"
                      >
                        Save Attendance
                      </ParticleButton>
                    </form>
                  );
                })()}
              </div>

              {/* PAGE 3: Edit Subject */}
              <div
                ref={editRef}
                inert={page !== 'edit'}
                className={cn(
                  'shrink-0 p-5 flex flex-col gap-3 transition-opacity duration-200',
                  page !== 'edit' && 'opacity-0 pointer-events-none'
                )}
                style={{ width: panelWidth }}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-default">
                  <button
                    type="button"
                    onClick={() => setPage('overview')}
                    className="flex items-center gap-1.5 text-xs font-medium text-text-primary hover:opacity-80 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                    <span>Edit Subject</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close subject details"
                    onClick={() => closeTile(false, true)}
                    className="p-1 rounded-full text-text-tertiary hover:text-text-primary cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                <form onSubmit={handleSaveEdit} className="flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor={`${uid}-edit-name`}
                      className="text-[10px] font-mono uppercase text-text-secondary"
                    >
                      Subject Name
                    </label>
                    <input
                      id={`${uid}-edit-name`}
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="bg-bg-secondary border border-border-default rounded-lg px-3 py-2 text-xs text-text-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor={`${uid}-edit-target`}
                      className="text-[10px] font-mono uppercase text-text-secondary"
                    >
                      Target % (blank = semester default {semester.defaultTargetPct}%)
                    </label>
                    <input
                      id={`${uid}-edit-target`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      value={editTarget}
                      onChange={(e) => setEditTarget(e.target.value)}
                      placeholder={`${semester.defaultTargetPct}%`}
                      className="bg-bg-secondary border border-border-default rounded-lg px-3 py-2 text-xs font-mono text-text-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span
                      id={`${uid}-edit-lecture-type`}
                      className="text-[10px] font-mono uppercase text-text-secondary"
                    >
                      Lecture Type
                    </span>
                    <LectureTypeSelector
                      labelId={`${uid}-edit-lecture-type`}
                      value={editLectureType}
                      onChange={setEditLectureType}
                      compact
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowEditAdvanced(!showEditAdvanced)}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-bg-secondary border border-border-default text-xs font-mono text-text-secondary cursor-pointer"
                  >
                    <span>Advanced Metadata</span>
                    {showEditAdvanced ? (
                      <ChevronUp size={13} />
                    ) : (
                      <ChevronDown size={13} />
                    )}
                  </button>

                  {showEditAdvanced && (
                    <div className="flex flex-col gap-2 p-2.5 rounded-lg bg-bg-secondary border border-border-default">
                      <input
                        aria-label="Subject code"
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value)}
                        placeholder="Code"
                        className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          aria-label="Teacher"
                          type="text"
                          value={editTeacher}
                          onChange={(e) => setEditTeacher(e.target.value)}
                          placeholder="Teacher"
                          className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                        />
                        <input
                          aria-label="Room"
                          type="text"
                          value={editRoom}
                          onChange={(e) => setEditRoom(e.target.value)}
                          placeholder="Room"
                          className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                        />
                      </div>
                      <textarea
                        aria-label="Notes"
                        rows={2}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Notes"
                        className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary resize-none"
                      />
                    </div>
                  )}

                  <ParticleButton
                    type="submit"
                    status={editAction.status}
                    pendingLabel="Saving"
                    successLabel="Saved"
                    errorLabel="Try again"
                    className="mt-1 w-full py-2.5 uppercase tracking-wider"
                  >
                    Save Changes
                  </ParticleButton>
                </form>
              </div>

              {/* PAGE 4: Attendance History */}
              <div
                ref={historyRef}
                inert={page !== 'history'}
                className={cn(
                  'shrink-0 p-5 flex flex-col gap-3 transition-opacity duration-200',
                  page !== 'history' && 'opacity-0 pointer-events-none'
                )}
                style={{ width: panelWidth }}
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border-default">
                  <button
                    type="button"
                    onClick={() => setPage('overview')}
                    className="flex items-center gap-1.5 text-xs font-medium text-text-primary hover:opacity-80 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                    <span>Attendance History ({subHistory.length})</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Close subject details"
                    onClick={() => closeTile(false, true)}
                    className="p-1 rounded-full text-text-tertiary hover:text-text-primary cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                {subHistory.length === 0 ? (
                  <EmptyState
                    surface="embedded"
                    compact
                    icon={<History size={14} />}
                    title="No attendance edits recorded yet"
                    description="Status updates for this subject will appear here."
                  />
                ) : (
                  <div className="max-h-64 overflow-y-auto flex flex-col gap-1.5 pr-1">
                    {subHistory.slice(0, 30).map((item) => {
                      const occ = occMap.get(item.occurrenceId);
                      return (
                        <div
                          key={item.id}
                          className="flex flex-col gap-1 px-3 py-2 rounded-lg bg-bg-secondary border border-border-default text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-text-primary">
                              {occ?.classDate ?? 'Unknown date'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <ProvenanceBadge
                                tag={occ?.provenanceTag ?? null}
                              />
                              <StatusBadge status={item.oldStatus} />
                              <span className="text-text-tertiary">→</span>
                              <StatusBadge status={item.newStatus} />
                            </div>
                          </div>
                          <span className="text-[10px] font-mono text-text-tertiary">
                            {new Date(item.changedAt).toLocaleString()}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        </div>
      )}
      </div>
    </LayoutGroup>
  );
}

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
  Trash2,
  X,
} from 'lucide-react';
import {
  animate,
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
} from '../../domain/types';
import {
  calculateAbsencesAllowed,
  calculateAttendanceSummary,
  calculateClassesNeeded,
  formatAttendancePercentage,
  resolveSubjectTarget,
} from '../../domain/attendance/calculations';
import {
  softDeleteSubject,
  updateSubject,
} from '../../data/local/repositories/subjectRepo';
import { ProvenanceBadge, StatusBadge } from '../../components/ui/Badge';
import { cn } from '../../lib/utils';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';

type Phase = 'closed' | 'open' | 'closing';
type Page = 'overview' | 'edit' | 'history';

const RADIUS = 12;
const SPRING: Transition = { type: 'spring', duration: 0.3, bounce: 0 };
const INSTANT: Transition = { duration: 0 };
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

const ITEM_CLASS =
  'flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-sans text-text-primary outline-none transition-colors duration-100 hover:bg-bg-secondary focus-visible:bg-bg-secondary';

interface SubjectTileProps {
  subject: LocalSubject;
  semester: LocalSemester;
  occurrences: LocalOccurrence[];
  attendanceHistory: LocalAttendanceHistory[];
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

function HoldToTrashButton({
  duration = 1000,
  onComplete,
}: {
  duration?: number;
  onComplete: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);
  const [nudge, setNudge] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const nudgeTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.clearTimeout(nudgeTimer.current);
    },
    []
  );

  const start = () => {
    if (timer.current !== undefined || done) return;
    window.clearTimeout(nudgeTimer.current);
    setNudge(false);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      setDone(true);
      onComplete();
    }, duration);
  };

  const cancel = () => {
    if (timer.current === undefined) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
    setNudge(true);
    nudgeTimer.current = window.setTimeout(() => setNudge(false), 1400);
  };

  const content = (
    <>
      <Trash2 className="size-3.5 shrink-0" />
      <span className="flex-1">Move to Trash</span>
      <span className="text-[11px] font-mono opacity-75">
        {nudge ? 'Keep holding' : 'Hold'}
      </span>
    </>
  );

  return (
    <button
      type="button"
      onBlur={cancel}
      onClick={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          cancel();
        }
      }}
      onPointerCancel={cancel}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        start();
      }}
      onPointerUp={cancel}
      className="relative flex w-full touch-none select-none items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-mono text-red-700 outline-none transition-colors hover:bg-red-50 focus-visible:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 dark:focus-visible:bg-red-950/50 cursor-pointer"
    >
      {content}
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center gap-2.5 rounded-lg bg-red-600 px-3 text-white"
        style={{
          clipPath:
            holding || done
              ? 'inset(0 0 0 0 round 8px)'
              : 'inset(0 100% 0 0 round 8px)',
          transition: holding
            ? `clip-path ${duration}ms linear`
            : 'clip-path 240ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        {content}
      </span>
    </button>
  );
}

export function SubjectTile({
  subject,
  semester,
  occurrences,
  attendanceHistory,
  autoOpen = false,
  onAutoOpenHandled,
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
  const [showEditAdvanced, setShowEditAdvanced] = useState(
    Boolean(subject.code || subject.teacher || subject.room || subject.notes)
  );

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const overviewRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const phaseRef = useRef<Phase>('closed');
  phaseRef.current = phase;
  const openResumeRef = useRef(false);
  const closeSeq = useRef(0);
  const targetH = useRef(0);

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
  const summary = calculateAttendanceSummary(subOccs, target);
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
    setShowEditAdvanced(
      Boolean(subject.code || subject.teacher || subject.room || subject.notes)
    );
  };

  const pageEl = (p: Page) =>
    p === 'overview'
      ? overviewRef.current
      : p === 'edit'
        ? editRef.current
        : historyRef.current;

  const openTile = (viaKeyboard = false) => {
    if (phaseRef.current === 'open') return;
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
    const trigger = triggerRef.current;
    if (returnFocus) {
      trigger?.focus({ preventScroll: true });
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

  // Sideways slide between Overview, Edit, and History pages
  useEffect(() => {
    const el = pageEl(page);
    if (phaseRef.current !== 'open' || !el) return;
    const offsetIndex = page === 'overview' ? 0 : page === 'edit' ? 1 : 2;
    const x = -offsetIndex * panelWidth;
    targetH.current = el.offsetHeight;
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
      animate(h, next, reduced ? INSTANT : SPRING);
    });
    for (const el of [overviewRef.current, editRef.current, historyRef.current]) {
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [phase, page, reduced]);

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
      });

      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Updated "${res.data.name}".`);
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
    onNotice(
      `Moved "${subject.name}" to Trash (${res.data.deactivatedSlotsCount} timetable slot(s) deactivated; history preserved for 90 days).`
    );
  };

  const pctColorClass =
    summary.meetsTarget === null
      ? 'text-text-secondary'
      : summary.meetsTarget
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-red-700 dark:text-red-400';

  return (
    <div
      ref={wrapperRef}
      className={cn('relative isolate', phase !== 'closed' && 'z-40')}
    >
      {/* Contracted Trigger Tile (exact original contracted size) */}
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={sharedInPanel}
        onClick={(e: MouseEvent) => openTile(e.detail === 0)}
        className="w-full bg-bg-secondary-surface p-4 md:p-5 rounded-xl border border-border-default hover:border-border-heavy transition-colors text-left flex flex-col justify-between gap-4 cursor-pointer"
      >
        <div className="flex items-start justify-between gap-1 w-full">
          <div className={cn('min-w-0', sharedInPanel && 'invisible')}>
            {subject.code && (
              <motion.span
                layoutId={!sharedInPanel ? `${uid}-code` : undefined}
                transition={sharedTransition}
                className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary block"
              >
                {subject.code}
              </motion.span>
            )}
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
          {/* Border + Fill clipped shadow wrapper */}
          <div
            aria-hidden="true"
            className="absolute inset-0 [filter:drop-shadow(0_16px_32px_rgb(17_19_21/0.12))_drop-shadow(0_2px_6px_rgb(17_19_21/0.05))]"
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
            className={cn('relative', sharedInPanel && 'pointer-events-auto')}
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
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {subject.code && (
                      <motion.span
                        layoutId={sharedInPanel ? `${uid}-code` : undefined}
                        transition={sharedTransition}
                        className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary block"
                      >
                        {subject.code}
                      </motion.span>
                    )}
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
                    <button
                      type="button"
                      aria-label="Close subject details"
                      onClick={() => closeTile(false, true)}
                      className="p-1 rounded-full text-text-tertiary hover:text-text-primary hover:bg-bg-secondary cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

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

                  <HoldToTrashButton onComplete={handleMoveToTrash} />
                </motion.div>
              </div>

              {/* PAGE 2: Edit Subject */}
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

              {/* PAGE 3: Attendance History */}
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
                  <p className="text-xs text-text-tertiary py-4 text-center">
                    No attendance edits recorded for this subject yet.
                  </p>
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
  );
}

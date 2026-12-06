'use client';

/**
 * Adapted from Kokonut UI Promise Toast v1.1.0 for Margin's bento design system.
 */

import { X } from 'lucide-react';
import {
  AnimatePresence,
  animate,
  MotionConfig,
  type MotionValue,
  motion,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

type Status = 'loading' | 'success' | 'error';

/** A title, or a title and a second line. */
export type ToastLines = string | [string, string];

/** Counted work, shown as "Building 12 of 24 pages" with a filling edge. */
export interface ToastCount {
  total: number;
  unit: string;
  verb: string;
}

export interface ToastOptions<T> {
  /** The title while it works. */
  loading: string;
  /** A second line while it works. */
  waiting?: string;
  /** Counted work. The task reports how far it is with `report(done)`. */
  count?: ToastCount;
  /** What it says when the task resolves. */
  success: ToastLines | ((value: T) => ToastLines);
  /** What it says when the task throws. Retry runs the task again. */
  error: ToastLines | ((error: unknown) => ToastLines);
  /** Offers Undo once it lands, running this. */
  undo?: {
    run: () => Promise<unknown>;
    loading?: ToastLines;
    success?: ToastLines;
  };
}

export type ToastTask<T> = (report: (done: number) => void) => Promise<T>;

interface ToastState {
  id: number;
  status: Status;
  title: string;
  body: string;
  attempt: number;
  done?: number;
  undone?: boolean;
  task?: ToastTask<unknown>;
  options?: ToastOptions<unknown>;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const STACK = { type: 'spring', stiffness: 380, damping: 34 } as const;
const TOAST_H = 54;
const GAP = 8;
const VISIBLE = 3;
const STAY_MS = 5000;

const split = (lines: ToastLines): [string, string] =>
  typeof lines === 'string' ? [lines, ''] : lines;

function linesFor<V>(
  lines: ToastLines | ((value: V) => ToastLines),
  value: V
): [string, string] {
  return split(typeof lines === 'function' ? lines(value) : lines);
}

export function usePromiseToast() {
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const nextId = useRef(1);

  const update = useCallback(
    (id: number, patch: Partial<ToastState>) =>
      setToasts((all) =>
        all.map((t) => (t.id === id ? { ...t, ...patch } : t))
      ),
    []
  );

  const dismiss = useCallback(
    (id: number) => setToasts((all) => all.filter((t) => t.id !== id)),
    []
  );

  const clear = useCallback(() => setToasts([]), []);

  const settle = useCallback(
    (id: number, task: ToastTask<unknown>, options: ToastOptions<unknown>) => {
      task((done) => update(id, { done })).then(
        (value) => {
          const [title, body] = linesFor(options.success, value);
          update(id, { status: 'success', title, body, done: undefined });
        },
        (error: unknown) => {
          const [title, body] = linesFor(options.error, error);
          update(id, { status: 'error', title, body, done: undefined });
        }
      );
    },
    [update]
  );

  const show = useCallback(
    <T,>(task: ToastTask<T>, options: ToastOptions<T>) => {
      const id = nextId.current++;
      const state: ToastState = {
        id,
        status: 'loading',
        title: options.loading,
        body: options.waiting ?? '',
        attempt: 1,
        task: task as ToastTask<unknown>,
        options: options as ToastOptions<unknown>,
      };
      setToasts((all) => [...all, state]);
      settle(id, state.task!, state.options!);
      return id;
    },
    [settle]
  );

  const notifySuccess = useCallback((lines: ToastLines) => {
    const id = nextId.current++;
    const [title, body] = split(lines);
    setToasts((all) => [
      ...all,
      { id, status: 'success', title, body, attempt: 1 },
    ]);
    return id;
  }, []);

  const notifyError = useCallback((lines: ToastLines) => {
    const id = nextId.current++;
    const [title, body] = split(lines);
    setToasts((all) => [
      ...all,
      { id, status: 'error', title, body, attempt: 1 },
    ]);
    return id;
  }, []);

  const retry = useCallback(
    (toast: ToastState) => {
      if (!toast.task || !toast.options) return;
      update(toast.id, {
        status: 'loading',
        title: 'Trying again',
        body: toast.options.waiting ?? '',
        attempt: toast.attempt + 1,
        done: undefined,
      });
      settle(toast.id, toast.task, toast.options);
    },
    [settle, update]
  );

  const undo = useCallback(
    (toast: ToastState) => {
      const back = toast.options?.undo;
      if (!back) {
        return;
      }
      const [title, body] = split(back.loading ?? 'Reverting');
      update(toast.id, { status: 'loading', title, body, undone: true });
      back.run().then(
        () => {
          const [doneTitle, doneBody] = split(back.success ?? 'Reverted');
          update(toast.id, {
            status: 'success',
            title: doneTitle,
            body: doneBody,
          });
        },
        (error: unknown) => {
          const [failTitle, failBody] = toast.options
            ? linesFor(toast.options.error, error)
            : ['Revert failed', ''];
          update(toast.id, {
            status: 'error',
            title: failTitle,
            body: failBody,
          });
        }
      );
    },
    [update]
  );

  return {
    toasts,
    show,
    notifySuccess,
    notifyError,
    dismiss,
    clear,
    retry,
    undo,
  };
}

export type PromiseToaster = ReturnType<typeof usePromiseToast>;

/**
 * Floating toast stack anchored at bottom-right above the mobile nav bar.
 */
export function Toaster({
  toaster,
  className,
}: {
  toaster: PromiseToaster;
  className?: string;
}) {
  const { toasts, dismiss, retry, undo } = toaster;
  const [expanded, setExpanded] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const ordered = [...toasts].reverse();
  if (typeof document === 'undefined' || ordered.length === 0) {
    return null;
  }

  return createPortal(
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Action notifications"
        aria-live="polite"
        className={cn(
          'fixed bottom-20 right-3 lg:bottom-5 lg:right-5 z-[90] h-[232px] w-[calc(100vw-1.5rem)] max-w-sm pointer-events-none',
          className
        )}
        data-state={
          toasts.some((t) => t.status === 'loading') ? 'busy' : 'idle'
        }
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setExpanded(false);
          }
        }}
        onFocus={() => setExpanded(true)}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') {
            setExpanded(true);
          }
        }}
        onPointerLeave={() => setExpanded(false)}
      >
        <ol className="absolute inset-x-0 bottom-0 list-none m-0 p-0">
          <AnimatePresence initial={false}>
            {ordered.map((toast, index) => (
              <ToastItem
                expanded={expanded}
                index={index}
                key={toast.id}
                onDismiss={() => dismiss(toast.id)}
                onRetry={() => retry(toast)}
                onUndo={() => undo(toast)}
                paused={expanded || tabHidden}
                toast={toast}
              />
            ))}
          </AnimatePresence>
        </ol>
      </section>
    </MotionConfig>,
    document.body
  );
}

function ToastItem({
  toast,
  index,
  expanded,
  paused,
  onDismiss,
  onRetry,
  onUndo,
}: {
  toast: ToastState;
  index: number;
  expanded: boolean;
  paused: boolean;
  onDismiss: () => void;
  onRetry: () => void;
  onUndo: () => void;
}) {
  const [swiped, setSwiped] = useState(false);
  const life = useMotionValue(1);
  const work = useMotionValue(0);
  const x = useMotionValue(0);
  const fade = useTransform(x, [0, 160], [1, 0]);
  const count = toast.options?.count;
  const canUndo = Boolean(toast.options?.undo) && !toast.undone;
  const canRetry = Boolean(toast.task && toast.options);
  const settled = toast.status === 'success';
  const loading = toast.status === 'loading';
  const counted = loading && count !== undefined && toast.done !== undefined;
  const progress =
    count && toast.done !== undefined ? count.total > 0 ? toast.done / count.total : 1 : 0;
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!counted) {
      work.set(0);
      return;
    }
    const controls = animate(work, progress, {
      duration: 0.3,
      ease: 'easeOut',
    });
    return () => controls.stop();
  }, [counted, progress, work]);

  useEffect(() => {
    if (!settled) {
      life.set(1);
      return;
    }
    const controls = animate(life, 0, {
      duration: (life.get() * STAY_MS) / 1000,
      ease: 'linear',
      onComplete: () => dismissRef.current(),
    });
    if (paused) {
      controls.pause();
    }
    return () => controls.stop();
  }, [settled, paused, life]);

  const front = index === 0;
  const hidden = index >= VISIBLE;
  const y = expanded ? -index * (TOAST_H + GAP) : -index * 12;
  const scale = expanded ? 1 : 1 - index * 0.05;

  return (
    <motion.li
      animate={{ y, scale, opacity: hidden ? 0 : 1 }}
      className="absolute inset-x-0 bottom-0 origin-top touch-pan-y"
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.05, right: 0.9 }}
      exit={
        swiped
          ? { x: '110%', opacity: 0, transition: { duration: 0.2 } }
          : {
            y: y + 10,
            opacity: 0,
            scale: scale * 0.97,
            transition: { duration: 0.15, ease: EASE_OUT },
          }
      }
      initial={{ y: TOAST_H, opacity: 0, scale: 1 }}
      onDragEnd={(_, info) => {
        if (info.offset.x > 100 || info.velocity.x > 400) {
          setSwiped(true);
          onDismiss();
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onDismiss();
        }
      }}
      style={{
        x,
        zIndex: 100 - index,
        pointerEvents: hidden ? 'none' : 'auto',
      }}
      transition={STACK}
    >
      <motion.div
        role={toast.status === 'error' ? 'alert' : 'status'}
        className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-border-default bg-bg-secondary-surface px-3 text-text-primary shadow-[0_8px_24px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.48)]"
        style={{ height: TOAST_H, opacity: fade }}
      >
        <motion.div
          animate={{ opacity: front || expanded ? 1 : 0 }}
          className="flex min-w-0 flex-1 items-center gap-3"
          initial={false}
          transition={{ duration: 0.2 }}
        >
          <StatusIcon status={toast.status} />
          <div className="relative min-w-0 flex-1">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
                initial={{ opacity: 0, y: 6, filter: 'blur(2px)' }}
                key={`${toast.title}-${toast.status}`}
                transition={{ duration: 0.22, ease: EASE_OUT }}
              >
                  <p className="truncate font-medium text-[13.5px] leading-snug text-text-primary">
                    {toast.title}
                  </p>
                  {(toast.body || (counted && count)) && (
                      <p className="truncate text-[12px] text-text-secondary tabular-nums">
                        {counted && count ? (
                          <Counted count={count} work={work} />
                        ) : (
                          toast.body
                        )}
                      </p>
                )}
                    </motion.div>
            </AnimatePresence>
              </div>

              <AnimatePresence initial={false} mode="popLayout">
                {toast.status === 'error' && canRetry && (
                  <ActionButton key="retry" onClick={onRetry}>
                    Retry
                  </ActionButton>
                )}
                {settled && canUndo && (
                  <ActionButton key="undo" onClick={onUndo}>
                    <svg
                      aria-hidden="true"
                      className="-ml-0.5 size-4 -rotate-90"
                      viewBox="0 0 16 16"
                    >
                      <circle
                        className="fill-none stroke-border-heavy"
                        cx={8}
                        cy={8}
                        r={6}
                        strokeWidth={2}
                      />
                      <motion.circle
                        className="fill-none stroke-text-primary"
                        cx={8}
                        cy={8}
                        r={6}
                        strokeLinecap="round"
                        strokeWidth={2}
                        style={{ pathLength: life }}
                      />
                    </svg>
                    Undo
                  </ActionButton>
                )}
              </AnimatePresence>
              <button
                aria-label={toast.status === 'error' ? 'Dismiss error' : 'Dismiss'}
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-text-tertiary outline-none transition-[opacity,color] duration-150 hover:text-text-primary focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-border-heavy [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 cursor-pointer"
                onClick={onDismiss}
                type="button"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </motion.div>

            <AnimatePresence>
              {counted && (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-text-primary"
                  exit={{ opacity: 0, transition: { duration: 0.3 } }}
                  style={{ scaleX: work }}
                />
              )}
            </AnimatePresence>
        </motion.div>
    </motion.li>
  );
}

function Counted({
  work,
  count,
}: {
  work: MotionValue<number>;
  count: ToastCount;
}) {
  const text = useTransform(
    work,
    (v) =>
      `${count.verb} ${Math.round(v * count.total).toLocaleString('en-US')} of ${count.total.toLocaleString('en-US')} ${count.unit}`
  );
  return <motion.span>{text}</motion.span>;
}

function ActionButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <motion.button
      animate={{ opacity: 1, filter: 'blur(0px)' }}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-bg-secondary px-3 font-medium text-[12px] text-text-primary outline-none transition-colors duration-150 hover:bg-bg-tertiary focus-visible:ring-2 focus-visible:ring-border-heavy cursor-pointer"
      exit={{ opacity: 0, filter: 'blur(2px)', transition: { duration: 0.12 } }}
      initial={{ opacity: 0, filter: 'blur(2px)' }}
      onClick={onClick}
      transition={{ duration: 0.2, delay: 0.1, ease: EASE_OUT }}
      type="button"
    >
      {children}
    </motion.button>
  );
}

const ICON_TONE: Record<Status, string> = {
  loading: 'text-text-tertiary',
  success: 'text-emerald-500',
  error: 'text-red-500 dark:text-red-400',
};

function StatusIcon({ status }: { status: Status }) {
  const working = status === 'loading';
  return (
    <span
      className={cn(
        'relative flex size-8 shrink-0 items-center justify-center transition-colors duration-300',
        ICON_TONE[status]
      )}
    >
      <motion.svg
        animate={working ? { rotate: 360 } : { rotate: 0 }}
        aria-hidden="true"
        className="size-8"
        fill="none"
        transition={
          working
            ? {
              duration: 0.9,
              ease: 'linear',
              repeat: Number.POSITIVE_INFINITY,
            }
            : { duration: 0 }
        }
        viewBox="0 0 32 32"
      >
        <motion.circle
          animate={{ pathLength: working ? 0.3 : 1 }}
          cx={16}
          cy={16}
          initial={false}
          r={13}
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth={2.5}
          style={{ rotate: -90, transformOrigin: '16px 16px' }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
        />
      </motion.svg>
      <svg
        aria-hidden="true"
        className="absolute inset-0 size-8"
        fill="none"
        viewBox="0 0 32 32"
      >
        <AnimatePresence initial={false}>
          {status === 'success' && (
            <motion.path
              animate={{ pathLength: 1 }}
              d="M10.5 16.5l3.6 3.5 7.4-7.6"
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              initial={{ pathLength: 0 }}
              key="check"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.5}
              transition={{ duration: 0.25, delay: 0.2, ease: EASE_OUT }}
            />
          )}
          {status === 'error' && (
            <motion.path
              animate={{ pathLength: 1 }}
              d="M16 10v7.5M16 21.6v.1"
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
              initial={{ pathLength: 0 }}
              key="bang"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth={2.5}
              transition={{ duration: 0.2, delay: 0.2, ease: EASE_OUT }}
            />
          )}
        </AnimatePresence>
      </svg>
    </span>
  );
}

'use client';

/**
 * @author: @dorianbaffier
 * @description: Undo Button (adapted from Kokonut UI v1.0.0 for Margin)
 * @license: MIT
 */

import { Archive, Check, type LucideIcon, Undo2 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/utils';

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const STROKE = 1.5;
const APPLE_PLATFORM = /Mac|iPhone|iPad/;

type Phase = 'idle' | 'pending' | 'done';

export interface UndoButtonProps {
  /** What the button does, e.g. "Archive". */
  label?: string;
  /** The same action in the past tense, e.g. "Archived". */
  doneLabel?: string;
  icon?: LucideIcon | null;
  variant?: 'pill' | 'text';
  /** How long the action can be undone, in ms. */
  duration?: number;
  /**
   * After the action commits, go back to the start after this many ms.
   * Pass `null` to stay on the done state.
   */
  resetAfter?: number | null;
  /** Called when the button is pressed and the undo window opens. */
  onAction?: () => void;
  /** Called when the window closes without an undo: do the real work here. */
  onCommit?: () => void | Promise<void>;
  onUndo?: () => void;
  className?: string;
}

function pillPath(width: number, height: number): string {
  const safeW = Math.max(width, 20);
  const safeH = Math.max(height, 20);
  const s = STROKE / 2;
  const r = safeH / 2 - s;
  const left = s + r;
  const right = Math.max(left, safeW - s - r);
  return [
    `M ${safeW / 2} ${s}`,
    `H ${right}`,
    `A ${r} ${r} 0 0 1 ${right} ${safeH - s}`,
    `H ${left}`,
    `A ${r} ${r} 0 0 1 ${left} ${s}`,
    'Z',
  ].join(' ');
}

const isEditable = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

export default function UndoButton({
  label = 'Archive',
  doneLabel = 'Archived',
  icon: Icon = Archive,
  variant = 'pill',
  duration = 5000,
  resetAfter = 2400,
  onAction,
  onCommit,
  onUndo,
  className,
}: UndoButtonProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(Math.ceil(duration / 1000));
  const [width, setWidth] = useState<number>();
  const [isMac, setIsMac] = useState(false);
  const reduceMotion = useReducedMotion();

  const buttonRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const hoveredRef = useRef(false);
  const elapsedRef = useRef(0);
  const remainingRef = useRef(1);

  const callbacks = useRef({ onAction, onCommit, onUndo });
  callbacks.current = { onAction, onCommit, onUndo };

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsMac(APPLE_PLATFORM.test(navigator.platform));
    }
  }, []);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() =>
      setWidth(content.offsetWidth + 2)
    );
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const paint = useCallback(() => {
    const path = pathRef.current;
    if (!path || typeof path.getTotalLength !== 'function') {
      return;
    }
    try {
      const length = path.getTotalLength();
      path.style.strokeDasharray = `${length * remainingRef.current} ${length}`;
    } catch {
      // No-op if SVG geometry is unavailable in test environment.
    }
  }, []);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    if (!button || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      pathRef.current?.setAttribute(
        'd',
        pillPath(button.offsetWidth, button.offsetHeight)
      );
      paint();
    });
    observer.observe(button);
    return () => observer.disconnect();
  }, [paint]);

  const undo = useCallback(() => {
    setPhase('idle');
    callbacks.current.onUndo?.();
  }, []);

  useEffect(() => {
    if (phase !== 'pending') {
      return;
    }
    elapsedRef.current = 0;
    remainingRef.current = 1;
    paint();
    setSeconds(Math.ceil(duration / 1000));

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (!(hoveredRef.current || (typeof document !== 'undefined' && document.hidden))) {
        elapsedRef.current += now - last;
      }
      last = now;
      const left = Math.max(0, duration - elapsedRef.current);
      remainingRef.current = duration > 0 ? left / duration : 0;
      paint();
      setSeconds(Math.ceil(left / 1000));
      if (left === 0) {
        setPhase('done');
        void callbacks.current.onCommit?.();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (
        mod &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'z' &&
        !isEditable(event.target)
      ) {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase, duration, paint, undo]);

  useEffect(() => {
    if (phase !== 'done' || resetAfter === null) {
      return;
    }
    const timer = setTimeout(() => setPhase('idle'), resetAfter);
    return () => clearTimeout(timer);
  }, [phase, resetAfter]);

  const handleClick = () => {
    if (phase === 'idle') {
      setPhase('pending');
      callbacks.current.onAction?.();
    } else if (phase === 'pending') {
      undo();
    }
  };

  const setHovered = (event: PointerEvent, value: boolean) => {
    if (event.pointerType === 'mouse') {
      hoveredRef.current = value;
    }
  };

  const swap = reduceMotion
    ? { duration: 0 }
    : { duration: 0.22, ease: EASE_OUT };

  const ariaLabel = {
    idle: label,
    pending: `${doneLabel}. Undo, ${seconds} second${seconds === 1 ? '' : 's'} left`,
    done: doneLabel,
  }[phase];

  return (
    <span className="relative inline-flex">
      <motion.button
        animate={width === undefined ? undefined : { width }}
        aria-disabled={phase === 'done'}
        aria-label={ariaLabel}
        data-phase={phase}
        className={cn(
          'relative inline-flex select-none items-center justify-center overflow-hidden whitespace-nowrap rounded-full border text-xs font-mono outline-none cursor-pointer',
          'transition-[background-color,border-color,color] duration-150 ease-out',
          'focus-visible:ring-2 focus-visible:ring-[#16A34A]',
          variant === 'text' && phase !== 'pending'
            ? 'rounded-md border-transparent bg-transparent text-text-secondary hover:text-text-primary hover:underline underline-offset-4 font-sans font-medium'
            : phase === 'done'
              ? 'cursor-default border-border-default bg-bg-secondary-surface text-text-secondary'
              : 'border-border-default bg-bg-secondary text-text-primary hover:border-border-heavy active:bg-bg-tertiary',
          phase === 'done' && 'cursor-default',
          className
        )}
        initial={false}
        onClick={handleClick}
        onPointerEnter={(event) => setHovered(event, true)}
        onPointerLeave={(event) => setHovered(event, false)}
        ref={buttonRef}
        transition={swap}
        type="button"
      >
        <span
          className={cn(
            'inline-flex',
            variant === 'text' && phase !== 'pending'
              ? 'px-1.5 py-1'
              : 'px-3.5 py-2'
          )}
          ref={contentRef}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              className="inline-flex items-center gap-1.5"
              exit={{ opacity: 0, y: -8, filter: 'blur(2px)' }}
              initial={{ opacity: 0, y: 8, filter: 'blur(2px)' }}
              key={phase}
              transition={swap}
            >
              {phase === 'idle' && (
                <>
                  {Icon && <Icon aria-hidden className="size-3.5 shrink-0" />}
                  <span>{label}</span>
                </>
              )}
              {phase === 'pending' && (
                <>
                  <span className="text-text-secondary">{doneLabel}</span>
                  <span aria-hidden className="h-3.5 w-px bg-border-heavy" />
                  <Undo2 aria-hidden className="size-3.5 shrink-0" />
                  <span>Undo</span>
                  <Countdown reduceMotion={!!reduceMotion} value={seconds} />
                  <kbd className="hidden rounded border border-border-default bg-bg-secondary-surface px-1 font-sans text-[10px] text-text-secondary sm:inline">
                    {isMac ? '⌘Z' : 'Ctrl Z'}
                  </kbd>
                </>
              )}
              {phase === 'done' && (
                <>
                  <Check aria-hidden className="size-3.5 shrink-0 text-[#16A34A]" />
                  <span>{doneLabel}</span>
                </>
              )}
            </motion.span>
          </AnimatePresence>
        </span>
      </motion.button>
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        <title>Time left to undo</title>
        <motion.path
          animate={{ opacity: phase === 'pending' ? 1 : 0 }}
          className="stroke-[#111315] dark:stroke-[#F3F4F6]"
          fill="none"
          initial={false}
          ref={pathRef}
          strokeLinecap="round"
          strokeWidth={STROKE}
          transition={{ duration: phase === 'pending' ? 0.15 : 0.2 }}
        />
      </svg>
      <span aria-live="polite" className="sr-only">
        {phase === 'pending' &&
          `${doneLabel}. Press the button or ${isMac ? 'Command' : 'Control'} Z to undo.`}
        {phase === 'done' && doneLabel}
      </span>
    </span>
  );
}

function Countdown({
  value,
  reduceMotion,
}: {
  value: number;
  reduceMotion: boolean;
}) {
  return (
    <span className="relative inline-flex h-4 min-w-[1ch] justify-center overflow-hidden text-text-secondary tabular-nums">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          animate={{ y: 0, opacity: 1 }}
          className="leading-4"
          exit={{ y: -8, opacity: 0 }}
          initial={{ y: 8, opacity: 0 }}
          key={value}
          transition={
            reduceMotion ? { duration: 0 } : { duration: 0.2, ease: EASE_OUT }
          }
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

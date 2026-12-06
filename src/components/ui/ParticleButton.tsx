'use client';

/**
 * @author: @dorianbaffier
 * @description: Particle Button (adapted from Kokonut UI v2.0.0 for Margin)
 * @license: MIT
 */

import { AlertCircle } from 'lucide-react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useAnimationControls,
  useReducedMotion,
} from 'motion/react';
import {
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/utils';

export type ParticleButtonStatus = 'idle' | 'pending' | 'success' | 'error';
export type ParticleButtonVariant =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'outline'
  | 'text';

export const DEFAULT_MIN_PENDING_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Shared hook to drive a ParticleButton cleanly:
 * enters 'pending' for at least `minPendingMs` (default 500ms) before initiating `fn`.
 */
export function useParticleAction(
  successDuration = 1600,
  errorDuration = 3200,
  minPendingMs = DEFAULT_MIN_PENDING_MS
) {
  const [status, setStatus] = useState<ParticleButtonStatus>('idle');
  const pendingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    []
  );

  const run = async (fn: () => Promise<boolean> | boolean): Promise<boolean> => {
    if (pendingRef.current) return false;
    pendingRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus('pending');
    try {
      if (minPendingMs > 0) {
        await sleep(minPendingMs);
      }
      const ok = await fn();
      const next: ParticleButtonStatus = ok === false ? 'error' : 'success';
      setStatus(next);
      timerRef.current = setTimeout(
        () => setStatus('idle'),
        next === 'success' ? successDuration : errorDuration
      );
      return ok !== false;
    } catch {
      setStatus('error');
      timerRef.current = setTimeout(() => setStatus('idle'), errorDuration);
      return false;
    } finally {
      pendingRef.current = false;
    }
  };

  const reset = () => {
    pendingRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatus('idle');
  };

  return { status, run, reset };
}

export interface ParticleButtonProps
  extends Omit<
    ComponentProps<'button'>,
    | 'onClick'
    | 'children'
    | 'onDrag'
    | 'onDragStart'
    | 'onDragEnd'
    | 'onAnimationStart'
  > {
  children?: ReactNode;
  /**
   * Return a promise to show pending until settled; rejected promise shows error.
   * Non-promise clicks show pending for `minPendingMs` then go to success burst.
   */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown;
  onSuccess?: () => void;
  onError?: (error: unknown) => void;
  status?: ParticleButtonStatus;
  minPendingMs?: number;
  successDuration?: number;
  errorDuration?: number;
  pendingLabel?: ReactNode;
  successLabel?: ReactNode;
  errorLabel?: ReactNode;
  icon?: ReactNode;
  particles?: boolean;
  variant?: ParticleButtonVariant;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const LABEL_TRANSITION = { duration: 0.2, ease: EASE_OUT };
const WIDTH_TRANSITION = { type: 'spring', duration: 0.35, bounce: 0 } as const;
const SHAKE = { x: [0, -5, 5, -3, 3, 0] };
const ZERO_ALPHA = /(,|\/)\s*0\)$/;

const VARIANT_CLASSES: Record<ParticleButtonVariant, string> = {
  primary: 'bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] hover:opacity-90',
  secondary:
    'bg-bg-secondary border border-border-default hover:border-border-heavy text-text-primary',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  outline:
    'bg-bg-secondary-surface border border-border-default hover:border-border-heavy text-text-primary',
  text: 'bg-transparent border-0 rounded-md px-1.5 py-1 text-text-secondary hover:text-text-primary hover:underline underline-offset-4 font-medium',
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  w: number;
  h: number;
}

const PARTICLE_COUNT = 18;
const GRAVITY = 0.0016;
const DRAG = 0.0022;
const LIFETIME = 650;
const BLEED = 64;

function createParticles(originX: number, width: number): Particle[] {
  const safeW = Math.max(width, 24);
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const spread = (Math.random() - 0.5) * Math.min(safeW, 120);
    const x = Math.min(Math.max(originX + spread, 4), safeW - 4);
    const side = x < safeW / 2 ? -1 : 1;
    const speed = 0.18 + Math.random() * 0.22;
    const angle = -Math.PI / 2 + side * Math.random() * 0.9;
    const isChip = i % 3 === 0;
    return {
      x,
      y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.02,
      w: isChip ? 5 : 3,
      h: isChip ? 2 : 3,
    };
  });
}

function Burst({
  originX,
  color,
  onDone,
}: {
  originX: number;
  color: string;
  onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const canvas = canvasRef.current;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx =
        typeof canvas?.getContext === 'function' &&
        !(
          typeof navigator !== 'undefined' &&
          navigator.userAgent?.includes('jsdom')
        )
          ? canvas.getContext('2d')
          : null;
    } catch {
      ctx = null;
    }
    const parent = canvas?.parentElement?.parentElement;
    if (!(canvas && ctx && parent)) {
      const timer = setTimeout(() => onDoneRef.current(), LIFETIME);
      return () => clearTimeout(timer);
    }

    const dpr = window.devicePixelRatio || 1;
    const width = parent.offsetWidth;
    const cssW = width + BLEED * 2;
    const cssH = parent.offsetHeight + BLEED * 2;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.scale(dpr, dpr);

    const particles = createParticles(originX, width);
    const start = performance.now();
    let last = start;
    let frame = 0;

    const tick = (now: number) => {
      const dt = Math.min(now - last, 32);
      last = now;
      const t = (now - start) / LIFETIME;
      ctx.clearRect(0, 0, cssW, cssH);
      if (t >= 1) {
        onDoneRef.current();
        return;
      }
      ctx.fillStyle = color;
      ctx.globalAlpha = 1 - t * t;
      for (const p of particles) {
        p.vx *= 1 - DRAG * dt;
        p.vy = p.vy * (1 - DRAG * dt) + GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        ctx.save();
        ctx.translate(p.x + BLEED, p.y + BLEED);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [originX, color]);

  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{
        top: -BLEED,
        left: -BLEED,
        width: `calc(100% + ${BLEED * 2}px)`,
        height: `calc(100% + ${BLEED * 2}px)`,
      }}
    >
      <canvas className="block h-full w-full" ref={canvasRef} />
    </span>
  );
}

function Spinner() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5 shrink-0 animate-spin [animation-duration:700ms]"
      fill="none"
      viewBox="0 0 16 16"
    >
      <circle
        cx="8"
        cy="8"
        opacity="0.25"
        r="6"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M14 8a6 6 0 0 0-6-6"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg aria-hidden="true" className="size-3.5 shrink-0" fill="none" viewBox="0 0 16 16">
      <motion.path
        animate={{ pathLength: 1 }}
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        initial={{ pathLength: 0 }}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        transition={{ duration: 0.3, delay: 0.08, ease: EASE_OUT }}
      />
    </svg>
  );
}

function burstColor(button: HTMLElement): string {
  const style = getComputedStyle(button);
  const fill = style.backgroundColor;
  const clear = !fill || fill === 'transparent' || ZERO_ALPHA.test(fill);
  return clear ? style.color || '#111315' : fill;
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as PromiseLike<unknown>).then === 'function'
  );
}

export default function ParticleButton({
  children = 'Save changes',
  onClick,
  onSuccess,
  onError,
  status: controlledStatus,
  minPendingMs = DEFAULT_MIN_PENDING_MS,
  successDuration = 1600,
  errorDuration = 3200,
  pendingLabel = 'Saving',
  successLabel = 'Saved',
  errorLabel = 'Try again',
  icon,
  particles = true,
  variant = 'primary',
  className,
  disabled,
  type = 'button',
  ...props
}: ParticleButtonProps) {
  const [internalStatus, setInternalStatus] =
    useState<ParticleButtonStatus>('idle');
  const status = controlledStatus ?? internalStatus;
  const [burst, setBurst] = useState<{
    id: number;
    originX: number;
    color: string;
  } | null>(null);
  const [width, setWidth] = useState<number | undefined>();

  const buttonRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const pressXRef = useRef<number | null>(null);
  const resetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runRef = useRef(0);
  const previousStatusRef = useRef(status);
  const shake = useAnimationControls();
  const shouldReduceMotion = useReducedMotion();

  useEffect(
    () => () => {
      if (resetRef.current) clearTimeout(resetRef.current);
    },
    []
  );

  const flexOrFullWidth = /\bw-full\b|\bflex-1\b|\bflex-\[/.test(className ?? '');

  useLayoutEffect(() => {
    if (flexOrFullWidth) {
      setWidth(undefined);
      return;
    }
    const button = buttonRef.current;
    const content = contentRef.current;
    if (!(button && content)) return;

    const measure = () => {
      const labels = content.querySelectorAll<HTMLElement>(
        `[data-label="${status}"]`
      );
      const label = labels.item(labels.length - 1);
      if (!label || label.scrollWidth === 0) return;
      const style = getComputedStyle(button);
      const chrome =
        (Number.parseFloat(style.paddingLeft) || 0) +
        (Number.parseFloat(style.paddingRight) || 0) +
        (Number.parseFloat(style.borderLeftWidth) || 0) +
        (Number.parseFloat(style.borderRightWidth) || 0);
      setWidth(Math.ceil(label.scrollWidth + chrome));
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [status, flexOrFullWidth]);

  useEffect(() => {
    const previous = previousStatusRef.current;
    previousStatusRef.current = status;
    if (previous === status) return;
    const button = buttonRef.current;
    if (status === 'success' && particles && !shouldReduceMotion && button) {
      const originX = pressXRef.current ?? button.offsetWidth / 2;
      setBurst({
        id: Date.now(),
        originX,
        color: burstColor(button),
      });
    }
    if (status === 'error' && !shouldReduceMotion) {
      shake.start(SHAKE, { duration: 0.32, ease: 'easeOut' });
    }
  }, [status, particles, shouldReduceMotion, shake]);

  const settle = (next: 'success' | 'error') => {
    setInternalStatus(next);
    resetRef.current = setTimeout(
      () => {
        setInternalStatus('idle');
        resetRef.current = null;
      },
      next === 'success' ? successDuration : errorDuration
    );
  };

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (status === 'pending') return;

    // If inside an invalid HTML5 form on a submit click, let browser report errors cleanly.
    if (
      type === 'submit' &&
      event.currentTarget.form &&
      typeof event.currentTarget.form.checkValidity === 'function' &&
      !event.currentTarget.form.checkValidity()
    ) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    pressXRef.current =
      event.clientX === 0 && event.clientY === 0
        ? null
        : event.clientX - rect.left;

    if (resetRef.current) {
      clearTimeout(resetRef.current);
      resetRef.current = null;
    }

    if (controlledStatus !== undefined) {
      onClick?.(event);
      return;
    }

    runRef.current += 1;
    const run = runRef.current;
    setInternalStatus('pending');

    const executeAction = () => {
      if (run !== runRef.current) return;
      try {
        const result = onClick?.(event);
        if (event.defaultPrevented) {
          setInternalStatus('idle');
          return;
        }
        if (!isPromiseLike(result)) {
          settle('success');
          onSuccess?.();
          return;
        }
        Promise.resolve(result).then(
          () => {
            if (run === runRef.current) {
              settle('success');
              onSuccess?.();
            }
          },
          (error: unknown) => {
            if (run === runRef.current) {
              settle('error');
              onError?.(error);
            }
          }
        );
      } catch (error) {
        if (run === runRef.current) {
          settle('error');
          onError?.(error);
        }
      }
    };

    if (minPendingMs > 0) {
      resetRef.current = setTimeout(() => {
        resetRef.current = null;
        executeAction();
      }, minPendingMs);
    } else {
      executeAction();
    }
  };

  const label = (() => {
    switch (status) {
      case 'pending':
        return (
          <>
            <Spinner />
            {pendingLabel}
          </>
        );
      case 'success':
        return (
          <>
            <CheckMark />
            {successLabel}
          </>
        );
      case 'error':
        return (
          <>
            <AlertCircle aria-hidden="true" className="size-3.5 shrink-0" />
            {errorLabel}
          </>
        );
      default:
        return (
          <>
            {children}
            {icon}
          </>
        );
    }
  })();

  return (
    <MotionConfig reducedMotion="user">
      <span aria-live="polite" className="sr-only">
        {status === 'pending' && pendingLabel}
        {status === 'success' && successLabel}
        {status === 'error' && errorLabel}
      </span>
      <motion.button
        animate={width === undefined ? undefined : { width }}
        aria-busy={status === 'pending' || undefined}
        aria-disabled={status === 'pending' || undefined}
        className={cn(
          'group/status relative inline-flex items-center justify-center overflow-visible rounded-full px-5 py-2.5 text-xs font-semibold transition-[background-color,color,opacity] duration-200 ease-out cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]',
          VARIANT_CLASSES[variant],
          status === 'error' && 'bg-red-600 text-white hover:bg-red-700',
          className
        )}
        data-status={status}
        disabled={disabled}
        onClick={handleClick}
        ref={buttonRef}
        transition={shouldReduceMotion ? { duration: 0 } : WIDTH_TRANSITION}
        type={type}
        {...props}
      >
        {burst && (
          <Burst
            color={burst.color}
            key={burst.id}
            onDone={() => setBurst(null)}
            originX={burst.originX}
          />
        )}
        <motion.span
          animate={shake}
          className="relative -my-2 flex items-center justify-center self-stretch overflow-hidden py-2"
          ref={contentRef}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap"
              data-label={status}
              exit={{ opacity: 0, y: -8, filter: 'blur(2px)' }}
              initial={{ opacity: 0, y: 8, filter: 'blur(2px)' }}
              key={status}
              transition={LABEL_TRANSITION}
            >
              {label}
            </motion.span>
          </AnimatePresence>
        </motion.span>
      </motion.button>
    </MotionConfig>
  );
}

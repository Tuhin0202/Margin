import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface HoldToDeleteButtonProps {
  label?: string;
  holdLabel?: string;
  keepHoldingLabel?: string;
  disabledHint?: string;
  duration?: number;
  disabled?: boolean;
  variant?: 'menu' | 'danger';
  icon?: React.ReactNode;
  className?: string;
  onComplete: () => void | Promise<void>;
}

/**
 * Press-and-hold destructive confirmation button with a horizontal red progress fill.
 */
export function HoldToDeleteButton({
  label = 'Move to Trash',
  holdLabel = 'Hold',
  keepHoldingLabel = 'Keep holding',
  disabledHint,
  duration = 1000,
  disabled = false,
  variant = 'menu',
  icon,
  className,
  onComplete,
}: HoldToDeleteButtonProps) {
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

  useEffect(() => {
    if (!disabled) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
    setDone(false);
    setNudge(false);
  }, [disabled]);

  const start = () => {
    if (disabled || timer.current !== undefined || done) return;
    window.clearTimeout(nudgeTimer.current);
    setNudge(false);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      setHolding(false);
      setDone(true);
      Promise.resolve(onComplete()).catch(() => {
        setDone(false);
      });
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

  const statusText = disabled
    ? (disabledHint ?? holdLabel)
    : nudge
      ? keepHoldingLabel
      : holdLabel;

  const content = (
    <>
      {icon ?? <Trash2 className="size-3.5 shrink-0" />}
      <span className="flex-1">{label}</span>
      <span className="text-[11px] font-mono opacity-75">{statusText}</span>
    </>
  );

  return (
    <button
      type="button"
      disabled={disabled}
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
        if (disabled || e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        start();
      }}
      onPointerUp={cancel}
      className={cn(
        'relative flex w-full touch-none select-none items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-mono text-red-700 outline-none transition-colors dark:text-red-400',
        variant === 'danger' &&
          'border border-red-200 bg-red-50/70 dark:border-red-500/35 dark:bg-red-950/35',
        disabled
          ? 'cursor-not-allowed opacity-45'
          : 'cursor-pointer hover:bg-red-50 focus-visible:bg-red-50 dark:hover:bg-red-950/50 dark:focus-visible:bg-red-950/50',
        className
      )}
    >
      {content}
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center gap-2.5 rounded-lg bg-red-600 px-3 text-white pointer-events-none"
        style={{
          clipPath:
            !disabled && (holding || done)
              ? 'inset(0 0 0 0 round 8px)'
              : 'inset(0 100% 0 0 round 8px)',
          transition:
            !disabled && holding
              ? `clip-path ${duration}ms linear`
              : 'clip-path 240ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        {content}
      </span>
    </button>
  );
}

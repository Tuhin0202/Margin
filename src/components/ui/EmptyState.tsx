'use client';

/**
 * Adapted from Kokonut UI EmptyState v1.0.0 for Margin's light/dark bento design system.
 */

import { Plus } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { type ReactNode, useState } from 'react';
import { cn } from '../../lib/utils';

export interface EmptyStateAction {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
}

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  /** 'card' matches top-level page empty views; 'embedded' nests inside an existing bento card. */
  surface?: 'card' | 'embedded';
  compact?: boolean;
  tileBackground?: string;
  className?: string;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const MORPH = { type: 'spring', stiffness: 380, damping: 34 } as const;
const DEFAULT_TILE = 'linear-gradient(135deg, #22c55e, #16a34a)';

const REVEAL = {
  hidden: { opacity: 0, y: 6, filter: 'blur(2px)' },
  shown: {
    opacity: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: { duration: 0.28, ease: EASE_OUT },
  },
};

function Drawing({
  primed,
  icon,
  compact,
  surface,
  tileBackground,
}: {
  primed: boolean;
  icon?: ReactNode;
  compact: boolean;
  surface: 'card' | 'embedded';
  tileBackground: string;
}) {
  const spread = primed ? 1.35 : 1;
  const fanBg =
    surface === 'card' ? 'bg-bg-secondary' : 'bg-bg-secondary-surface';

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative mx-auto',
        compact ? 'h-[72px] w-[124px]' : 'h-[88px] w-[144px]'
      )}
    >
      {[-1, 1].map((side) => (
        <motion.div
          animate={{
            rotate: side * 7.5 * spread,
            x: side * (compact ? 16 : 20) * spread,
            y: compact ? 5 : 6,
          }}
          className={cn(
            'absolute inset-x-4 top-2 rounded-2xl border border-border-default',
            compact ? 'h-[60px]' : 'h-[72px]',
            fanBg
          )}
          initial={{ rotate: 0, x: 0, y: 0 }}
          key={side}
          transition={MORPH}
        />
      ))}

      <motion.div
        animate={{ y: primed ? -5 : 0 }}
        className={cn(
          'absolute inset-x-4 top-0 flex flex-col justify-between rounded-[16px] border border-dashed border-border-heavy bg-bg-secondary-surface shadow-[0_8px_24px_-12px_rgba(0,0,0,0.22)]',
          compact ? 'h-[64px] p-2.5' : 'h-[76px] p-3'
        )}
        transition={MORPH}
      >
        <span
          className={cn(
            'flex items-center justify-center rounded-lg text-white shrink-0',
            compact ? 'size-6' : 'size-7'
          )}
          style={{ background: tileBackground }}
        >
          {icon ?? <Plus aria-hidden="true" className="size-4" />}
        </span>
        <span className="flex flex-col gap-1.5">
          <span className="h-1.5 w-12 rounded-full bg-bg-tertiary" />
          <span className="h-1.5 w-8 rounded-full bg-bg-secondary" />
        </span>
      </motion.div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  primaryAction,
  secondaryAction,
  surface = 'card',
  compact = false,
  tileBackground = DEFAULT_TILE,
  className,
}: EmptyStateProps) {
  const [primed, setPrimed] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          'flex w-full flex-col items-center justify-center border border-border-default text-center',
          surface === 'card'
            ? 'rounded-xl bg-bg-secondary-surface'
            : 'rounded-lg bg-bg-secondary',
          compact ? 'px-4 py-6' : 'px-6 py-8 md:py-10',
          className
        )}
      >
        <Drawing
          primed={primed}
          icon={icon}
          compact={compact}
          surface={surface}
          tileBackground={tileBackground}
        />

        <motion.div
          animate="shown"
          initial="hidden"
          transition={{ staggerChildren: 0.05, delayChildren: 0.08 }}
        >
          <motion.p
            className={cn(
              'font-sans font-semibold tracking-tight text-text-primary',
              compact ? 'mt-3.5 text-sm' : 'mt-5 text-[16px]'
            )}
            variants={REVEAL}
          >
            {title}
          </motion.p>
          {description && (
            <motion.p
              className={cn(
                'mx-auto mt-1 text-text-secondary leading-snug',
                compact ? 'max-w-[260px] text-xs' : 'max-w-[320px] text-[13px]'
              )}
              variants={REVEAL}
            >
              {description}
            </motion.p>
          )}
          {(primaryAction || secondaryAction) && (
            <motion.div
              className={cn(
                'flex flex-wrap items-center justify-center gap-2',
                compact ? 'mt-3.5' : 'mt-4.5'
              )}
              variants={REVEAL}
            >
              {primaryAction && (
                <button
                  type="button"
                  onBlur={() => setPrimed(false)}
                  onFocus={() => setPrimed(true)}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setPrimed(true);
                  }}
                  onPointerLeave={() => setPrimed(false)}
                  onClick={primaryAction.onClick}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[#111315] px-4 text-xs font-semibold text-white outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-accent-mint-strong dark:bg-[#F3F4F6] dark:text-[#111315] cursor-pointer"
                >
                  {primaryAction.icon}
                  {primaryAction.label}
                </button>
              )}
              {secondaryAction && (
                <button
                  type="button"
                  onClick={secondaryAction.onClick}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-full border border-border-default bg-bg-secondary-surface px-4 text-xs font-medium text-text-primary outline-none transition-colors hover:border-border-heavy focus-visible:ring-2 focus-visible:ring-accent-mint-strong cursor-pointer"
                >
                  {secondaryAction.icon}
                  {secondaryAction.label}
                </button>
              )}
            </motion.div>
          )}
        </motion.div>
      </div>
    </MotionConfig>
  );
}

export default EmptyState;

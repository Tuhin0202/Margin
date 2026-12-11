'use client';

/**
 * Adapted from Kokonut UI Smooth Drawer v2.0.0 for Margin's light bento design system.
 */

import { ChevronUp } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
  type PanInfo,
  type Variants,
} from 'motion/react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';
import { Modal } from './Modal';

function getIsMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(max-width: 1023px)').matches;
  }
  return window.innerWidth < 1024;
}

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState(getIsMobileViewport);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const update = () => setIsMobile(getIsMobileViewport());
    update();
    if (typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(max-width: 1023px)');
      mql.addEventListener?.('change', update);
      return () => mql.removeEventListener?.('change', update);
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return isMobile;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
const DRAWER_EASE = [0.32, 0.72, 0, 1] as const;

const digitVariants = {
  enter: (direction: number) => ({ y: `${direction * 70}%`, opacity: 0 }),
  center: { y: '0%', opacity: 1 },
  exit: (direction: number) => ({ y: `${direction * -70}%`, opacity: 0 }),
} satisfies Variants;

const fadeVariants = {
  enter: { opacity: 0 },
  center: { opacity: 1 },
  exit: { opacity: 0 },
} satisfies Variants;

export function RollingValue({
  value,
  format,
  className,
}: {
  value: number;
  format: string;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const previous = useRef(value);
  const direction = value >= previous.current ? 1 : -1;

  useEffect(() => {
    previous.current = value;
  }, [value]);

  const chars = format.split('');

  return (
    <span className={cn('relative inline-flex tabular-nums', className)}>
      <span className="sr-only">{format}</span>
      <span aria-hidden="true" className="inline-flex">
        {chars.map((char, index) => {
          const slot = chars.length - index;
          if (char < '0' || char > '9') {
            return <span key={`s${slot}`}>{char}</span>;
          }
          return (
            <span
              className="relative inline-flex overflow-hidden"
              key={`d${slot}`}
            >
              <AnimatePresence
                custom={direction}
                initial={false}
                mode="popLayout"
              >
                <motion.span
                  animate="center"
                  className="inline-block"
                  custom={direction}
                  exit="exit"
                  initial="enter"
                  key={char}
                  transition={{ duration: 0.24, ease: EASE_OUT }}
                  variants={reduceMotion ? fadeVariants : digitVariants}
                >
                  {char}
                </motion.span>
              </AnimatePresence>
            </span>
          );
        })}
      </span>
    </span>
  );
}

export interface SmoothDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  title: string;
  description?: string;
  rightSummary?: ReactNode;
  detailsLabel?: string;
  hideDetailsLabel?: string;
  headerFooter?: ReactNode;
  actions?: ReactNode;
  detailsContent?: ReactNode;
  maxWidthClass?: string;
  wrapInForm?: boolean;
  onSubmit?: (e: React.FormEvent) => void;
  /** When true (default), renders the bottom drawer on mobile (< 1024px) and a standard Modal on desktop. */
  mobileOnly?: boolean;
}

export function SmoothDrawer({
  open,
  onOpenChange,
  expanded,
  onExpandedChange,
  title,
  description,
  rightSummary,
  detailsLabel = 'Advanced details',
  hideDetailsLabel = 'Hide details',
  headerFooter,
  actions,
  detailsContent,
  maxWidthClass = 'max-w-[460px]',
  wrapInForm = false,
  onSubmit,
  mobileOnly = true,
}: SmoothDrawerProps) {
  const reduceMotion = useReducedMotion();
  const dragControls = useDragControls();
  const isMobile = useIsMobileViewport();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.y < -48 || info.velocity.y < -350) {
      if (!expanded && detailsContent) {
        onExpandedChange(true);
      }
      return;
    }

    if (info.offset.y > 70 || info.velocity.y > 400) {
      if (expanded && info.offset.y < 180 && info.velocity.y < 650) {
        onExpandedChange(false);
      } else {
        onOpenChange(false);
      }
    }
  };

  if (typeof document === 'undefined') return null;

  // Desktop mode: render standard centered Modal when mobileOnly is enabled
  if (mobileOnly && !isMobile) {
    const modalContent = (
      <div className="flex flex-col gap-4">
        {headerFooter}
        {detailsContent && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => onExpandedChange(!expanded)}
            className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-bg-secondary border border-border-default text-xs font-mono text-text-secondary hover:text-text-primary cursor-pointer"
          >
            <span>{expanded ? hideDetailsLabel : detailsLabel}</span>
            <ChevronUp
              aria-hidden="true"
              className={cn(
                'size-3.5 transition-transform duration-200',
                !expanded && 'rotate-180'
              )}
            />
          </button>
        )}
        {detailsContent && expanded && <div>{detailsContent}</div>}
        {actions}
      </div>
    );

    return (
      <Modal
        open={open}
        onClose={() => onOpenChange(false)}
        title={title}
        subtitle={description}
        maxWidthClass="max-w-md"
      >
        {wrapInForm ? (
          <form onSubmit={onSubmit}>{modalContent}</form>
        ) : (
          modalContent
        )}
      </Modal>
    );
  }

  const sheetBody = (
    <div className="flex min-h-0 flex-1 flex-col" data-drawer-mode="mobile">
      {/* Compact / First-Snap Primary Section */}
      <div className="shrink-0 px-5 pt-1">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-sans text-lg font-bold tracking-tight text-text-primary">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-xs font-sans text-text-secondary">
                {description}
              </p>
            )}
          </div>
          {rightSummary && (
            <div className="shrink-0 text-right">{rightSummary}</div>
          )}
        </div>

        {headerFooter && <div className="mt-4">{headerFooter}</div>}
        {actions && <div className="mt-3 pb-1">{actions}</div>}

        {detailsContent && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => onExpandedChange(!expanded)}
            className="mt-1.5 mb-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-xs font-mono text-text-secondary outline-none transition-colors duration-150 hover:text-text-primary focus-visible:ring-2 focus-visible:ring-[#16A34A] cursor-pointer"
          >
            {expanded ? hideDetailsLabel : detailsLabel}
            <ChevronUp
              aria-hidden="true"
              className={cn(
                'size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
                expanded && 'rotate-180'
              )}
            />
          </button>
        )}
      </div>

      {/* Expandable Details Snap Panel */}
      {detailsContent && (
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="drawer-details"
              initial={
                reduceMotion
                  ? { opacity: 1 }
                  : { height: 0, opacity: 0, y: 10 }
              }
              animate={{ height: 'auto', opacity: 1, y: 0 }}
              exit={
                reduceMotion
                  ? { opacity: 0 }
                  : { height: 0, opacity: 0, y: 8 }
              }
              transition={{ duration: 0.28, ease: DRAWER_EASE }}
              className="min-h-0 flex-1 overflow-y-auto px-5 pb-6"
            >
              <div className="border-t border-border-default pt-4">
                {detailsContent}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center px-2 sm:px-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          {/* Scrim */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => onOpenChange(false)}
            className="fixed inset-0 bg-[#0b0d10]/75 backdrop-blur-[4.8px]"
          />

          {/* Bottom Sheet */}
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            transition={
              reduceMotion
                ? { duration: 0.15 }
                : { duration: 0.34, ease: DRAWER_EASE }
            }
            drag={reduceMotion ? false : 'y'}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'relative z-10 flex w-full flex-col rounded-t-2xl border border-b-0 border-border-default bg-bg-secondary-surface shadow-[0_-16px_48px_-12px_rgba(17,19,21,0.18)] outline-none max-h-[calc(100vh-24px)] pb-safe',
              maxWidthClass
            )}
          >
            {/* Drag Handle */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
              aria-hidden="true"
            >
              <span className="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20" />
            </div>

            {wrapInForm ? (
              <form
                onSubmit={onSubmit}
                className="flex min-h-0 flex-1 flex-col"
              >
                {sheetBody}
              </form>
            ) : (
              sheetBody
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

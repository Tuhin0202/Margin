'use client';

/**
 * @author: @dorianbaffier
 * @description: Swipe Tabs (adapted for Margin SPA & light bento palette)
 * @version: 2.0.0
 * @date: 2026-10-14
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import type { LucideIcon } from 'lucide-react';
import {
  type AnimationPlaybackControls,
  animate,
  useMotionValue,
} from 'motion/react';
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { cn } from '../../lib/utils';
import { useHorizontalSwipe } from '../../hooks/useHorizontalSwipe';

export interface SwipeTabItem {
  id: string;
  title: string;
  /** Shown before the title in the tab. */
  icon?: LucideIcon;
  /** The panel shown for this tab. */
  content?: ReactNode;
}

export interface SmoothTabProps {
  items: SwipeTabItem[];
  defaultTabId?: string;
  /** The selected tab id, for a controlled tab. Pair it with `onChange`. */
  value?: string;
  onChange?: (tabId: string) => void;
  className?: string;
  panelClassName?: string;
  panelItemClassName?: string;
  /** Background classes for the sliding indicator. */
  activeColor?: string;
  /** Text color classes for the label sitting on the indicator. */
  activeTextColor?: string;
  /** Accessible name for the tab list. */
  label?: string;
}

const RUBBER_BAND = 0.35;
const NEIGHBOUR_OPACITY = 0.35;
const SPRING = { type: 'spring', stiffness: 420, damping: 38 } as const;
const EASE_OUT = [0.23, 1, 0.32, 1] as const;

interface TabRect {
  left: number;
  width: number;
  top: number;
  height: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);

function indicatorRect(rects: TabRect[], progress: number): TabRect | null {
  const last = rects.length - 1;
  if (last < 0) {
    return null;
  }
  const p = clamp(progress, 0, last);
  const i = Math.min(Math.floor(p), Math.max(last - 1, 0));
  const a = rects[i];
  const b = rects[Math.min(i + 1, last)];
  const t = p - i;
  let left = lerp(a.left, b.left, t);
  let width = lerp(a.width, b.width, t);
  const over = progress < 0 ? -progress : progress - last;
  if (over > 0) {
    const squash = width * Math.min(over, 0.5) * 0.4;
    width -= squash;
    if (progress > last) {
      left += squash;
    }
  }
  return { left, width, top: a.top, height: a.height };
}

function rubberBand(raw: number, last: number): number {
  if (raw < 0) {
    return raw * RUBBER_BAND;
  }
  if (raw > last) {
    return last + (raw - last) * RUBBER_BAND;
  }
  return raw;
}

export default function SmoothTab({
  items,
  defaultTabId,
  value,
  onChange,
  className,
  panelClassName,
  panelItemClassName,
  activeColor = 'bg-[#111315] dark:bg-[#F3F4F6]',
  activeTextColor = 'text-white dark:text-[#111315]',
  label = 'Sections',
}: SmoothTabProps) {
  const count = items.length;
  const indexOf = (id: string | undefined) =>
    Math.max(
      items.findIndex((item) => item.id === id),
      0
    );

  const [uncontrolled, setUncontrolled] = useState(() => indexOf(defaultTabId));
  const selected =
    value === undefined
      ? clamp(uncontrolled, 0, Math.max(count - 1, 0))
      : indexOf(value);

  const progress = useMotionValue(selected);

  const baseId = useId();
  const tablistRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const swipePanelRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rects = useRef<TabRect[]>([]);
  const size = useRef({ width: 0, height: 0 });
  const anim = useRef<AnimationPlaybackControls | null>(null);
  const target = useRef(selected);
  const reducedMotion = useRef(false);
  const latest = useRef({ count, items, selected, onChange });
  latest.current = { count, items, selected, onChange };

  const paint = useCallback(
    (p: number) => {
      const safeCount = Math.max(count, 1);
      const track = trackRef.current;
      if (track) {
        track.style.transform = `translate3d(${(-p * 100) / safeCount}%, 0, 0)`;
      }
      panelRefs.current.forEach((panel, i) => {
        if (panel) {
          const d = Math.min(Math.abs(p - i), 1);
          panel.style.opacity = String(1 - d * (1 - NEIGHBOUR_OPACITY));
        }
      });
      const overlay = overlayRef.current;
      const r = indicatorRect(rects.current, p);
      if (overlay && r) {
        const right = Math.max(0, size.current.width - r.left - r.width);
        const bottom = Math.max(0, size.current.height - r.top - r.height);
        overlay.style.clipPath = `inset(${r.top}px ${right}px ${bottom}px ${r.left}px round ${r.height / 2}px)`;
      }
    },
    [count]
  );

  const tabTitleSignature = items.map((item) => item.title).join('\0');

  useLayoutEffect(() => {
    const tablist = tablistRef.current;
    if (!tablist) {
      return;
    }
    let alive = true;
    const measure = () => {
      if (!alive) {
        return;
      }
      const refEl = overlayRef.current ?? tablist;
      const box = refEl.getBoundingClientRect();
      const ratio = box.width / (refEl.offsetWidth || 1);
      const scale = Math.abs(ratio - 1) < 0.01 ? 1 : ratio;
      size.current = { width: box.width / scale, height: box.height / scale };
      rects.current = tabRefs.current.slice(0, count).map((tab) => {
        const r = tab?.getBoundingClientRect();
        return r
          ? {
            left: (r.left - box.left) / scale,
            width: r.width / scale,
            top: (r.top - box.top) / scale,
            height: r.height / scale,
          }
          : { left: 0, width: 0, top: 0, height: 0 };
      });
      paint(progress.get());
    };
    measure();
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    observer?.observe(tablist);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(measure).catch(() => undefined);
    }
    return () => {
      alive = false;
      observer?.disconnect();
    };
  }, [count, tabTitleSignature, paint, progress]);

  useEffect(() => {
    const unsubscribe = progress.on('change', paint);
    const query =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const sync = () => {
      reducedMotion.current = Boolean(query?.matches);
    };
    sync();
    query?.addEventListener?.('change', sync);
    return () => {
      unsubscribe();
      query?.removeEventListener?.('change', sync);
      anim.current?.stop();
    };
  }, [paint, progress]);

  const settle = useCallback(
    (index: number, opts: { instant?: boolean; velocity?: number } = {}) => {
      target.current = index;
      anim.current?.stop();
      anim.current = null;
      if (opts.instant) {
        progress.jump(index);
        return;
      }
      anim.current = reducedMotion.current
        ? animate(progress, index, { duration: 0.15, ease: EASE_OUT })
        : animate(progress, index, { ...SPRING, velocity: opts.velocity ?? 0 });
    },
    [progress]
  );

  const select = useCallback(
    (index: number, opts?: { instant?: boolean; velocity?: number }) => {
      const { count: n, items: list, selected: current } = latest.current;
      const next = clamp(index, 0, n - 1);
      settle(next, opts);
      if (next !== current) {
        setUncontrolled(next);
        latest.current.onChange?.(list[next].id);
      }
    },
    [settle]
  );

  const { isDraggingRef, handlers: swipeHandlers } = useHorizontalSwipe({
    containerRef: swipePanelRef,
    enabled: count >= 2,
    getProgress: () => progress.get(),
    onDragStart: () => {
      anim.current?.stop();
    },
    onDragMove: (raw) => {
      progress.set(rubberBand(raw, count - 1));
    },
    onDragEnd: ({ isFlick, vx, velocity }) => {
      const p = progress.get();
      let next = Math.round(p);
      if (isFlick) {
        next = vx < 0 ? Math.floor(p) + 1 : Math.ceil(p) - 1;
      }
      select(next, { velocity });
    },
  });

  useEffect(() => {
      if (selected !== target.current && !isDraggingRef.current) {
        settle(selected);
      }
}, [selected, settle, isDraggingRef]);

const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
  const keys: Record<string, number> = {
    ArrowRight: (i + 1) % count,
    ArrowLeft: (i - 1 + count) % count,
    Home: 0,
    End: count - 1,
  };
  const next = keys[e.key];
  if (next === undefined) {
    return;
  }
  e.preventDefault();
  tabRefs.current[next]?.focus();
  select(next, { instant: e.repeat });
};

const tabId = (i: number) => `${baseId}-tab-${i}`;
const panelId = (i: number) => `${baseId}-panel-${i}`;

return (
  <div className={cn('flex w-full flex-col gap-3', className)}>
    <div className="flex justify-start overflow-x-auto pb-0.5">
      <div
        aria-label={label}
        className="relative inline-flex rounded-full border border-border-default bg-bg-secondary p-1 max-lg:w-full max-lg:p-0.5"
        ref={tablistRef}
        role="tablist"
      >
        {items.map((item, i) => {
          const Icon = item.icon;
          const isSelected = i === selected;
          return (
            <button
              aria-controls={panelId(i)}
              aria-selected={isSelected}
              data-smooth-tab="true"
              className={cn(
                'relative flex lg:shrink-0 max-lg:flex-1 max-lg:min-w-0 max-lg:justify-center items-center gap-1.5 max-lg:gap-0.5 rounded-full px-3.5 py-1.5 max-lg:px-0.5 max-lg:py-2 font-sans text-xs max-lg:text-[11px] font-semibold cursor-pointer',
                'text-text-secondary transition-colors duration-150 ease-out hover:text-text-primary',
                'outline-none focus-visible:outline-2 focus-visible:outline-[#16A34A] focus-visible:outline-offset-2'
              )}
              id={tabId(i)}
              key={item.id}
              onClick={() => select(i)}
              onKeyDown={(e) => handleKeyDown(e, i)}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              role="tab"
              tabIndex={isSelected ? 0 : -1}
              type="button"
            >
              {Icon && <Icon aria-hidden="true" className="size-3.5" />}
              <span className="whitespace-nowrap">{item.title}</span>
            </button>
          );
        })}
        <div
          aria-hidden="true"
          className={cn(
            'pointer-events-none absolute inset-0 flex p-1 max-lg:p-0.5',
            activeColor
          )}
          ref={overlayRef}
        >
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <span
                className={cn(
                  'flex lg:shrink-0 max-lg:flex-1 max-lg:min-w-0 max-lg:justify-center items-center gap-1.5 max-lg:gap-0.5 px-3.5 py-1.5 max-lg:px-0.5 max-lg:py-2 font-sans text-xs max-lg:text-[11px] font-semibold',
                  activeTextColor
                )}
                key={item.id}
              >
                {Icon && <Icon className="size-3.5" />}
                <span className="whitespace-nowrap">{item.title}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>

    <div
      ref={swipePanelRef}
      className={cn(
        'relative touch-pan-y overscroll-x-contain select-none overflow-hidden rounded-lg border border-border-default bg-bg-secondary data-dragging:cursor-grabbing',
        panelClassName
      )}
      {...swipeHandlers}
    >
      <div
        className="flex will-change-transform"
        ref={trackRef}
        style={{
          width: `${Math.max(count, 1) * 100}%`,
        }}
      >
        {items.map((item, i) => (
          <div
            aria-labelledby={tabId(i)}
            className={cn(
              'min-h-[180px] p-4 outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-inset',
              panelItemClassName
            )}
            id={panelId(i)}
            inert={i !== selected || undefined}
            key={item.id}
            ref={(el) => {
              panelRefs.current[i] = el;
            }}
            role="tabpanel"
            style={{
              width: `${100 / Math.max(count, 1)}%`,
            }}
            tabIndex={i === selected ? 0 : -1}
          >
            {item.content}
          </div>
        ))}
      </div>
    </div>
  </div>
);
}

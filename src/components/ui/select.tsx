'use client';

import { Check, ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Children,
  type ComponentPropsWithoutRef,
  createContext,
  isValidElement,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/utils';

export interface SelectOptionItem {
  label: string;
  value: string | null;
}

interface SelectContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  value: string | null;
  selectValue: (val: string | null) => void;
  disabled: boolean;
  listboxId: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  labelMap: Map<string | null, string>;
  highlightedValue: string | null;
  setHighlightedValue: (val: string | null) => void;
  orderedValues: (string | null)[];
  handleTriggerKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

const SelectContext = createContext<SelectContextValue | null>(null);

function useSelectContext(component: string): SelectContextValue {
  const ctx = useContext(SelectContext);
  if (!ctx) {
    throw new Error(`${component} must be used inside <Select>.`);
  }
  return ctx;
}

function getTextFromReactNode(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(getTextFromReactNode).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return getTextFromReactNode(node.props.children);
  }
  return '';
}

function collectOptionsFromChildren(
  children: ReactNode,
  map: Map<string | null, string>,
  order: (string | null)[]
): void {
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | null; disabled?: boolean; children?: ReactNode }>(child)) {
      return;
    }
    if (child.type === SelectItem && 'value' in child.props) {
      const val = child.props.value ?? null;
      const text = getTextFromReactNode(child.props.children).trim();
      if (!map.has(val) && text) {
        map.set(val, text);
      }
      if (!child.props.disabled && !order.includes(val)) {
        order.push(val);
      }
      return;
    }
    if (child.props.children) {
      collectOptionsFromChildren(child.props.children, map, order);
    }
  });
}

export interface SelectProps {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  items?: readonly SelectOptionItem[];
  disabled?: boolean;
  name?: string;
  required?: boolean;
  children: ReactNode;
}

export function Select({
  value: controlledValue,
  defaultValue = null,
  onValueChange,
  open: controlledOpen,
  onOpenChange,
  items,
  disabled = false,
  name,
  required,
  children,
}: SelectProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState<string | null>(
    defaultValue
  );
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpenControlled = controlledOpen !== undefined;
  const open = isOpenControlled ? controlledOpen : uncontrolledOpen;
  const [highlightedValue, setHighlightedValue] = useState<string | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const updateOpen = useCallback(
    (next: boolean) => {
      if (!isOpenControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChangeRef.current?.(next);
    },
    [isOpenControlled]
  );

  const isControlled = controlledValue !== undefined;
  const currentValue = isControlled ? controlledValue : uncontrolledValue;

  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const { labelMap, orderedValues } = useMemo(() => {
    const map = new Map<string | null, string>();
    const order: (string | null)[] = [];
    if (items) {
      for (const item of items) {
        map.set(item.value, item.label);
        if (item.value !== null) {
          order.push(item.value);
        }
      }
    }
    collectOptionsFromChildren(children, map, order);
    return { labelMap: map, orderedValues: order };
  }, [items, children]);

  const setOpen = useCallback(
    (next: boolean) => {
      if (disabled) return;
      updateOpen(next);
      if (next) {
        setHighlightedValue(
          currentValue !== null && orderedValues.includes(currentValue)
            ? currentValue
            : (orderedValues[0] ?? null)
        );
      }
    },
    [disabled, updateOpen, currentValue, orderedValues]
  );

  const selectValue = useCallback(
    (next: string | null) => {
      if (!isControlled) {
        setUncontrolledValue(next);
      }
      if (next !== null) {
        onValueChange?.(next);
      }
      updateOpen(false);
      triggerRef.current?.focus();
    },
    [isControlled, onValueChange, updateOpen]
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (contentRef.current?.contains(target)) return;
      updateOpen(false);
    };

    const handleEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        updateOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape, true);
    };
  }, [open, updateOpen]);

  const moveHighlight = useCallback(
    (delta: number) => {
      if (orderedValues.length === 0) return;
      const idx =
        highlightedValue !== null ? orderedValues.indexOf(highlightedValue) : -1;
      const nextIdx =
        idx === -1
          ? delta > 0
            ? 0
            : orderedValues.length - 1
          : (idx + delta + orderedValues.length) % orderedValues.length;
      setHighlightedValue(orderedValues[nextIdx]);
    },
    [orderedValues, highlightedValue]
  );

  const handleTriggerKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (!open) {
        if (
          e.key === 'ArrowDown' ||
          e.key === 'ArrowUp' ||
          e.key === 'Enter' ||
          e.key === ' '
        ) {
          e.preventDefault();
          setOpen(true);
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveHighlight(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveHighlight(-1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setHighlightedValue(orderedValues[0] ?? null);
      } else if (e.key === 'End') {
        e.preventDefault();
        setHighlightedValue(orderedValues[orderedValues.length - 1] ?? null);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (highlightedValue !== null) {
          selectValue(highlightedValue);
        } else {
          updateOpen(false);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        updateOpen(false);
      }
    },
    [disabled, open, setOpen, updateOpen, moveHighlight, orderedValues, highlightedValue, selectValue]
  );

  return (
    <SelectContext.Provider
      value={{
        open,
        setOpen,
        value: currentValue,
        selectValue,
        disabled,
        listboxId,
        triggerRef,
        contentRef,
        labelMap,
        highlightedValue,
        setHighlightedValue,
        orderedValues,
        handleTriggerKeyDown,
      }}
    >
      {name && (
        <input
          type="hidden"
          name={name}
          value={currentValue ?? ''}
          required={required}
        />
      )}
      {children}
    </SelectContext.Provider>
  );
}

export interface SelectTriggerProps
  extends Omit<ComponentPropsWithoutRef<'button'>, 'type'> {
  children?: ReactNode;
}

export function SelectTrigger({
  className,
  children,
  onClick,
  onKeyDown,
  ...rest
}: SelectTriggerProps) {
  const { open, setOpen, disabled, listboxId, triggerRef, handleTriggerKeyDown } =
    useSelectContext('SelectTrigger');

  return (
    <button
      ref={triggerRef}
      type="button"
      role="combobox"
      aria-expanded={open}
      aria-haspopup="listbox"
      aria-controls={open ? listboxId : undefined}
      disabled={disabled}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) {
          setOpen(!open);
        }
      }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!e.defaultPrevented) {
          handleTriggerKeyDown(e);
        }
      }}
      className={cn(
        'inline-flex w-full items-center justify-between gap-2 rounded-lg border border-border-default bg-bg-secondary px-3.5 py-2.5 text-left text-sm font-sans text-text-primary transition-colors',
        'hover:border-border-heavy focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:border-[#111315] dark:focus-visible:border-[#F3F4F6]',
        'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        open && 'border-[#111315] dark:border-[#F3F4F6]',
        className
      )}
      {...rest}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className={cn(
          'shrink-0 text-text-secondary transition-transform duration-150',
          open && 'rotate-180 text-text-primary'
        )}
      />
    </button>
  );
}

export interface SelectValueProps {
  placeholder?: string;
  className?: string;
}

export function SelectValue({
  placeholder = 'Select…',
  className,
}: SelectValueProps) {
  const { value, labelMap } = useSelectContext('SelectValue');
  const displayLabel = labelMap.get(value) ?? (value !== null ? value : undefined);
  const placeholderLabel = labelMap.get(null) ?? placeholder;

  if (!displayLabel) {
    return (
      <span className={cn('text-text-tertiary truncate', className)}>
        {placeholderLabel}
      </span>
    );
  }

  return <span className={cn('truncate', className)}>{displayLabel}</span>;
}

export interface SelectContentProps {
  className?: string;
  align?: 'start' | 'end';
  stickyHeader?: ReactNode;
  children: ReactNode;
}

export function SelectContent({
  className,
  align = 'start',
  stickyHeader,
  children,
}: SelectContentProps) {
  const { open, listboxId, triggerRef, contentRef } =
    useSelectContext('SelectContent');
  const prefersReducedMotion = useReducedMotion();
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
    openUpward: boolean;
  }>({
    top: 0,
    left: 0,
    minWidth: 160,
    maxWidth: 344,
    maxHeight: 256,
    openUpward: false,
  });

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const viewportH = window.innerHeight || 768;
      const viewportW = window.innerWidth || 1024;
      const isMobile = viewportW < 1024;
      const topInset = isMobile ? 64 : 8;
      const bottomInset = isMobile ? 78 : 8;
      const spaceBelow = viewportH - bottomInset - rect.bottom;
      const spaceAbove = rect.top - topInset;
      const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
      const maxWidth = Math.max(160, viewportW - 16);
      const minWidth = Math.min(Math.max(rect.width, 140), maxWidth);
      const contentWidth = Math.min(
        Math.max(contentRef.current?.offsetWidth ?? 0, minWidth),
        maxWidth
      );
      const rawLeft =
        align === 'end' ? rect.right - contentWidth : rect.left;
      const left = Math.min(
        Math.max(8, rawLeft),
        Math.max(8, viewportW - contentWidth - 8)
      );
      const maxHeight = Math.max(
        80,
        Math.min(256, (openUpward ? spaceAbove : spaceBelow) - 10)
      );

      setCoords({
        top: openUpward ? undefined : Math.max(topInset, rect.bottom + 6),
        bottom: openUpward
          ? Math.max(bottomInset, viewportH - rect.top + 6)
          : undefined,
        left,
        minWidth,
        maxWidth,
        maxHeight,
        openUpward,
      });
    };

    const handleScroll = (e: Event) => {
      if (e.target instanceof Node && contentRef.current?.contains(e.target)) {
        return;
      }
      updatePosition();
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, align, triggerRef, contentRef]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={contentRef}
          id={listboxId}
          role="listbox"
          onClick={(e) => e.stopPropagation()}
          initial={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.98 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.98 }
          }
          transition={{ duration: 0.14, ease: [0.23, 1, 0.32, 1] }}
          style={{
            position: 'fixed',
            top: coords.top,
            bottom: coords.bottom,
            left: coords.left,
            minWidth: coords.minWidth,
            maxWidth: coords.maxWidth,
            maxHeight: coords.maxHeight,
          }}
          className={cn(
            'z-[120] overflow-y-auto rounded-xl border border-border-default bg-bg-secondary-surface p-1.5',
            'shadow-[0_12px_32px_-8px_rgba(17,19,21,0.16),0_2px_6px_rgba(17,19,21,0.06)]',
            className
          )}
        >
          {stickyHeader && (
            <div className="sticky top-0 z-10 -mx-1.5 -mt-1.5 mb-1 border-b border-border-default bg-bg-secondary-surface p-1.5">
              {stickyHeader}
            </div>
          )}
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function SelectGroup({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="group" className={cn('flex flex-col gap-0.5', className)}>
      {children}
    </div>
  );
}

export function SelectLabel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-widest text-text-tertiary',
        className
      )}
    >
      {children}
    </div>
  );
}

export interface SelectItemProps {
  value: string | null;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function SelectItem({
  value,
  disabled = false,
  className,
  children,
}: SelectItemProps) {
  const {
    value: selectedValue,
    selectValue,
    highlightedValue,
    setHighlightedValue,
  } = useSelectContext('SelectItem');

  const isSelected = value !== null && selectedValue === value;
  const isHighlighted = value !== null && highlightedValue === value;

  return (
    <button
      type="button"
      role="option"
      data-select-option="true"
      aria-selected={isSelected}
      disabled={disabled}
      onMouseEnter={() => {
        if (!disabled && value !== null) setHighlightedValue(value);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) selectValue(value);
      }}
      className={cn(
        'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 max-lg:py-2.5 text-left text-xs max-lg:text-[13.5px] font-sans transition-colors cursor-pointer',
        isSelected
          ? 'bg-bg-secondary font-semibold text-text-primary'
          : isHighlighted
            ? 'bg-bg-secondary/80 text-text-primary'
            : 'text-text-secondary hover:bg-bg-secondary hover:text-text-primary',
        disabled && 'opacity-40 cursor-not-allowed pointer-events-none',
        className
      )}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {isSelected && (
        <Check size={13} aria-hidden="true" className="shrink-0 text-[#16A34A]" />
      )}
    </button>
  );
}

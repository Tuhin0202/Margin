import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Search, X } from 'lucide-react';
import { detectDeviceTimezone } from '../../domain/semester/lifecycle';
import {
  formatTimezoneLocalPreview,
  getTimezoneOptions,
  getUtcOffsetInfo,
  type TimezoneOption,
} from '../../domain/semester/timezones';
import { cn } from '../../lib/utils';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from './select';

export interface TimezoneSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onValueChange: (timezone: string) => void;
  disabled?: boolean;
  showPreview?: boolean;
  className?: string;
}

export function TimezoneSelect({
  id,
  ariaLabel,
  value,
  onValueChange,
  disabled = false,
  showPreview = true,
  className,
}: TimezoneSelectProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const deviceTimezone = useMemo(() => detectDeviceTimezone(), []);
  const allOptions = useMemo(
    () => getTimezoneOptions([value]),
    [value]
  );

  const selectItems = useMemo(
    () => allOptions.map((opt) => ({ label: opt.id, value: opt.id })),
    [allOptions]
  );

  const currentOffset = useMemo(
    () => getUtcOffsetInfo(value).offsetLabel,
    [value]
  );
  const localPreview = useMemo(
    () => (showPreview ? formatTimezoneLocalPreview(value) : ''),
    [value, showPreview]
  );

  const quickPicks = useMemo(() => {
    const ids = new Set<string>();
    if (value) ids.add(value);
    if (deviceTimezone) ids.add(deviceTimezone);
    ids.add('UTC');
    const byId = new Map(allOptions.map((opt) => [opt.id, opt]));
    return [...ids]
      .map((tzId) => byId.get(tzId))
      .filter((opt): opt is TimezoneOption => opt !== undefined);
  }, [allOptions, deviceTimezone, value]);

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const normalizedSpaceQuery = trimmedQuery.replace(/\s+/g, '_');

  const filteredOptions = useMemo(() => {
    if (!trimmedQuery) return allOptions;
    return allOptions.filter(
      (opt) =>
        opt.searchText.includes(trimmedQuery) ||
        opt.id.toLowerCase().includes(normalizedSpaceQuery)
    );
  }, [allOptions, trimmedQuery, normalizedSpaceQuery]);

  useEffect(() => {
    if (!open) {
      setSearchQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  const renderRow = (opt: TimezoneOption, prefix?: string) => (
    <SelectItem
      key={`${prefix ?? 'all'}-${opt.id}`}
      value={opt.id}
      className="font-mono text-xs"
    >
      <span className="flex items-center justify-between gap-2 w-full">
        <span className="truncate">
          {opt.id}
          {opt.id === deviceTimezone && prefix === 'quick' ? ' (Device)' : ''}
        </span>
        <span className="text-[10px] text-text-tertiary shrink-0 tabular-nums">
          {opt.offsetLabel}
        </span>
      </span>
    </SelectItem>
  );

  return (
    <div ref={wrapperRef} className={cn('flex flex-col gap-1', className)}>
      <Select
        value={value}
        onValueChange={onValueChange}
        open={open}
        onOpenChange={setOpen}
        items={selectItems}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          className="font-mono text-sm"
        >
          <span className="flex items-center justify-between gap-2 min-w-0 w-full">
            <span className="flex items-center gap-2 min-w-0 truncate">
              <Globe size={14} className="text-text-tertiary shrink-0" />
              <SelectValue placeholder="Select timezone" />
            </span>
            <span className="text-[11px] text-text-tertiary shrink-0 tabular-nums">
              {currentOffset}
            </span>
          </span>
        </SelectTrigger>

        <SelectContent
          className="min-w-[290px] sm:min-w-[330px]"
          stickyHeader={
            <div className="flex items-center gap-1.5 rounded-lg border border-border-default bg-bg-secondary px-2.5 py-1.5 focus-within:border-border-heavy">
              <Search size={13} className="text-text-tertiary shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredOptions.length > 0) {
                    e.preventDefault();
                    onValueChange(filteredOptions[0].id);
                    setOpen(false);
                    wrapperRef.current
                      ?.querySelector<HTMLButtonElement>('[role="combobox"]')
                      ?.focus();
                  }
                }}
                placeholder="Search city, region, or UTC+05:30…"
                aria-label="Filter timezones"
                className="w-full min-w-0 bg-transparent text-xs font-sans text-text-primary placeholder:text-text-tertiary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear timezone search"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  className="text-text-tertiary hover:text-text-primary cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          }
        >
          {trimmedQuery ? (
            <SelectGroup>
              <SelectLabel>Matching Timezones ({filteredOptions.length})</SelectLabel>
              {filteredOptions.length === 0 ? (
                <div className="px-2.5 py-3 text-center text-xs text-text-tertiary">
                  No timezones match &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
              ) : (
                filteredOptions.map((opt) => renderRow(opt, 'match'))
              )}
            </SelectGroup>
          ) : (
            <>
              <SelectGroup>
                <SelectLabel>Quick Picks</SelectLabel>
                {quickPicks.map((opt) => renderRow(opt, 'quick'))}
              </SelectGroup>
              <SelectGroup className="mt-1 pt-1 border-t border-border-default">
                <SelectLabel>All Timezones ({allOptions.length})</SelectLabel>
                {allOptions.map((opt) => renderRow(opt, 'all'))}
              </SelectGroup>
            </>
          )}
        </SelectContent>
      </Select>

      {showPreview && localPreview && (
        <span className="text-[11px] font-mono text-text-tertiary px-0.5">
          Local time: {localPreview} ({currentOffset})
        </span>
      )}
    </div>
  );
}

export default TimezoneSelect;

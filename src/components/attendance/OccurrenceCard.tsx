import React, { useState } from 'react';
import { Check, History, MinusCircle, Trash2, X } from 'lucide-react';
import {
  AttendanceStatus,
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalSubject,
} from '../../domain/types';
import { ProvenanceBadge, StatusBadge } from '../ui/Badge';

interface OccurrenceCardProps {
  occurrence: LocalOccurrence;
  subject?: LocalSubject;
  orderNumber: number;
  history?: LocalAttendanceHistory[];
  onToggleStatus: (occurrenceId: string, status: AttendanceStatus) => void;
  onDeleteExtra?: (occurrenceId: string) => void;
  showHistoryToggle?: boolean;
  showBadges?: boolean;
}

export function OccurrenceCard({
  occurrence,
  subject,
  orderNumber,
  history = [],
  onToggleStatus,
  onDeleteExtra,
  showHistoryToggle = false,
  showBadges = true,
}: OccurrenceCardProps) {
  const [historyOpen, setHistoryOpen] = useState(false);

  const buttons: {
    status: 'Attended' | 'Missed' | 'Off';
    label: string;
    icon: React.ComponentType<{ size?: number }>;
    activeClass: string;
  }[] = [
      {
        status: 'Attended',
        label: 'Attended',
        icon: Check,
        activeClass:
          'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6]',
      },
      {
        status: 'Missed',
        label: 'Missed',
        icon: X,
        activeClass:
          'bg-red-50 text-red-700 border-red-300 dark:bg-red-950/50 dark:text-red-300 dark:border-red-500/40',
      },
      {
        status: 'Off',
        label: 'Off',
        icon: MinusCircle,
        activeClass: 'bg-bg-tertiary text-text-primary border-border-heavy',
      },
    ];

  return (
    <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-3.5 md:p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-1">
        <div className="flex items-start gap-2 min-w-0">
          <span className="w-7 h-7 rounded-md bg-bg-secondary border border-border-default flex items-center justify-center font-mono text-[11px] font-bold text-text-secondary shrink-0 mt-0.5">
            #{orderNumber}
          </span>
          <div className="min-w-0">
            <h3 className="font-sans font-bold text-base text-text-primary truncate">
              {subject?.name ?? 'Deleted Subject'}
            </h3>
            {(subject?.code || subject?.room || subject?.teacher) && (
              <div className="text-xs font-mono text-text-secondary mt-0.5 truncate">
                {[subject.code, subject.room, subject.teacher]
                  .filter(Boolean)
                  .join(' • ')}
              </div>
            )}
          </div>
        </div>

        {(showBadges ||
          (showHistoryToggle && history.length > 0) ||
          (onDeleteExtra && occurrence.origin === 'extra')) && (
            <div className="flex items-center gap-2 shrink-0">
              {showBadges && (
                <>
                  <ProvenanceBadge tag={occurrence.provenanceTag} />
                  <StatusBadge status={occurrence.status} />
                </>
              )}
              {showHistoryToggle && history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistoryOpen(!historyOpen)}
                  aria-expanded={historyOpen}
                  aria-label="Toggle edit history"
                  className="p-1.5 rounded-full text-text-secondary hover:text-text-primary hover:bg-bg-secondary transition-colors cursor-pointer"
                >
                  <History size={14} />
                </button>
              )}
              {onDeleteExtra && occurrence.origin === 'extra' && (
                <button
                  type="button"
                  onClick={() => onDeleteExtra(occurrence.id)}
                  aria-label={`Delete extra ${subject?.name ?? 'class'}`}
                  title="Delete extra class"
                  className="p-1.5 rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50 dark:hover:text-red-300 transition-colors cursor-pointer"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
      </div>

      <div className="grid grid-cols-3 gap-1">
        {buttons.map((btn) => {
          const Icon = btn.icon;
          const isActive = occurrence.status === btn.status;
          return (
            <button
              key={btn.status}
              type="button"
              aria-pressed={isActive}
              title={
                isActive
                  ? `Click again to reset ${btn.label} to Pending`
                  : `Mark as ${btn.label}`
              }
              onClick={() => onToggleStatus(occurrence.id, btn.status)}
              className={`py-2 px-2 max-lg:px-1 rounded-full border text-[11px] font-mono font-semibold uppercase tracking-wider max-lg:tracking-[0.02em] flex items-center justify-center gap-1.5 max-lg:gap-1 transition-colors duration-150 cursor-pointer ${isActive
                ? btn.activeClass
                : 'bg-bg-secondary text-text-secondary border-border-default hover:text-text-primary hover:border-border-heavy'
                }`}
            >
              <Icon size={13} />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      {historyOpen && history.length > 0 && (
        <div className="border-t border-border-default pt-2.5 flex flex-col gap-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary">
            Edit History
          </div>
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between text-[11px] font-mono text-text-secondary"
            >
              <span>
                {h.oldStatus} → {h.newStatus}
              </span>
              <span>{new Date(h.changedAt).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

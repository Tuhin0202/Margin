import React, { useState } from 'react';
import { Check, History, MinusCircle, X } from 'lucide-react';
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
  showHistoryToggle?: boolean;
}

export function OccurrenceCard({
  occurrence,
  subject,
  orderNumber,
  history = [],
  onToggleStatus,
  showHistoryToggle = false,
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
      activeClass: 'bg-white text-black border-white',
    },
    {
      status: 'Missed',
      label: 'Missed',
      icon: X,
      activeClass: 'bg-red-950/60 text-red-300 border-red-500/40',
    },
    {
      status: 'Off',
      label: 'Off',
      icon: MinusCircle,
      activeClass: 'bg-zinc-800 text-zinc-200 border-zinc-500/50',
    },
  ];

  return (
    <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-bg-primary border border-border-default flex items-center justify-center font-mono text-[11px] font-bold text-zinc-400 shrink-0 mt-0.5">
            #{orderNumber}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-sans font-bold text-base text-white truncate">
                {subject?.name ?? 'Deleted Subject'}
              </h3>
              <ProvenanceBadge tag={occurrence.provenanceTag} />
            </div>
            {(subject?.code || subject?.room || subject?.teacher) && (
              <div className="text-xs font-mono text-zinc-400 mt-0.5 truncate">
                {[subject.code, subject.room, subject.teacher]
                  .filter(Boolean)
                  .join(' • ')}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge status={occurrence.status} />
          {showHistoryToggle && history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistoryOpen(!historyOpen)}
              aria-expanded={historyOpen}
              aria-label="Toggle edit history"
              className="p-1.5 rounded-lg bg-bg-primary border border-border-default text-zinc-400 hover:text-white cursor-pointer"
            >
              <History size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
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
              className={`py-2 px-2 rounded-xl border text-[11px] font-mono font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                isActive
                  ? btn.activeClass
                  : 'bg-bg-primary text-zinc-400 border-border-default hover:text-white hover:border-border-heavy'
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
          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            Edit History
          </div>
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between text-[11px] font-mono text-zinc-400"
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

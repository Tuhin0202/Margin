import React from 'react';
import { ProvenanceTag, AttendanceStatus } from '../../domain/types';

export function ProvenanceBadge({ tag }: { tag: ProvenanceTag }) {
  if (!tag) return null;
  const styles: Record<Exclude<ProvenanceTag, null>, string> = {
    Added: 'bg-sky-950/50 text-sky-300 border-sky-500/30',
    Deleted: 'bg-zinc-900 text-zinc-400 border-zinc-600/40',
    Extra: 'bg-violet-950/50 text-violet-300 border-violet-500/30',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${styles[tag]}`}
    >
      {tag}
    </span>
  );
}

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const styles: Record<AttendanceStatus, string> = {
    Attended: 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30',
    Missed: 'bg-red-950/40 text-red-300 border-red-500/30',
    Off: 'bg-zinc-900 text-zinc-400 border-zinc-600/40',
    Pending: 'bg-amber-950/30 text-amber-300 border-amber-500/30',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

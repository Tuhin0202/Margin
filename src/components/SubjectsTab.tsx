/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  Plus, 
  Trash2, 
  Check, 
  AlertCircle, 
  Award, 
  ChevronRight, 
  X,
  PlusCircle,
  MinusCircle
} from 'lucide-react';
import { Subject } from '../types';

export const TYPE_COLORS: Record<string, { bg: string, text: string, border: string }> = {
  LEC: { bg: 'bg-violet-950/35 text-violet-400 border-violet-500/25', text: 'text-violet-400', border: 'border-violet-500/25' },
  LAB: { bg: 'bg-emerald-950/35 text-emerald-400 border-emerald-500/25', text: 'text-emerald-400', border: 'border-emerald-500/25' },
  SEM: { bg: 'bg-amber-950/35 text-amber-400 border-amber-500/25', text: 'text-amber-400', border: 'border-amber-500/25' },
  EXTRA: { bg: 'bg-blue-950/35 text-blue-400 border-blue-500/25', text: 'text-blue-400', border: 'border-blue-500/25' }
};

interface SubjectsTabProps {
  subjects: Subject[];
  onAddSubject: (subject: Omit<Subject, 'id'>) => void;
  onUpdateSubjectHours: (subjectId: string, held: number, attended: number) => void;
  onDeleteSubject: (subjectId: string) => void;
  onUpdateSubject?: (subject: Subject) => void;
}

export default function SubjectsTab({
  subjects,
  onAddSubject,
  onUpdateSubjectHours,
  onDeleteSubject,
  onUpdateSubject,
}: SubjectsTabProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDetailsId, setSelectedDetailsId] = useState<string | null>(null);

  const handleUpdateField = (subId: string, field: keyof Subject, value: any) => {
    const sub = subjects.find(s => s.id === subId);
    if (!sub) return;
    const updated = { ...sub, [field]: value };
    if (onUpdateSubject) {
      onUpdateSubject(updated);
    }
  };

  // Form states for new subject
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [prof, setProf] = useState('');
  const [room, setRoom] = useState('');
  const [target, setTarget] = useState(75);
  const [held, setHeld] = useState(0);
  const [attended, setAttended] = useState(0);
  const [type, setType] = useState<'LEC' | 'LAB' | 'SEM' | 'EXTRA'>('LEC');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !code) return;
    onAddSubject({
      name,
      code,
      prof: prof || 'TBD',
      room: room || 'TBD',
      target: Number(target) || 75,
      held: Math.max(0, Number(held)),
      attended: Math.min(Math.max(0, Number(held)), Math.max(0, Number(attended))),
      description: 'Custom added academic module.',
      type,
    });
    // Reset form
    setName('');
    setCode('');
    setProf('');
    setRoom('');
    setTarget(75);
    setHeld(0);
    setAttended(0);
    setType('LEC');
    setIsModalOpen(false);
  };

  const getPercentage = (sub: Subject) => {
    if (sub.held === 0) return 0;
    return (sub.attended / sub.held) * 100;
  };

  const getSubjectStatus = (sub: Subject) => {
    const pct = getPercentage(sub);
    const T = sub.target / 100;
    const A = sub.attended;
    const H = sub.held;

    if (H === 0) {
      return {
        text: 'No attendance history recorded yet.',
        icon: Check,
        bgClass: 'bg-bg-primary text-zinc-500 border border-border-default',
        colorClass: 'text-zinc-500'
      };
    }

    if (pct < sub.target) {
      const needed = Math.ceil((T * H - A) / (1 - T));
      return {
        text: `Attend ${needed} more class${needed > 1 ? 'es' : ''} consecutively to reach ${sub.target}% target`,
        icon: AlertCircle,
        bgClass: 'bg-red-950/20 text-red-400 border border-red-500/20',
        colorClass: 'text-red-400'
      };
    } else {
      const maxMissable = Math.floor(A / T - H);
      if (maxMissable <= 0) {
        return {
          text: `Boundary state: Miss next class and you drop below ${sub.target}%`,
          icon: AlertCircle,
          bgClass: 'bg-amber-950/20 text-amber-400 border border-amber-500/20',
          colorClass: 'text-amber-400'
        };
      } else if (pct >= 90) {
        return {
          text: `High standing: ${maxMissable} classes safe for skip`,
          icon: Award,
          bgClass: 'bg-emerald-950/20 text-emerald-400 border border-emerald-500/20',
          colorClass: 'text-emerald-400'
        };
      } else {
        return {
          text: `You can miss ${maxMissable} more classes to stay above ${sub.target}%`,
          icon: Check,
          bgClass: 'bg-bg-primary text-zinc-300 border border-border-default',
          colorClass: 'text-zinc-300'
        };
      }
    }
  };

  const adjustHours = (subId: string, type: 'held' | 'attended', amount: number) => {
    const sub = subjects.find(s => s.id === subId);
    if (!sub) return;

    let newHeld = sub.held;
    let newAttended = sub.attended;

    if (type === 'held') {
      newHeld = Math.max(0, sub.held + amount);
      // Make sure attended doesn't exceed held
      if (newAttended > newHeld) {
        newAttended = newHeld;
      }
    } else {
      newAttended = Math.max(0, sub.attended + amount);
      // Make sure held is at least equal to attended
      if (newHeld < newAttended) {
        newHeld = newAttended;
      }
    }

    onUpdateSubjectHours(subId, newHeld, newAttended);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Banner and Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-[#E4E4E7] hidden lg:block">
            Subjects
          </h1>
          <p className="text-sm md:text-base text-zinc-400 font-sans mt-1">
            Monitor individual subject health and maintain your academic standing.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center justify-center gap-2 px-5 py-3 bg-white text-black rounded-full font-bold text-xs font-sans hover:bg-zinc-200 hover:scale-[1.03] transition-all cursor-pointer shadow-lg shadow-zinc-950/20 uppercase tracking-wider"
        >
          <Plus size={16} />
          Add New Subject
        </button>
      </div>

      {/* Grid of Subjects */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-2 items-start">
        {subjects.map((sub) => {
          const pct = getPercentage(sub);

          return (
            <div
              key={sub.id}
              id={`subject-card-${sub.id}`}
              onClick={() => setSelectedDetailsId(sub.id)}
              className="bg-bg-secondary-surface p-5 rounded-2xl border transition-all flex flex-col justify-between relative overflow-hidden select-none cursor-pointer border-border-default hover:border-border-heavy hover:bg-bg-secondary"
            >
              {/* Card Contents */}
              <div className="flex justify-between items-start w-full gap-4">
                <div className="flex flex-col min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-semibold text-zinc-500 uppercase tracking-wider">
                      {sub.code}
                    </span>
                    {sub.type && (
                      <span className={`text-[8px] font-mono font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                        TYPE_COLORS[sub.type]?.bg || 'bg-bg-secondary text-zinc-400 border-border-default'
                      }`}>
                        {sub.type}
                      </span>
                    )}
                  </div>
                  <h3 className="font-sans text-lg font-bold text-[#E4E4E7] tracking-tight mt-1 truncate">
                    {sub.name}
                  </h3>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className={`text-xs font-mono font-bold px-3 py-1 rounded-full ${
                    pct >= sub.target 
                      ? 'bg-bg-secondary text-zinc-300 border border-border-default' 
                      : 'bg-red-500/10 text-red-400 border border-red-500/20'
                  }`}>
                    {pct.toFixed(0)}%
                  </span>
                  <ChevronRight size={16} className="text-zinc-500" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subject Details & Options Modal Overlay */}
      {selectedDetailsId && (() => {
        const selectedSub = subjects.find(s => s.id === selectedDetailsId);
        if (!selectedSub) return null;

        const pct = getPercentage(selectedSub);
        const status = getSubjectStatus(selectedSub);
        const StatusIcon = status.icon;

        return (
          <div 
            className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in"
            onClick={() => setSelectedDetailsId(null)}
          >
            <div 
              className="bg-bg-elevated-primary w-full max-w-lg rounded-2xl border border-border-default overflow-hidden shadow-2xl relative animate-scale-in flex flex-col max-h-[90vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Close Button */}
              <button
                onClick={() => setSelectedDetailsId(null)}
                className="absolute top-4 right-4 text-zinc-500 hover:text-white transition-colors cursor-pointer z-10"
              >
                <X size={18} />
              </button>

              {/* Header (Non-scrollable) */}
              <div className="p-6 pb-4 border-b border-border-default/50 shrink-0">
                <div className="flex justify-between items-start pr-8">
                  <div className="flex flex-col min-w-0 text-left">
                    <span className="text-xs font-mono font-bold text-zinc-500 uppercase tracking-wider">
                      {selectedSub.code}
                    </span>
                    <h3 className="font-sans text-xl md:text-2xl font-black text-[#E4E4E7] tracking-tight mt-1 break-words">
                      {selectedSub.name}
                    </h3>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className={`text-sm font-mono font-bold px-3 py-1 rounded-full ${
                      pct >= selectedSub.target 
                        ? 'bg-bg-secondary text-zinc-300 border border-border-default' 
                        : 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }`}>
                      {pct.toFixed(0)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Scrollable Container */}
              <div className="p-6 py-4 overflow-y-auto flex-1 flex flex-col gap-5 text-left">

                {/* Interactive Hours Modifier Block */}
                <div className="grid grid-cols-2 gap-4 py-4 px-5 bg-bg-primary rounded-xl border border-border-default">
                  <div className="flex flex-col items-center border-r border-border-default pr-2">
                    <span className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider mb-2">
                      Classes Held
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => adjustHours(selectedSub.id, 'held', -1)}
                        className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                        title="Decrease Held"
                      >
                        <MinusCircle size={18} />
                      </button>
                      <span className="font-mono text-xl font-bold text-[#E4E4E7]">
                        {selectedSub.held}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustHours(selectedSub.id, 'held', 1)}
                        className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                        title="Increase Held"
                      >
                        <PlusCircle size={18} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-center pl-2">
                    <span className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider mb-2">
                      Classes Attended
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => adjustHours(selectedSub.id, 'attended', -1)}
                        className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                        title="Decrease Attended"
                      >
                        <MinusCircle size={18} />
                      </button>
                      <span className="font-mono text-xl font-bold text-[#E4E4E7]">
                        {selectedSub.attended}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustHours(selectedSub.id, 'attended', 1)}
                        className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                        title="Increase Attended"
                      >
                        <PlusCircle size={18} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Status Message */}
                <div className={`p-4 rounded-xl flex items-start gap-2.5 text-sm leading-normal ${status.bgClass}`}>
                  <StatusIcon size={16} className="mt-0.5 shrink-0" />
                  <span>{status.text}</span>
                </div>

                {/* Syllabus / Meta Information / Editor */}
                <div className="flex flex-col gap-4 text-xs font-mono">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default">
                      <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Subject Name</span>
                      <input
                        type="text"
                        value={selectedSub.name}
                        onChange={(e) => handleUpdateField(selectedSub.id, 'name', e.target.value)}
                        className="bg-transparent text-[#E4E4E7] font-sans font-bold text-sm focus:outline-none w-full mt-0.5"
                        placeholder="Subject Name"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default">
                      <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Subject Code</span>
                      <input
                        type="text"
                        value={selectedSub.code}
                        onChange={(e) => handleUpdateField(selectedSub.id, 'code', e.target.value)}
                        className="bg-transparent text-[#E4E4E7] font-mono font-bold focus:outline-none w-full mt-0.5"
                        placeholder="Subject Code"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default">
                      <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Professor</span>
                      <input
                        type="text"
                        value={selectedSub.prof || ''}
                        onChange={(e) => handleUpdateField(selectedSub.id, 'prof', e.target.value)}
                        className="bg-transparent text-[#E4E4E7] font-sans focus:outline-none w-full mt-0.5"
                        placeholder="Professor"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default">
                      <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Location / Room</span>
                      <input
                        type="text"
                        value={selectedSub.room || ''}
                        onChange={(e) => handleUpdateField(selectedSub.id, 'room', e.target.value)}
                        className="bg-transparent text-[#E4E4E7] font-sans focus:outline-none w-full mt-0.5"
                        placeholder="Location"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default justify-between">
                      <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Target Attendance</span>
                      <div className="flex items-center justify-between w-full mt-1 px-1">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = selectedSub.target || 75;
                            const next = Math.max(50, cur - 1);
                            handleUpdateField(selectedSub.id, 'target', next);
                          }}
                          className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                          title="Decrease Target by 1%"
                        >
                          <MinusCircle size={16} />
                        </button>
                        <div className="flex items-center gap-0.5 justify-center">
                          <input
                            type="number"
                            min="50"
                            max="100"
                            value={selectedSub.target}
                            onChange={(e) => {
                              const val = Math.min(100, Math.max(0, Number(e.target.value)));
                              handleUpdateField(selectedSub.id, 'target', val || 0);
                            }}
                            onBlur={(e) => {
                              const val = Math.min(100, Math.max(50, Number(e.target.value)));
                              handleUpdateField(selectedSub.id, 'target', val || 75);
                            }}
                            className="w-10 bg-transparent border-b border-dashed border-zinc-600 text-[#E4E4E7] font-mono text-sm font-bold text-center focus:outline-none focus:border-zinc-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <span className="font-mono text-sm font-bold text-zinc-500">%</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const cur = selectedSub.target || 75;
                            const next = Math.min(100, cur + 1);
                            handleUpdateField(selectedSub.id, 'target', next);
                          }}
                          className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                          title="Increase Target by 1%"
                        >
                          <PlusCircle size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default">
                      <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Lecture / Class Type</span>
                      <div className="flex gap-1.5 mt-1">
                        {(['LEC', 'LAB', 'SEM', 'EXTRA'] as const).map((t) => {
                          const isSel = (selectedSub.type || 'LEC') === t;
                          const tc = TYPE_COLORS[t];
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => handleUpdateField(selectedSub.id, 'type', t)}
                              className={`flex-1 py-1.5 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border transition-all cursor-pointer text-center ${
                                isSel
                                  ? `${tc.bg} ${tc.border} ${tc.text} ring-1 ring-zinc-500/20 shadow-sm`
                                  : 'bg-transparent text-zinc-500 border-border-default hover:text-zinc-300 hover:border-zinc-700'
                              }`}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-bg-primary p-3 rounded-xl border border-border-default flex items-center justify-between col-span-1 md:col-span-2">
                      <div>
                        <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Actions</span>
                        <div className="text-zinc-400 font-semibold mt-0.5 font-sans text-[11px]">Delete Subject</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Remove ${selectedSub.name} completely from tracker?`)) {
                            onDeleteSubject(selectedSub.id);
                            setSelectedDetailsId(null);
                          }
                        }}
                        className="text-red-500 hover:text-red-400 hover:bg-red-500/10 transition-colors px-3 py-1.5 rounded-lg border border-red-500/20 cursor-pointer flex items-center gap-1.5 font-sans font-bold text-xs"
                        title="Delete Subject"
                      >
                        <Trash2 size={14} /> Remove Subject
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 bg-bg-primary p-3 rounded-xl border border-border-default">
                    <span className="text-zinc-500 uppercase text-[9px] tracking-wider font-mono">Description / Syllabus</span>
                    <textarea
                      value={selectedSub.description || ''}
                      onChange={(e) => handleUpdateField(selectedSub.id, 'description', e.target.value)}
                      className="bg-transparent text-zinc-400 font-sans text-[11px] leading-relaxed focus:outline-none w-full mt-1 h-20 resize-none"
                      placeholder="Insert course description, syllabus, or lecture times..."
                    />
                  </div>
                </div>

              </div>

              {/* Sticky/Fixed Footer */}
              <div className="p-6 pt-4 border-t border-border-default/50 bg-bg-elevated-primary shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedDetailsId(null)}
                  className="w-full py-3 bg-white hover:bg-zinc-200 text-black rounded-full text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer font-sans"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Subject Modal Overlay */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-bg-elevated-primary w-full max-w-md rounded-2xl border border-border-default overflow-hidden shadow-2xl relative animate-scale-in flex flex-col max-h-[90vh]">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-zinc-500 hover:text-white transition-colors z-10"
            >
              <X size={18} />
            </button>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 pb-4 border-b border-border-default/50 shrink-0 text-left">
                <h3 className="text-lg font-bold text-white font-sans">Add Academic Subject</h3>
                <p className="text-xs text-zinc-500 font-sans mt-0.5">Insert course meta variables below.</p>
              </div>

              <div className="p-6 py-4 overflow-y-auto flex-1 flex flex-col gap-4 text-left">

              <div className="flex flex-col gap-1.5 mt-2">
                <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Subject Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Advanced Algorithms"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-white placeholder-zinc-700 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 font-sans text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Subject Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CS-402"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-white placeholder-zinc-700 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 font-sans text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Lecture / Class Type</label>
                  <div className="flex gap-1.5 mt-0.5">
                    {(['LEC', 'LAB', 'SEM', 'EXTRA'] as const).map((t) => {
                      const isSel = type === t;
                      const tc = TYPE_COLORS[t];
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setType(t)}
                          className={`flex-1 py-2 text-[10px] font-mono font-bold uppercase tracking-wider rounded-lg border transition-all cursor-pointer text-center ${
                            isSel
                              ? `${tc.bg} ${tc.border} ${tc.text} ring-1 ring-zinc-500/20 shadow-sm`
                              : 'bg-bg-primary text-zinc-500 border-border-default hover:text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5 justify-between">
                  <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Target Percentage</label>
                  <div className="flex items-center justify-between w-full bg-bg-primary border border-border-default rounded-lg px-3 py-1.5 text-white h-[38px]">
                    <button
                      type="button"
                      onClick={() => setTarget(prev => Math.max(50, prev - 1))}
                      className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                      title="Decrease Target by 1%"
                    >
                      <MinusCircle size={16} />
                    </button>
                    <div className="flex items-center gap-0.5 justify-center">
                      <input
                        type="number"
                        min="50"
                        max="100"
                        value={target}
                        onChange={(e) => {
                          const val = Math.min(100, Math.max(0, Number(e.target.value)));
                          setTarget(val || 0);
                        }}
                        onBlur={(e) => {
                          const val = Math.min(100, Math.max(50, Number(e.target.value)));
                          setTarget(val || 75);
                        }}
                        className="w-10 bg-transparent border-b border-dashed border-zinc-600 text-[#E4E4E7] font-mono text-sm font-bold text-center focus:outline-none focus:border-zinc-400 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="font-mono text-sm font-bold text-zinc-500">%</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTarget(prev => Math.min(100, prev + 1))}
                      className="p-1 text-zinc-500 hover:text-white transition-colors cursor-pointer"
                      title="Increase Target by 1%"
                    >
                      <PlusCircle size={16} />
                    </button>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 justify-end">
                  <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Professor Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Prof. Miller"
                    value={prof}
                    onChange={(e) => setProf(e.target.value)}
                    className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-white placeholder-zinc-700 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 font-sans text-sm h-[38px]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Room Code</label>
                <input
                  type="text"
                  placeholder="e.g. Room 402"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-white placeholder-zinc-700 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 font-sans text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 border-t border-border-default pt-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Classes Held</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={held}
                    onChange={(e) => setHeld(Number(e.target.value))}
                    className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-white placeholder-zinc-700 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 font-mono text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Classes Attended</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={attended}
                    onChange={(e) => setAttended(Number(e.target.value))}
                    className="bg-bg-primary border border-border-default rounded-lg px-3 py-2 text-white placeholder-zinc-700 focus:outline-none focus:border-zinc-500 focus:ring-1 focus:ring-zinc-500/50 font-mono text-sm"
                  />
                </div>
              </div>

              </div>

              <div className="p-6 pt-4 border-t border-border-default/50 bg-bg-elevated-primary flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-3 bg-transparent hover:bg-bg-primary text-white border border-border-default rounded-full text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-white text-black font-semibold rounded-full text-xs font-bold uppercase tracking-wider transition-all hover:bg-zinc-200 shadow-lg shadow-zinc-950/20 cursor-pointer"
                >
                  Save Subject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

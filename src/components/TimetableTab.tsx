/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { MapPin, User, Edit3, Sparkles, ChevronUp, ChevronDown, Trash2, Plus, Printer, Check, AlertCircle } from 'lucide-react';
import { Subject } from '../types';
import { INITIAL_SUBJECTS } from '../initialData';
import { TimetableSlot, TIMETABLE_STORAGE_KEY, loadTimetableSlots } from '../utils/timetable';

const WEEKDAYS = [
  { key: 'MON', label: 'Mon', dayNum: 12 },
  { key: 'TUE', label: 'Tue', dayNum: 13 },
  { key: 'WED', label: 'Wed', dayNum: 14 },
  { key: 'THU', label: 'Thu', dayNum: 15 },
  { key: 'FRI', label: 'Fri', dayNum: 16 },
  { key: 'SAT', label: 'Sat', dayNum: 17 },
  { key: 'SUN', label: 'Sun', dayNum: 18 },
];

const TYPE_COLORS: Record<string, { bg: string, text: string, border: string }> = {
  LEC: { bg: 'bg-violet-950/35 text-violet-400 border-violet-500/25', text: 'text-violet-400', border: 'border-violet-500/25' },
  LAB: { bg: 'bg-emerald-950/35 text-emerald-400 border-emerald-500/25', text: 'text-emerald-400', border: 'border-emerald-500/25' },
  SEM: { bg: 'bg-amber-950/35 text-amber-400 border-amber-500/25', text: 'text-amber-400', border: 'border-amber-500/25' },
  EXTRA: { bg: 'bg-blue-950/35 text-blue-400 border-blue-500/25', text: 'text-blue-400', border: 'border-blue-500/25' }
};

export default function TimetableTab() {
  const [selectedDay, setSelectedDay] = useState<string>(() => {
    const daysAbbrev = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    const current = daysAbbrev[new Date().getDay()];
    return current === 'SUN' ? 'FRI' : current;
  });

  const [slots, setSlots] = useState<Record<string, TimetableSlot[]>>(() => loadTimetableSlots());

  useEffect(() => {
    localStorage.setItem(TIMETABLE_STORAGE_KEY, JSON.stringify(slots));
  }, [slots]);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newClassDay, setNewClassDay] = useState('MON');
  const [newClassTitle, setNewClassTitle] = useState('');
  const [newClassCode, setNewClassCode] = useState('');
  const [newClassRoom, setNewClassRoom] = useState('');
  const [newClassProf, setNewClassProf] = useState('');
  const [newClassType, setNewClassType] = useState<'LEC' | 'LAB' | 'SEM' | 'EXTRA'>('LEC');

  const [isSuggestionApplied, setIsSuggestionApplied] = useState(() => {
    return localStorage.getItem('at_suggestion_applied') === 'true';
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const [savedSubjects, setSavedSubjects] = useState<Subject[]>(() => {
    try {
      const saved = localStorage.getItem('at_subjects');
      return saved ? JSON.parse(saved) : INITIAL_SUBJECTS;
    } catch (e) {
      console.error(e);
      return INITIAL_SUBJECTS;
    }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem('at_subjects');
      if (saved) {
        setSavedSubjects(JSON.parse(saved));
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const [isEditingTimetable, setIsEditingTimetable] = useState(false);

  const toggleSlotStatus = (day: string, slotId: string) => {
    const updatedSlots = { ...slots };
    const daySlots = updatedSlots[day] ? [...updatedSlots[day]] : [];
    if (!daySlots.length) return;
    
    const slotIdx = daySlots.findIndex(s => s && s.id === slotId);
    if (slotIdx > -1) {
      const currentSlot = daySlots[slotIdx];
      if (currentSlot) {
        const currentStatus = currentSlot.status;
        let nextStatus: 'present' | 'late' | 'absent' | 'optional' | 'unmarked';
        
        switch (currentStatus) {
          case 'unmarked': nextStatus = 'present'; break;
          case 'present': nextStatus = 'late'; break;
          case 'late': nextStatus = 'absent'; break;
          case 'absent': nextStatus = 'unmarked'; break;
          default: nextStatus = currentStatus;
        }
        
        daySlots[slotIdx] = {
          ...currentSlot,
          status: nextStatus
        };
        updatedSlots[day] = daySlots;
        setSlots(updatedSlots);
      }
    }
  };

  const overallPercent = useMemo(() => {
    let totalHeld = 0;
    let totalAttended = 0;
    
    (Object.values(slots).flat() as TimetableSlot[]).forEach((s) => {
      if (s && s.status !== 'optional' && s.status !== 'unmarked') {
        totalHeld += 1;
        if (s.status === 'present' || s.status === 'late') {
          totalAttended += 1;
        }
      }
    });

    try {
      const savedSubjectsList = localStorage.getItem('at_subjects');
      if (savedSubjectsList) {
        const parsed = JSON.parse(savedSubjectsList);
        parsed.forEach((sub: any) => {
          totalHeld += (sub.held || 0);
          totalAttended += (sub.attended || 0);
        });
      }
    } catch (e) {
      console.error(e);
    }

    return totalHeld > 0 ? (totalAttended / totalHeld) * 100 : 78.70;
  }, [slots]);

  const weeklyPct = useMemo(() => {
    const totalMarked = (Object.values(slots).flat() as TimetableSlot[])
      .filter((s): s is TimetableSlot => s !== null && s !== undefined && s.status !== 'optional' && s.status !== 'unmarked');
    const presentCount = totalMarked.filter(s => s.status === 'present' || s.status === 'late').length;
    return totalMarked.length > 0 ? Math.round((presentCount / totalMarked.length) * 100) : 78;
  }, [slots]);

  const moveSlot = (day: string, index: number, direction: 'up' | 'down') => {
    const daySlots = slots[day] ? [...slots[day]] : [];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= daySlots.length) return;
    
    const temp = daySlots[index];
    daySlots[index] = daySlots[targetIndex];
    daySlots[targetIndex] = temp;
    
    setSlots(prev => ({
      ...prev,
      [day]: daySlots
    }));
  };

  const removeSlot = (day: string, index: number) => {
    setSlots(prev => {
      const daySlots = prev[day] ? [...prev[day]] : [];
      daySlots.splice(index, 1);
      return {
        ...prev,
        [day]: daySlots
      };
    });
    setToastMessage("Subject removed from schedule.");
  };

  const getStatusBadge = (status: TimetableSlot['status']) => {
    switch (status) {
      case 'present':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 font-mono text-[9px] font-bold border border-emerald-500/20">
            <span className="w-1 h-1 rounded-full bg-emerald-400" />
            PRESENT
          </span>
        );
      case 'late':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-mono text-[9px] font-bold border border-amber-500/20">
            <span className="w-1 h-1 rounded-full bg-amber-400" />
            LATE
          </span>
        );
      case 'absent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/10 text-red-400 font-mono text-[9px] font-bold border border-red-500/20">
            <span className="w-1 h-1 rounded-full bg-red-400" />
            ABSENT
          </span>
        );
      case 'optional':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-500/10 text-zinc-400 font-mono text-[9px] font-semibold border border-zinc-500/25 border-dashed">
            OPTIONAL
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-transparent text-zinc-500 font-mono text-[9px] font-bold border border-border-default hover:border-border-heavy transition-colors">
            UNMARKED
          </span>
        );
    }
  };

  const handleExportPDF = () => {
    setToastMessage("Preparing PDF document... Use 'Save as PDF' in the print panel.");
    setTimeout(() => {
      window.print();
    }, 1200);
  };

  const handleApplySuggestion = () => {
    setSlots(prev => {
      const thuSlots = prev['THU'] ? [...prev['THU']] : [];
      const tueSlots = prev['TUE'] ? [...prev['TUE']] : [];
      
      const aiEthicsIndex = thuSlots.findIndex(s => s.code === 'CS-401' || s.title.toLowerCase().includes('ai ethics'));
      if (aiEthicsIndex > -1) {
        const [aiEthicsSlot] = thuSlots.splice(aiEthicsIndex, 1);
        tueSlots.unshift({
          ...aiEthicsSlot,
          id: `t-tue-opt-${Date.now()}`,
          status: 'unmarked'
        });
      }
      
      return {
        ...prev,
        'THU': thuSlots,
        'TUE': tueSlots
      };
    });
    
    setIsSuggestionApplied(true);
    localStorage.setItem('at_suggestion_applied', 'true');
    setToastMessage("Schedule optimized! 'AI Ethics' has been rescheduled as Tuesday's first class.");
  };

  const handleAddClassSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassTitle.trim()) {
      setToastMessage("Please enter a subject name.");
      return;
    }

    setSlots(prev => {
      const daySlots = [...(prev[newClassDay] || [])];
      daySlots.push({
        id: `t-${newClassDay.toLowerCase()}-${Date.now()}`,
        type: newClassType,
        code: newClassCode.toUpperCase() || 'CS-TBD',
        room: newClassRoom || 'Room TBD',
        title: newClassTitle,
        prof: newClassProf || 'Prof. TBD',
        status: 'unmarked'
      });
      return {
        ...prev,
        [newClassDay]: daySlots
      };
    });

    setToastMessage(`Added "${newClassTitle}" to ${newClassDay} schedule.`);
    
    // Clear inputs
    setNewClassTitle('');
    setNewClassCode('');
    setNewClassRoom('');
    setNewClassProf('');
    setIsAddModalOpen(false);
  };

  return (
    <div className="flex flex-col gap-6 max-w-full">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 bg-bg-elevated-primary border border-border-default text-[#E4E4E7] text-xs font-mono py-3 px-4 rounded-xl shadow-2xl flex items-center gap-2.5 z-[100] animate-bounce">
          <Sparkles size={14} className="text-amber-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Timetable Top Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mt-2">
        <div className="flex flex-col text-left">
          <h1 className="text-4xl font-black text-white tracking-tight font-sans">
            Timetable
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Personalize your academic routine and sequential session blocks.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {/* Edit Mode Toggle Button */}
          <button
            onClick={() => {
              setIsEditingTimetable(!isEditingTimetable);
              setToastMessage(isEditingTimetable ? "Edit mode disabled." : "Edit mode enabled! Reorder sequence, delete blocks, or add new items.");
            }}
            className={`flex items-center gap-2 border rounded-full px-4 py-2 text-xs font-mono font-bold tracking-wider transition-colors cursor-pointer ${
              isEditingTimetable 
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20' 
                : 'bg-bg-secondary-surface border-border-default hover:border-border-heavy text-zinc-300 hover:text-white'
            }`}
          >
            <Edit3 size={12} className={isEditingTimetable ? 'text-amber-400' : 'text-zinc-400'} />
            <span>EDIT MODE {isEditingTimetable ? 'ON' : 'OFF'}</span>
          </button>

          {/* Add Class Button */}
          <button
            onClick={() => {
              setNewClassDay(selectedDay);
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-2 bg-white text-black hover:bg-zinc-100 font-bold font-sans text-xs rounded-full px-5 py-2 shadow-lg transition-all cursor-pointer"
          >
            <Plus size={14} className="stroke-[3]" /> Add Class
          </button>

          {/* Export PDF Button */}
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-2 bg-bg-secondary-surface border border-border-default hover:border-border-heavy text-white font-sans text-xs rounded-full px-5 py-2 transition-all cursor-pointer"
          >
            <Printer size={13} /> Export PDF
          </button>
        </div>
      </div>

      {/* AI Suggestion Banner */}
      {!isSuggestionApplied && (
        <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-400 text-xs font-sans text-left">
          <div className="flex items-center gap-2.5">
            <Sparkles size={14} className="text-amber-400 shrink-0 animate-pulse" />
            <div>
              <span className="font-bold uppercase tracking-wider block mb-0.5 font-mono text-[10px]">AI Routine Optimizer</span>
              Optimize your course flow! Move 'AI Ethics' from Thursday to Tuesday to save travel time.
            </div>
          </div>
          <button
            onClick={handleApplySuggestion}
            className="px-3.5 py-1.5 bg-amber-500 text-black hover:bg-amber-400 rounded-lg text-[10px] font-mono font-black transition-colors shrink-0 cursor-pointer text-center uppercase tracking-wider"
          >
            Optimize Now
          </button>
        </div>
      )}

      {/* Desktop board of weekdays in chronological order */}
      <div className="hidden lg:grid grid-cols-7 gap-4 mt-2">
        {WEEKDAYS.map((day) => {
          const dayClasses = slots[day.key] || [];
          const isToday = day.key === selectedDay;
          
          return (
            <div 
              key={day.key} 
              className={`flex flex-col gap-3 p-4 rounded-2xl border transition-all ${
                isToday 
                  ? 'bg-bg-primary/70 border-zinc-500/40 ring-1 ring-zinc-500/10 shadow-lg shadow-zinc-950/20' 
                  : 'bg-bg-primary/30 border-border-default/60 hover:border-border-default'
              }`}
            >
              {/* Day Header */}
              <div className="flex items-center justify-between border-b border-border-default pb-2">
                <div className="flex flex-col text-left">
                  <span className={`text-[11px] font-mono font-black uppercase tracking-wider ${isToday ? 'text-white' : 'text-zinc-400'}`}>
                    {day.key}
                  </span>
                  <span className="text-[10px] font-sans text-zinc-500">
                    {day.label}
                  </span>
                </div>
                <span className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                  dayClasses.length > 0 
                    ? 'bg-zinc-950/50 text-zinc-400 border-border-default/50' 
                    : 'bg-zinc-950/20 text-zinc-600 border-transparent'
                }`}>
                  {dayClasses.length === 0 ? 'Free' : `${dayClasses.length} ${dayClasses.length === 1 ? 'Class' : 'Classes'}`}
                </span>
              </div>

              {/* List of classes for this day */}
              <div className="flex flex-col gap-3 min-h-[300px]">
                {dayClasses.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-border-default/30 rounded-xl p-4 text-center text-zinc-600 text-xs py-12 select-none">
                    <span className="text-lg mb-1">🌴</span>
                    <span>Free Day</span>
                  </div>
                ) : (
                  dayClasses.map((slot, index) => {
                    return (
                      <div
                        key={slot.id}
                        onClick={() => {
                          if (!isEditingTimetable) {
                            toggleSlotStatus(day.key, slot.id);
                          }
                        }}
                        className="bg-bg-secondary-surface/90 border border-border-default/70 hover:border-border-heavy p-3 rounded-xl flex items-center justify-between transition-all hover:scale-[1.01] cursor-pointer group relative shadow-sm hover:shadow-md gap-2"
                      >
                        <span className="font-sans text-[11px] font-bold text-[#E4E4E7] tracking-tight line-clamp-2 leading-snug text-left">
                          {slot.title}
                        </span>

                        {isEditingTimetable && (
                          <div className="flex items-center gap-0.5 shrink-0 bg-bg-primary/90 px-1 py-0.5 rounded border border-border-default/50 opacity-60 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveSlot(day.key, index, 'up');
                              }}
                              className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                              title="Move class up"
                            >
                              <ChevronUp size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={index === dayClasses.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveSlot(day.key, index, 'down');
                              }}
                              className="p-0.5 text-zinc-500 hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                              title="Move class down"
                            >
                              <ChevronDown size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeSlot(day.key, index);
                              }}
                              className="p-0.5 text-red-500 hover:text-red-400 rounded transition-all cursor-pointer"
                              title="Remove Class"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add class directly to this day in edit mode */}
              {isEditingTimetable && (
                <button
                  type="button"
                  onClick={() => {
                    setNewClassDay(day.key);
                    setIsAddModalOpen(true);
                  }}
                  className="w-full py-2 border border-dashed border-border-default/60 hover:border-border-heavy text-zinc-500 hover:text-white transition-all text-[10px] font-mono font-bold tracking-wider rounded-xl cursor-pointer flex items-center justify-center gap-1 shrink-0 mt-auto"
                >
                  <Plus size={10} /> ADD CLASS
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile/Tablet View Selector (shown on < lg screen widths) */}
      <div className="flex lg:hidden flex-col gap-4 mt-2">
        <div className="flex gap-1.5 overflow-x-auto pb-2 scrollbar-none">
          {WEEKDAYS.map((day) => {
            const isSelected = day.key === selectedDay;
            return (
              <button
                key={day.key}
                onClick={() => setSelectedDay(day.key)}
                className={`flex-1 min-w-[65px] border py-2.5 px-3 rounded-xl text-center uppercase tracking-wider font-mono text-xs font-bold transition-all cursor-pointer ${
                  isSelected 
                    ? 'bg-bg-secondary text-white border-border-heavy' 
                    : 'bg-bg-secondary-surface border-border-default text-zinc-500'
                }`}
              >
                {day.key}
              </button>
            );
          })}
        </div>

        {/* Vertical list of classes for the selected day */}
        <div className="flex flex-col gap-3">
          {(slots[selectedDay] || []).length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 border border-dashed border-border-default/40 rounded-2xl text-center text-zinc-600 text-sm py-16 bg-bg-secondary-surface/20">
              <span className="text-2xl mb-1">🌴</span>
              <span>Free Day</span>
              {isEditingTimetable && (
                <button
                  onClick={() => {
                    setNewClassDay(selectedDay);
                    setIsAddModalOpen(true);
                  }}
                  className="mt-3 px-4 py-2 bg-white text-black hover:bg-zinc-100 rounded-xl font-bold text-xs font-mono tracking-wider transition-all"
                >
                  + ADD CLASS
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {(slots[selectedDay] || []).map((slot, index) => {
                const colors = TYPE_COLORS[slot.type] || { bg: 'bg-bg-secondary', text: 'text-[#E4E4E7]', border: 'border-border-default' };

                return (
                  <div
                    key={slot.id}
                    onClick={() => {
                      if (!isEditingTimetable) {
                        toggleSlotStatus(selectedDay, slot.id);
                      }
                    }}
                    className="bg-bg-secondary-surface border border-border-default p-4 rounded-2xl flex items-center justify-between gap-4 transition-all cursor-pointer hover:border-border-heavy text-left"
                  >
                    <div className="flex flex-col text-left">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono text-zinc-400 font-bold bg-bg-primary border border-border-default px-1.5 py-0.5 rounded-md">
                          #{index + 1}
                        </span>
                        <span className={`text-[9px] font-mono tracking-wider font-extrabold uppercase px-1.5 py-0.5 rounded border w-fit ${colors.bg} ${colors.text} ${colors.border}`}>
                          {slot.type}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 font-bold">
                          {slot.code}
                        </span>
                      </div>
                      <h3 className="text-[#E4E4E7] font-black text-sm mt-2 tracking-tight">
                        {slot.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-500 font-mono mt-1">
                        <span className="font-bold text-zinc-400">Sequence #{index + 1}</span>
                        <span>•</span>
                        <span>{slot.room}</span>
                        <span>•</span>
                        <span>{slot.prof}</span>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 shrink-0">
                      {isEditingTimetable ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveSlot(selectedDay, index, 'up');
                            }}
                            className="p-1 text-zinc-500 hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                            title="Move class up"
                          >
                            <ChevronUp size={16} />
                          </button>
                          <button
                            type="button"
                            disabled={index === slots[selectedDay].length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveSlot(selectedDay, index, 'down');
                            }}
                            className="p-1 text-zinc-500 hover:text-white disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                            title="Move class down"
                          >
                            <ChevronDown size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSlot(selectedDay, index);
                            }}
                            className="p-2 text-red-500 hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        getStatusBadge(slot.status)
                      )}
                    </div>
                  </div>
                );
              })}

              {isEditingTimetable && (
                <button
                  onClick={() => {
                    setNewClassDay(selectedDay);
                    setIsAddModalOpen(true);
                  }}
                  className="w-full py-3 border border-dashed border-border-default hover:border-border-heavy text-zinc-500 hover:text-white transition-all text-xs font-mono font-bold tracking-wider rounded-xl cursor-pointer flex items-center justify-center gap-1"
                >
                  <Plus size={14} /> ADD CLASS
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add Class Interactive Dialog Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-[110] p-4 animate-fade-in">
          <form 
            onSubmit={handleAddClassSubmit}
            className="bg-bg-elevated-primary border border-border-default p-6 rounded-2xl w-full max-w-md flex flex-col gap-4 shadow-2xl text-left"
          >
            <div className="flex flex-col border-b border-border-default pb-3">
              <h3 className="font-sans text-lg font-black text-white">Create Class Block</h3>
              <span className="text-[10px] text-zinc-500 font-mono">Assign a class sequentially in chronological order</span>
            </div>

            <div className="flex flex-col gap-1.5 text-left">
              <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Day of Week</label>
              <select 
                value={newClassDay}
                onChange={(e) => setNewClassDay(e.target.value)}
                className="bg-bg-primary border border-border-default p-2.5 rounded-xl text-xs text-white focus:outline-none focus:border-zinc-600 font-sans cursor-pointer w-full"
              >
                {WEEKDAYS.map(d => (
                  <option key={d.key} value={d.key}>{d.key} ({d.label})</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5 text-left">
              <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Subject Name</label>
              <input 
                type="text"
                placeholder="e.g. Data Structures"
                value={newClassTitle}
                onChange={(e) => setNewClassTitle(e.target.value)}
                className="bg-bg-primary border border-border-default p-2.5 rounded-xl text-xs text-white focus:outline-none focus:border-zinc-600 font-sans placeholder-zinc-750"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Course Code</label>
                <input 
                  type="text"
                  placeholder="e.g. CS-201"
                  value={newClassCode}
                  onChange={(e) => setNewClassCode(e.target.value)}
                  className="bg-bg-primary border border-border-default p-2.5 rounded-xl text-xs text-white focus:outline-none focus:border-zinc-600 font-sans placeholder-zinc-750"
                />
              </div>

              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Block Type</label>
                <select 
                  value={newClassType}
                  onChange={(e) => setNewClassType(e.target.value as any)}
                  className="bg-bg-primary border border-border-default p-2.5 rounded-xl text-xs text-white focus:outline-none focus:border-zinc-600 font-sans cursor-pointer"
                >
                  <option value="LEC">Lecture (LEC)</option>
                  <option value="LAB">Laboratory (LAB)</option>
                  <option value="SEM">Seminar (SEM)</option>
                  <option value="EXTRA">Extra (EXTRA)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Class Room</label>
                <input 
                  type="text"
                  placeholder="e.g. Lab A"
                  value={newClassRoom}
                  onChange={(e) => setNewClassRoom(e.target.value)}
                  className="bg-bg-primary border border-border-default p-2.5 rounded-xl text-xs text-white focus:outline-none focus:border-zinc-600 font-sans placeholder-zinc-750"
                />
              </div>

              <div className="flex flex-col gap-1.5 text-left">
                <label className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Professor</label>
                <input 
                  type="text"
                  placeholder="e.g. Dr. Rivera"
                  value={newClassProf}
                  onChange={(e) => setNewClassProf(e.target.value)}
                  className="bg-bg-primary border border-border-default p-2.5 rounded-xl text-xs text-white focus:outline-none focus:border-zinc-600 font-sans placeholder-zinc-750"
                />
              </div>
            </div>

            <div className="flex gap-2.5 mt-4">
              <button 
                type="button" 
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 py-2.5 bg-transparent text-zinc-400 hover:text-white border border-border-default hover:border-border-heavy rounded-xl text-xs font-mono uppercase transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="flex-1 py-2.5 bg-white text-black hover:bg-zinc-200 rounded-xl text-xs font-mono uppercase font-bold transition-all cursor-pointer"
              >
                Save Block
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

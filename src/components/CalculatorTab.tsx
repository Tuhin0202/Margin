/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { HelpCircle, Sparkles, TrendingUp, AlertTriangle } from 'lucide-react';
import { Subject } from '../types';
import { TYPE_COLORS } from './SubjectsTab';

interface CalculatorTabProps {
  subjects: Subject[];
}

export default function CalculatorTab({ subjects }: CalculatorTabProps) {
  // Inputs
  const [target, setTarget] = useState(85);
  const [concluded, setConcluded] = useState(48);
  const [presence, setPresence] = useState(38);
  const [remaining, setRemaining] = useState(12);

  // Selected quick filter
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);

  // When clicking a quick calculate subject, auto-fill concluded and presence
  const handleQuickSubject = (sub: Subject) => {
    setSelectedSubjectId(sub.id);
    setConcluded(sub.held);
    setPresence(sub.attended);
    // Suggest some realistic remaining lectures
    setRemaining(15);
  };

  // Calculations
  const currentPct = concluded > 0 ? (presence / concluded) * 100 : 0;
  
  // To hit target T: (presence + x) / (concluded + remaining) >= T / 100
  // presence + x >= (T / 100) * (concluded + remaining)
  // x >= (T / 100) * (concluded + remaining) - presence
  const totalFutureClasses = concluded + remaining;
  const targetFraction = target / 100;
  const rawNeeded = targetFraction * totalFutureClasses - presence;
  const neededToAttend = Math.max(0, Math.ceil(rawNeeded));

  // Probability assessment
  let probability = 'High';
  let probabilityColor = 'text-emerald-400';
  
  if (remaining === 0) {
    probability = currentPct >= target ? 'Achieved' : 'Impossible';
    probabilityColor = currentPct >= target ? 'text-emerald-400' : 'text-red-400';
  } else if (neededToAttend > remaining) {
    probability = 'Mathematically Impossible';
    probabilityColor = 'text-red-400 font-bold';
  } else {
    const ratioNeeded = neededToAttend / remaining;
    if (ratioNeeded <= 0.3) {
      probability = 'High (Very achievable)';
      probabilityColor = 'text-emerald-400';
    } else if (ratioNeeded <= 0.7) {
      probability = 'Medium (Requires focus)';
      probabilityColor = 'text-amber-400';
    } else {
      probability = 'Low (Critical - almost perfect attendance required)';
      probabilityColor = 'text-red-400';
    }
  }

  // How many they can miss out of remaining to still hit target
  // (presence + remaining - y) / (concluded + remaining) >= T / 100
  // presence + remaining - y >= (T / 100) * (concluded + remaining)
  // y <= presence + remaining - (T / 100) * (concluded + remaining)
  const maxMissable = Math.max(0, Math.floor(presence + remaining - (targetFraction * totalFutureClasses)));

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-[#E4E4E7] hidden lg:block">
          What-If Calculator
        </h1>
        <p className="text-sm md:text-base text-zinc-400 font-sans mt-1">
          Predict your attendance outcome by adjusting future variables and target thresholds.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-2">
        {/* Left Side: Parameters Inputs (8 Columns) */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Target Percentage Selector (Slider) */}
          <div className="bg-bg-secondary-surface p-6 rounded-2xl border border-border-default flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <span className="text-xs font-mono uppercase tracking-widest text-zinc-500">Target Percentage</span>
              <span className="text-xl font-black text-[#E4E4E7] font-mono">{target}%</span>
            </div>
            <input
              type="range"
              min="50"
              max="100"
              value={target}
              onChange={(e) => {
                setTarget(Number(e.target.value));
                setSelectedSubjectId(null);
              }}
              className="w-full accent-white bg-bg-primary h-1.5 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-500">
              <span>50%</span>
              <span>75% (Target)</span>
              <span>85%</span>
              <span>100%</span>
            </div>
          </div>

          {/* Numeric Variable Inputs */}
          <div className="bg-bg-secondary-surface p-6 rounded-2xl border border-border-default flex flex-col gap-5">
            <span className="text-xs font-mono uppercase tracking-widest text-zinc-500">Historical &amp; Future Inputs</span>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-1">
              {/* Concluded classes */}
              <div className="bg-bg-primary p-4 rounded-xl border border-border-default flex flex-col gap-1.5 focus-within:border-zinc-500/50 transition-colors">
                <span className="text-[10px] font-mono uppercase text-zinc-500">Total Classes Concluded</span>
                <input
                  type="number"
                  min="1"
                  value={concluded}
                  onChange={(e) => {
                    setConcluded(Math.max(1, Number(e.target.value)));
                    setSelectedSubjectId(null);
                  }}
                  className="bg-transparent text-xl font-bold font-mono text-[#E4E4E7] focus:outline-none w-full"
                />
                <span className="text-[11px] text-zinc-500 italic">Past classes held</span>
              </div>

              {/* Presence count */}
              <div className="bg-bg-primary p-4 rounded-xl border border-border-default flex flex-col gap-1.5 focus-within:border-zinc-500/50 transition-colors">
                <span className="text-[10px] font-mono uppercase text-zinc-500">Current Presence Count</span>
                <input
                  type="number"
                  min="0"
                  max={concluded}
                  value={presence}
                  onChange={(e) => {
                    setPresence(Math.min(concluded, Math.max(0, Number(e.target.value))));
                    setSelectedSubjectId(null);
                  }}
                  className="bg-transparent text-xl font-bold font-mono text-[#E4E4E7] focus:outline-none w-full"
                />
                <span className="text-[11px] text-zinc-500 italic">Classes you attended</span>
              </div>

              {/* Remaining classes */}
              <div className="bg-bg-primary p-4 rounded-xl border border-border-default flex flex-col gap-1.5 focus-within:border-zinc-500/50 transition-colors">
                <span className="text-[10px] font-mono uppercase text-zinc-500">Estimated Remaining</span>
                <input
                  type="number"
                  min="0"
                  value={remaining}
                  onChange={(e) => {
                    setRemaining(Math.max(0, Number(e.target.value)));
                    setSelectedSubjectId(null);
                  }}
                  className="bg-transparent text-xl font-bold font-mono text-[#E4E4E7] focus:outline-none w-full"
                />
                <span className="text-[11px] text-zinc-500 italic">Classes left in term</span>
              </div>
            </div>
          </div>

          {/* Quick subject select */}
          <div className="bg-bg-secondary-surface p-6 rounded-2xl border border-border-default flex flex-col gap-3">
            <span className="text-xs font-mono uppercase tracking-widest text-zinc-500">Quick Calculate By Subject</span>
            <div className="flex flex-wrap gap-2 mt-1">
              {subjects.map((sub) => {
                const isSelected = selectedSubjectId === sub.id;
                return (
                  <button
                    key={sub.id}
                    onClick={() => handleQuickSubject(sub)}
                    className={`px-4 py-2 text-xs font-mono font-semibold rounded-full border transition-all flex items-center gap-2 ${
                      isSelected
                        ? 'bg-white text-black border-white shadow-md shadow-zinc-950/20'
                        : 'bg-transparent text-zinc-400 border-border-default hover:bg-bg-primary hover:text-[#E4E4E7]'
                    }`}
                  >
                    <span>{sub.name}</span>
                    {sub.type && (
                      <span className={`text-[8px] font-mono font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                        isSelected 
                          ? 'bg-black/10 text-black border-black/15' 
                          : `${TYPE_COLORS[sub.type]?.bg || 'bg-bg-secondary text-zinc-400 border-border-default'}`
                      }`}>
                        {sub.type}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Prediction Engine Output (5 Columns) */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Main Prediction Card */}
          <div className="bg-bg-secondary-surface p-6 rounded-2xl border border-border-default hover:border-border-heavy transition-colors flex flex-col justify-between h-full min-h-[300px]">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-bg-secondary text-zinc-300 rounded-lg">
                <Sparkles size={16} />
              </div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#E4E4E7] font-bold">Prediction Engine</span>
            </div>

            <div className="my-6">
              {neededToAttend > remaining ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-2 text-red-400">
                    <AlertTriangle size={24} className="shrink-0" />
                    <h3 className="font-sans text-xl font-bold leading-tight">Goal Unreachable</h3>
                  </div>
                  <p className="text-sm text-zinc-400 leading-relaxed">
                    Even with perfect attendance of <span className="text-[#E4E4E7] font-bold">{remaining} / {remaining}</span> remaining lectures, you can only reach a maximum of <span className="text-[#E4E4E7] font-bold">{((presence + remaining) / totalFutureClasses * 100).toFixed(1)}%</span> which is below your target of <span className="text-[#E4E4E7] font-bold">{target}%</span>.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <h3 className="font-sans text-2xl font-black text-[#E4E4E7] leading-tight">
                    To hit {target}% attendance, you need to attend <span className="underline decoration-white underline-offset-4">{neededToAttend} more</span> classes.
                  </h3>
                  <p className="text-sm text-zinc-400 leading-relaxed font-sans">
                    Out of the {remaining} remaining classes, you must attend {neededToAttend} and can only miss at most <span className="text-[#E4E4E7] font-bold">{maxMissable}</span> classes.
                  </p>
                </div>
              )}
            </div>

            {/* Probability Score */}
            <div className="border-t border-border-default pt-4 mt-auto">
              <div className="w-full h-2 bg-bg-primary rounded-full overflow-hidden relative mb-4">
                <div 
                  className="absolute top-0 left-0 h-full transition-all duration-700"
                  style={{ 
                    width: `${neededToAttend > remaining ? 100 : (neededToAttend / (remaining || 1)) * 100}%`,
                    backgroundColor: neededToAttend > remaining ? '#f87171' : '#FFFFFF'
                  }}
                />
              </div>

              <div className="flex justify-between items-center text-xs">
                <span className="text-zinc-500 font-mono">PROBABILITY STATUS</span>
                <span className={`font-mono font-bold ${probabilityColor}`}>{probability}</span>
              </div>
            </div>
          </div>

          {/* Mini Stats Summary */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default">
              <span className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Current Attendance</span>
              <div className="text-2xl font-black text-[#E4E4E7] font-mono mt-1">{currentPct.toFixed(1)}%</div>
            </div>
            <div className="bg-bg-secondary-surface p-5 rounded-2xl border border-border-default">
              <span className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Remaining Classes</span>
              <div className="text-2xl font-black text-[#E4E4E7] font-mono mt-1">{remaining}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  CheckCircle, 
  XCircle, 
  MinusCircle, 
  AlertTriangle, 
  Award, 
  Flame, 
  HelpCircle,
  TrendingUp,
  Info
} from 'lucide-react';
import { Subject, ClassSchedule, StudentProfile } from '../types';
import { TYPE_COLORS } from './SubjectsTab';

interface DashboardTabProps {
  profile: StudentProfile;
  subjects: Subject[];
  todayClasses: ClassSchedule[];
  updateClassStatus: (classId: string, status: 'attended' | 'missed' | 'off' | 'unmarked') => void;
  overallPercent: number;
  completedClassesCount: number;
  totalClassesCount: number;
}

export default function DashboardTab({
  profile,
  subjects,
  todayClasses,
  updateClassStatus,
  overallPercent,
  completedClassesCount,
  totalClassesCount,
}: DashboardTabProps) {

  // Helper to find the subject for a class and calculate miss-limit text
  const getSubjectStatusAdvice = (classItem: ClassSchedule) => {
    const subject = subjects.find(s => s.id === classItem.subjectId);
    if (!subject) return { text: '', isCritical: false };

    const T = subject.target / 100;
    const A = subject.attended;
    const H = subject.held;

    if (H === 0) {
      return { text: 'No classes held yet', isCritical: false };
    }

    const currentPercent = (A / H) * 100;

    if (currentPercent < subject.target) {
      // Below target. Calculate how many consecutive classes needed to hit target.
      const consecutiveNeeded = Math.ceil((T * H - A) / (1 - T));
      return { 
        text: `Critical: Below target. Attend ${consecutiveNeeded} consecutive classes to reach ${subject.target}%`, 
        isCritical: true 
      };
    } else {
      // Above target. Calculate how many classes they can miss.
      const safeToMiss = Math.floor(A / T - H);
      if (safeToMiss <= 0) {
        return { 
          text: `Boundary alert: Miss 1 lecture max to stay above ${subject.target}%`, 
          isCritical: true 
        };
      }
      return { 
        text: `Safe zone: You can miss ${safeToMiss} lectures and remain above ${subject.target}%`, 
        isCritical: false 
      };
    }
  };

  const getSubjectCurrentPercent = (subjectId: string) => {
    const subject = subjects.find(s => s.id === subjectId);
    if (!subject || subject.held === 0) return 0;
    return (subject.attended / subject.held) * 100;
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header and Quick Stats Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-[#E4E4E7] hidden lg:block">
            Dashboard
          </h1>
          <p className="text-sm md:text-base text-zinc-400 font-mono mt-1">
            Today: Monday, 24th Oct • <span className="text-[#E4E4E7] font-semibold">Active Term</span>
          </p>
        </div>
        
        {/* Streak and Rank Indicators */}
        <div className="flex gap-3">
          <div className="bg-bg-secondary-surface border border-border-default px-4 py-2.5 rounded-xl flex items-center gap-3">
            <Flame className="text-zinc-400 fill-zinc-400/10" size={18} />
            <div className="flex flex-col">
              <span className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Streak</span>
              <span className="text-sm font-bold text-[#E4E4E7] font-mono">{profile.streakDays} Days</span>
            </div>
          </div>
          <div className="bg-bg-secondary-surface border border-border-default px-4 py-2.5 rounded-xl flex items-center gap-3">
            <Award className="text-zinc-400" size={18} />
            <div className="flex flex-col">
              <span className="text-[10px] text-zinc-500 uppercase font-mono tracking-wider">Rank</span>
              <span className="text-sm font-bold text-[#E4E4E7] font-mono">{profile.rank}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Hero Stats Bento */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Overall Attendance Card */}
        <div className="lg:col-span-2 bg-bg-secondary-surface p-6 rounded-2xl flex flex-col justify-between min-h-[220px] border border-border-default">
          <div className="flex justify-between items-start">
            <div className="flex flex-col">
              <span className="font-mono text-xs uppercase tracking-widest text-zinc-500">Overall Attendance</span>
              <span className="text-xs text-zinc-400 mt-1">Weighted score across all subjects</span>
            </div>
            <HelpCircle size={16} className="text-zinc-500 cursor-pointer hover:text-[#E4E4E7] transition-colors" />
          </div>

          <div className="flex items-baseline gap-4 mt-4">
            <span className="text-5xl md:text-7xl font-extrabold tracking-tighter text-[#E4E4E7]">
              {overallPercent.toFixed(2)}
              <span className="text-zinc-500 font-light text-3xl md:text-5xl ml-1">%</span>
            </span>
            <div className="h-10 w-[1.5px] bg-border-default mx-2" />
            <div className="flex flex-col">
              <span className="text-xs text-zinc-500 font-mono uppercase tracking-wide">Academic Goal</span>
              <span className="text-sm font-bold text-[#E4E4E7] font-mono">Target: 75.00%</span>
            </div>
          </div>

          <div className="mt-6">
            <div className="w-full h-2.5 bg-bg-primary rounded-full relative overflow-hidden">
              {/* Progress bar filled */}
              <div 
                className="absolute top-0 left-0 h-full bg-white rounded-full transition-all duration-700" 
                style={{ width: `${Math.min(100, overallPercent)}%` }} 
              />
              {/* Target Line marker (75%) */}
              <div 
                className="absolute top-0 bottom-0 w-[2px] bg-red-500 z-10" 
                style={{ left: '75%' }} 
                title="Target 75%"
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-zinc-500 mt-2">
              <span>0%</span>
              <span className="text-red-500 font-bold">75% Target</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        {/* Profile Status Card */}
        <div className="bg-bg-secondary-surface p-6 rounded-2xl flex flex-col justify-between border border-border-default">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-zinc-500">Profile Status</span>
            
            <div className="flex flex-col gap-3 mt-4">
              <div className="flex justify-between items-center py-2 border-b border-border-default">
                <span className="text-zinc-400 text-sm">Today's Marking:</span>
                <span className="text-zinc-300 font-bold text-xs bg-bg-secondary border border-border-default px-3 py-1 rounded-full font-mono">
                  {completedClassesCount === totalClassesCount ? 'Fully Logged' : 'In Progress'}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border-default">
                <span className="text-zinc-400 text-sm">Classes Marked:</span>
                <span className="text-[#E4E4E7] text-sm font-mono font-semibold">
                  {completedClassesCount} / {totalClassesCount} classes
                </span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-zinc-400 text-sm">Warnings:</span>
                <span className={`text-sm font-mono font-bold ${overallPercent < 75 ? 'text-red-400 animate-pulse' : 'text-emerald-400'}`}>
                  {overallPercent < 75 ? '1 Low Attendance Warning' : 'No warnings'}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-border-default flex flex-col gap-2">
            <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono mb-1">
              <TrendingUp size={14} className="text-[#E4E4E7]" />
              <span>Overall trend: Stable (+0.4%)</span>
            </div>
          </div>
        </div>
      </div>

      {/* 'Today' Checklist Section */}
      <section className="flex flex-col gap-4 mt-4">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-xl md:text-2xl font-black text-[#E4E4E7] flex items-center gap-2">
            <span className="w-1.5 h-6 bg-zinc-350 rounded-full inline-block" />
            Today's Classes
          </h2>
          <div className="flex items-center gap-2 text-zinc-400 text-xs font-mono bg-bg-secondary-surface px-3 py-1.5 rounded-full border border-border-default">
            <span className="w-2.5 h-2.5 rounded-full bg-zinc-350 inline-block animate-pulse" />
            <span>Marked: {completedClassesCount} / {totalClassesCount}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {todayClasses.map((classItem) => {
            const advice = getSubjectStatusAdvice(classItem);
            const subjectPercent = getSubjectCurrentPercent(classItem.subjectId);
            const associatedSubject = subjects.find(s => s.id === classItem.subjectId);

            return (
              <div 
                key={classItem.id} 
                id={`class-card-${classItem.id}`}
                className="bg-bg-secondary-surface p-5 rounded-2xl flex flex-col justify-between gap-5 border border-border-default hover:border-border-heavy transition-all group"
              >
                {/* Card Top: Subject details & attendance stats */}
                <div className="flex justify-between items-start gap-3">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] text-zinc-500 uppercase tracking-wider">{classItem.time}</span>
                      {associatedSubject?.type && (
                        <span className={`text-[8px] font-mono font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider ${
                          TYPE_COLORS[associatedSubject.type]?.bg || 'bg-bg-secondary text-zinc-400 border-border-default'
                        }`}>
                          {associatedSubject.type}
                        </span>
                      )}
                    </div>
                    <h3 className="font-sans text-lg font-bold text-[#E4E4E7] mt-1 group-hover:text-neutral-200 transition-colors">
                      {classItem.subjectName}
                    </h3>
                    <span className="text-xs text-zinc-400 mt-0.5 font-sans">
                      {classItem.room} • {classItem.prof}
                    </span>
                  </div>

                  {/* Attendance visual circle status */}
                  <div className="flex flex-col items-end shrink-0">
                    <div className="text-xl font-black text-[#E4E4E7] font-mono">
                      {subjectPercent.toFixed(1)}
                      <span className="text-zinc-500 text-xs font-normal">%</span>
                    </div>
                    <div className="w-8 h-[1px] bg-border-default my-1" />
                    <div className="text-[10px] text-zinc-400 font-mono">Goal: 75%</div>
                  </div>
                </div>

                {/* Card Bottom: Advice text and buttons */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-1.5">
                    {advice.isCritical ? (
                      <AlertTriangle size={14} className="text-red-400 mt-0.5 shrink-0" />
                    ) : (
                      <Info size={14} className="text-zinc-500 mt-0.5 shrink-0" />
                    )}
                    <p className={`text-[12px] leading-snug font-sans ${advice.isCritical ? 'text-red-400 font-medium' : 'text-zinc-500 italic'}`}>
                      {advice.text}
                    </p>
                  </div>

                  {/* Action Switches */}
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      onClick={() => updateClassStatus(classItem.id, classItem.status === 'attended' ? 'unmarked' : 'attended')}
                      aria-pressed={classItem.status === 'attended'}
                      title={classItem.status === 'attended' ? 'Click again to clear selection' : 'Mark as attended'}
                      className={`flex-1 py-2 text-[10px] font-mono tracking-wider font-bold rounded-lg transition-all cursor-pointer ${
                        classItem.status === 'attended'
                          ? 'bg-white text-black shadow-lg shadow-white/5'
                          : 'bg-transparent text-zinc-400 border border-border-default hover:bg-bg-secondary hover:text-[#E4E4E7]'
                      }`}
                    >
                      ATTENDED
                    </button>
                    <button
                      onClick={() => updateClassStatus(classItem.id, classItem.status === 'missed' ? 'unmarked' : 'missed')}
                      aria-pressed={classItem.status === 'missed'}
                      title={classItem.status === 'missed' ? 'Click again to clear selection' : 'Mark as missed'}
                      className={`flex-1 py-2 text-[10px] font-mono tracking-wider font-bold rounded-lg transition-all cursor-pointer ${
                        classItem.status === 'missed'
                          ? 'bg-black text-red-400 border border-red-500/30'
                          : 'bg-transparent text-zinc-400 border border-border-default hover:bg-bg-secondary hover:text-[#E4E4E7]'
                      }`}
                    >
                      MISSED
                    </button>
                    <button
                      onClick={() => updateClassStatus(classItem.id, classItem.status === 'off' ? 'unmarked' : 'off')}
                      aria-pressed={classItem.status === 'off'}
                      title={classItem.status === 'off' ? 'Click again to clear selection' : 'Mark class as off'}
                      className={`flex-1 py-2 text-[10px] font-mono tracking-wider font-bold rounded-lg transition-all cursor-pointer ${
                        classItem.status === 'off'
                          ? 'bg-bg-secondary text-zinc-500 border border-border-default'
                          : 'bg-transparent text-zinc-400 border border-border-default hover:bg-bg-secondary hover:text-[#E4E4E7]'
                      }`}
                    >
                      CLASS OFF
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

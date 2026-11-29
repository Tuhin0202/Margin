/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Subject {
  id: string;
  name: string;
  code: string;
  prof: string;
  room: string;
  target: number; // e.g. 75
  held: number;
  attended: number;
  description?: string;
  type?: 'LEC' | 'LAB' | 'SEM' | 'EXTRA';
}

export interface ClassSchedule {
  id: string;
  subjectId: string;
  subjectName: string;
  time: string;
  room: string;
  prof: string;
  status: 'attended' | 'missed' | 'off' | 'unmarked';
}

export interface DayClassAttendance {
  id: string;
  subjectId?: string;
  title: string;
  code: string;
  type: 'LEC' | 'LAB' | 'SEM' | 'EXTRA';
  room: string;
  prof: string;
  time?: string;
  status: 'attended' | 'missed' | 'off' | 'unmarked';
}

export interface HistoricalLog {
  date: string; // YYYY-MM-DD
  status: 'full' | 'partial' | 'absent' | 'none';
  classes?: DayClassAttendance[];
}

export interface StudentProfile {
  name: string;
  idCode: string;
  level: string;
  streakDays: number;
  rank: string;
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Subject, ClassSchedule, HistoricalLog, StudentProfile } from './types';

export const INITIAL_PROFILE: StudentProfile = {
  name: 'Alex Johnson',
  idCode: 'ID: 2024-8891',
  level: 'Undergrad • Year 2',
  streakDays: 8,
  rank: '#14 / 120',
};

export const INITIAL_SUBJECTS: Subject[] = [
  {
    id: 'sub-1',
    name: 'Humanities',
    code: 'HU-101',
    prof: 'Prof. Miller',
    room: 'Room 402',
    target: 75,
    held: 22,
    attended: 18,
    description: 'Introduction to Cultural Studies',
    type: 'LEC',
  },
  {
    id: 'sub-2',
    name: 'Mathematics',
    code: 'MA-102',
    prof: 'Dr. Chen',
    room: 'Lab B',
    target: 75,
    held: 29,
    attended: 22,
    description: 'Advanced Calculus and Lin Algebra',
    type: 'LEC',
  },
  {
    id: 'sub-3',
    name: 'Chemistry Lab',
    code: 'CH-103',
    prof: 'Prof. Stark',
    room: 'Main Wing',
    target: 75,
    held: 24,
    attended: 21,
    description: 'Practical Organic Chemistry',
    type: 'LAB',
  },
  {
    id: 'sub-4',
    name: 'Computer Science',
    code: 'CS-104',
    prof: 'Dr. Turing',
    room: 'Server Room 2',
    target: 75,
    held: 43,
    attended: 31, // 31 / 43 is 72.09% ~ 72.10%
    description: 'Data Structures and Algorithms',
    type: 'LAB',
  },
  {
    id: 'sub-5',
    name: 'Advanced Algorithms',
    code: 'CS-402',
    prof: 'Prof. Knuth',
    room: 'Room 305',
    target: 75,
    held: 32,
    attended: 28, // 28 / 32 is 87.5% (approx 88%)
    description: 'Complexity & Algorithm Design',
    type: 'SEM',
  },
  {
    id: 'sub-6',
    name: 'Discrete Mathematics',
    code: 'MA-201',
    prof: 'Dr. Gauss',
    room: 'Auditorium C',
    target: 75,
    held: 25,
    attended: 18, // 18 / 25 is 72.0%
    description: 'Graph Theory & Combinatorics',
    type: 'LEC',
  },
  {
    id: 'sub-7',
    name: 'Technical Writing',
    code: 'HU-105',
    prof: 'Dr. Shakespeare',
    room: 'Seminar Room A',
    target: 75,
    held: 18,
    attended: 17, // 17 / 18 is 94.4% ~ 94%
    description: 'Scientific and Academic Prose',
    type: 'EXTRA',
  },
];

export const INITIAL_TODAY_CLASSES: ClassSchedule[] = [
  {
    id: 'class-1',
    subjectId: 'sub-1',
    subjectName: 'Humanities',
    time: '09:00 - 10:30',
    room: 'Room 402',
    prof: 'Prof. Miller',
    status: 'attended', // pre-marked
  },
  {
    id: 'class-2',
    subjectId: 'sub-2',
    subjectName: 'Mathematics',
    time: '11:00 - 12:30',
    room: 'Lab B',
    prof: 'Dr. Chen',
    status: 'unmarked',
  },
  {
    id: 'class-3',
    subjectId: 'sub-3',
    subjectName: 'Chemistry Lab',
    time: '14:00 - 15:30',
    room: 'Main Wing',
    prof: 'Prof. Stark',
    status: 'missed', // pre-marked
  },
  {
    id: 'class-4',
    subjectId: 'sub-4',
    subjectName: 'Computer Science',
    time: '16:00 - 17:30',
    room: 'Server Room 2',
    prof: 'Dr. Turing',
    status: 'unmarked',
  },
];

// Generates some realistic attendance logs for October 2023 / current month
export const INITIAL_HISTORICAL_LOGS: HistoricalLog[] = [
  { date: '2026-07-01', status: 'full' },
  { date: '2026-07-02', status: 'partial' },
  { date: '2026-07-03', status: 'full' },
  { date: '2026-07-04', status: 'none' }, // weekend
  { date: '2026-07-05', status: 'none' }, // weekend
  { date: '2026-07-06', status: 'full' },
  { date: '2026-07-07', status: 'full' },
  { date: '2026-07-08', status: 'full' },
  { date: '2026-07-09', status: 'partial' },
  { date: '2026-07-10', status: 'full' }, // today
  { date: '2026-07-11', status: 'none' },
  { date: '2026-07-12', status: 'none' },
  { date: '2026-07-13', status: 'full' },
  { date: '2026-07-14', status: 'absent' },
  { date: '2026-07-15', status: 'full' },
  { date: '2026-07-16', status: 'full' },
  { date: '2026-07-17', status: 'full' },
  { date: '2026-07-18', status: 'none' },
  { date: '2026-07-19', status: 'none' },
  { date: '2026-07-20', status: 'partial' },
  { date: '2026-07-21', status: 'full' },
  { date: '2026-07-22', status: 'full' },
  { date: '2026-07-23', status: 'full' },
  { date: '2026-07-24', status: 'full' },
  { date: '2026-07-25', status: 'none' },
  { date: '2026-07-26', status: 'none' },
  { date: '2026-07-27', status: 'full' },
  { date: '2026-07-28', status: 'absent' },
  { date: '2026-07-29', status: 'full' },
  { date: '2026-07-30', status: 'partial' },
  { date: '2026-07-31', status: 'full' },
];

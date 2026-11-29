/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DayClassAttendance, HistoricalLog } from '../types';

export interface TimetableSlot {
  id: string;
  type: 'LEC' | 'LAB' | 'SEM' | 'EXTRA';
  code: string;
  room: string;
  title: string;
  prof: string;
  status: 'present' | 'late' | 'absent' | 'optional' | 'unmarked';
}

export const TIMETABLE_STORAGE_KEY = 'at_timetable_dense_slots_v4';

export const JS_DAY_TO_KEY = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

export const getDefaultTimetableSlots = (): Record<string, TimetableSlot[]> => {
  const defaultSlots: Record<string, TimetableSlot[]> = {
    MON: [
      { id: 't-mon-1', type: 'LEC', code: 'CS-201', room: 'Lab A', title: 'Data Structures', prof: 'Dr. Rivera', status: 'unmarked' }
    ],
    TUE: [
      { id: 't-tue-1', type: 'SEM', code: 'MA-202', room: 'Room 101', title: 'Discrete Math', prof: 'Prof. Lovelace', status: 'unmarked' }
    ],
    WED: [
      { id: 't-wed-1', type: 'LAB', code: 'CS-301', room: 'Lab C', title: 'OS Internals', prof: 'Dr. Tanenbaum', status: 'unmarked' },
      { id: 't-wed-2', type: 'LAB', code: 'CS-302', room: 'Room 204', title: 'DB Management', prof: 'Prof. Codd', status: 'unmarked' }
    ],
    THU: [
      { id: 't-thu-1', type: 'LEC', code: 'CS-401', room: 'Room 305', title: 'AI Ethics', prof: 'Dr. Gabriel', status: 'unmarked' }
    ],
    FRI: [
      { id: 't-fri-1', type: 'LEC', code: 'CS-202', room: 'Room 102', title: 'Algorithms', prof: 'Dr. Knuth', status: 'unmarked' },
      { id: 't-fri-2', type: 'LEC', code: 'CS-203', room: 'Room 104', title: 'Web Dev', prof: 'Prof. Berners-Lee', status: 'unmarked' }
    ],
    SAT: [],
    SUN: []
  };

  try {
    const legacy = localStorage.getItem('at_timetable_slots_v3');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      const converted: Record<string, TimetableSlot[]> = {};
      Object.keys(parsed).forEach(day => {
        if (Array.isArray(parsed[day])) {
          converted[day] = parsed[day].filter((item: unknown) => item !== null);
        } else {
          converted[day] = [];
        }
      });
      return converted;
    }
  } catch (e) {
    console.error('Failed to migrate legacy slots', e);
  }
  return defaultSlots;
};

export const loadTimetableSlots = (): Record<string, TimetableSlot[]> => {
  try {
    const saved = localStorage.getItem(TIMETABLE_STORAGE_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error('Failed to parse saved timetable slots', e);
  }
  return getDefaultTimetableSlots();
};

export const buildDayClassesFromTimetable = (
  dateStr: string,
  legacyStatus?: HistoricalLog['status']
): DayClassAttendance[] => {
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const dateObj = new Date(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
  const dayKey = JS_DAY_TO_KEY[dateObj.getDay()];
  const slotsByDay = loadTimetableSlots();
  const daySlots = slotsByDay[dayKey] || [];

  return daySlots.map((slot, index) => {
    let status: DayClassAttendance['status'] = 'unmarked';
    if (legacyStatus === 'full') {
      status = 'attended';
    } else if (legacyStatus === 'absent') {
      status = 'missed';
    } else if (legacyStatus === 'partial') {
      if (daySlots.length > 1) {
        status = index === 0 ? 'attended' : 'missed';
      } else {
        status = 'attended';
      }
    }

    return {
      id: `${dateStr}-${slot.id}-${index}`,
      title: slot.title,
      code: slot.code,
      type: slot.type,
      room: slot.room,
      prof: slot.prof,
      status,
    };
  });
};

export const deriveDayStatus = (classes: DayClassAttendance[]): HistoricalLog['status'] => {
  const active = classes.filter(c => c.status !== 'off');
  if (active.length === 0) return 'none';

  const attendedCount = active.filter(c => c.status === 'attended').length;
  const missedCount = active.filter(c => c.status === 'missed').length;
  const unmarkedCount = active.filter(c => c.status === 'unmarked').length;

  if (attendedCount === 0 && missedCount === 0) return 'none';
  if (attendedCount > 0 && missedCount === 0 && unmarkedCount === 0) return 'full';
  if (attendedCount === 0 && missedCount > 0) return 'absent';
  return 'partial';
};

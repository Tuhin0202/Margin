import Dexie, { Table } from 'dexie';
import {
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalRecurringSlot,
  LocalSemester,
  LocalSetting,
  LocalSubject,
} from '../../domain/types';

export class MarginDB extends Dexie {
  semesters!: Table<LocalSemester, string>;
  subjects!: Table<LocalSubject, string>;
  recurringSlots!: Table<LocalRecurringSlot, string>;
  occurrences!: Table<LocalOccurrence, string>;
  attendanceHistory!: Table<LocalAttendanceHistory, string>;
  settings!: Table<LocalSetting, string>;

  constructor(name: string = 'margin-attendance-db') {
    super(name);
    this.version(1).stores({
      semesters:
        'id, namespace, status, startDate, endDate, deletedAt, createdAt, updatedAt',
      subjects: 'id, namespace, semesterId, deletedAt, updatedAt',
      recurringSlots:
        'id, namespace, semesterId, subjectId, weekday, orderIndex, deletedAt, updatedAt',
      occurrences:
        'id, namespace, semesterId, classDate, subjectId, recurringSlotId, status, deletedAt, updatedAt, [semesterId+classDate], [recurringSlotId+classDate]',
      attendanceHistory:
        'id, namespace, semesterId, subjectId, occurrenceId, changedAt',
      settings: 'key, namespace, settingKey',
    });
  }
}

export const db = new MarginDB();

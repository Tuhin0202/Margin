/**
 * Canonical domain types for Margin v1 (local-only IndexedDB architecture).
 * Structured to stay compatible with future v2 cloud synchronization.
 */

export const LOCAL_NAMESPACE = 'local' as const;

export type AttendanceStatus = 'Attended' | 'Missed' | 'Off' | 'Pending';
export type OccurrenceOrigin = 'recurring' | 'extra';
export type ProvenanceTag = 'Added' | 'Deleted' | 'Extra' | null;
export type SubjectLectureType = 'lec' | 'lab';
export type SemesterStatus = 'active' | 'archived' | 'trash';
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // Mon=1 .. Sun=7

export interface LocalBase {
  id: string;
  namespace: string;
  createdAt: string; // ISO-8601 UTC
  updatedAt: string; // ISO-8601 UTC
  deletedAt: string | null;
}

export interface LocalSemester extends LocalBase {
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (inclusive)
  timezone: string; // IANA timezone identifier
  status: SemesterStatus;
  archivedAt: string | null;
  reopenedAt: string | null;
  defaultTargetPct: number; // 0..100, initial default 75
  overallTargetPct: number | null; // Optional custom overall target
  sourceSemesterId: string | null; // Set when duplicated
}

export interface LocalSubject extends LocalBase {
  semesterId: string;
  name: string;
  code: string | null;
  teacher: string | null;
  room: string | null;
  notes: string | null;
  targetPct: number | null; // Null means use semester.defaultTargetPct
  lectureType?: SubjectLectureType; // 'lec' or 'lab' (defaults to 'lec')
  attendedOffset?: number | null; // Manual adjustment added to recorded Attended classes
  missedOffset?: number | null; // Manual adjustment added to recorded Missed classes
}

export interface LocalRecurringSlot extends LocalBase {
  semesterId: string;
  subjectId: string;
  weekday: IsoWeekday;
  orderIndex: number; // 0-based position within weekday
  effectiveFrom: string; // YYYY-MM-DD
  roomOverride: string | null;
  teacherOverride: string | null;
}

export interface LocalOccurrence extends LocalBase {
  semesterId: string;
  subjectId: string;
  recurringSlotId: string | null;
  classDate: string; // YYYY-MM-DD in semester timezone
  status: AttendanceStatus;
  origin: OccurrenceOrigin;
  provenanceTag: ProvenanceTag;
  orderSnapshot: number;
  isUserModified: boolean;
}

export interface LocalAttendanceHistory {
  id: string;
  namespace: string;
  semesterId: string;
  subjectId: string;
  occurrenceId: string;
  oldStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  changedAt: string; // ISO-8601 UTC
  note: string | null;
}

export interface LocalSetting {
  key: string; // Primary key: `${namespace}:${settingKey}`
  namespace: string;
  settingKey: string;
  value: unknown;
  updatedAt: string;
}

export type StorageErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'STORAGE_BLOCKED'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONFLICT'
  | 'TX_FAILED';

export type TxResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: StorageErrorCode; message: string };

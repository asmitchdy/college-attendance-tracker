export type AttendanceStatus = 'attended' | 'skipped' | 'cancelled' | 'pending';

export type TabId = 'today' | 'calendar' | 'routine' | 'holidays' | 'settings';

export type ThemeMode = 'light' | 'dark';

export interface Subject {
  id: string;
  name: string;
  color: string;
  initialAttended: number;
  initialTotal: number;
}

export interface RoutineSlot {
  id: string;
  subjectId: string;
  time: string; // HH:mm 24h format
}

export interface AttendanceEntry {
  routineSlotId: string;
  subjectId: string;
  time: string;
  status: AttendanceStatus;
  isExtra: boolean;
}

export interface DayRecord {
  isHoliday: boolean;
  entries: AttendanceEntry[];
}

export interface AttendanceState {
  subjects: Subject[];
  routine: Record<string, RoutineSlot[]>; // keys "0".."6" (Sun..Sat)
  records: Record<string, DayRecord>; // key YYYY-MM-DD
}

export interface AppSettings {
  displayName: string;
  cutoffPct: number; // default 75
  theme: ThemeMode;
  skipWarningEnabled: boolean;
}

export interface SubjectStats {
  attended: number;
  total: number;
  cancelled: number;
  pct: number | null;
  recoverNeeded: number;
  safeSkips: number;
  isBelow: boolean;
}

export interface SkipImpact {
  subject: Subject;
  stats: SubjectStats;
  newPct: number;
  newAttended: number;
  newTotal: number;
  willBeBelow: boolean;
  recoverAfterSkip: number;
  cutoffPct: number;
}

export interface ScheduledLectureItem {
  routineSlotId: string;
  subjectId: string;
  subjectName: string;
  color: string;
  time: string;
  status: AttendanceStatus;
  isExtra: boolean;
}

export interface DaySchedule {
  isHoliday: boolean;
  items: ScheduledLectureItem[];
}

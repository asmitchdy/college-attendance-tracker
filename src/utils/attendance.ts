import type {
  AttendanceState,
  DaySchedule,
  RoutineSlot,
  SkipImpact,
  Subject,
  SubjectStats,
} from '../types/attendance';

export const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const SUBJECT_COLORS = [
  '#4f46e5', // Indigo
  '#059669', // Emerald
  '#d97706', // Amber
  '#7c3aed', // Violet
  '#0284c7', // Sky
  '#db2777', // Pink
  '#0d9488', // Teal
  '#dc2626', // Rose
];

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

export function createEmptyState(): AttendanceState {
  return {
    subjects: [],
    routine: { '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] },
    records: {},
  };
}

export function formatDateStr(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function getTodayStr(): string {
  const now = new Date();
  return formatDateStr(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseDateStr(str: string): Date {
  const parts = str.split('-').map(Number);
  return new Date(parts[0] || 2026, (parts[1] || 1) - 1, parts[2] || 1);
}

export function formatReadableDate(dateStr: string): string {
  const d = parseDateStr(dateStr);
  return `${DAY_SHORT[d.getDay()]}, ${MONTH_NAMES[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}

export function formatTime12h(time: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return time || 'Extra';
  let h = Number(match[1]);
  const m = match[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${suffix}`;
}

export function getWeekDates(anchorDateStr: string): { dateStr: string; dayShort: string; dayNum: number }[] {
  const anchor = parseDateStr(anchorDateStr);
  const dates: { dateStr: string; dayShort: string; dayNum: number }[] = [];
  for (let offset = -3; offset <= 3; offset++) {
    const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + offset);
    dates.push({
      dateStr: formatDateStr(d.getFullYear(), d.getMonth(), d.getDate()),
      dayShort: DAY_SHORT[d.getDay()],
      dayNum: d.getDate(),
    });
  }
  return dates;
}

/**
 * Computes exact attendance stats for a subject against any target cutoff (default 75%).
 * Uses exact integer arithmetic for 75% to avoid floating-point rounding drift.
 */
export function getSubjectStats(
  state: AttendanceState,
  subject: Subject,
  cutoffPct = 75
): SubjectStats {
  let attended = Number(subject.initialAttended) || 0;
  let total = Number(subject.initialTotal) || 0;
  let cancelled = 0;

  for (const dateStr of Object.keys(state.records)) {
    const dayRec = state.records[dateStr];
    if (!dayRec || !Array.isArray(dayRec.entries)) continue;
    for (const entry of dayRec.entries) {
      if (entry.subjectId !== subject.id) continue;
      if (dayRec.isHoliday || entry.status === 'cancelled') {
        cancelled++;
      } else if (entry.status === 'attended') {
        attended++;
        total++;
      } else if (entry.status === 'skipped') {
        total++;
      }
    }
  }

  const pct = total > 0 ? (attended / total) * 100 : null;
  const threshold = Math.min(99, Math.max(1, cutoffPct)) / 100;

  let recoverNeeded = 0;
  let safeSkips = 0;
  let isBelow = false;

  if (total > 0) {
    if (cutoffPct === 75) {
      isBelow = 4 * attended < 3 * total;
      recoverNeeded = Math.max(0, 3 * total - 4 * attended);
      safeSkips = Math.max(0, Math.floor((4 * attended - 3 * total) / 3));
    } else {
      isBelow = attended / total < threshold;
      if (isBelow) {
        recoverNeeded = Math.max(0, Math.ceil((threshold * total - attended) / (1 - threshold)));
      } else {
        safeSkips = Math.max(0, Math.floor(attended / threshold - total));
      }
    }
  }

  return { attended, total, cancelled, pct, recoverNeeded, safeSkips, isBelow };
}

export function checkSkipImpact(
  state: AttendanceState,
  subjectId: string,
  cutoffPct = 75
): SkipImpact | null {
  const subject = state.subjects.find((s) => s.id === subjectId);
  if (!subject) return null;

  const stats = getSubjectStats(state, subject, cutoffPct);
  const newTotal = stats.total + 1;
  const newAttended = stats.attended;
  const newPct = (newAttended / newTotal) * 100;
  const threshold = Math.min(99, Math.max(1, cutoffPct)) / 100;

  let willBeBelow = false;
  let recoverAfterSkip = 0;

  if (cutoffPct === 75) {
    willBeBelow = 4 * newAttended < 3 * newTotal;
    recoverAfterSkip = Math.max(0, 3 * newTotal - 4 * newAttended);
  } else {
    willBeBelow = newAttended / newTotal < threshold;
    recoverAfterSkip = willBeBelow
      ? Math.max(0, Math.ceil((threshold * newTotal - newAttended) / (1 - threshold)))
      : 0;
  }

  return {
    subject,
    stats,
    newPct,
    newAttended,
    newTotal,
    willBeBelow,
    recoverAfterSkip,
    cutoffPct,
  };
}

export function getDaySchedule(state: AttendanceState, dateStr: string): DaySchedule {
  const d = parseDateStr(dateStr);
  const weekday = String(d.getDay());
  const routineSlots = state.routine[weekday] || [];
  const dayRec = state.records[dateStr] || { isHoliday: false, entries: [] };
  const items = [];

  for (const slot of routineSlots) {
    const sub = state.subjects.find((s) => s.id === slot.subjectId);
    if (!sub) continue;
    const existing = (dayRec.entries || []).find((e) => e.routineSlotId === slot.id);
    items.push({
      routineSlotId: slot.id,
      subjectId: slot.subjectId,
      subjectName: sub.name,
      color: sub.color,
      time: slot.time,
      status: dayRec.isHoliday ? 'cancelled' : existing ? existing.status : 'pending',
      isExtra: false,
    });
  }

  for (const entry of dayRec.entries || []) {
    if (!entry.isExtra) continue;
    const sub = state.subjects.find((s) => s.id === entry.subjectId);
    if (!sub) continue;
    items.push({
      routineSlotId: entry.routineSlotId,
      subjectId: entry.subjectId,
      subjectName: sub.name,
      color: sub.color,
      time: entry.time || '16:00',
      status: dayRec.isHoliday ? 'cancelled' : entry.status,
      isExtra: true,
    });
  }

  items.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  return { isHoliday: !!dayRec.isHoliday, items };
}

export function createSampleSemester(): AttendanceState {
  const s1: Subject = {
    id: uid(),
    name: 'Data Structures',
    color: '#4f46e5',
    initialAttended: 10,
    initialTotal: 12,
  };
  const s2: Subject = {
    id: uid(),
    name: 'Operating Systems',
    color: '#059669',
    initialAttended: 7,
    initialTotal: 11,
  };
  const s3: Subject = {
    id: uid(),
    name: 'Database Systems',
    color: '#d97706',
    initialAttended: 9,
    initialTotal: 12,
  };
  const s4: Subject = {
    id: uid(),
    name: 'Computer Networks',
    color: '#7c3aed',
    initialAttended: 6,
    initialTotal: 10,
  };

  return {
    subjects: [s1, s2, s3, s4],
    routine: {
      '0': [],
      '1': [
        { id: uid(), subjectId: s1.id, time: '09:00' },
        { id: uid(), subjectId: s2.id, time: '10:00' },
      ],
      '2': [
        { id: uid(), subjectId: s3.id, time: '09:00' },
        { id: uid(), subjectId: s4.id, time: '11:00' },
      ],
      '3': [
        { id: uid(), subjectId: s1.id, time: '09:00' },
        { id: uid(), subjectId: s3.id, time: '14:00' },
      ],
      '4': [
        { id: uid(), subjectId: s2.id, time: '10:00' },
        { id: uid(), subjectId: s4.id, time: '11:00' },
      ],
      '5': [
        { id: uid(), subjectId: s1.id, time: '09:00' },
        { id: uid(), subjectId: s2.id, time: '10:00' },
      ],
      '6': [{ id: uid(), subjectId: s4.id, time: '10:00' }],
    },
    records: {},
  };
}

export function normalizeState(raw: unknown): AttendanceState {
  const empty = createEmptyState();
  if (!raw || typeof raw !== 'object') return empty;

  const obj = raw as Partial<AttendanceState>;
  const subjects: Subject[] = Array.isArray(obj.subjects)
    ? obj.subjects
        .filter((s): s is Subject => !!s && typeof s.id === 'string' && typeof s.name === 'string')
        .map((s, idx) => ({
          id: s.id,
          name: s.name.trim(),
          color: typeof s.color === 'string' && s.color ? s.color : SUBJECT_COLORS[idx % SUBJECT_COLORS.length],
          initialAttended: Math.max(0, Number(s.initialAttended) || 0),
          initialTotal: Math.max(0, Number(s.initialTotal) || 0),
        }))
    : [];

  const routine: Record<string, RoutineSlot[]> = { ...empty.routine };
  if (obj.routine && typeof obj.routine === 'object') {
    for (const day of Object.keys(empty.routine)) {
      const list = obj.routine[day];
      if (Array.isArray(list)) {
        routine[day] = list
          .filter((slot) => !!slot && typeof slot.subjectId === 'string')
          .map((slot) => ({
            id: typeof slot.id === 'string' && slot.id ? slot.id : uid(),
            subjectId: slot.subjectId,
            time: typeof slot.time === 'string' && slot.time ? slot.time : '09:00',
          }))
          .sort((a, b) => a.time.localeCompare(b.time));
      }
    }
  }

  const records: AttendanceState['records'] = {};
  if (obj.records && typeof obj.records === 'object') {
    for (const [dateStr, dayRec] of Object.entries(obj.records)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !dayRec || typeof dayRec !== 'object') continue;
      records[dateStr] = {
        isHoliday: !!dayRec.isHoliday,
        entries: Array.isArray(dayRec.entries)
          ? dayRec.entries.filter((e) => !!e && typeof e.subjectId === 'string')
          : [],
      };
    }
  }

  return { subjects, routine, records };
}

export function generateSampleCSV(): string {
  return [
    'Day,Subject,Time',
    'Monday,Data Structures,09:00',
    'Monday,Operating Systems,10:00',
    'Tuesday,Database Systems,09:00',
    'Tuesday,Computer Networks,11:00',
    'Wednesday,Data Structures,09:00',
    'Thursday,Operating Systems,10:00',
    'Friday,Database Systems,09:00',
    'Friday,Computer Networks,14:00',
  ].join('\n');
}

export function parseRoutineFile(
  fileName: string,
  content: string,
  current: AttendanceState
): { state: AttendanceState; addedCount: number; kind: 'json' | 'csv' } {
  if (fileName.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(content);
    if (!parsed || !Array.isArray(parsed.subjects) || !parsed.routine) {
      throw new Error('JSON file must include "subjects" and "routine".');
    }
    const normalized = normalizeState({
      subjects: parsed.subjects,
      routine: parsed.routine,
      records: current.records,
    });
    const addedCount = Object.values(normalized.routine).reduce((sum, list) => sum + list.length, 0);
    return { state: normalized, addedCount, kind: 'json' };
  }

  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const nextSubjects = [...current.subjects];
  const nextRoutine: Record<string, RoutineSlot[]> = {};
  for (const k of Object.keys(current.routine)) {
    nextRoutine[k] = [...(current.routine[k] || [])];
  }

  let addedCount = 0;
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim());
    if (parts.length < 2) continue;
    if (i === 0 && parts[0].toLowerCase() === 'day') continue;

    const dayPrefix = parts[0].toLowerCase().slice(0, 3);
    const dayIdx = DAY_NAMES.findIndex((d) => d.toLowerCase().startsWith(dayPrefix));
    if (dayIdx === -1) continue;

    const subName = parts[1];
    if (!subName) continue;
    const rawTime = parts[2] || '09:00';
    const time = /^\d{1,2}:\d{2}$/.test(rawTime) ? rawTime.padStart(5, '0') : '09:00';

    let sub = nextSubjects.find((s) => s.name.toLowerCase() === subName.toLowerCase());
    if (!sub) {
      sub = {
        id: uid(),
        name: subName,
        color: SUBJECT_COLORS[nextSubjects.length % SUBJECT_COLORS.length],
        initialAttended: 0,
        initialTotal: 0,
      };
      nextSubjects.push(sub);
    }

    const dayKey = String(dayIdx);
    nextRoutine[dayKey] = [...(nextRoutine[dayKey] || []), { id: uid(), subjectId: sub.id, time }].sort(
      (a, b) => a.time.localeCompare(b.time)
    );
    addedCount++;
  }

  if (addedCount === 0) {
    throw new Error('No valid routine rows found. Expected format: Day,Subject,Time');
  }

  return {
    state: {
      subjects: nextSubjects,
      routine: nextRoutine,
      records: current.records,
    },
    addedCount,
    kind: 'csv',
  };
}

export function downloadTextFile(filename: string, text: string, mimeType: string): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

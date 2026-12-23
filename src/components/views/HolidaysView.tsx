import React, { useMemo } from 'react';
import { CalendarOff, RotateCcw } from 'lucide-react';
import type { AttendanceState } from '../../types/attendance';
import { formatReadableDate, formatTime12h } from '../../utils/attendance';

interface HolidaysViewProps {
  state: AttendanceState;
  cutoffPct: number;
  onRestoreHoliday: (dateStr: string) => void;
  onRestoreCancelledClass: (dateStr: string, routineSlotId: string) => void;
}

interface ExclusionEntry {
  key: string;
  dateStr: string;
  title: string;
  meta: string;
  kind: 'holiday' | 'cancelled';
  routineSlotId?: string;
}

export const HolidaysView: React.FC<HolidaysViewProps> = ({
  state,
  cutoffPct,
  onRestoreHoliday,
  onRestoreCancelledClass,
}) => {
  const entries = useMemo<ExclusionEntry[]>(() => {
    const list: ExclusionEntry[] = [];
    const dates = Object.keys(state.records).sort().reverse();
    for (const dateStr of dates) {
      const rec = state.records[dateStr];
      if (!rec) continue;
      if (rec.isHoliday) {
        list.push({
          key: `hol-${dateStr}`,
          dateStr,
          title: 'Full-day holiday',
          meta: `${formatReadableDate(dateStr)} · Excluded from total`,
          kind: 'holiday',
        });
      } else {
        for (const e of rec.entries || []) {
          if (e.status !== 'cancelled') continue;
          const sub = state.subjects.find((s) => s.id === e.subjectId);
          list.push({
            key: `can-${dateStr}-${e.routineSlotId}`,
            dateStr,
            title: sub ? sub.name : 'Cancelled class',
            meta: `${formatReadableDate(dateStr)} · ${formatTime12h(e.time)} · Cancelled`,
            kind: 'cancelled',
            routineSlotId: e.routineSlotId,
          });
        }
      }
    }
    return list;
  }, [state]);

  return (
    <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Holidays & Cancelled Classes
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Excluded from total classes held so they never lower your {cutoffPct}% attendance.
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="py-10 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40">
          <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 flex items-center justify-center">
            <CalendarOff className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No holidays or cancelled classes yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Mark a lecture Off or toggle Holiday on any day to log it here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {entries.map((item) => (
            <div key={item.key} className="py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {item.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {item.meta}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (item.kind === 'holiday') onRestoreHoliday(item.dateStr);
                  else if (item.routineSlotId)
                    onRestoreCancelledClass(item.dateStr, item.routineSlotId);
                }}
                className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

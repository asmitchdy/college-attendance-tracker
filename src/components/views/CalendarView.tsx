import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarOff, Plus } from 'lucide-react';
import type { AttendanceState, AttendanceStatus } from '../../types/attendance';
import {
  DAY_SHORT,
  MONTH_NAMES,
  formatDateStr,
  formatReadableDate,
  getDaySchedule,
  getTodayStr,
} from '../../utils/attendance';
import { LectureRow } from '../LectureRow';

interface CalendarViewProps {
  state: AttendanceState;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  onSetClassStatus: (
    dateStr: string,
    routineSlotId: string,
    subjectId: string,
    time: string,
    status: AttendanceStatus,
    isExtra: boolean
  ) => void;
  onRemoveExtra: (dateStr: string, routineSlotId: string) => void;
  onToggleHoliday: (dateStr: string) => void;
  onAddExtraClass: (dateStr: string, subjectId: string, time: string) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  state,
  selectedDate,
  onSelectDate,
  onSetClassStatus,
  onRemoveExtra,
  onToggleHoliday,
  onAddExtraClass,
}) => {
  const todayStr = getTodayStr();
  const initialDate = new Date();
  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth());
  const [extraSubjectId, setExtraSubjectId] = useState(state.subjects[0]?.id || '');
  const [extraTime, setExtraTime] = useState('16:00');

  const resolvedExtraSubjectId =
    state.subjects.some((s) => s.id === extraSubjectId)
      ? extraSubjectId
      : state.subjects[0]?.id || '';

  const days = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: ({ dateStr: string; day: number; dots: string[]; isHoliday: boolean } | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = formatDateStr(calYear, calMonth, d);
      const sched = getDaySchedule(state, dateStr);
      const dots = sched.items.slice(0, 5).map((it) => it.status);
      cells.push({ dateStr, day: d, dots, isHoliday: sched.isHoliday });
    }
    return cells;
  }, [state, calYear, calMonth]);

  const selectedSchedule = useMemo(
    () => getDaySchedule(state, selectedDate),
    [state, selectedDate]
  );

  const changeMonth = (delta: number) => {
    let m = calMonth + delta;
    let y = calYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setCalMonth(m);
    setCalYear(y);
  };

  const jumpToToday = () => {
    const now = new Date();
    setCalYear(now.getFullYear());
    setCalMonth(now.getMonth());
    onSelectDate(todayStr);
  };

  const handleAddExtra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedExtraSubjectId) return;
    onAddExtraClass(selectedDate, resolvedExtraSubjectId, extraTime || '16:00');
  };

  const dotColor = (status: string) => {
    if (status === 'attended') return 'bg-emerald-500';
    if (status === 'skipped') return 'bg-rose-500';
    if (status === 'cancelled') return 'bg-violet-500';
    return 'bg-slate-400 dark:bg-slate-500';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Month grid */}
      <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              aria-label="Previous month"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 px-1 whitespace-nowrap">
              {MONTH_NAMES[calMonth]} {calYear}
            </h2>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              aria-label="Next month"
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
          <button
            type="button"
            onClick={jumpToToday}
            className="min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            Today
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center mb-2">
          {DAY_SHORT.map((d) => (
            <div key={d} className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {days.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="min-h-[48px] sm:min-h-[58px]" />;
            const isSelected = cell.dateStr === selectedDate;
            const isToday = cell.dateStr === todayStr;

            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => onSelectDate(cell.dateStr)}
                aria-label={formatReadableDate(cell.dateStr)}
                aria-pressed={isSelected}
                className={`min-h-[48px] sm:min-h-[58px] rounded-2xl flex flex-col items-center justify-center gap-1 p-1 transition-all active:scale-[0.95] border ${
                  isSelected
                    ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                    : isToday
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-400 dark:border-indigo-500 text-indigo-700 dark:text-indigo-300'
                      : cell.isHoliday
                        ? 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200 dark:border-violet-900/60 text-violet-700 dark:text-violet-300'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="text-sm font-semibold font-mono-num leading-none">{cell.day}</span>
                <div className="flex items-center justify-center gap-0.5 min-h-[6px]">
                  {cell.dots.map((st, i) => (
                    <span
                      key={i}
                      className={`h-1.5 w-1.5 rounded-full ${isSelected ? 'bg-white/90' : dotColor(st)}`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-x-4 gap-y-2 flex-wrap text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Present
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
            Skipped
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-violet-500" aria-hidden="true" />
            Off / Holiday
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400 dark:bg-slate-500" aria-hidden="true" />
            Unmarked
          </span>
        </div>
      </section>

      {/* Selected date panel */}
      <section className="lg:col-span-5 space-y-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {formatReadableDate(selectedDate)}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                {selectedSchedule.isHoliday
                  ? 'Marked as holiday'
                  : `${selectedSchedule.items.length} class${selectedSchedule.items.length === 1 ? '' : 'es'}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleHoliday(selectedDate)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border ${
                selectedSchedule.isHoliday
                  ? 'bg-violet-600 border-violet-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-violet-700 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40'
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" />
              <span>{selectedSchedule.isHoliday ? 'Unmark Holiday' : 'Mark Holiday'}</span>
            </button>
          </div>

          {selectedSchedule.items.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/40">
              No classes scheduled on this date.
            </p>
          ) : (
            <div className="space-y-2.5">
              {selectedSchedule.items.map((item) => (
                <LectureRow
                  key={item.routineSlotId}
                  dateStr={selectedDate}
                  item={item}
                  onSetStatus={onSetClassStatus}
                  onRemoveExtra={onRemoveExtra}
                />
              ))}
            </div>
          )}

          <form
            onSubmit={handleAddExtra}
            className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
          >
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Add extra class on {formatReadableDate(selectedDate)}
            </h4>
            {state.subjects.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add at least one subject in Routine first.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={resolvedExtraSubjectId}
                    onChange={(e) => setExtraSubjectId(e.target.value)}
                    aria-label="Extra class subject"
                    className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {state.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={extraTime}
                    onChange={(e) => setExtraTime(e.target.value)}
                    aria-label="Extra class time"
                    className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Extra Class</span>
                </button>
              </>
            )}
          </form>
        </div>
      </section>
    </div>
  );
};

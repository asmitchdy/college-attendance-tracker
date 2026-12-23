import React, { useMemo } from 'react';
import { CalendarOff, Plus, Sparkles, Calculator, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type {
  AppSettings,
  AttendanceState,
  AttendanceStatus,
  Subject,
} from '../../types/attendance';
import {
  formatReadableDate,
  getDaySchedule,
  getSubjectStats,
  getTodayStr,
  getWeekDates,
} from '../../utils/attendance';
import { ProgressRing } from '../ProgressRing';
import { LectureRow } from '../LectureRow';

interface TodayViewProps {
  state: AttendanceState;
  settings: AppSettings;
  activeDate: string;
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
  onSimulateSkip: (subjectId: string) => void;
  onGoToRoutine: () => void;
  onLoadSample: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  settings,
  activeDate,
  onSelectDate,
  onSetClassStatus,
  onRemoveExtra,
  onToggleHoliday,
  onSimulateSkip,
  onGoToRoutine,
  onLoadSample,
}) => {
  const todayStr = getTodayStr();
  const weekDates = useMemo(() => getWeekDates(todayStr), [todayStr]);
  const daySchedule = useMemo(
    () => getDaySchedule(state, activeDate),
    [state, activeDate]
  );

  const summary = useMemo(() => {
    let attended = 0;
    let total = 0;
    let cancelled = 0;
    let belowCount = 0;

    const subjectRows: { subject: Subject; stats: ReturnType<typeof getSubjectStats> }[] =
      state.subjects.map((subject) => {
        const stats = getSubjectStats(state, subject, settings.cutoffPct);
        attended += stats.attended;
        total += stats.total;
        cancelled += stats.cancelled;
        if (stats.total > 0 && stats.isBelow) belowCount++;
        return { subject, stats };
      });

    const overallPct = total > 0 ? (attended / total) * 100 : null;
    return { attended, total, cancelled, belowCount, overallPct, subjectRows };
  }, [state, settings.cutoffPct]);

  const greeting = settings.displayName.trim()
    ? `Hi, ${settings.displayName.trim()}`
    : 'Overview';

  if (state.subjects.length === 0) {
    return (
      <div className="space-y-6">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-10 text-center max-w-2xl mx-auto">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
            <Sparkles className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 text-balance">
            Track every lecture offline
          </h2>
          <p className="mt-2.5 text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Add your subjects and weekly timetable to sync classes automatically, get skip warnings
            before falling below {settings.cutoffPct}%, and keep everything saved on your device.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={onGoToRoutine}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Subjects & Routine</span>
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>Load Sample Semester</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top summary band */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {greeting} · {settings.cutoffPct}% target
            </p>
            <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
              <span
                className={`text-3xl font-bold font-mono-num tracking-tight ${
                  summary.overallPct === null
                    ? 'text-slate-700 dark:text-slate-200'
                    : summary.overallPct < settings.cutoffPct
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {summary.overallPct === null ? '—' : `${summary.overallPct.toFixed(1)}%`}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                {summary.attended}/{summary.total} classes
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {summary.total === 0
                ? 'Mark a lecture to start tracking.'
                : summary.belowCount > 0
                  ? `${summary.belowCount} of ${state.subjects.length} subjects below ${settings.cutoffPct}%.`
                  : `All ${state.subjects.length} subjects meet your ${settings.cutoffPct}% goal.`}
            </p>
          </div>
          <ProgressRing percentage={summary.overallPct} cutoffPct={settings.cutoffPct} size={82} strokeWidth={8} />
        </div>

        <div className="lg:col-span-6 grid grid-cols-2 gap-4">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Below {settings.cutoffPct}%
            </span>
            <div className="mt-3">
              <div
                className={`text-2xl font-bold font-mono-num ${
                  summary.belowCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {summary.belowCount}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                of {state.subjects.length} subjects
              </p>
            </div>
          </div>

          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 flex flex-col justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeDate === todayStr ? "Today's classes" : formatReadableDate(activeDate)}
            </span>
            <div className="mt-3">
              <div className="text-2xl font-bold font-mono-num text-slate-900 dark:text-slate-100">
                {daySchedule.items.length}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {daySchedule.isHoliday
                  ? 'Marked as holiday'
                  : summary.cancelled > 0
                    ? `${summary.cancelled} cancelled total`
                    : 'Synced from routine'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main content split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily classes section */}
        <section className="lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {activeDate === todayStr ? "Today's Classes" : formatReadableDate(activeDate)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap Present, Skip, or Off · tap again to reset
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleHoliday(activeDate)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border ${
                daySchedule.isHoliday
                  ? 'bg-violet-600 border-violet-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-violet-700 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40'
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" />
              <span>{daySchedule.isHoliday ? 'Unmark Holiday' : 'Holiday'}</span>
            </button>
          </div>

          {/* Horizontal 7-day scroller */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Choose day">
            {weekDates.map((item) => {
              const isSelected = item.dateStr === activeDate;
              const isToday = item.dateStr === todayStr;
              return (
                <button
                  key={item.dateStr}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => onSelectDate(item.dateStr)}
                  className={`min-w-[56px] min-h-[60px] flex-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 border transition-all active:scale-[0.96] shrink-0 ${
                    isSelected
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                      : isToday
                        ? 'bg-white dark:bg-slate-900 border-indigo-400/70 dark:border-indigo-500/60 text-indigo-700 dark:text-indigo-300'
                        : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="text-[11px] font-medium opacity-85">{item.dayShort}</span>
                  <span className="text-base font-bold font-mono-num">{item.dayNum}</span>
                </button>
              );
            })}
          </div>

          {daySchedule.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/50 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              No classes scheduled for {formatReadableDate(activeDate)}. Add slots in{' '}
              <button
                type="button"
                onClick={onGoToRoutine}
                className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Routine
              </button>{' '}
              or pick another day above.
            </div>
          ) : (
            <div className="space-y-2.5">
              {daySchedule.items.map((item) => (
                <LectureRow
                  key={item.routineSlotId}
                  dateStr={activeDate}
                  item={item}
                  onSetStatus={onSetClassStatus}
                  onRemoveExtra={onRemoveExtra}
                />
              ))}
            </div>
          )}
        </section>

        {/* Subjects Overview */}
        <section className="lg:col-span-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Subjects</h2>
            <span className="text-xs font-medium font-mono-num text-slate-500 dark:text-slate-400">
              Target {settings.cutoffPct}%
            </span>
          </div>

          <div className="space-y-3">
            {summary.subjectRows.map(({ subject, stats }) => {
              const pctNum = stats.pct === null ? 0 : stats.pct;
              const isDanger = stats.total > 0 && stats.isBelow;
              const barColorClass =
                stats.total === 0
                  ? 'bg-slate-300 dark:bg-slate-700'
                  : isDanger
                    ? 'bg-rose-500'
                    : stats.safeSkips === 0
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
              const textColorClass =
                stats.total === 0
                  ? 'text-slate-500 dark:text-slate-400'
                  : isDanger
                    ? 'text-rose-600 dark:text-rose-400'
                    : stats.safeSkips === 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400';

              return (
                <div
                  key={subject.id}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: subject.color }}
                        aria-hidden="true"
                      />
                      <h3 className="font-semibold text-[15px] text-slate-900 dark:text-slate-100 truncate">
                        {subject.name}
                      </h3>
                    </div>
                    <span className={`text-lg font-bold font-mono-num shrink-0 ${textColorClass}`}>
                      {stats.pct === null ? '—' : `${stats.pct.toFixed(1)}%`}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {stats.attended} attended / {stats.total} held
                    {stats.cancelled > 0 ? ` · ${stats.cancelled} off` : ''}
                  </p>

                  {/* Progress bar with cutoff marker */}
                  <div className="relative mt-3 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-visible">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                      style={{ width: `${Math.min(100, pctNum)}%` }}
                    />
                    <div
                      className="absolute top-[-3px] bottom-[-3px] w-[2px] rounded-full bg-slate-900 dark:bg-white/90"
                      style={{ left: `${settings.cutoffPct}%` }}
                      title={`${settings.cutoffPct}% cutoff`}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 flex-wrap">
                    <div className={`text-xs font-medium inline-flex items-center gap-1.5 ${textColorClass}`}>
                      {stats.total === 0 ? (
                        <span>No classes held yet</span>
                      ) : isDanger ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Attend next {stats.recoverNeeded} class{stats.recoverNeeded === 1 ? '' : 'es'}
                          </span>
                        </>
                      ) : stats.safeSkips === 0 ? (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>On the edge · attend next</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Safe to skip {stats.safeSkips} class{stats.safeSkips === 1 ? '' : 'es'}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSimulateSkip(subject.id)}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      <span>Can I skip?</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

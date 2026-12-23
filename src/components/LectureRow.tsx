import React from 'react';
import { Check, X, Ban, Trash2 } from 'lucide-react';
import type { AttendanceStatus, ScheduledLectureItem } from '../types/attendance';
import { formatTime12h } from '../utils/attendance';

interface LectureRowProps {
  dateStr: string;
  item: ScheduledLectureItem;
  onSetStatus: (
    dateStr: string,
    routineSlotId: string,
    subjectId: string,
    time: string,
    status: AttendanceStatus,
    isExtra: boolean
  ) => void;
  onRemoveExtra?: (dateStr: string, routineSlotId: string) => void;
}

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  attended: 'Attended',
  skipped: 'Skipped',
  cancelled: 'Cancelled',
  pending: 'Not marked',
};

const STATUS_TEXT_CLASS: Record<AttendanceStatus, string> = {
  attended: 'text-emerald-700 dark:text-emerald-400',
  skipped: 'text-rose-700 dark:text-rose-400',
  cancelled: 'text-violet-700 dark:text-violet-400',
  pending: 'text-slate-500 dark:text-slate-400',
};

export const LectureRow: React.FC<LectureRowProps> = ({
  dateStr,
  item,
  onSetStatus,
  onRemoveExtra,
}) => {
  const trigger = (status: AttendanceStatus) => {
    const nextStatus = item.status === status ? 'pending' : status;
    onSetStatus(dateStr, item.routineSlotId, item.subjectId, item.time, nextStatus, item.isExtra);
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3 min-w-0">
        <span
          className="mt-1.5 h-3 w-3 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="font-semibold text-[15px] text-slate-900 dark:text-slate-100 truncate">
              {item.subjectName}
            </h4>
            {item.isExtra && (
              <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                Extra
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
            <span className="font-mono-num">{formatTime12h(item.time)}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-medium ${STATUS_TEXT_CLASS[item.status]}`}>
              {STATUS_LABELS[item.status]}
            </span>
          </div>
        </div>
        {item.isExtra && onRemoveExtra && (
          <button
            type="button"
            onClick={() => onRemoveExtra(dateStr, item.routineSlotId)}
            aria-label={`Remove extra ${item.subjectName} class`}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors sm:order-last sm:mr-0 sm:mt-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center shrink-0">
        <button
          type="button"
          onClick={() => trigger('attended')}
          aria-pressed={item.status === 'attended'}
          className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.97] border ${
            item.status === 'attended'
              ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>Present</span>
        </button>

        <button
          type="button"
          onClick={() => trigger('skipped')}
          aria-pressed={item.status === 'skipped'}
          className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.97] border ${
            item.status === 'skipped'
              ? 'bg-rose-600 border-rose-600 text-white shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
          }`}
        >
          <X className="w-3.5 h-3.5" />
          <span>Skip</span>
        </button>

        <button
          type="button"
          onClick={() => trigger('cancelled')}
          aria-pressed={item.status === 'cancelled'}
          className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all active:scale-[0.97] border ${
            item.status === 'cancelled'
              ? 'bg-violet-600 border-violet-600 text-white shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-violet-700 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40'
          }`}
        >
          <Ban className="w-3.5 h-3.5" />
          <span>Off</span>
        </button>
      </div>
    </div>
  );
};

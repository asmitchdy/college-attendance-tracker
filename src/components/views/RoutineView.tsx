import React, { useRef, useState } from 'react';
import { Plus, Trash2, Upload, Download, Sparkles } from 'lucide-react';
import type { AttendanceState } from '../../types/attendance';
import {
  DAY_NAMES,
  SUBJECT_COLORS,
  downloadTextFile,
  formatTime12h,
  generateSampleCSV,
} from '../../utils/attendance';

interface RoutineViewProps {
  state: AttendanceState;
  onAddSubject: (name: string, color: string, initialAttended: number, initialTotal: number) => void;
  onRequestDeleteSubject: (subjectId: string, name: string) => void;
  onAddRoutineSlot: (day: string, subjectId: string, time: string) => void;
  onDeleteRoutineSlot: (day: string, slotId: string) => void;
  onImportRoutineFile: (fileName: string, content: string) => void;
  onLoadSample: () => void;
  onShowToast: (message: string, tone?: 'success' | 'error') => void;
}

const DAY_ORDER = ['1', '2', '3', '4', '5', '6', '0'];

export const RoutineView: React.FC<RoutineViewProps> = ({
  state,
  onAddSubject,
  onRequestDeleteSubject,
  onAddRoutineSlot,
  onDeleteRoutineSlot,
  onImportRoutineFile,
  onLoadSample,
  onShowToast,
}) => {
  const [subName, setSubName] = useState('');
  const [subColor, setSubColor] = useState(SUBJECT_COLORS[0]);
  const [initAtt, setInitAtt] = useState('0');
  const [initTot, setInitTot] = useState('0');

  const [slotDay, setSlotDay] = useState('1');
  const [slotSubjectId, setSlotSubjectId] = useState(state.subjects[0]?.id || '');
  const [slotTime, setSlotTime] = useState('09:00');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resolvedSlotSubjectId =
    state.subjects.some((s) => s.id === slotSubjectId)
      ? slotSubjectId
      : state.subjects[0]?.id || '';

  const handleSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = subName.trim();
    if (!trimmed) {
      onShowToast('Enter a subject name first.', 'error');
      return;
    }
    const a = Math.max(0, parseInt(initAtt, 10) || 0);
    const t = Math.max(0, parseInt(initTot, 10) || 0);
    if (a > t) {
      onShowToast('Initial attended cannot exceed initial total.', 'error');
      return;
    }
    onAddSubject(trimmed, subColor, a, t);
    setSubName('');
    setInitAtt('0');
    setInitTot('0');
    const nextIdx = (SUBJECT_COLORS.indexOf(subColor) + 1) % SUBJECT_COLORS.length;
    setSubColor(SUBJECT_COLORS[nextIdx]);
  };

  const handleSlotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedSlotSubjectId) {
      onShowToast('Add a subject before scheduling routine slots.', 'error');
      return;
    }
    onAddRoutineSlot(slotDay, resolvedSlotSubjectId, slotTime || '09:00');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      onImportRoutineFile(file.name, text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Subjects Manager */}
      <section className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Subjects</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add subjects with optional mid-semester totals
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSample}
            className="min-h-[38px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sample</span>
          </button>
        </div>

        <form onSubmit={handleSubjectSubmit} className="space-y-3">
          <div>
            <label htmlFor="subject-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Subject name
            </label>
            <input
              id="subject-name"
              type="text"
              value={subName}
              onChange={(e) => setSubName(e.target.value)}
              placeholder="e.g. Data Structures"
              className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Color
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {SUBJECT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setSubColor(hex)}
                  aria-label={`Select color ${hex}`}
                  aria-pressed={subColor === hex}
                  className={`h-8 w-8 rounded-full transition-transform ${
                    subColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900 scale-110' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="init-att" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Initial attended
              </label>
              <input
                id="init-att"
                type="number"
                min={0}
                inputMode="numeric"
                value={initAtt}
                onChange={(e) => setInitAtt(e.target.value)}
                className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="init-tot" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Initial held
              </label>
              <input
                id="init-tot"
                type="number"
                min={0}
                inputMode="numeric"
                value={initTot}
                onChange={(e) => setInitTot(e.target.value)}
                className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Subject</span>
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Your subjects ({state.subjects.length})
          </h3>
          {state.subjects.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
              No subjects added yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.subjects.map((sub) => (
                <div key={sub.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sub.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        Initial {sub.initialAttended}/{sub.initialTotal}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteSubject(sub.id, sub.name)}
                    aria-label={`Delete ${sub.name}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Weekly Timetable Manager */}
      <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Weekly Routine</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Automatically populates Today and every date on your Calendar
          </p>
        </div>

        <form onSubmit={handleSlotSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-4">
            <label htmlFor="slot-day" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Day
            </label>
            <select
              id="slot-day"
              value={slotDay}
              onChange={(e) => setSlotDay(e.target.value)}
              className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {DAY_ORDER.map((d) => (
                <option key={d} value={d}>
                  {DAY_NAMES[Number(d)]}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="slot-subject" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Subject
            </label>
            <select
              id="slot-subject"
              value={resolvedSlotSubjectId}
              onChange={(e) => setSlotSubjectId(e.target.value)}
              disabled={state.subjects.length === 0}
              className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {state.subjects.length === 0 ? (
                <option value="">Add a subject first</option>
              ) : (
                state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="slot-time" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Time
            </label>
            <input
              id="slot-time"
              type="time"
              value={slotTime}
              onChange={(e) => setSlotTime(e.target.value)}
              className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            disabled={state.subjects.length === 0}
            className="sm:col-span-12 min-h-[44px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            <span>Add to Weekly Routine</span>
          </button>
        </form>

        {/* CSV/JSON Import */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Bulk import:</span>{' '}
            CSV (<span className="font-mono-num">Day,Subject,Time</span>) or JSON timetable
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('routine-template.csv', generateSampleCSV(), 'text/csv')}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
          </div>
        </div>

        {/* Grouped timetable list */}
        <div className="space-y-4 pt-2">
          {DAY_ORDER.every((d) => (state.routine[d] || []).length === 0) ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40">
              No weekly classes scheduled yet. Add a slot above or upload a CSV timetable.
            </p>
          ) : (
            DAY_ORDER.map((day) => {
              const slots = state.routine[day] || [];
              if (slots.length === 0) return null;
              return (
                <div key={day}>
                  <h3 className="text-xs font-bold text-indigo-600 dark:text-indigo-400 mb-2">
                    {DAY_NAMES[Number(day)]}
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 px-3.5">
                    {slots.map((slot) => {
                      const sub = state.subjects.find((s) => s.id === slot.subjectId);
                      if (!sub) return null;
                      return (
                        <div key={slot.id} className="py-2 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: sub.color }}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                              {formatTime12h(slot.time)}
                            </span>
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {sub.name}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteRoutineSlot(day, slot.id)}
                            aria-label={`Remove ${sub.name} on ${DAY_NAMES[Number(day)]}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};

import React, { useRef } from 'react';
import {
  Sun,
  Moon,
  Download,
  Upload,
  Trash2,
  ShieldCheck,
  LogOut,
  UserRound,
  Cloud,
  RefreshCw,
} from 'lucide-react';
import type { AppSettings, AttendanceState } from '../../types/attendance';
import type { AuthSession } from '../../types/auth';
import { downloadTextFile, getTodayStr } from '../../utils/attendance';
import { PWAInstallButton } from '../PWAInstallButton';

interface SettingsViewProps {
  session: AuthSession;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  state: AttendanceState;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onImportBackup: (content: string) => void;
  onRequestReset: () => void;
  onSyncNow: () => void;
  onLogout: () => void;
}

const CUTOFF_PRESETS = [65, 75, 80, 85];

export const SettingsView: React.FC<SettingsViewProps> = ({
  session,
  syncStatus,
  state,
  settings,
  onUpdateSettings,
  onImportBackup,
  onRequestReset,
  onSyncNow,
  onLogout,
}) => {
  const backupInputRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const payload = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        ...state,
      },
      null,
      2
    );
    downloadTextFile(`attendance-backup-${getTodayStr()}.json`, payload, 'application/json');
  };

  const handleBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      onImportBackup(text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Install & Appearance */}
      <div className="lg:col-span-6 space-y-6">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Android App
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Install to your home screen for full-screen launch and offline access.
            </p>
          </div>
          <PWAInstallButton variant="full" />
        </section>

        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Preferences</h2>

          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Your name (optional)
            </label>
            <input
              id="profile-name"
              type="text"
              value={settings.displayName}
              onChange={(e) => onUpdateSettings({ displayName: e.target.value })}
              placeholder="e.g. Aarav"
              className="min-h-[44px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Theme
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                aria-pressed={settings.theme === 'light'}
                className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                aria-pressed={settings.theme === 'dark'}
                className={`min-h-[42px] rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                  settings.theme === 'dark'
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label htmlFor="cutoff-slider" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Attendance cutoff target
              </label>
              <span className="text-sm font-bold font-mono-num text-indigo-600 dark:text-indigo-400">
                {settings.cutoffPct}%
              </span>
            </div>
            <input
              id="cutoff-slider"
              type="range"
              min={50}
              max={95}
              step={1}
              value={settings.cutoffPct}
              onChange={(e) => onUpdateSettings({ cutoffPct: Number(e.target.value) })}
              className="w-full accent-indigo-600"
            />
            <div className="mt-2.5 flex items-center gap-2">
              {CUTOFF_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateSettings({ cutoffPct: preset })}
                  className={`min-h-[36px] flex-1 rounded-lg text-xs font-semibold font-mono-num border transition-colors ${
                    settings.cutoffPct === preset
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Skip cutoff warning
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Ask before marking Skip if it drops below {settings.cutoffPct}%
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.skipWarningEnabled}
              onClick={() =>
                onUpdateSettings({ skipWarningEnabled: !settings.skipWarningEnabled })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                settings.skipWarningEnabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  settings.skipWarningEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </section>
      </div>

      {/* Account, Data & Backup */}
      <div className="lg:col-span-6 space-y-6">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-11 w-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <UserRound className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {session.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
                  {session.phone}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Log out</span>
            </button>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud
                className={`w-4 h-4 shrink-0 ${
                  session.mode === 'cloud'
                    ? syncStatus === 'error'
                      ? 'text-rose-500'
                      : 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {session.mode === 'cloud'
                    ? syncStatus === 'syncing'
                      ? 'Syncing with cloud...'
                      : syncStatus === 'error'
                        ? 'Sync paused — retrying'
                        : syncStatus === 'offline'
                          ? 'Offline · saved on device'
                          : 'Cloud Synced · Android & PC'
                    : 'Local only · this device'}
                </div>
                {session.email && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {session.email}
                  </div>
                )}
              </div>
            </div>

            {session.mode === 'cloud' && (
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing'}
                className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {session.mode === 'cloud'
              ? 'Changes automatically sync between your Android phone and PC when you are online.'
              : 'Log out and choose Continue with Google to enable automatic sync between Android and PC.'}
          </p>
        </section>

        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Backup & Storage
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                All attendance records stay privately on this device and work offline. Export a
                JSON backup anytime to move to another phone.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[46px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Export JSON</span>
            </button>

            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              onChange={handleBackupFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="min-h-[46px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Import JSON</span>
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onRequestReset}
              className="w-full min-h-[46px] px-4 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-rose-700 dark:text-rose-400 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Reset All Data</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

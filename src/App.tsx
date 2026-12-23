/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  LayoutGrid,
  Settings,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { auth } from './firebase';
import type {
  AppSettings,
  AttendanceState,
  AttendanceStatus,
  SkipImpact,
  TabId,
} from './types/attendance';
import type { AuthSession } from './types/auth';
import {
  checkSkipImpact,
  createEmptyState,
  createSampleSemester,
  getDaySchedule,
  getTodayStr,
  normalizeState,
  parseRoutineFile,
  uid,
} from './utils/attendance';
import {
  loadAppSettings,
  loadAttendanceState,
  loadGlobalTheme,
  migrateLegacyDataToAccount,
  saveAppSettings,
  saveAttendanceState,
  saveGlobalTheme,
} from './utils/storage';
import {
  clearActiveSession,
  loadActiveSession,
  updateAccountDisplayName,
} from './utils/auth';
import {
  fetchCloudAttendance,
  fetchCloudSettings,
  saveCloudAttendance,
  saveCloudSettings,
  signOutGoogle,
  subscribeCloudAttendance,
  subscribeCloudSettings,
  updateCloudProfileName,
} from './utils/cloudSync';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { AuthScreen } from './components/AuthScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BottomSheetModal } from './components/BottomSheetModal';
import { TodayView } from './components/views/TodayView';
import { CalendarView } from './components/views/CalendarView';
import { RoutineView } from './components/views/RoutineView';
import { HolidaysView } from './components/views/HolidaysView';
import { SettingsView } from './components/views/SettingsView';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'Today', icon: ClipboardCheck },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'routine', label: 'Routine', icon: LayoutGrid },
  { id: 'holidays', label: 'Holidays', icon: CalendarOff },
  { id: 'settings', label: 'Settings', icon: Settings },
];

type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
  undoAction?: () => void;
}

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
}

interface SkipModalState {
  impact: SkipImpact;
  onConfirmSkip?: () => void;
}

function stableStringify(obj: unknown): string {
  try {
    return JSON.stringify(obj);
  } catch {
    return '';
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [session, setSession] = useState<AuthSession | null>(() => loadActiveSession());
  const [globalTheme, setGlobalTheme] = useState<'light' | 'dark'>(() => loadGlobalTheme());
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');

  const [state, setState] = useState<AttendanceState>(() => {
    const active = loadActiveSession();
    return active ? loadAttendanceState(active.accountId) : createEmptyState();
  });
  const [settings, setSettings] = useState<AppSettings>(() => {
    const active = loadActiveSession();
    if (!active) {
      return {
        displayName: '',
        cutoffPct: 75,
        theme: loadGlobalTheme(),
        skipWarningEnabled: true,
      };
    }
    const loaded = loadAppSettings(active.accountId);
    return {
      ...loaded,
      displayName: loaded.displayName || active.name,
    };
  });

  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [activeDate, setActiveDate] = useState<string>(() => getTodayStr());

  const [skipModal, setSkipModal] = useState<SkipModalState | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Refs to prevent echoing incoming Firestore snapshots back to Firestore
  const lastRemoteStateSigRef = useRef<string>('');
  const lastRemoteSettingsSigRef = useRef<string>('');
  const initialHydratedUidRef = useRef<string | null>(null);
  const stateDebounceRef = useRef<number | null>(null);
  const settingsDebounceRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: ToastState['tone'] = 'info', undoAction?: () => void) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, tone, undoAction });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, undoAction ? 4500 : 2800);
    },
    []
  );

  // Subscribe to Firebase Auth readiness
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setGoogleUser(user);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Track offline state in sync indicator
  useEffect(() => {
    if (!session || session.mode !== 'cloud') return;
    if (!isOnline) {
      setSyncStatus('offline');
    } else if (syncStatus === 'offline') {
      setSyncStatus('synced');
    }
  }, [isOnline, session, syncStatus]);

  // Sync theme class + Android status bar theme-color
  const activeTheme = session ? settings.theme : globalTheme;
  useEffect(() => {
    saveGlobalTheme(activeTheme);
    const root = document.documentElement;
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.getElementById('theme-color-meta');
    if (meta) {
      meta.setAttribute('content', activeTheme === 'dark' ? '#0b1120' : '#4f46e5');
    }
  }, [activeTheme]);

  // Persist local cache immediately on every change
  useEffect(() => {
    if (!session) return;
    const ok = saveAttendanceState(state, session.accountId);
    if (!ok) {
      showToast('Device storage is full. Export a JSON backup.', 'error');
    }
  }, [state, session, showToast]);

  useEffect(() => {
    if (!session) return;
    saveAppSettings(settings, session.accountId);
  }, [settings, session]);

  // Real-time cloud listeners when signed into a cloud-synced session
  const cloudUid =
    authReady && session?.mode === 'cloud' && googleUser?.uid === session.accountId
      ? googleUser.uid
      : null;

  useEffect(() => {
    if (!cloudUid) return;
    let active = true;

    const hydrateAndListen = async () => {
      setSyncStatus('syncing');
      try {
        const [remoteState, remoteSettings] = await Promise.all([
          fetchCloudAttendance(cloudUid),
          fetchCloudSettings(cloudUid),
        ]);
        if (!active) return;

        if (remoteState) {
          const sig = stableStringify(remoteState);
          lastRemoteStateSigRef.current = sig;
          setState(remoteState);
        } else {
          // First-time cloud setup: push any existing local subjects/records up to Firestore
          const localInitial = loadAttendanceState(cloudUid);
          lastRemoteStateSigRef.current = stableStringify(localInitial);
          await saveCloudAttendance(cloudUid, localInitial);
        }

        if (remoteSettings) {
          const sig = stableStringify(remoteSettings);
          lastRemoteSettingsSigRef.current = sig;
          setSettings(remoteSettings);
        } else {
          const localSettings = loadAppSettings(cloudUid);
          const merged: AppSettings = {
            ...localSettings,
            displayName: localSettings.displayName || session?.name || '',
          };
          lastRemoteSettingsSigRef.current = stableStringify(merged);
          await saveCloudSettings(cloudUid, merged);
        }

        initialHydratedUidRef.current = cloudUid;
        if (active) setSyncStatus('synced');
      } catch (err) {
        console.error('Initial cloud sync failed:', err);
        if (active) setSyncStatus(isOnline ? 'error' : 'offline');
      }
    };

    void hydrateAndListen();

    const unsubAttendance = subscribeCloudAttendance(
      cloudUid,
      (remoteState) => {
        const sig = stableStringify(remoteState);
        if (sig === lastRemoteStateSigRef.current) return;
        lastRemoteStateSigRef.current = sig;
        setState(remoteState);
        setSyncStatus('synced');
      },
      (err) => {
        console.error('Cloud attendance listener error:', err);
        setSyncStatus('error');
      }
    );

    const unsubSettings = subscribeCloudSettings(
      cloudUid,
      (remoteSettings) => {
        const sig = stableStringify(remoteSettings);
        if (sig === lastRemoteSettingsSigRef.current) return;
        lastRemoteSettingsSigRef.current = sig;
        setSettings(remoteSettings);
        setSyncStatus('synced');
      },
      (err) => {
        console.error('Cloud settings listener error:', err);
        setSyncStatus('error');
      }
    );

    return () => {
      active = false;
      unsubAttendance();
      unsubSettings();
    };
  }, [cloudUid, session?.name, isOnline]);

  // Debounced cloud write when attendance state changes locally
  useEffect(() => {
    if (!cloudUid || initialHydratedUidRef.current !== cloudUid) return;
    const sig = stableStringify(state);
    if (sig === lastRemoteStateSigRef.current) return;

    if (stateDebounceRef.current) window.clearTimeout(stateDebounceRef.current);
    stateDebounceRef.current = window.setTimeout(() => {
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      saveCloudAttendance(cloudUid, state)
        .then(() => {
          lastRemoteStateSigRef.current = sig;
          setSyncStatus('synced');
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }, 1000);

    return () => {
      if (stateDebounceRef.current) window.clearTimeout(stateDebounceRef.current);
    };
  }, [state, cloudUid]);

  // Debounced cloud write when settings change locally
  useEffect(() => {
    if (!cloudUid || initialHydratedUidRef.current !== cloudUid) return;
    const sig = stableStringify(settings);
    if (sig === lastRemoteSettingsSigRef.current) return;

    if (settingsDebounceRef.current) window.clearTimeout(settingsDebounceRef.current);
    settingsDebounceRef.current = window.setTimeout(() => {
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      saveCloudSettings(cloudUid, settings)
        .then(() => {
          lastRemoteSettingsSigRef.current = sig;
          setSyncStatus('synced');
        })
        .catch(() => {
          setSyncStatus('error');
        });
    }, 1000);

    return () => {
      if (settingsDebounceRef.current) window.clearTimeout(settingsDebounceRef.current);
    };
  }, [settings, cloudUid]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (stateDebounceRef.current) window.clearTimeout(stateDebounceRef.current);
      if (settingsDebounceRef.current) window.clearTimeout(settingsDebounceRef.current);
    };
  }, []);

  const handleSyncNow = useCallback(async () => {
    if (!cloudUid) return;
    setSyncStatus('syncing');
    try {
      await Promise.all([
        saveCloudAttendance(cloudUid, state),
        saveCloudSettings(cloudUid, settings),
      ]);
      lastRemoteStateSigRef.current = stableStringify(state);
      lastRemoteSettingsSigRef.current = stableStringify(settings);
      setSyncStatus('synced');
      showToast('Synced with cloud', 'success');
    } catch {
      setSyncStatus(navigator.onLine ? 'error' : 'offline');
      showToast('Could not sync right now. Saved on device.', 'error');
    }
  }, [cloudUid, state, settings, showToast]);

  const handleAuthenticated = useCallback(
    (nextSession: AuthSession, isFirstAccount: boolean) => {
      if (isFirstAccount) {
        migrateLegacyDataToAccount(nextSession.accountId);
      }
      initialHydratedUidRef.current = null;
      lastRemoteStateSigRef.current = '';
      lastRemoteSettingsSigRef.current = '';
      const nextState = loadAttendanceState(nextSession.accountId);
      const loadedSettings = loadAppSettings(nextSession.accountId);
      setSession(nextSession);
      setState(nextState);
      setSettings({
        ...loadedSettings,
        displayName: loadedSettings.displayName || nextSession.name,
        theme: loadedSettings.theme || globalTheme,
      });
      setActiveTab('today');
      setActiveDate(getTodayStr());
      showToast(
        nextSession.mode === 'cloud'
          ? `Cloud sync active for ${nextSession.name}`
          : `Signed in as ${nextSession.name}`,
        'success'
      );
    },
    [globalTheme, showToast]
  );

  const handleLogout = useCallback(() => {
    const wasCloud = session?.mode === 'cloud';
    clearActiveSession();
    initialHydratedUidRef.current = null;
    lastRemoteStateSigRef.current = '';
    lastRemoteSettingsSigRef.current = '';
    setGlobalTheme(settings.theme);
    setSession(null);
    setState(createEmptyState());
    setSyncStatus('idle');
    setSkipModal(null);
    setConfirmDialog(null);
    setActiveTab('today');
    if (wasCloud) {
      void signOutGoogle();
    }
  }, [session?.mode, settings.theme]);

  const handleToggleAuthTheme = useCallback(() => {
    setGlobalTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        if (partial.theme) {
          setGlobalTheme(partial.theme);
        }
        return next;
      });
      if (session && typeof partial.displayName === 'string' && partial.displayName.trim()) {
        const trimmed = partial.displayName.trim().slice(0, 60);
        if (session.mode === 'cloud' && cloudUid && trimmed.length >= 2) {
          void updateCloudProfileName(cloudUid, trimmed).catch(() => {});
        } else if (session.mode === 'local') {
          updateAccountDisplayName(session.accountId, trimmed);
        }
        setSession((prev) => (prev ? { ...prev, name: trimmed } : prev));
      }
    },
    [session, cloudUid]
  );

  const commitClassStatus = useCallback(
    (
      dateStr: string,
      routineSlotId: string,
      subjectId: string,
      time: string,
      status: AttendanceStatus,
      isExtra: boolean
    ) => {
      setState((prev) => {
        const existingRec = prev.records[dateStr] || { isHoliday: false, entries: [] };
        const nextEntries = [...(existingRec.entries || [])];
        const idx = nextEntries.findIndex((e) => e.routineSlotId === routineSlotId);

        if (status === 'pending') {
          if (idx >= 0) {
            if (isExtra) {
              nextEntries[idx] = { ...nextEntries[idx], status: 'pending' };
            } else {
              nextEntries.splice(idx, 1);
            }
          }
        } else if (idx >= 0) {
          nextEntries[idx] = { ...nextEntries[idx], status };
        } else {
          nextEntries.push({ routineSlotId, subjectId, time, status, isExtra });
        }

        return {
          ...prev,
          records: {
            ...prev.records,
            [dateStr]: {
              isHoliday: status === 'cancelled' ? existingRec.isHoliday : false,
              entries: nextEntries,
            },
          },
        };
      });
    },
    []
  );

  const handleSetClassStatus = useCallback(
    (
      dateStr: string,
      routineSlotId: string,
      subjectId: string,
      time: string,
      status: AttendanceStatus,
      isExtra: boolean
    ) => {
      if (status === 'skipped' && settings.skipWarningEnabled) {
        const impact = checkSkipImpact(state, subjectId, settings.cutoffPct);
        if (impact && impact.willBeBelow) {
          setSkipModal({
            impact,
            onConfirmSkip: () => {
              commitClassStatus(dateStr, routineSlotId, subjectId, time, 'skipped', isExtra);
              showToast(`Marked ${impact.subject.name} skipped`, 'info');
            },
          });
          return;
        }
      }

      commitClassStatus(dateStr, routineSlotId, subjectId, time, status, isExtra);
    },
    [state, settings.skipWarningEnabled, settings.cutoffPct, commitClassStatus, showToast]
  );

  const handleRemoveExtra = useCallback(
    (dateStr: string, routineSlotId: string) => {
      const prevState = state;
      setState((prev) => {
        const rec = prev.records[dateStr];
        if (!rec) return prev;
        return {
          ...prev,
          records: {
            ...prev.records,
            [dateStr]: {
              ...rec,
              entries: rec.entries.filter((e) => e.routineSlotId !== routineSlotId),
            },
          },
        };
      });
      showToast('Extra class removed', 'info', () => setState(prevState));
    },
    [state, showToast]
  );

  const handleToggleHoliday = useCallback(
    (dateStr: string) => {
      const prevState = state;
      const sched = getDaySchedule(state, dateStr);
      const nextIsHoliday = !sched.isHoliday;

      setState((prev) => {
        const existingRec = prev.records[dateStr] || { isHoliday: false, entries: [] };
        const nextEntries = [...(existingRec.entries || [])];

        if (nextIsHoliday) {
          for (const item of sched.items) {
            const idx = nextEntries.findIndex((e) => e.routineSlotId === item.routineSlotId);
            if (idx >= 0) {
              nextEntries[idx] = { ...nextEntries[idx], status: 'cancelled' };
            } else {
              nextEntries.push({
                routineSlotId: item.routineSlotId,
                subjectId: item.subjectId,
                time: item.time,
                status: 'cancelled',
                isExtra: item.isExtra,
              });
            }
          }
        } else {
          for (let i = nextEntries.length - 1; i >= 0; i--) {
            if (nextEntries[i].status === 'cancelled') {
              if (nextEntries[i].isExtra) {
                nextEntries[i] = { ...nextEntries[i], status: 'pending' };
              } else {
                nextEntries.splice(i, 1);
              }
            }
          }
        }

        return {
          ...prev,
          records: {
            ...prev.records,
            [dateStr]: { isHoliday: nextIsHoliday, entries: nextEntries },
          },
        };
      });

      showToast(
        nextIsHoliday ? 'Marked day as holiday' : 'Holiday removed',
        'success',
        () => setState(prevState)
      );
    },
    [state, showToast]
  );

  const handleRestoreCancelledClass = useCallback(
    (dateStr: string, routineSlotId: string) => {
      setState((prev) => {
        const rec = prev.records[dateStr];
        if (!rec) return prev;
        const nextEntries = rec.entries
          .filter((e) => {
            if (e.routineSlotId !== routineSlotId) return true;
            return e.isExtra;
          })
          .map((e) =>
            e.routineSlotId === routineSlotId ? { ...e, status: 'pending' as const } : e
          );

        return {
          ...prev,
          records: {
            ...prev.records,
            [dateStr]: { ...rec, entries: nextEntries },
          },
        };
      });
      showToast('Class restored', 'success');
    },
    [showToast]
  );

  const handleAddExtraClass = useCallback(
    (dateStr: string, subjectId: string, time: string) => {
      setState((prev) => {
        const rec = prev.records[dateStr] || { isHoliday: false, entries: [] };
        return {
          ...prev,
          records: {
            ...prev.records,
            [dateStr]: {
              isHoliday: false,
              entries: [
                ...rec.entries,
                { routineSlotId: `extra_${uid()}`, subjectId, time, status: 'pending', isExtra: true },
              ],
            },
          },
        };
      });
      showToast('Extra class added', 'success');
    },
    [showToast]
  );

  const handleSimulateSkip = useCallback(
    (subjectId: string) => {
      const impact = checkSkipImpact(state, subjectId, settings.cutoffPct);
      if (!impact) return;
      if (impact.willBeBelow) {
        setSkipModal({ impact });
      } else {
        showToast(
          `Safe to skip ${impact.subject.name} — drops to ${impact.newPct.toFixed(1)}%`,
          'success'
        );
      }
    },
    [state, settings.cutoffPct, showToast]
  );

  const handleAddSubject = useCallback(
    (name: string, color: string, initialAttended: number, initialTotal: number) => {
      setState((prev) => ({
        ...prev,
        subjects: [...prev.subjects, { id: uid(), name, color, initialAttended, initialTotal }],
      }));
      showToast(`Added ${name}`, 'success');
    },
    [showToast]
  );

  const handleRequestDeleteSubject = useCallback(
    (subjectId: string, name: string) => {
      setConfirmDialog({
        title: `Delete ${name}?`,
        description:
          'This removes the subject and its weekly routine slots from your timetable.',
        confirmLabel: 'Delete Subject',
        onConfirm: () => {
          const prevState = state;
          setState((prev) => {
            const nextRoutine: AttendanceState['routine'] = {};
            for (const day of Object.keys(prev.routine)) {
              nextRoutine[day] = (prev.routine[day] || []).filter(
                (slot) => slot.subjectId !== subjectId
              );
            }
            return {
              ...prev,
              subjects: prev.subjects.filter((s) => s.id !== subjectId),
              routine: nextRoutine,
            };
          });
          setConfirmDialog(null);
          showToast(`Deleted ${name}`, 'info', () => setState(prevState));
        },
      });
    },
    [state, showToast]
  );

  const handleAddRoutineSlot = useCallback(
    (day: string, subjectId: string, time: string) => {
      setState((prev) => ({
        ...prev,
        routine: {
          ...prev.routine,
          [day]: [...(prev.routine[day] || []), { id: uid(), subjectId, time }].sort((a, b) =>
            a.time.localeCompare(b.time)
          ),
        },
      }));
      showToast('Added to routine', 'success');
    },
    [showToast]
  );

  const handleDeleteRoutineSlot = useCallback(
    (day: string, slotId: string) => {
      const prevState = state;
      setState((prev) => ({
        ...prev,
        routine: {
          ...prev.routine,
          [day]: (prev.routine[day] || []).filter((s) => s.id !== slotId),
        },
      }));
      showToast('Removed slot', 'info', () => setState(prevState));
    },
    [state, showToast]
  );

  const handleImportRoutineFile = useCallback(
    (fileName: string, content: string) => {
      try {
        const result = parseRoutineFile(fileName, content, state);
        setState(result.state);
        showToast(
          `Imported ${result.addedCount} routine slot${result.addedCount === 1 ? '' : 's'}`,
          'success'
        );
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not read routine file.',
          'error'
        );
      }
    },
    [state, showToast]
  );

  const handleLoadSample = useCallback(() => {
    const prevState = state;
    const sample = createSampleSemester();
    setState(sample);
    setActiveTab('today');
    showToast('Sample semester loaded', 'success', () => setState(prevState));
  }, [state, showToast]);

  const handleImportBackup = useCallback(
    (content: string) => {
      try {
        const parsed = JSON.parse(content);
        if (!parsed || !Array.isArray(parsed.subjects) || !parsed.routine || !parsed.records) {
          throw new Error('Invalid backup format.');
        }
        const prevState = state;
        setState(normalizeState(parsed));
        showToast('Backup restored successfully', 'success', () => setState(prevState));
      } catch {
        showToast('Invalid JSON backup file.', 'error');
      }
    },
    [state, showToast]
  );

  const handleRequestReset = useCallback(() => {
    setConfirmDialog({
      title: 'Reset all attendance data?',
      description:
        'This clears every subject, routine slot, and attendance record for this account.',
      confirmLabel: 'Reset Data',
      onConfirm: () => {
        const prevState = state;
        setState(createEmptyState());
        setConfirmDialog(null);
        setActiveTab('today');
        showToast('All data cleared', 'info', () => setState(prevState));
      },
    });
  }, [state, showToast]);

  // Show Login / Cloud Sync / Forgot PIN screen when signed out
  if (!session) {
    return (
      <>
        <AuthScreen
          theme={globalTheme}
          googleUser={googleUser}
          onToggleTheme={handleToggleAuthTheme}
          onAuthenticated={handleAuthenticated}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Compact sticky top header (56px mobile, 3-zone desktop contract) */}
      <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/85 dark:bg-[#0b1120]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 pt-safe">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Attendance Tracker
          </button>

          {/* Zone 2: Desktop navigation links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    isActive
                      ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action (Install button when applicable) */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </header>

      {/* Main scrollable content area */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10">
        {activeTab === 'today' && (
          <TodayView
            state={state}
            settings={settings}
            activeDate={activeDate}
            onSelectDate={setActiveDate}
            onSetClassStatus={handleSetClassStatus}
            onRemoveExtra={handleRemoveExtra}
            onToggleHoliday={handleToggleHoliday}
            onSimulateSkip={handleSimulateSkip}
            onGoToRoutine={() => setActiveTab('routine')}
            onLoadSample={handleLoadSample}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            state={state}
            selectedDate={activeDate}
            onSelectDate={setActiveDate}
            onSetClassStatus={handleSetClassStatus}
            onRemoveExtra={handleRemoveExtra}
            onToggleHoliday={handleToggleHoliday}
            onAddExtraClass={handleAddExtraClass}
          />
        )}

        {activeTab === 'routine' && (
          <RoutineView
            state={state}
            onAddSubject={handleAddSubject}
            onRequestDeleteSubject={handleRequestDeleteSubject}
            onAddRoutineSlot={handleAddRoutineSlot}
            onDeleteRoutineSlot={handleDeleteRoutineSlot}
            onImportRoutineFile={handleImportRoutineFile}
            onLoadSample={handleLoadSample}
            onShowToast={(msg, tone) => showToast(msg, tone)}
          />
        )}

        {activeTab === 'holidays' && (
          <HolidaysView
            state={state}
            cutoffPct={settings.cutoffPct}
            onRestoreHoliday={handleToggleHoliday}
            onRestoreCancelledClass={handleRestoreCancelledClass}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            session={session}
            syncStatus={syncStatus}
            state={state}
            settings={settings}
            onUpdateSettings={updateSettings}
            onImportBackup={handleImportBackup}
            onRequestReset={handleRequestReset}
            onSyncNow={() => void handleSyncNow()}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Android-style fixed Bottom Navigation Bar (hidden on lg desktop) */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors active:scale-95 ${
                  isActive
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Offline status indicator */}
      <OfflineIndicator />

      {/* Transient toast with optional Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] animate-sheet-up"
        >
          <div
            className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium shadow-xl ${
              toast.tone === 'error'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
            }`}
          >
            {toast.tone === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            )}
            {toast.tone === 'error' && <AlertTriangle className="w-4 h-4 shrink-0" />}
            <span className="truncate">{toast.message}</span>
            {toast.undoAction && (
              <button
                type="button"
                onClick={() => {
                  toast.undoAction?.();
                  setToast(null);
                }}
                className="ml-1 inline-flex items-center gap-1 text-indigo-300 dark:text-indigo-700 font-semibold whitespace-nowrap shrink-0 hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Skip Cutoff Warning Bottom Sheet */}
      <BottomSheetModal
        open={!!skipModal}
        onClose={() => setSkipModal(null)}
        title={`Below ${settings.cutoffPct}% Cutoff Warning`}
      >
        {skipModal && (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {skipModal.impact.subject.name}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Skipping the next class drops you below your {skipModal.impact.cutoffPct}% target.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-4 space-y-2 text-sm text-rose-900 dark:text-rose-200">
              <div className="flex items-center justify-between gap-2">
                <span>Current</span>
                <span className="font-mono-num font-semibold">
                  {skipModal.impact.stats.pct === null
                    ? '—'
                    : `${skipModal.impact.stats.pct.toFixed(1)}% (${skipModal.impact.stats.attended}/${skipModal.impact.stats.total})`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>If skipped</span>
                <span className="font-mono-num font-bold">
                  {skipModal.impact.newPct.toFixed(1)}% ({skipModal.impact.newAttended}/{skipModal.impact.newTotal})
                </span>
              </div>
              <div className="pt-2 border-t border-rose-200/80 dark:border-rose-900/60 text-xs">
                You will need to attend{' '}
                <strong className="font-mono-num">
                  {skipModal.impact.recoverAfterSkip} consecutive class
                  {skipModal.impact.recoverAfterSkip === 1 ? '' : 'es'}
                </strong>{' '}
                to recover to {skipModal.impact.cutoffPct}%.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSkipModal(null)}
                className="min-h-[46px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold transition-colors"
              >
                {skipModal.onConfirmSkip ? "Don't Skip" : 'Close'}
              </button>
              {skipModal.onConfirmSkip ? (
                <button
                  type="button"
                  onClick={() => {
                    const fn = skipModal.onConfirmSkip;
                    setSkipModal(null);
                    fn?.();
                  }}
                  className="min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
                >
                  Skip Anyway
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSkipModal(null)}
                  className="min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors"
                >
                  Got It
                </button>
              )}
            </div>
          </div>
        )}
      </BottomSheetModal>

      {/* In-app Confirmation Bottom Sheet (replaces window.confirm) */}
      <BottomSheetModal
        open={!!confirmDialog}
        onClose={() => setConfirmDialog(null)}
        title={confirmDialog?.title || 'Confirm'}
      >
        {confirmDialog && (
          <div className="space-y-5">
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmDialog.description}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="min-h-[46px] rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className="min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </BottomSheetModal>
    </div>
  );
}

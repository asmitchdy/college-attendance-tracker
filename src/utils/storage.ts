import type { AppSettings, AttendanceState } from '../types/attendance';
import { createEmptyState, normalizeState } from './attendance';

const LEGACY_STATE_KEY = 'attendance_tracker_pwa_state_v1';
const LEGACY_SETTINGS_KEY = 'attendance_tracker_pwa_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  displayName: '',
  cutoffPct: 75,
  theme: 'light',
  skipWarningEnabled: true,
};

function stateKeyFor(accountId: string): string {
  return `${LEGACY_STATE_KEY}_${accountId}`;
}

function settingsKeyFor(accountId: string): string {
  return `${LEGACY_SETTINGS_KEY}_${accountId}`;
}

export function migrateLegacyDataToAccount(accountId: string): void {
  try {
    const existingAccountState = localStorage.getItem(stateKeyFor(accountId));
    const legacyState = localStorage.getItem(LEGACY_STATE_KEY);
    if (!existingAccountState && legacyState) {
      localStorage.setItem(stateKeyFor(accountId), legacyState);
      localStorage.removeItem(LEGACY_STATE_KEY);
    }

    const existingAccountSettings = localStorage.getItem(settingsKeyFor(accountId));
    const legacySettings = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!existingAccountSettings && legacySettings) {
      localStorage.setItem(settingsKeyFor(accountId), legacySettings);
      localStorage.removeItem(LEGACY_SETTINGS_KEY);
    }
  } catch {
    // Ignore storage errors safely
  }
}

export function loadAttendanceState(accountId?: string): AttendanceState {
  try {
    const key = accountId ? stateKeyFor(accountId) : LEGACY_STATE_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return createEmptyState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return createEmptyState();
  }
}

export function saveAttendanceState(state: AttendanceState, accountId?: string): boolean {
  try {
    const key = accountId ? stateKeyFor(accountId) : LEGACY_STATE_KEY;
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadAppSettings(accountId?: string): AppSettings {
  try {
    const key = accountId ? settingsKeyFor(accountId) : LEGACY_SETTINGS_KEY;
    const raw = localStorage.getItem(key);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const cutoff = Number(parsed.cutoffPct);
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      cutoffPct: Number.isFinite(cutoff) && cutoff >= 50 && cutoff <= 95 ? Math.round(cutoff) : 75,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      skipWarningEnabled: parsed.skipWarningEnabled !== false,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings, accountId?: string): boolean {
  try {
    const key = accountId ? settingsKeyFor(accountId) : LEGACY_SETTINGS_KEY;
    localStorage.setItem(key, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadGlobalTheme(): 'light' | 'dark' {
  try {
    const raw = localStorage.getItem('attendance_tracker_pwa_theme_v1');
    return raw === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveGlobalTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem('attendance_tracker_pwa_theme_v1', theme);
  } catch {
    // Ignored
  }
}

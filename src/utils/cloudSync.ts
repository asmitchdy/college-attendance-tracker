import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import type { AppSettings, AttendanceState } from '../types/attendance';
import type { CloudUserProfile } from '../types/auth';
import { normalizeState } from './attendance';
import {
  createPinCredential,
  generateSecurePin,
  isValidPin,
  normalizePhone,
  verifyPinCredential,
} from './auth';

function profilePath(uid: string): string {
  return `users/${uid}`;
}

function attendancePath(uid: string): string {
  return `users/${uid}/data/attendance`;
}

function settingsPath(uid: string): string {
  return `users/${uid}/data/settings`;
}

function sanitizeAttendancePayload(uid: string, state: AttendanceState) {
  const cleanSubjects = state.subjects.slice(0, 40).map((s) => ({
    id: String(s.id).slice(0, 64),
    name: String(s.name).trim().slice(0, 80),
    color: String(s.color || '#4f46e5').slice(0, 20),
    initialAttended: Math.max(0, Number(s.initialAttended) || 0),
    initialTotal: Math.max(0, Number(s.initialTotal) || 0),
  }));

  const cleanRoutine: Record<string, { id: string; subjectId: string; time: string }[]> = {
    '0': [],
    '1': [],
    '2': [],
    '3': [],
    '4': [],
    '5': [],
    '6': [],
  };
  for (const day of Object.keys(cleanRoutine)) {
    const list = state.routine[day] || [];
    cleanRoutine[day] = list.slice(0, 20).map((slot) => ({
      id: String(slot.id).slice(0, 64),
      subjectId: String(slot.subjectId).slice(0, 64),
      time: String(slot.time || '09:00').slice(0, 10),
    }));
  }

  const recordEntries = Object.entries(state.records).slice(-1500);
  const cleanRecords: AttendanceState['records'] = {};
  for (const [dateStr, dayRec] of recordEntries) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !dayRec) continue;
    cleanRecords[dateStr] = {
      isHoliday: !!dayRec.isHoliday,
      entries: (dayRec.entries || []).slice(0, 25).map((e) => ({
        routineSlotId: String(e.routineSlotId).slice(0, 64),
        subjectId: String(e.subjectId).slice(0, 64),
        time: String(e.time || '09:00').slice(0, 10),
        status: e.status,
        isExtra: !!e.isExtra,
      })),
    };
  }

  return {
    ownerId: uid,
    subjects: cleanSubjects,
    routine: cleanRoutine,
    records: cleanRecords,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSettingsPayload(uid: string, settings: AppSettings) {
  const cutoff = Number(settings.cutoffPct);
  return {
    ownerId: uid,
    displayName: String(settings.displayName || '').trim().slice(0, 60),
    cutoffPct: Number.isFinite(cutoff) ? Math.min(95, Math.max(50, Math.round(cutoff))) : 75,
    theme: settings.theme === 'dark' ? 'dark' : 'light',
    skipWarningEnabled: settings.skipWarningEnabled !== false,
    updatedAt: serverTimestamp(),
  };
}

export async function signInWithGoogleForSync(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export async function fetchCloudProfile(uid: string): Promise<CloudUserProfile | null> {
  const path = profilePath(uid);
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ownerId: String(data.ownerId || uid),
      name: String(data.name || ''),
      phone: String(data.phone || ''),
      pinSalt: String(data.pinSalt || ''),
      pinHash: String(data.pinHash || ''),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCloudProfile(params: {
  uid: string;
  name: string;
  countryCode: string;
  phoneNumber: string;
  pin: string;
}): Promise<{ ok: true; profile: CloudUserProfile } | { ok: false; error: string }> {
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }
  const phone = normalizePhone(params.countryCode, params.phoneNumber);
  if (!phone) {
    return { ok: false, error: 'Enter a valid country code (e.g. +91) and phone number.' };
  }
  if (!isValidPin(params.pin)) {
    return { ok: false, error: 'PIN must be exactly 4 digits.' };
  }

  const credential = await createPinCredential(params.pin.trim());
  const path = profilePath(params.uid);
  try {
    await setDoc(doc(db, path), {
      ownerId: params.uid,
      name: cleanName,
      phone,
      pinSalt: credential.pinSalt,
      pinHash: credential.pinHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      profile: {
        ownerId: params.uid,
        name: cleanName,
        phone,
        pinSalt: credential.pinSalt,
        pinHash: credential.pinHash,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function verifyCloudLogin(params: {
  profile: CloudUserProfile;
  countryCode: string;
  phoneNumber: string;
  pin: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const phone = normalizePhone(params.countryCode, params.phoneNumber);
  if (!phone) {
    return { ok: false, error: 'Enter a valid country code and phone number.' };
  }
  if (phone !== params.profile.phone) {
    return { ok: false, error: 'That phone number does not match this synced Google account.' };
  }
  if (!isValidPin(params.pin)) {
    return { ok: false, error: 'Enter your 4-digit PIN.' };
  }
  const matched = await verifyPinCredential(
    params.pin.trim(),
    params.profile.pinSalt,
    params.profile.pinHash
  );
  if (!matched) {
    return { ok: false, error: 'Incorrect PIN. Try again or use Forgot PIN.' };
  }
  return { ok: true };
}

export async function resetCloudPin(params: {
  profile: CloudUserProfile;
  countryCode: string;
  phoneNumber: string;
  name: string;
  customPin?: string;
}): Promise<{ ok: true; newPin: string; profile: CloudUserProfile } | { ok: false; error: string }> {
  const phone = normalizePhone(params.countryCode, params.phoneNumber);
  if (!phone || phone !== params.profile.phone) {
    return { ok: false, error: 'Enter the phone number linked to this synced account.' };
  }
  const cleanName = params.name.trim().toLowerCase();
  if (!cleanName || cleanName !== params.profile.name.trim().toLowerCase()) {
    return { ok: false, error: 'The name does not match this synced account.' };
  }

  const newPin = params.customPin ? params.customPin.trim() : generateSecurePin();
  if (!isValidPin(newPin)) {
    return { ok: false, error: 'New PIN must be exactly 4 digits.' };
  }

  const credential = await createPinCredential(newPin);
  const path = profilePath(params.profile.ownerId);
  try {
    await updateDoc(doc(db, path), {
      pinSalt: credential.pinSalt,
      pinHash: credential.pinHash,
      updatedAt: serverTimestamp(),
    });
    return {
      ok: true,
      newPin,
      profile: {
        ...params.profile,
        pinSalt: credential.pinSalt,
        pinHash: credential.pinHash,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudProfileName(uid: string, name: string): Promise<void> {
  const trimmed = name.trim().slice(0, 60);
  if (trimmed.length < 2) return;
  const path = profilePath(uid);
  try {
    await updateDoc(doc(db, path), {
      name: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCloudAttendance(uid: string): Promise<AttendanceState | null> {
  const path = attendancePath(uid);
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    return normalizeState(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudAttendance(
  uid: string,
  state: AttendanceState
): Promise<void> {
  const path = attendancePath(uid);
  try {
    await setDoc(doc(db, path), sanitizeAttendancePayload(uid, state));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudSettings(uid: string): Promise<AppSettings | null> {
  const path = settingsPath(uid);
  try {
    const snap = await getDoc(doc(db, path));
    if (!snap.exists()) return null;
    const d = snap.data();
    const cutoff = Number(d.cutoffPct);
    return {
      displayName: typeof d.displayName === 'string' ? d.displayName : '',
      cutoffPct: Number.isFinite(cutoff) && cutoff >= 50 && cutoff <= 95 ? Math.round(cutoff) : 75,
      theme: d.theme === 'dark' ? 'dark' : 'light',
      skipWarningEnabled: d.skipWarningEnabled !== false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudSettings(uid: string, settings: AppSettings): Promise<void> {
  const path = settingsPath(uid);
  try {
    await setDoc(doc(db, path), sanitizeSettingsPayload(uid, settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCloudAttendance(
  uid: string,
  onData: (state: AttendanceState) => void,
  onError: (err: unknown) => void
): () => void {
  const path = attendancePath(uid);
  return onSnapshot(
    doc(db, path),
    (snap) => {
      if (!snap.exists()) return;
      onData(normalizeState(snap.data()));
    },
    (error) => {
      onError(error);
    }
  );
}

export function subscribeCloudSettings(
  uid: string,
  onData: (settings: AppSettings) => void,
  onError: (err: unknown) => void
): () => void {
  const path = settingsPath(uid);
  return onSnapshot(
    doc(db, path),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const cutoff = Number(d.cutoffPct);
      onData({
        displayName: typeof d.displayName === 'string' ? d.displayName : '',
        cutoffPct: Number.isFinite(cutoff) && cutoff >= 50 && cutoff <= 95 ? Math.round(cutoff) : 75,
        theme: d.theme === 'dark' ? 'dark' : 'light',
        skipWarningEnabled: d.skipWarningEnabled !== false,
      });
    },
    (error) => {
      onError(error);
    }
  );
}

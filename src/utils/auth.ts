import type { AuthSession, UserAccount } from '../types/auth';

const ACCOUNTS_KEY = 'attendance_tracker_pwa_accounts_v1';
const SESSION_KEY = 'attendance_tracker_pwa_session_v1';
const PBKDF2_ITERATIONS = 100000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function createAccountId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const arr = new Uint8Array(8);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSecurePin(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  const pin = 1000 + (buf[0] % 9000);
  return String(pin);
}

export function normalizePhone(countryCode: string, rawNumber: string): string | null {
  const code = countryCode.trim().replace(/\s+/g, '');
  const digits = rawNumber.replace(/\D/g, '');
  if (!/^\+\d{1,4}$/.test(code)) return null;
  if (digits.length < 7 || digits.length > 15) return null;
  const full = `${code}${digits}`;
  if (!/^\+[0-9]{8,19}$/.test(full)) return null;
  return full;
}

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

async function hashPinWithSalt(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  if (!crypto?.subtle) {
    throw new Error('Secure cryptography is unavailable in this browser context.');
  }
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToBase64(new Uint8Array(derived));
}

export async function createPinCredential(
  pin: string
): Promise<{ pinSalt: string; pinHash: string }> {
  const saltBuffer = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuffer);
  crypto.getRandomValues(salt);
  const pinHash = await hashPinWithSalt(pin, salt);
  return {
    pinSalt: bytesToBase64(salt),
    pinHash,
  };
}

export async function verifyPinCredential(
  pin: string,
  pinSalt: string,
  pinHash: string
): Promise<boolean> {
  const derivedHash = await hashPinWithSalt(pin, base64ToBytes(pinSalt));
  return constantTimeEqual(derivedHash, pinHash);
}

function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (a): a is UserAccount =>
        !!a &&
        typeof a.id === 'string' &&
        typeof a.phone === 'string' &&
        typeof a.name === 'string' &&
        typeof a.pinSalt === 'string' &&
        typeof a.pinHash === 'string'
    );
  } catch {
    return [];
  }
}

function saveAccounts(accounts: UserAccount[]): boolean {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (!parsed.accountId || !parsed.phone || !parsed.name) return null;
    const mode: 'cloud' | 'local' = parsed.mode === 'cloud' ? 'cloud' : 'local';
    if (mode === 'local') {
      const exists = loadAccounts().some((a) => a.id === parsed.accountId);
      if (!exists) return null;
    }
    return {
      accountId: parsed.accountId,
      phone: parsed.phone,
      name: parsed.name,
      mode,
      email: typeof parsed.email === 'string' ? parsed.email : undefined,
    };
  } catch {
    return null;
  }
}

export function saveActiveSession(session: AuthSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignored if storage quota unavailable
  }
}

export function clearActiveSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignored
  }
}

export function getAccountCount(): number {
  return loadAccounts().length;
}

export async function registerAccount(params: {
  name: string;
  countryCode: string;
  phoneNumber: string;
  pin: string;
}): Promise<{ ok: true; session: AuthSession; isFirstAccount: boolean } | { ok: false; error: string }> {
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter your name (at least 2 characters).' };
  }

  const phone = normalizePhone(params.countryCode, params.phoneNumber);
  if (!phone) {
    return { ok: false, error: 'Enter a valid country code (e.g. +91) and phone number.' };
  }

  const cleanPin = params.pin.trim();
  if (!isValidPin(cleanPin)) {
    return { ok: false, error: 'PIN must be exactly 4 digits.' };
  }

  const accounts = loadAccounts();
  if (accounts.some((a) => a.phone === phone)) {
    return {
      ok: false,
      error: 'An account with this phone number already exists. Switch to Login.',
    };
  }

  let credential: { pinSalt: string; pinHash: string };
  try {
    credential = await createPinCredential(cleanPin);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not securely save PIN.',
    };
  }

  const isFirstAccount = accounts.length === 0;
  const account: UserAccount = {
    id: createAccountId(),
    phone,
    name: cleanName,
    pinSalt: credential.pinSalt,
    pinHash: credential.pinHash,
    createdAt: new Date().toISOString(),
    failedAttempts: 0,
    lockUntil: 0,
  };

  if (!saveAccounts([...accounts, account])) {
    return { ok: false, error: 'Device storage is full. Clear space and try again.' };
  }

  const session: AuthSession = {
    accountId: account.id,
    phone: account.phone,
    name: account.name,
    mode: 'local',
  };
  saveActiveSession(session);
  return { ok: true, session, isFirstAccount };
}

export async function loginWithPin(params: {
  countryCode: string;
  phoneNumber: string;
  pin: string;
}): Promise<{ ok: true; session: AuthSession } | { ok: false; error: string }> {
  const phone = normalizePhone(params.countryCode, params.phoneNumber);
  if (!phone) {
    return { ok: false, error: 'Enter a valid country code and phone number.' };
  }

  const cleanPin = params.pin.trim();
  if (!isValidPin(cleanPin)) {
    return { ok: false, error: 'Enter your 4-digit PIN.' };
  }

  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => a.phone === phone);
  if (idx < 0) {
    return {
      ok: false,
      error: 'No account found for this phone number. Switch to Create Account.',
    };
  }

  const account = accounts[idx];
  const now = Date.now();
  if (account.lockUntil && account.lockUntil > now) {
    const secs = Math.ceil((account.lockUntil - now) / 1000);
    return {
      ok: false,
      error: `Too many incorrect tries. Please wait ${secs}s and try again.`,
    };
  }

  let matched = false;
  try {
    matched = await verifyPinCredential(cleanPin, account.pinSalt, account.pinHash);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify PIN on this browser.',
    };
  }

  if (!matched) {
    const nextFailed = (account.failedAttempts || 0) + 1;
    const shouldLock = nextFailed >= MAX_FAILED_ATTEMPTS;
    accounts[idx] = {
      ...account,
      failedAttempts: shouldLock ? 0 : nextFailed,
      lockUntil: shouldLock ? now + LOCK_DURATION_MS : 0,
    };
    saveAccounts(accounts);
    return {
      ok: false,
      error: shouldLock
        ? 'Too many incorrect tries. Locked for 15 seconds. Use Forgot PIN if needed.'
        : 'Incorrect PIN. Try again or use Forgot PIN.',
    };
  }

  if (account.failedAttempts || account.lockUntil) {
    accounts[idx] = { ...account, failedAttempts: 0, lockUntil: 0 };
    saveAccounts(accounts);
  }

  const session: AuthSession = {
    accountId: account.id,
    phone: account.phone,
    name: account.name,
    mode: 'local',
  };
  saveActiveSession(session);
  return { ok: true, session };
}

export async function resetForgottenPin(params: {
  countryCode: string;
  phoneNumber: string;
  name: string;
  customPin?: string;
}): Promise<{ ok: true; newPin: string; phone: string } | { ok: false; error: string }> {
  const phone = normalizePhone(params.countryCode, params.phoneNumber);
  if (!phone) {
    return { ok: false, error: 'Enter a valid country code and registered phone number.' };
  }

  const cleanName = params.name.trim().toLowerCase();
  if (!cleanName) {
    return { ok: false, error: 'Enter the name on your account to confirm your identity.' };
  }

  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => a.phone === phone);
  if (idx < 0) {
    return { ok: false, error: 'No account found for this phone number on this device.' };
  }

  const account = accounts[idx];
  if (account.name.trim().toLowerCase() !== cleanName) {
    return { ok: false, error: 'The name does not match this phone number.' };
  }

  const newPin = params.customPin ? params.customPin.trim() : generateSecurePin();
  if (!isValidPin(newPin)) {
    return { ok: false, error: 'New PIN must be exactly 4 digits.' };
  }

  let credential: { pinSalt: string; pinHash: string };
  try {
    credential = await createPinCredential(newPin);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not update PIN.',
    };
  }

  accounts[idx] = {
    ...account,
    pinSalt: credential.pinSalt,
    pinHash: credential.pinHash,
    failedAttempts: 0,
    lockUntil: 0,
  };
  if (!saveAccounts(accounts)) {
    return { ok: false, error: 'Could not save the new PIN to device storage.' };
  }

  return { ok: true, newPin, phone: account.phone };
}

export function updateAccountDisplayName(accountId: string, newName: string): void {
  const trimmed = newName.trim().slice(0, 60);
  if (!trimmed) return;
  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => a.id === accountId);
  if (idx < 0) return;
  accounts[idx] = { ...accounts[idx], name: trimmed };
  saveAccounts(accounts);
  const session = loadActiveSession();
  if (session && session.accountId === accountId && session.mode === 'local') {
    saveActiveSession({ ...session, name: trimmed });
  }
}

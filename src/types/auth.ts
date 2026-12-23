export interface UserAccount {
  id: string;
  phone: string; // Normalized e.g. +919876543210
  name: string;
  pinSalt: string; // base64 16-byte random salt
  pinHash: string; // base64 PBKDF2-SHA256 hash
  createdAt: string;
  failedAttempts?: number;
  lockUntil?: number;
}

export interface CloudUserProfile {
  ownerId: string;
  name: string;
  phone: string;
  pinSalt: string;
  pinHash: string;
}

export interface AuthSession {
  accountId: string;
  phone: string;
  name: string;
  mode: 'cloud' | 'local';
  email?: string;
}

export type AuthMode = 'login' | 'register' | 'forgot';

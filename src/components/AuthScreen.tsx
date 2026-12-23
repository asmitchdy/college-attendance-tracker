import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Sun,
  Moon,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Copy,
  Check,
  Cloud,
} from 'lucide-react';
import type { ThemeMode } from '../types/attendance';
import type { AuthMode, AuthSession, CloudUserProfile } from '../types/auth';
import {
  generateSecurePin,
  getAccountCount,
  loginWithPin,
  registerAccount,
  resetForgottenPin,
  saveActiveSession,
} from '../utils/auth';
import {
  createCloudProfile,
  fetchCloudProfile,
  resetCloudPin,
  signInWithGoogleForSync,
  signOutGoogle,
  verifyCloudLogin,
} from '../utils/cloudSync';

interface AuthScreenProps {
  theme: ThemeMode;
  googleUser: User | null;
  onToggleTheme: () => void;
  onAuthenticated: (session: AuthSession, isFirstAccount: boolean) => void;
}

function splitStoredPhone(phone: string): { code: string; num: string } {
  const match = /^(\+\d{1,3})(\d{7,15})$/.exec(phone);
  if (match) return { code: match[1], num: match[2] };
  return { code: '+91', num: phone.replace(/^\+91/, '') };
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  googleUser,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [loadingCloudProfile, setLoadingCloudProfile] = useState(false);

  const [mode, setMode] = useState<AuthMode>(() =>
    getAccountCount() > 0 ? 'login' : 'register'
  );
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [generatedNotice, setGeneratedNotice] = useState<string | null>(null);
  const [resetResultPin, setResetResultPin] = useState<string | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load cloud profile when a Google user is connected
  useEffect(() => {
    let active = true;
    if (!googleUser) {
      setCloudProfile(null);
      return;
    }

    setLoadingCloudProfile(true);
    setError(null);
    fetchCloudProfile(googleUser.uid)
      .then((profile) => {
        if (!active) return;
        setCloudProfile(profile);
        if (profile) {
          setMode('login');
          const split = splitStoredPhone(profile.phone);
          setCountryCode(split.code);
          setPhoneNumber(split.num);
          setName(profile.name);
        } else {
          setMode('register');
          setName(googleUser.displayName || '');
          setPhoneNumber('');
          setShowPin(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setError('Could not reach cloud sync. Check your connection or use offline login below.');
      })
      .finally(() => {
        if (active) setLoadingCloudProfile(false);
      });

    return () => {
      active = false;
    };
  }, [googleUser]);

  const isCloudMode = !!googleUser;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setGeneratedNotice(null);
    setResetResultPin(null);
    setCopiedPin(false);
    setPin('');
    setShowPin(next === 'register');
  };

  const handleGoogleConnect = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      await signInWithGoogleForSync();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user') && !msg.includes('cancelled-popup-request')) {
        setError('Google sign-in could not complete. Please allow popups and try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSwitchGoogle = async () => {
    setError(null);
    setCloudProfile(null);
    setResetResultPin(null);
    setPin('');
    await signOutGoogle();
  };

  const handleGeneratePin = () => {
    const newPin = generateSecurePin();
    setPin(newPin);
    setShowPin(true);
    setError(null);
    setGeneratedNotice(newPin);
  };

  const handlePinChange = (value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 4);
    setPin(digitsOnly);
    setError(null);
  };

  const handleCopyPin = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPin(true);
      window.setTimeout(() => setCopiedPin(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      // ── Cloud Sync Flow (Google-verified owner + Phone & 4-digit PIN) ──
      if (isCloudMode && googleUser) {
        if (mode === 'register' || !cloudProfile) {
          const res = await createCloudProfile({
            uid: googleUser.uid,
            name,
            countryCode,
            phoneNumber,
            pin,
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          const session: AuthSession = {
            accountId: googleUser.uid,
            phone: res.profile.phone,
            name: res.profile.name,
            mode: 'cloud',
            email: googleUser.email || undefined,
          };
          saveActiveSession(session);
          onAuthenticated(session, true);
          return;
        }

        if (mode === 'login') {
          const res = await verifyCloudLogin({
            profile: cloudProfile,
            countryCode,
            phoneNumber,
            pin,
          });
          if (!res.ok) {
            setError(res.error);
            return;
          }
          const session: AuthSession = {
            accountId: googleUser.uid,
            phone: cloudProfile.phone,
            name: cloudProfile.name,
            mode: 'cloud',
            email: googleUser.email || undefined,
          };
          saveActiveSession(session);
          onAuthenticated(session, false);
          return;
        }

        // Cloud Forgot PIN
        const res = await resetCloudPin({
          profile: cloudProfile,
          countryCode,
          phoneNumber,
          name,
          customPin: pin.length === 4 ? pin : undefined,
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        setCloudProfile(res.profile);
        setResetResultPin(res.newPin);
        setPin(res.newPin);
        return;
      }

      // ── Offline Local-Only Flow ──
      if (mode === 'login') {
        const res = await loginWithPin({ countryCode, phoneNumber, pin });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthenticated(res.session, false);
        return;
      }

      if (mode === 'register') {
        const res = await registerAccount({ name, countryCode, phoneNumber, pin });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        onAuthenticated(res.session, res.isFirstAccount);
        return;
      }

      const res = await resetForgottenPin({
        countryCode,
        phoneNumber,
        name,
        customPin: pin.length === 4 ? pin : undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResetResultPin(res.newPin);
      setPin(res.newPin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showRegisterForm = isCloudMode ? !cloudProfile : mode === 'register';
  const showForgotForm = mode === 'forgot' && (!isCloudMode || !!cloudProfile);

  const title = showForgotForm
    ? 'Reset forgotten PIN'
    : showRegisterForm
      ? isCloudMode
        ? 'Finish cloud setup'
        : 'Create account'
      : 'Welcome back';

  const subtitle = showForgotForm
    ? 'Confirm your registered phone number and name to create a new 4-digit PIN.'
    : showRegisterForm
      ? isCloudMode
        ? 'Set your name, phone number, and 4-digit PIN to sync across Android and PC.'
        : 'Enter your name, phone number, and a 4-digit PIN to get started.'
      : isCloudMode
        ? 'Enter your phone number and 4-digit PIN to unlock your synced attendance.'
        : 'Sign in with your phone number and 4-digit PIN.';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 flex flex-col px-4 py-6 sm:px-6 pt-safe pb-safe">
      {/* Top row: brand + theme switch */}
      <div className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icon.svg"
            alt="Attendance Tracker icon"
            className="h-9 w-9 rounded-xl shrink-0"
          />
          <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
            Attendance Tracker
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </div>

      {/* Centered Auth Card */}
      <div className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-[430px] rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 sm:p-7 shadow-sm">
          {showForgotForm && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="mb-4 -ml-2 min-h-[40px] px-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Login</span>
            </button>
          )}

          {/* Cloud sync connected banner or Connect Google CTA */}
          {isCloudMode ? (
            <div className="mb-5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-900/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-indigo-800 dark:text-indigo-200">
                <Cloud className="w-4 h-4 shrink-0" />
                <span className="truncate font-medium">
                  Cloud Sync · {googleUser.email}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSwitchGoogle}
                className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap shrink-0"
              >
                Switch
              </button>
            </div>
          ) : (
            <div className="mb-5 space-y-3">
              <button
                type="button"
                onClick={handleGoogleConnect}
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
              >
                <Cloud className="w-4 h-4" />
                <span>Continue with Google (Cloud Sync)</span>
              </button>
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                Syncs your account, PIN, and attendance live across Android and PC.
              </p>
              <div className="flex items-center gap-3 pt-1">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  or use offline on this device
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>
            </div>
          )}

          <div className="mb-4">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {title}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {subtitle}
            </p>
          </div>

          {loadingCloudProfile ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Checking your synced account...
            </div>
          ) : (
            <>
              {/* Segmented Tabs only for local offline mode */}
              {!isCloudMode && !showForgotForm && (
                <div
                  className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-4"
                  role="tablist"
                  aria-label="Account mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'login'}
                    onClick={() => switchMode('login')}
                    className={`min-h-[42px] rounded-lg text-sm font-semibold transition-all ${
                      mode === 'login'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'register'}
                    onClick={() => switchMode('register')}
                    className={`min-h-[42px] rounded-lg text-sm font-semibold transition-all ${
                      mode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {resetResultPin ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 p-4 space-y-3">
                    <div className="flex items-start gap-2.5 text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                      <div className="text-sm">
                        <div className="font-semibold">
                          {isCloudMode ? 'New PIN synced to cloud' : 'New PIN ready'}
                        </div>
                        <p className="text-xs opacity-90 mt-0.5">
                          Save this 4-digit PIN to sign in with {countryCode}
                          {phoneNumber.replace(/\D/g, '')}.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/60 px-4 py-3">
                      <span className="text-2xl font-bold font-mono-num tracking-[0.28em] text-slate-900 dark:text-white">
                        {resetResultPin}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyPin(resetResultPin)}
                        className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        {copiedPin ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setResetResultPin(null);
                      setMode('login');
                      setPin(resetResultPin);
                      setShowPin(false);
                      setError(null);
                    }}
                    className="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-all active:scale-[0.98]"
                  >
                    Continue to Login
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {(showRegisterForm || showForgotForm) && (
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                      >
                        {showForgotForm ? 'Registered name' : 'Your name'}
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setError(null);
                        }}
                        placeholder="e.g. Aarav Sharma"
                        required
                        maxLength={60}
                        className="min-h-[46px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-phone"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Phone number
                    </label>
                    <div className="grid grid-cols-[84px_1fr] gap-2">
                      <input
                        type="text"
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => {
                          setCountryCode(e.target.value);
                          setError(null);
                        }}
                        placeholder="+91"
                        maxLength={5}
                        className="min-h-[46px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-sm font-mono-num text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <input
                        id="auth-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        value={phoneNumber}
                        onChange={(e) => {
                          setPhoneNumber(e.target.value);
                          setError(null);
                        }}
                        placeholder="9876543210"
                        required
                        maxLength={18}
                        className="min-h-[46px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 text-sm font-mono-num text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="auth-pin"
                        className="text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        {showForgotForm
                          ? 'New 4-digit PIN (optional)'
                          : showRegisterForm
                            ? 'Create 4-digit PIN'
                            : '4-digit PIN'}
                      </label>
                      {!showRegisterForm && !showForgotForm && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          Forgot PIN?
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          id="auth-pin"
                          type={showPin ? 'text' : 'password'}
                          inputMode="numeric"
                          pattern="[0-9]{4}"
                          autoComplete={
                            showRegisterForm || showForgotForm
                              ? 'new-password'
                              : 'current-password'
                          }
                          value={pin}
                          onChange={(e) => handlePinChange(e.target.value)}
                          placeholder={
                            showForgotForm ? 'Leave blank to auto-generate' : '••••'
                          }
                          required={!showForgotForm}
                          maxLength={4}
                          className="min-h-[46px] w-full rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-3.5 pr-11 text-sm font-mono-num tracking-[0.18em] placeholder:tracking-normal text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin((s) => !s)}
                          aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                          className="absolute right-0 top-0 bottom-0 w-11 inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>

                      {(showRegisterForm || showForgotForm) && (
                        <button
                          type="button"
                          onClick={handleGeneratePin}
                          className="min-h-[46px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.97]"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Generate</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {generatedNotice && showRegisterForm && (
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-300">
                      <span>
                        Generated PIN:{' '}
                        <strong className="font-mono-num text-sm tracking-wider">
                          {generatedNotice}
                        </strong>{' '}
                        — save it to log in later.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyPin(generatedNotice)}
                        aria-label="Copy generated PIN"
                        className="p-1.5 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50 shrink-0"
                      >
                        {copiedPin ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={`w-full min-h-[48px] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 ${
                      isCloudMode
                        ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                        : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900'
                    }`}
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>
                      {isSubmitting
                        ? 'Please wait...'
                        : showForgotForm
                          ? 'Reset PIN'
                          : showRegisterForm
                            ? isCloudMode
                              ? 'Create Cloud Account'
                              : 'Create Offline Account'
                            : 'Login'}
                    </span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Download,
  Smartphone,
  CheckCircle2,
  Share,
  MoreVertical,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BottomSheetModal } from './BottomSheetModal';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInIframe,
    isInAppBrowser,
    swActive,
    manifestOk,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'full') {
      return (
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 p-4 text-sm text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <div>
            <div className="font-semibold">Installed on your device</div>
            <div className="text-xs opacity-85 mt-0.5">
              Running in standalone app mode with full offline support.
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  if (variant === 'full') {
    return (
      <div className="space-y-3">
        {isInIframe && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              You are viewing this inside an embedded preview. Android Chrome cannot install apps
              from inside a preview frame — open the link directly in Chrome first.
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={handleClick}
          className="w-full min-h-[48px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98]"
        >
          {isInstallable ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
          <span>{isInstallable ? 'Install Android App' : 'Install on Android / Phone'}</span>
        </button>

        {!isInstallable && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={typeof window !== 'undefined' ? window.location.href : '/'}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open in New Tab</span>
            </a>
            <CopyLinkButton />
          </div>
        )}

        <BottomSheetModal
          open={showGuide}
          onClose={() => setShowGuide(false)}
          title={isIOS ? 'Install on iPhone or iPad' : 'Install on Android'}
        >
          <InstallInstructions
            isIOS={isIOS}
            isAndroid={isAndroid}
            isInIframe={isInIframe}
            isInAppBrowser={isInAppBrowser}
            swActive={swActive}
            manifestOk={manifestOk}
          />
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="mt-5 w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Done
          </button>
        </BottomSheetModal>
      </div>
    );
  }

  // Compact header button: show when natively installable OR on mobile devices
  if (!isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="min-h-[40px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-all active:scale-[0.97]"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install</span>
      </button>

      <BottomSheetModal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title={isIOS ? 'Install on iPhone or iPad' : 'Install on Android'}
      >
        <InstallInstructions
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInIframe={isInIframe}
          isInAppBrowser={isInAppBrowser}
          swActive={swActive}
          manifestOk={manifestOk}
        />
        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          Done
        </button>
      </BottomSheetModal>
    </>
  );
};

const CopyLinkButton: React.FC = () => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Link Copied</span>
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" />
          <span>Copy App Link</span>
        </>
      )}
    </button>
  );
};

const InstallInstructions: React.FC<{
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  isInAppBrowser: boolean;
  swActive: boolean | null;
  manifestOk: boolean | null;
}> = ({ isIOS, isAndroid, isInIframe, isInAppBrowser, swActive, manifestOk }) => {
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  if (isIOS) {
    return (
      <ol className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
        <li className="flex items-start gap-3">
          <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <span>
            Tap the <Share className="inline w-4 h-4 mx-0.5 text-slate-800 dark:text-slate-200" />{' '}
            <strong>Share</strong> button in Safari.
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <span>
            Scroll down and tap <strong>Add to Home Screen</strong>.
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
            3
          </span>
          <span>
            Tap <strong>Add</strong> in the top corner to launch full-screen offline.
          </span>
        </li>
      </ol>
    );
  }

  return (
    <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
      {(isInIframe || isInAppBrowser) && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
          <p className="leading-relaxed">
            {isInIframe
              ? 'This page is open inside a preview frame. Chrome only allows installing when the app is opened in its own tab.'
              : 'You appear to be inside an in-app browser. Copy the link and open it directly in Google Chrome to install.'}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Tab</span>
            </a>
            <CopyLinkButton />
          </div>
        </div>
      )}

      <p>
        {isAndroid
          ? 'Follow these steps in Google Chrome on your Android phone:'
          : 'Open this link in Google Chrome on Android (or desktop Chrome) and follow these steps:'}
      </p>

      <ol className="space-y-3">
        <li className="flex items-start gap-3">
          <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <span>
            Tap the Chrome menu{' '}
            <MoreVertical className="inline w-4 h-4 text-slate-800 dark:text-slate-200" /> in the
            top-right corner.
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <span>
            Tap <strong>Add to Home screen</strong> → <strong>Install</strong> (or{' '}
            <strong>Install app</strong>).
          </span>
        </li>
        <li className="flex items-start gap-3">
          <span className="h-6 w-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
            3
          </span>
          <span>
            If you only see &ldquo;Create shortcut&rdquo;, make sure you are on the{' '}
            <strong>published / shared HTTPS link</strong> in Chrome (not Incognito mode or an
            embedded preview).
          </span>
        </li>
      </ol>

      {(manifestOk === false || swActive === false) && (
        <div className="rounded-xl bg-slate-100 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
          {manifestOk === false && (
            <p>
              App manifest could not be verified on this URL — try opening the published link in
              Chrome directly.
            </p>
          )}
          {swActive === false && (
            <p>
              Offline engine is not active in this browser session (common in Incognito or
              embedded previews).
            </p>
          )}
        </div>
      )}
    </div>
  );
};

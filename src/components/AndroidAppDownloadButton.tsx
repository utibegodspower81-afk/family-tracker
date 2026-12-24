import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  getAndroidReleaseInfo,
  isAndroidBrowser,
  isAndroidNative,
  isIOSDevice,
} from '../utils/platform';

interface AndroidAppDownloadButtonProps {
  variant?: 'compact' | 'sidebar' | 'drawer' | 'card';
}

export function AndroidAppDownloadButton({
  variant = 'compact',
}: AndroidAppDownloadButtonProps) {
  const [open, setOpen] = useState(false);
  const nativeAndroid = isAndroidNative();
  const androidWeb = isAndroidBrowser();
  const ios = isIOSDevice();
  const release = getAndroidReleaseInfo();

  if (nativeAndroid) {
    if (variant !== 'card') return null;
    return (
      <section className="bg-[#0F1A2E] border border-[#22C55E]/40 rounded-2xl p-5 sm:p-6 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <h2 className="text-base font-bold text-[#F8FAFC]">Native Android App Active</h2>
          <p className="text-xs text-[#94A3B8] leading-relaxed">
            You are running the native FAMILY TRACKER Android app with background location support
            enabled through your Android foreground service notification.
          </p>
          {release.version && (
            <p className="text-[11px] font-mono tabular-nums text-[#86EFAC]">
              Latest release: v{release.version}
            </p>
          )}
        </div>
      </section>
    );
  }

  const sheet = open && (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="android-apk-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#0F1A2E] border border-[#1E2F4D] p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#16243D] border border-[#2A3F63] flex items-center justify-center text-[#22C55E] shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="android-apk-title" className="text-base font-bold text-[#F8FAFC] leading-tight">
                Android Mobile App (.apk)
              </h3>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {release.minAndroid} · Always-on background GPS · Direct download
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close download modal"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {release.isLive && release.url ? (
          <div className="rounded-xl bg-[#0C2417] border border-[#22C55E]/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#86EFAC] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Signed APK Ready
              </span>
              <span className="font-mono tabular-nums text-[#BBF7D0]">
                {[
                  release.version ? `v${release.version}` : null,
                  release.sizeLabel || null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Latest release'}
              </span>
            </div>
            {release.notes && (
              <p className="text-xs text-[#CBD5E1] leading-relaxed">{release.notes}</p>
            )}
            <a
              href={release.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#22C55E] text-[#052E16] text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors"
            >
              <Download className="w-4 h-4" />
              Download Android App (.apk)
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </a>
          </div>
        ) : (
          <div className="rounded-xl bg-[#281E0B] border border-[#F59E0B]/45 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FDE68A]">
              <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0" />
              APK release not linked yet
            </div>
            <p className="text-xs text-[#FDE68A]/85 leading-relaxed">
              The Android build workflow is ready—no signing keystore or version tag needed. Push
              this app to a public GitHub repo to auto-build <span className="font-mono">family-tracker.apk</span>,
              then set its HTTPS release link in <span className="font-mono">VITE_ANDROID_APK_URL</span>{' '}
              to turn on the download button here.
            </p>
            <button
              type="button"
              disabled
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#1E2F4D] text-[#94A3B8] text-xs font-semibold inline-flex items-center justify-center gap-2 opacity-70 cursor-not-allowed mt-1"
            >
              <Download className="w-4 h-4" />
              APK Download Pending Release
            </button>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#CBD5E1]">
            How to install directly on Android (no Play Store)
          </p>
          <ol className="space-y-2 text-xs text-[#94A3B8] list-decimal list-inside leading-relaxed">
            <li>Tap <strong className="text-[#F8FAFC]">Download Android App (.apk)</strong> over HTTPS.</li>
            <li>Open the downloaded file and allow installs from your browser when prompted.</li>
            <li>
              Sign in with your family account and set Location permission to{' '}
              <strong className="text-[#F8FAFC]">Allow all the time</strong> for background updates.
            </li>
          </ol>
        </div>

        <div className="rounded-xl bg-[#070D19] border border-[#1E2F4D] p-3 text-[11px] text-[#94A3B8] leading-relaxed">
          {ios ? (
            <>
              <strong className="text-[#F8FAFC]">Using iPhone or iPad?</strong> Apple does not allow
              direct APK installs. Keep using the web app and tap Safari&apos;s{' '}
              <strong className="text-[#F8FAFC]">Share → Add to Home Screen</strong>.
            </>
          ) : (
            <>
              <strong className="text-[#F8FAFC]">Web app stays available:</strong> You and your
              family can continue using FAMILY TRACKER in any browser or as an installed home-screen
              app on desktop, Android, and iOS.
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="w-full min-h-[42px] rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] hover:bg-[#1E2F4D] transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );

  if (variant === 'card') {
    return (
      <>
        <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Smartphone className="w-4 h-4 text-[#22C55E]" />
              <h2 className="text-base font-bold text-[#F8FAFC]">Android App (Background GPS)</h2>
              {release.isLive ? (
                <span className="text-[11px] font-mono tabular-nums text-[#86EFAC]">
                  {release.version ? `v${release.version}` : 'Direct APK'}
                </span>
              ) : (
                <span className="text-[11px] font-medium text-[#F59E0B]">Setup pending</span>
              )}
            </div>
            <p className="text-xs text-[#94A3B8] max-w-xl leading-relaxed">
              Download the direct Android APK for always-on background location tracking with a
              visible status notification—no Google Play Store required. The web app remains
              available for desktop and iOS.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={`min-h-[44px] px-5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              release.isLive
                ? 'bg-[#22C55E] text-[#052E16] hover:bg-[#16A34A]'
                : 'bg-[#16243D] border border-[#2A3F63] text-[#F8FAFC] hover:bg-[#1E2F4D]'
            }`}
          >
            <Download className="w-4 h-4" />
            {androidWeb ? 'Get Android APK' : 'Download Android App'}
          </button>
        </section>
        {sheet}
      </>
    );
  }

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-center gap-2 min-h-[40px] rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] hover:bg-[#1E2F4D] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Smartphone className="w-4 h-4 text-[#22C55E] shrink-0" />
          Android App (.apk)
        </button>
        {sheet}
      </>
    );
  }

  if (variant === 'drawer') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full flex items-center gap-3 min-h-[48px] px-3 rounded-xl text-sm font-semibold text-[#F8FAFC] bg-[#16243D] border border-[#2A3F63] hover:bg-[#1E2F4D] cursor-pointer"
        >
          <Smartphone className="w-5 h-5 text-[#22C55E] shrink-0" />
          Download Android App (.apk)
        </button>
        {sheet}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-[40px] px-3.5 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5 hover:bg-[#1E2F4D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#22C55E]" />
        Android APK
      </button>
      {sheet}
    </>
  );
}

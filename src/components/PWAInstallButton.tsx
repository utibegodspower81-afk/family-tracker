import { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sidebar' | 'drawer' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant !== 'card') return null;
    return (
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 flex items-center gap-3">
        <CheckCircle2 className="w-5 h-5 text-[#22C55E] shrink-0" />
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[#F8FAFC]">Installed on Home Screen</h2>
          <p className="text-xs text-[#94A3B8]">
            FAMILY TRACKER is running as an installed app for faster check-ins.
          </p>
        </div>
      </section>
    );
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const guideModal = showGuide && (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#0F1A2E] border border-[#1E2F4D] p-5 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#16243D] border border-[#2A3F63] flex items-center justify-center text-[#22C55E] shrink-0">
              {isIOS ? <Share className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
            </div>
            <h3 id="pwa-install-title" className="text-base font-bold text-[#F8FAFC]">
              {isIOS ? 'Add to Home Screen' : 'Install FAMILY TRACKER'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Close install instructions"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-2.5 text-sm text-[#CBD5E1] list-decimal list-inside leading-relaxed">
            <li>
              Tap the <strong className="text-[#F8FAFC]">Share</strong> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <strong className="text-[#F8FAFC]">Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong className="text-[#F8FAFC]">Add</strong> to launch FAMILY TRACKER from your
              home screen.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-[#CBD5E1] list-decimal list-inside leading-relaxed">
            <li>
              Open your browser menu (<strong className="text-[#F8FAFC]">⋮</strong> or{' '}
              <strong className="text-[#F8FAFC]">⋯</strong>).
            </li>
            <li>
              Choose <strong className="text-[#F8FAFC]">Install app</strong> or{' '}
              <strong className="text-[#F8FAFC]">Add to Home screen</strong>.
            </li>
            <li>
              Confirm to keep a one-tap shortcut on your home screen.
            </li>
          </ol>
        )}

        <p className="text-xs text-[#94A3B8] leading-relaxed">
          Installing gives faster one-tap check-ins. Live GPS still updates only while the app is
          open on screen.
        </p>

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="w-full min-h-[44px] rounded-xl bg-[#16243D] border border-[#2A3F63] text-sm font-semibold text-[#F8FAFC] hover:bg-[#1E2F4D] transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );

  if (variant === 'card') {
    return (
      <>
        <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#22C55E]" />
              <h2 className="text-base font-bold text-[#F8FAFC]">Add to Home Screen</h2>
            </div>
            <p className="text-xs text-[#94A3B8] max-w-xl leading-relaxed">
              Install FAMILY TRACKER to your phone or computer for full-screen launch and quicker
              check-ins. Live GPS still requires the app to be open.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="min-h-[44px] px-5 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            {isInstallable ? 'Install App' : isIOS ? 'iPhone / iPad Steps' : 'How to Install'}
          </button>
        </section>
        {guideModal}
      </>
    );
  }

  // Non-card inline placements only render when direct install or iOS guide is applicable
  if (!isInstallable && !isIOS) {
    return null;
  }

  if (variant === 'sidebar') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="w-full flex items-center justify-center gap-2 min-h-[40px] rounded-xl bg-[#0C2417] border border-[#22C55E]/40 text-xs font-semibold text-[#86EFAC] hover:bg-[#123321] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          Install App
        </button>
        {guideModal}
      </>
    );
  }

  if (variant === 'drawer') {
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="w-full flex items-center gap-3 min-h-[48px] px-3 rounded-xl text-sm font-semibold text-[#86EFAC] bg-[#0C2417] border border-[#22C55E]/35 hover:bg-[#123321] cursor-pointer"
        >
          <Download className="w-5 h-5 shrink-0" />
          {isIOS ? 'Add to Home Screen' : 'Install App'}
        </button>
        {guideModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className="min-h-[40px] px-3.5 rounded-xl bg-[#0C2417] border border-[#22C55E]/45 text-xs font-semibold text-[#86EFAC] inline-flex items-center gap-1.5 hover:bg-[#123321] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        Install
      </button>
      {guideModal}
    </>
  );
}

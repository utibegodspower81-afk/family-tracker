import { useState } from 'react';
import { ArrowRight, Lock, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppScreen } from '../types/models';
import { BrandMark } from '../components/StatusIndicators';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AndroidAppDownloadButton } from '../components/AndroidAppDownloadButton';

export function WelcomeScreen() {
  const { navigate } = useApp();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#070D19] text-[#F8FAFC] flex flex-col">
      {/* Clean single-row header */}
      <header className="w-full max-w-6xl mx-auto px-5 py-5 flex items-center justify-between gap-4">
        <BrandMark size="md" />
        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          <AndroidAppDownloadButton variant="compact" />
          <PWAInstallButton variant="compact" />
          <button
            onClick={() => navigate(AppScreen.AUTH)}
            className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-[#F8FAFC] hover:bg-[#0F1A2E] border border-[#1E2F4D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 py-6 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-[#22C55E] tracking-wide">
              Private family circle · Up to 10 approved members
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-[#F8FAFC]">
              Real-time family safety built on voluntary consent.
            </h1>
            <p className="text-base text-[#94A3B8] leading-relaxed max-w-xl">
              Share your live browser GPS position with people you personally approve. Pause sharing
              anytime, trigger an instant SOS alert, and keep complete control over your location
              history.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              onClick={() => navigate(AppScreen.AUTH)}
              className="min-h-[50px] px-6 rounded-xl bg-[#22C55E] text-[#052E16] font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#16A34A] transition-colors cursor-pointer whitespace-nowrap"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate(AppScreen.AUTH)}
              className="min-h-[50px] px-6 rounded-xl bg-[#0F1A2E] border border-[#1E2F4D] text-[#F8FAFC] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:border-[#2A3F63] transition-colors cursor-pointer whitespace-nowrap"
            >
              Join With Invite Code
            </button>
          </div>

          {/* Core Guarantees (Unboxed, hairline-separated) */}
          <div className="pt-6 border-t border-[#1E2F4D] grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <Users className="w-4 h-4 text-[#22C55E]" />
                Admin approved
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                No one sees locations until approved. Strictly capped at 10 members.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <MapPin className="w-4 h-4 text-[#F59E0B]" />
                Zero fake GPS
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Uses your real device GPS or honestly displays when unavailable.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F8FAFC]">
                <Lock className="w-4 h-4 text-[#EF4444]" />
                Full privacy
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Pause live sharing or delete your recorded trail in two taps.
              </p>
            </div>
          </div>
        </div>

        {/* Visual Showcase */}
        <div className="lg:col-span-6">
          <div className="relative rounded-3xl overflow-hidden border border-[#1E2F4D] bg-[#0F1A2E] aspect-[16/11]">
            {!imgFailed ? (
              <img
                src="/src/assets/images/welcome_night_map_1798063054409.jpg"
                alt="Aerial twilight view of a city street grid representing private nighttime family navigation"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0F1A2E] via-[#132038] to-[#070D19] p-8 text-center">
                <ShieldCheck className="w-12 h-12 text-[#22C55E] mb-3" />
                <p className="text-sm text-[#94A3B8]">Private dark-styled Google Maps live tracking</p>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070D19]/90 via-[#070D19]/25 to-transparent" />
            <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#CBD5E1]">Status indicators</p>
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                  <span className="text-[#22C55E]">Sharing</span>
                  <span className="text-[#64748B]" aria-hidden="true">·</span>
                  <span className="text-[#F59E0B]">Paused</span>
                  <span className="text-[#64748B]" aria-hidden="true">·</span>
                  <span className="text-[#EF4444]">SOS Active</span>
                </div>
              </div>
              <p className="text-xs font-mono tabular-nums text-[#CBD5E1]">Max 10 Members</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

import { useState } from 'react';
import {
  Clock,
  History,
  LocateFixed,
  Navigation,
  PauseCircle,
  Radio,
  Settings,
  ShieldAlert,
  Sun,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AndroidAppDownloadButton } from '../components/AndroidAppDownloadButton';
import {
  openAndroidAppSettings,
  readNotificationPermissionState,
} from '../services/platformLocationService';
import type { HistoryRetentionDays, SharingPrecision } from '../types/models';
import { formatCoords, formatExactTimestamp, formatRelativeTime } from '../utils/formatters';

const PAUSE_DURATIONS = [
  { label: 'Until resumed', hours: 0 },
  { label: '1 hour', hours: 1 },
  { label: '4 hours', hours: 4 },
  { label: '8 hours', hours: 8 },
];

const RETENTION_OPTIONS: { label: string; days: HistoryRetentionDays }[] = [
  { label: '1 day', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
];

export function SharingControlsScreen() {
  const {
    ownMembership,
    gpsState,
    toggleSharing,
    updateHistoryConsent,
    requestManualGpsFix,
    wakeLock,
    isAndroidNativeApp,
    offlineFixQueueCount,
    pushToast,
  } = useApp();
  const [busy, setBusy] = useState(false);
  const [selectedPauseHours, setSelectedPauseHours] = useState(0);

  if (!ownMembership) return null;

  const isActive = ownMembership.sharingState === 'active';
  const precision = ownMembership.sharingPrecision;

  const handleToggle = async (nextActive: boolean) => {
    setBusy(true);
    try {
      const pausedUntilIso =
        !nextActive && selectedPauseHours > 0
          ? new Date(Date.now() + selectedPauseHours * 3600_000).toISOString()
          : '';
      await toggleSharing(nextActive ? 'active' : 'paused', {
        precision,
        pausedUntilIso,
        announce: true,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update sharing state.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePrecisionChange = async (nextPrecision: SharingPrecision) => {
    if (nextPrecision === precision) return;
    setBusy(true);
    try {
      await toggleSharing(ownMembership.sharingState, {
        precision: nextPrecision,
        pausedUntilIso: ownMembership.pausedUntilIso,
        announce: false,
      });
      pushToast(
        nextPrecision === 'approximate'
          ? 'Precision set to Approximate (~1 km area).'
          : 'Precision set to Exact GPS coordinates.',
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update precision.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleHistoryToggle = async (nextEnabled: boolean, nextDays?: HistoryRetentionDays) => {
    setBusy(true);
    try {
      await updateHistoryConsent(
        nextEnabled,
        nextDays ?? (ownMembership.historyRetentionDays ?? 7)
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update history preference.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Sharing Controls</h1>
        <p className="text-sm text-[#94A3B8]">
          Location sharing is always voluntary. You decide when and how accurately your position is
          shared.
        </p>
      </div>

      {/* Primary Consent Toggle */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {isActive ? (
                <Navigation className="w-5 h-5 text-[#22C55E]" />
              ) : (
                <PauseCircle className="w-5 h-5 text-[#F59E0B]" />
              )}
              <h2 className="text-lg font-bold text-[#F8FAFC]">
                {isActive ? 'Live Location Sharing Active' : 'Location Sharing Paused'}
              </h2>
            </div>
            <p className="text-sm text-[#94A3B8] max-w-xl leading-relaxed">
              {isActive
                ? 'Approved family members can view your latest real browser GPS position while this app is open.'
                : 'No new GPS updates are collected or shared with your family until you resume.'}
            </p>
          </div>

          <button
            disabled={busy}
            onClick={() => handleToggle(!isActive)}
            className={`min-h-[48px] px-6 rounded-xl text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
              isActive
                ? 'bg-[#281E0B] border border-[#F59E0B]/50 text-[#FDE68A] hover:bg-[#36280E]'
                : 'bg-[#22C55E] text-[#052E16] hover:bg-[#16A34A]'
            }`}
          >
            {busy ? 'Saving…' : isActive ? 'Pause My Location' : 'Resume Sharing'}
          </button>
        </div>

        {/* Pause duration selector */}
        <div className="pt-4 border-t border-[#1E2F4D] space-y-2.5">
          <p className="text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />
            Default pause duration
          </p>
          <div className="flex flex-wrap gap-2">
            {PAUSE_DURATIONS.map((opt) => (
              <button
                key={opt.hours}
                onClick={() => setSelectedPauseHours(opt.hours)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedPauseHours === opt.hours
                    ? 'bg-[#16243D] border-[#F59E0B]/60 text-[#FDE68A]'
                    : 'bg-[#070D19] border-[#1E2F4D] text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {ownMembership.pausedUntilIso && !isActive && (
            <p className="text-xs text-[#F59E0B]">
              Paused until {formatExactTimestamp(ownMembership.pausedUntilIso)}
            </p>
          )}
        </div>
      </section>

      {/* Keep Screen Awake (Trip Mode) */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sun className={`w-4 h-4 ${wakeLock.isActive ? 'text-[#22C55E]' : 'text-[#94A3B8]'}`} />
              <h2 className="text-base font-bold text-[#F8FAFC]">Keep Screen Awake (Trip Mode)</h2>
            </div>
            <p className="text-xs text-[#94A3B8] max-w-xl leading-relaxed">
              Prevents your phone screen from sleeping while FAMILY TRACKER is open so browser GPS
              can continue sending updates during trips. Uses more battery—consider a charger on
              long drives.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={wakeLock.enabled}
            aria-label="Keep screen awake"
            disabled={!wakeLock.supported}
            onClick={() => {
              const next = !wakeLock.enabled;
              wakeLock.setEnabled(next);
              pushToast(
                next
                  ? 'Keep screen awake enabled while this app stays open.'
                  : 'Keep screen awake turned off.',
                'info'
              );
            }}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              wakeLock.enabled && wakeLock.supported ? 'bg-[#22C55E]' : 'bg-[#1E2F4D]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                wakeLock.enabled && wakeLock.supported ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <p className="text-[11px] text-[#64748B]">
          {!wakeLock.supported
            ? 'Not supported by this browser. Use your phone’s display timeout settings instead.'
            : wakeLock.error
              ? wakeLock.error
              : wakeLock.enabled
                ? wakeLock.isActive
                  ? 'Active — screen will stay awake while this tab stays visible.'
                  : 'Ready — activates automatically when this tab is visible.'
                : 'Off — your device uses its normal screen sleep timer.'}
        </p>
      </section>

      {/* Native Android Background Location Setup (APK Only) */}
      {isAndroidNativeApp && (
        <section className="bg-[#0F1A2E] border border-[#22C55E]/40 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-bold text-[#F8FAFC]">
                Android Background Location Setup
              </h2>
              <p className="text-xs text-[#94A3B8] max-w-xl leading-relaxed">
                Complete these steps once so Android keeps sending voluntary location updates when
                the app is minimized or the screen is locked.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const opened = await openAndroidAppSettings();
                if (!opened) {
                  pushToast('Open your phone Settings → Apps → FAMILY TRACKER → Permissions.', 'info');
                }
              }}
              className="min-h-[42px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-2 hover:bg-[#1E2F4D] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings className="w-4 h-4 text-[#22C55E]" />
              Open App Settings
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] space-y-1">
              <p className="text-[#64748B]">1. Notifications</p>
              <p className="font-semibold capitalize text-[#F8FAFC]">
                {readNotificationPermissionState()}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] space-y-1">
              <p className="text-[#64748B]">2. Background location</p>
              <p className="font-semibold text-[#F8FAFC]">
                {gpsState.permission === 'granted' ? 'Set "Allow all the time"' : gpsState.permission}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] space-y-1">
              <p className="text-[#64748B]">3. Offline fix queue</p>
              <p className="font-mono tabular-nums font-semibold text-[#F8FAFC]">
                {offlineFixQueueCount} queued
              </p>
            </div>
          </div>
          <p className="text-[11px] text-[#94A3B8] leading-relaxed">
            Tip: Set battery usage to <strong className="text-[#F8FAFC]">Unrestricted</strong> in
            App Settings on Samsung, Xiaomi, Tecno, or Infinix devices so updates keep running.
          </p>
        </section>
      )}

      {/* Precision Controls */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#F8FAFC]">Sharing Precision</h2>
          <p className="text-xs text-[#94A3B8]">
            Choose exact GPS coordinates or rounded neighborhood-level positioning.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            disabled={busy}
            onClick={() => handlePrecisionChange('exact')}
            className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
              precision === 'exact'
                ? 'bg-[#16243D] border-[#22C55E]/70'
                : 'bg-[#070D19] border-[#1E2F4D] hover:border-[#2A3F63]'
            }`}
          >
            <p className="text-sm font-bold text-[#F8FAFC]">Exact GPS</p>
            <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
              Full browser geolocation precision for direct meetups and emergency safety.
            </p>
          </button>

          <button
            disabled={busy}
            onClick={() => handlePrecisionChange('approximate')}
            className={`text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
              precision === 'approximate'
                ? 'bg-[#16243D] border-[#F59E0B]/70'
                : 'bg-[#070D19] border-[#1E2F4D] hover:border-[#2A3F63]'
            }`}
          >
            <p className="text-sm font-bold text-[#F8FAFC]">Approximate (~1 km)</p>
            <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
              Rounds coordinates to neighborhood level before saving or sharing.
            </p>
          </button>
        </div>
      </section>

      {/* Optional Location History & Retention */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#94A3B8]" />
              <h2 className="text-base font-bold text-[#F8FAFC]">Optional Location History</h2>
            </div>
            <p className="text-xs text-[#94A3B8] max-w-xl leading-relaxed">
              Off by default. When enabled, real GPS fixes are archived only while live sharing is
              active and tagged with an expiration timestamp for automatic TTL deletion.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(ownMembership.historyEnabled)}
            disabled={busy}
            onClick={() => handleHistoryToggle(!ownMembership.historyEnabled)}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-60 ${
              ownMembership.historyEnabled ? 'bg-[#22C55E]' : 'bg-[#1E2F4D]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                ownMembership.historyEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="pt-4 border-t border-[#1E2F4D] space-y-2.5">
          <p className="text-xs font-medium text-[#CBD5E1]">Retention window (TTL expiry)</p>
          <div className="flex flex-wrap gap-2">
            {RETENTION_OPTIONS.map((opt) => {
              const selected = (ownMembership.historyRetentionDays ?? 7) === opt.days;
              return (
                <button
                  key={opt.days}
                  disabled={busy}
                  onClick={() => handleHistoryToggle(Boolean(ownMembership.historyEnabled), opt.days)}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                    selected
                      ? 'bg-[#16243D] border-[#22C55E]/70 text-[#86EFAC]'
                      : 'bg-[#070D19] border-[#1E2F4D] text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-[#64748B]">
            Status: {ownMembership.historyEnabled ? 'Archiving enabled' : 'Archiving disabled'} ·
            Expires automatically after {ownMembership.historyRetentionDays ?? 7} day
            {(ownMembership.historyRetentionDays ?? 7) === 1 ? '' : 's'}.
          </p>
        </div>
      </section>

      {/* Live Browser GPS Diagnostics (Real State Only) */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#94A3B8]" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Browser GPS Status</h2>
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await requestManualGpsFix(isActive);
              } finally {
                setBusy(false);
              }
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-2 hover:bg-[#1E2F4D] transition-colors cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className={`w-4 h-4 text-[#22C55E] ${busy ? 'animate-pulse' : ''}`} />
            {busy
              ? 'Acquiring GPS/Wi-Fi…'
              : isActive
                ? 'Capture & Share Real Fix'
                : 'Test GPS Permission'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] space-y-1">
            <p className="text-[#64748B]">Permission</p>
            <p className="font-semibold capitalize text-[#F8FAFC]">{gpsState.permission}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] space-y-1">
            <p className="text-[#64748B]">Last real fix</p>
            <p className="font-mono tabular-nums text-[#F8FAFC]">
              {ownMembership.hasLocation
                ? formatRelativeTime(ownMembership.lastLocationAtIso)
                : 'None recorded'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] space-y-1">
            <p className="text-[#64748B]">Stored coordinates</p>
            <p className="font-mono tabular-nums text-[#F8FAFC] truncate">
              {ownMembership.hasLocation
                ? formatCoords(
                    ownMembership.lastLat,
                    ownMembership.lastLng,
                    ownMembership.sharingPrecision
                  )
                : 'Unavailable'}
            </p>
          </div>
        </div>

        {gpsState.lastError && (
          <div className="p-3.5 rounded-xl bg-[#281E0B] border border-[#F59E0B]/40 text-xs text-[#FDE68A] leading-relaxed">
            {gpsState.lastError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex items-start gap-2.5 text-xs text-[#94A3B8]">
            <ShieldAlert className="w-4 h-4 text-[#94A3B8] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              {isAndroidNativeApp
                ? 'Foreground-service background tracking is active whenever sharing is turned on. Pausing sharing stops tracking immediately.'
                : 'Web browser tracking updates only while FAMILY TRACKER is open on screen. Android users can install the direct APK for always-on background tracking.'}
            </p>
          </div>
          {!isAndroidNativeApp && <AndroidAppDownloadButton variant="compact" />}
        </div>
      </section>
    </div>
  );
}

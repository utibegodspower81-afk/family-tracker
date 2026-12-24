import { useEffect, useState, type FormEvent } from 'react';
import { Bell, LogOut, Save, Sliders, User, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { AndroidAppDownloadButton } from '../components/AndroidAppDownloadButton';
import { updateFamilyDetails, updateUserPreferences } from '../services/databaseService';
import {
  LIMITS,
  type DistanceThresholdOption,
  type GpsIntervalOption,
} from '../types/models';

const INTERVAL_OPTIONS: { value: GpsIntervalOption; label: string }[] = [
  { value: 15, label: 'Every 15 sec' },
  { value: 30, label: 'Every 30 sec (Default)' },
  { value: 60, label: 'Every 60 sec' },
  { value: 120, label: 'Every 2 min' },
];

const DISTANCE_OPTIONS: { value: DistanceThresholdOption; label: string }[] = [
  { value: 0, label: 'Any movement' },
  { value: 25, label: '25 meters (Default)' },
  { value: 50, label: '50 meters' },
  { value: 100, label: '100 meters' },
];

export function SettingsScreen() {
  const {
    user,
    profile,
    family,
    isAdmin,
    browserNotifPermission,
    enableBrowserNotifications,
    wakeLock,
    handleSignOut,
    pushToast,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [familyName, setFamilyName] = useState(family?.name || '');
  const [safetyNote, setSafetyNote] = useState(family?.safetyNote || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingFamily, setSavingFamily] = useState(false);

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
  }, [profile?.displayName]);

  useEffect(() => {
    if (family) {
      setFamilyName(family.name);
      setSafetyNote(family.safetyNote);
    }
  }, [family]);

  if (!user || !profile) return null;

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSavingProfile(true);
    try {
      await updateUserPreferences(
        user.uid,
        { displayName: displayName.trim() },
        family?.id || undefined
      );
      pushToast('Display name saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveFamily = async (e: FormEvent) => {
    e.preventDefault();
    if (!family || !familyName.trim()) return;
    setSavingFamily(true);
    try {
      await updateFamilyDetails(family.id, familyName, safetyNote, family.inviteCodeHash);
      pushToast('Family settings updated.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save family details.', 'error');
    } finally {
      setSavingFamily(false);
    }
  };

  const updatePref = async (updates: Parameters<typeof updateUserPreferences>[1]) => {
    try {
      await updateUserPreferences(user.uid, updates);
      pushToast('Preference saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not update preference.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Settings</h1>
        <p className="text-sm text-[#94A3B8]">
          Manage your profile, GPS sync cadence, alert preferences, and household details.
        </p>
      </div>

      {/* Home-Screen Install (PWA) & Direct Android APK */}
      <div className="space-y-3">
        <AndroidAppDownloadButton variant="card" />
        <PWAInstallButton variant="card" />
      </div>

      {/* Profile Settings */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-[#22C55E]" />
          <h2 className="text-base font-bold text-[#F8FAFC]">Your Profile</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 max-w-lg">
          <div className="space-y-1.5">
            <label htmlFor="pref-name" className="block text-xs font-medium text-[#CBD5E1]">
              Display name (visible to approved family members)
            </label>
            <input
              id="pref-name"
              type="text"
              required
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
            />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#94A3B8]">Private account email</p>
            <p className="text-sm font-mono text-[#CBD5E1]">{profile.email}</p>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[44px] px-5 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#16A34A] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {savingProfile ? 'Saving…' : 'Save Profile'}
          </button>
        </form>
      </section>

      {/* GPS Throttle / Battery Settings */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#F59E0B]" />
          <h2 className="text-base font-bold text-[#F8FAFC]">GPS Sync & Battery Balance</h2>
        </div>
        <p className="text-xs text-[#94A3B8]">
          Controls how frequently real browser GPS updates are persisted while sharing is active.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
          <div className="space-y-1.5">
            <label htmlFor="pref-interval" className="block text-xs font-medium text-[#CBD5E1]">
              Minimum sync interval
            </label>
            <select
              id="pref-interval"
              value={profile.gpsIntervalSeconds}
              onChange={(e) =>
                updatePref({ gpsIntervalSeconds: Number(e.target.value) as GpsIntervalOption })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
            >
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pref-distance" className="block text-xs font-medium text-[#CBD5E1]">
              Minimum movement threshold
            </label>
            <select
              id="pref-distance"
              value={profile.distanceThresholdMeters}
              onChange={(e) =>
                updatePref({
                  distanceThresholdMeters: Number(e.target.value) as DistanceThresholdOption,
                })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
            >
              {DISTANCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="pt-4 border-t border-[#1E2F4D] max-w-2xl flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F8FAFC]">Keep screen awake (Trip Mode)</p>
            <p className="text-xs text-[#94A3B8]">
              {!wakeLock.supported
                ? 'Not supported on this browser.'
                : wakeLock.error
                  ? wakeLock.error
                  : 'Prevents screen sleep while the app stays open so live GPS keeps syncing.'}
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
                next ? 'Keep screen awake enabled.' : 'Keep screen awake turned off.',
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
      </section>

      {/* Notification Preferences */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#94A3B8]" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Alert Preferences</h2>
          </div>
          {browserNotifPermission !== 'granted' && browserNotifPermission !== 'unsupported' && (
            <button
              onClick={() => enableBrowserNotifications()}
              className="min-h-[36px] px-3 rounded-lg bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] cursor-pointer"
            >
              Allow Browser Alerts
            </button>
          )}
        </div>

        <div className="divide-y divide-[#1E2F4D] max-w-2xl">
          {(
            [
              {
                key: 'notifyOnSos',
                label: 'Emergency SOS alerts',
                desc: 'Alert immediately when any member triggers or resolves an SOS.',
                checked: profile.notifyOnSos,
              },
              {
                key: 'notifyOnMembership',
                label: 'Membership requests & changes',
                desc: 'Notify when someone requests to join, is approved, or leaves.',
                checked: profile.notifyOnMembership,
              },
              {
                key: 'notifyOnSharingChange',
                label: 'Sharing paused / resumed',
                desc: 'Notify when members pause or resume voluntary live sharing.',
                checked: profile.notifyOnSharingChange,
              },
            ] as const
          ).map((item) => (
            <div key={item.key} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#F8FAFC]">{item.label}</p>
                <p className="text-xs text-[#94A3B8]">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.checked}
                onClick={() => updatePref({ [item.key]: !item.checked })}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer ${
                  item.checked ? 'bg-[#22C55E]' : 'bg-[#1E2F4D]'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                    item.checked ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Admin Family Details */}
      {isAdmin && family && (
        <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#22C55E]" />
            <h2 className="text-base font-bold text-[#F8FAFC]">Household Settings (Admin)</h2>
          </div>

          <form onSubmit={handleSaveFamily} className="space-y-4 max-w-lg">
            <div className="space-y-1.5">
              <label htmlFor="pref-fam-name" className="block text-xs font-medium text-[#CBD5E1]">
                Family name
              </label>
              <input
                id="pref-fam-name"
                type="text"
                required
                maxLength={LIMITS.FAMILY_NAME_MAX}
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="pref-fam-note" className="block text-xs font-medium text-[#CBD5E1]">
                Household safety note
              </label>
              <textarea
                id="pref-fam-note"
                rows={3}
                maxLength={LIMITS.SAFETY_NOTE_MAX}
                value={safetyNote}
                onChange={(e) => setSafetyNote(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] focus:outline-none focus:border-[#22C55E] resize-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingFamily}
              className="min-h-[44px] px-5 rounded-xl bg-[#16243D] border border-[#2A3F63] text-[#F8FAFC] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#1E2F4D] transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingFamily ? 'Saving…' : 'Update Household'}
            </button>
          </form>
        </section>
      )}

      {/* Sign Out */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#F8FAFC]">Sign Out</h2>
          <p className="text-xs text-[#94A3B8]">
            Signs out on this browser. Active GPS watching stops immediately.
          </p>
        </div>
        <button
          onClick={() => handleSignOut()}
          className="min-h-[44px] px-5 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-bold text-[#FECACA] inline-flex items-center gap-2 hover:bg-[#EF4444]/15 hover:border-[#EF4444]/40 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </section>
    </div>
  );
}

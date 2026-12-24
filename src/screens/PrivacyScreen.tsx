import { useState } from 'react';
import { Eye, Lock, LogOut, PauseCircle, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { clearMyLocationHistory, leaveFamilyCircle } from '../services/databaseService';
import { AppScreen } from '../types/models';

export function PrivacyScreen() {
  const { user, family, ownMembership, toggleSharing, navigate, pushToast } = useApp();

  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!family || !ownMembership || !user) return null;

  const handlePauseNow = async () => {
    setBusy(true);
    try {
      await toggleSharing('paused', { announce: true });
    } finally {
      setBusy(false);
    }
  };

  const handleEraseHistory = async () => {
    setBusy(true);
    try {
      const count = await clearMyLocationHistory(family.id, user.uid);
      setConfirmErase(false);
      pushToast(
        count > 0
          ? `Cleared ${count} saved location points and removed your current map pin.`
          : 'Cleared your current map pin. No older history remained.',
        'success'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to erase location data.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveFamily = async () => {
    setBusy(true);
    try {
      await leaveFamilyCircle({
        uid: user.uid,
        displayName: ownMembership.displayName,
        familyId: family.id,
        approvedCount: family.approvedCount,
        hasActiveSos: ownMembership.sosActive,
      });
      pushToast('You left the family circle and revoked all access.', 'info');
      navigate(AppScreen.CREATE_FAMILY);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to leave family circle.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Privacy & Consent</h1>
        <p className="text-sm text-[#94A3B8]">
          Understand exactly who can see your location, what is stored, and how to revoke access
          instantly.
        </p>
      </div>

      {/* Transparency Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
            <Eye className="w-4 h-4 text-[#22C55E]" />
            Who can see your location
          </div>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Only the <span className="text-[#F8FAFC] font-medium">{family.approvedCount}</span>{' '}
            admin-approved members of {family.name}. Pending join requests and outsiders are blocked
            by server-side security rules.
          </p>
        </div>

        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
            <Lock className="w-4 h-4 text-[#F59E0B]" />
            Email, tokens & invite protection
          </div>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Your email and notification tokens live in owner-only records. Invite codes are stored
            only as SHA-256 hashes, and optional location history carries a TTL expiration date.
          </p>
        </div>

        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
            <ShieldCheck className="w-4 h-4 text-[#22C55E]" />
            Honest browser tracking limits
          </div>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Because this runs as a web app, GPS updates occur only while the app is open and you
            keep sharing enabled. Closing the tab stops tracking immediately.
          </p>
        </div>

        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
            <ShieldCheck className="w-4 h-4 text-[#94A3B8]" />
            Mapping & terms notice
          </div>
          <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            Interactive maps are powered by Google Maps Platform and are subject to the{' '}
            <a
              href="https://maps.google.com/help/terms_maps/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#F8FAFC] underline hover:text-[#22C55E]"
            >
              Google Maps End User Terms
            </a>{' '}
            and{' '}
            <a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#F8FAFC] underline hover:text-[#22C55E]"
            >
              Google Privacy Policy
            </a>
            .
          </p>
        </div>
      </section>

      {/* Immediate Privacy Actions */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl divide-y divide-[#1E2F4D]">
        {/* Pause Sharing */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#F8FAFC]">Pause live location sharing</h2>
            <p className="text-xs text-[#94A3B8]">
              Immediately stop broadcasting new GPS fixes to your family circle.
            </p>
          </div>
          <button
            disabled={busy || ownMembership.sharingState === 'paused'}
            onClick={handlePauseNow}
            className="min-h-[42px] px-4 rounded-xl bg-[#281E0B] border border-[#F59E0B]/50 text-xs font-semibold text-[#FDE68A] inline-flex items-center justify-center gap-2 hover:bg-[#36280E] disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <PauseCircle className="w-4 h-4" />
            {ownMembership.sharingState === 'paused' ? 'Already Paused' : 'Pause Now'}
          </button>
        </div>

        {/* Erase My Location History */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#F8FAFC]">Delete my location data</h2>
            <p className="text-xs text-[#94A3B8]">
              Deletes your recorded history breadcrumbs and clears your current pin on the live map.
            </p>
          </div>
          {!confirmErase ? (
            <button
              disabled={busy}
              onClick={() => setConfirmErase(true)}
              className="min-h-[42px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#FECACA] inline-flex items-center justify-center gap-2 hover:bg-[#1E2F4D] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Erase My Data
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                disabled={busy}
                onClick={handleEraseHistory}
                className="min-h-[42px] px-4 rounded-xl bg-[#EF4444] text-white text-xs font-bold hover:bg-[#DC2626] cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Deleting…' : 'Confirm Erase'}
              </button>
              <button
                onClick={() => setConfirmErase(false)}
                className="min-h-[42px] px-3 rounded-xl bg-[#16243D] text-xs text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {/* Leave Family Circle */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-[#FECACA]">Leave {family.name}</h2>
            <p className="text-xs text-[#94A3B8]">
              Instantly revokes access so you can no longer see the circle and members lose your
              live record.
            </p>
          </div>
          {!confirmLeave ? (
            <button
              disabled={busy}
              onClick={() => setConfirmLeave(true)}
              className="min-h-[42px] px-4 rounded-xl bg-[#2A1215] border border-[#EF4444]/40 text-xs font-semibold text-[#FECACA] inline-flex items-center justify-center gap-2 hover:bg-[#3B171B] cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Leave Family
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                disabled={busy}
                onClick={handleLeaveFamily}
                className="min-h-[42px] px-4 rounded-xl bg-[#EF4444] text-white text-xs font-bold hover:bg-[#DC2626] cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Leaving…' : 'Confirm Leave'}
              </button>
              <button
                onClick={() => setConfirmLeave(false)}
                className="min-h-[42px] px-3 rounded-xl bg-[#16243D] text-xs text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

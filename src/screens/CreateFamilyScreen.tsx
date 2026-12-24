import { useState, type FormEvent } from 'react';
import { LogOut, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createFamilyCircle } from '../services/databaseService';
import { AppScreen, LIMITS, MAX_FAMILY_MEMBERS } from '../types/models';
import { BrandMark } from '../components/StatusIndicators';
import { sanitizeToastMessage } from '../utils/formatters';

export function CreateFamilyScreen() {
  const { user, profile, navigate, pushToast, handleSignOut, setLastGeneratedInviteCode } = useApp();
  const [familyName, setFamilyName] = useState('');
  const [safetyNote, setSafetyNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result = await createFamilyCircle({
        uid: user.uid,
        displayName: profile?.displayName || user.displayName || 'Family Admin',
        familyName,
        safetyNote,
      });
      setLastGeneratedInviteCode(result.inviteCode);
      pushToast('Family circle created. Copy your one-time invite code from Members.', 'success');
      navigate(AppScreen.MEMBERS);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create family.';
      setErrorMsg(sanitizeToastMessage(msg));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070D19] text-[#F8FAFC] flex flex-col">
      <header className="w-full max-w-5xl mx-auto px-5 py-5 flex items-center justify-between gap-4">
        <BrandMark size="sm" />
        <button
          onClick={() => handleSignOut()}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-5 pb-12">
        <div className="w-full max-w-lg bg-[#0F1A2E] border border-[#1E2F4D] rounded-3xl p-6 sm:p-8 space-y-6">
          {/* Switch between Create and Join */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#070D19] border border-[#1E2F4D]">
            <button
              type="button"
              className="min-h-[40px] rounded-lg bg-[#16243D] text-[#F8FAFC] text-sm font-semibold cursor-default"
            >
              Create Family
            </button>
            <button
              type="button"
              onClick={() => navigate(AppScreen.JOIN_FAMILY)}
              className="min-h-[40px] rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] text-sm font-semibold transition-colors cursor-pointer"
            >
              Join Family
            </button>
          </div>

          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#22C55E]/15 text-[#22C55E] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Create your private circle</h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              You become the Family Admin. Invite up to {MAX_FAMILY_MEMBERS - 1} more members with a
              private code—you approve every request before anyone can see locations.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="family-name" className="block text-xs font-medium text-[#CBD5E1]">
                Family or household name
              </label>
              <input
                id="family-name"
                type="text"
                required
                maxLength={LIMITS.FAMILY_NAME_MAX}
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="e.g., The Okonkwo Household"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="safety-note" className="block text-xs font-medium text-[#CBD5E1]">
                Safety note <span className="text-[#64748B]">(optional)</span>
              </label>
              <textarea
                id="safety-note"
                rows={3}
                maxLength={LIMITS.SAFETY_NOTE_MAX}
                value={safetyNote}
                onChange={(e) => setSafetyNote(e.target.value)}
                placeholder="e.g., Meeting point is Oakridge Library if phones go offline."
                className="w-full p-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22C55E] resize-none"
              />
            </div>

            <p className="text-xs text-[#94A3B8]">
              Your location sharing starts <span className="text-[#F59E0B] font-semibold">Paused</span>{' '}
              by default until you turn it on.
            </p>

            {errorMsg && (
              <p className="text-xs text-[#FECACA] bg-[#EF4444]/10 border border-[#EF4444]/35 rounded-xl p-3 break-words">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-xl bg-[#22C55E] text-[#052E16] font-bold text-sm hover:bg-[#16A34A] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Creating Circle…' : 'Create Family Circle'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Clock, KeyRound, LogOut, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cancelPendingJoinRequest, requestToJoinFamily } from '../services/databaseService';
import { AppScreen, LIMITS } from '../types/models';
import { BrandMark } from '../components/StatusIndicators';
import { sanitizeToastMessage } from '../utils/formatters';

export function JoinFamilyScreen() {
  const { user, profile, family, isPending, ownMembership, navigate, pushToast, handleSignOut } =
    useApp();
  const [inviteCode, setInviteCode] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pending approval wait screen
  if (isPending && ownMembership && user) {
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
          <div className="w-full max-w-md bg-[#0F1A2E] border border-[#1E2F4D] rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#F59E0B]">Pending Approval</p>
              <h1 className="text-2xl font-extrabold tracking-tight">
                Waiting for admin approval
              </h1>
              <p className="text-sm text-[#94A3B8] leading-relaxed">
                Your request to join{' '}
                <span className="text-[#F8FAFC] font-semibold">
                  {family?.name || 'this family circle'}
                </span>{' '}
                has been sent. You&apos;ll enter the dashboard automatically as soon as a family admin
                approves you.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#070D19] border border-[#1E2F4D] space-y-1 text-xs text-[#94A3B8]">
              <p className="text-[#CBD5E1] font-medium">Privacy check</p>
              <p>Your GPS location is NOT being shared and you cannot view anyone else&apos;s location while pending.</p>
            </div>

            <button
              disabled={submitting}
              onClick={async () => {
                setSubmitting(true);
                try {
                  await cancelPendingJoinRequest(user.uid, ownMembership.familyId);
                  pushToast('Join request withdrawn.', 'info');
                  navigate(AppScreen.CREATE_FAMILY);
                } catch (err) {
                  pushToast(err instanceof Error ? err.message : 'Unable to cancel request.', 'error');
                } finally {
                  setSubmitting(false);
                }
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#16243D] border border-[#2A3F63] text-[#FECACA] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#1E2F4D] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              {submitting ? 'Canceling…' : 'Withdraw Request'}
            </button>
          </div>
        </main>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const result = await requestToJoinFamily({
        uid: user.uid,
        displayName: profile?.displayName || user.displayName || 'Family Member',
        inviteCode,
        joinMessage,
      });
      pushToast(`Request sent to join ${result.familyName}.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid or expired invitation code.';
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
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#070D19] border border-[#1E2F4D]">
            <button
              type="button"
              onClick={() => navigate(AppScreen.CREATE_FAMILY)}
              className="min-h-[40px] rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] text-sm font-semibold transition-colors cursor-pointer"
            >
              Create Family
            </button>
            <button
              type="button"
              className="min-h-[40px] rounded-lg bg-[#16243D] text-[#F8FAFC] text-sm font-semibold cursor-default"
            >
              Join Family
            </button>
          </div>

          <div className="space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-[#F59E0B]/15 text-[#F59E0B] flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">Join an existing family</h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Enter the private invite code shared by your Family Admin. Codes are verified by hash
              and your request stays pending until approved.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="invite-code" className="block text-xs font-medium text-[#CBD5E1]">
                Invite code
              </label>
              <input
                id="invite-code"
                type="text"
                required
                maxLength={LIMITS.INVITE_CODE_MAX}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="e.g., K7P9M2XQ"
                className="w-full min-h-[50px] px-4 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-base font-mono tracking-widest text-[#F8FAFC] placeholder:text-[#64748B] placeholder:tracking-normal focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="join-msg" className="block text-xs font-medium text-[#CBD5E1]">
                Short note to admin <span className="text-[#64748B]">(optional)</span>
              </label>
              <input
                id="join-msg"
                type="text"
                maxLength={LIMITS.JOIN_MESSAGE_MAX}
                value={joinMessage}
                onChange={(e) => setJoinMessage(e.target.value)}
                placeholder="e.g., Hi, it's Daniel on my new phone."
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-sm text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#22C55E]"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-[#FECACA] bg-[#EF4444]/10 border border-[#EF4444]/35 rounded-xl p-3 break-words">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || inviteCode.length < LIMITS.INVITE_CODE_MIN}
              className="w-full min-h-[48px] rounded-xl bg-[#22C55E] text-[#052E16] font-bold text-sm hover:bg-[#16A34A] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Submitting Request…' : 'Request to Join'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

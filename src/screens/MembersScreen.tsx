import { useState } from 'react';
import {
  Check,
  Copy,
  MapPin,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  approvePendingMember,
  rejectPendingMember,
  removeApprovedMember,
  rotateFamilyInviteCode,
  updateMemberRole,
} from '../services/databaseService';
import { AppScreen, MAX_FAMILY_MEMBERS, type FamilyMember } from '../types/models';
import { MemberStateLabel } from '../components/StatusIndicators';
import { formatRelativeTime, getInitials } from '../utils/formatters';

export function MembersScreen() {
  const {
    user,
    family,
    ownMembership,
    approvedMembers,
    pendingMembers,
    isAdmin,
    lastGeneratedInviteCode,
    setLastGeneratedInviteCode,
    navigate,
    pushToast,
  } = useApp();

  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);

  if (!family || !ownMembership || !user) return null;

  const isFull = family.approvedCount >= MAX_FAMILY_MEMBERS;

  const handleCopyCode = async () => {
    if (!lastGeneratedInviteCode) return;
    try {
      await navigator.clipboard.writeText(lastGeneratedInviteCode);
      pushToast('One-time invite code copied to clipboard.', 'success');
    } catch {
      pushToast('Select and copy the invite code shown on screen.', 'info');
    }
  };

  const handleRotateCode = async () => {
    if (!isAdmin) return;
    setRotating(true);
    try {
      const result = await rotateFamilyInviteCode({
        familyId: family.id,
        familyName: family.name,
        oldInviteCodeHash: family.inviteCodeHash,
        adminUid: user.uid,
      });
      setLastGeneratedInviteCode(result.inviteCode);
      pushToast('New invite code generated. Copy it now—only its SHA-256 hash is stored.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to rotate invite code.', 'error');
    } finally {
      setRotating(false);
    }
  };

  const handleApprove = async (member: FamilyMember) => {
    setBusyUid(member.uid);
    try {
      await approvePendingMember({
        familyId: family.id,
        currentApprovedCount: family.approvedCount,
        member,
        adminUid: user.uid,
        adminName: ownMembership.displayName,
      });
      pushToast(`${member.displayName} approved.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not approve member.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleReject = async (member: FamilyMember) => {
    setBusyUid(member.uid);
    try {
      await rejectPendingMember(family.id, member.uid);
      pushToast(`Declined request from ${member.displayName}.`, 'info');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not decline request.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemove = async (member: FamilyMember) => {
    setBusyUid(member.uid);
    try {
      await removeApprovedMember({
        familyId: family.id,
        member,
        adminUid: user.uid,
        adminName: ownMembership.displayName,
      });
      pushToast(`${member.displayName} removed from circle.`, 'warning');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not remove member.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleRole = async (member: FamilyMember) => {
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    setBusyUid(member.uid);
    try {
      await updateMemberRole(family.id, member.uid, nextRole);
      pushToast(`${member.displayName} is now ${nextRole === 'admin' ? 'an Admin' : 'a Member'}.`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not change role.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Family Members</h1>
          <p className="text-sm text-[#94A3B8]">
            {family.name} ·{' '}
            <span className="font-mono tabular-nums text-[#F8FAFC]">
              {family.approvedCount}/{MAX_FAMILY_MEMBERS}
            </span>{' '}
            approved members
          </p>
        </div>

        {/* Hashed one-time invite code card */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-3 pl-4 max-w-md">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-[#94A3B8]">
              {lastGeneratedInviteCode ? 'One-time invite code (copy now)' : 'Invite code (hashed)'}
            </p>
            {lastGeneratedInviteCode ? (
              <p className="text-sm font-mono font-semibold tracking-widest text-[#22C55E] select-all">
                {lastGeneratedInviteCode}
              </p>
            ) : (
              <p className="text-xs text-[#CBD5E1] leading-snug">
                Stored as SHA-256 hash only; shown once on creation or rotation.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {lastGeneratedInviteCode && (
              <button
                onClick={handleCopyCode}
                aria-label="Copy invite code"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#16243D] text-[#F8FAFC] flex items-center justify-center hover:bg-[#1E2F4D] transition-colors cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
            {isAdmin && (
              <button
                onClick={handleRotateCode}
                disabled={rotating}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#16243D] border border-[#2A3F63] text-[#F8FAFC] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E2F4D] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
                {lastGeneratedInviteCode ? 'Rotate' : 'New Code'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pending Requests (Admin Queue) */}
      {isAdmin && pendingMembers.length > 0 && (
        <section className="bg-[#0F1A2E] border border-[#F59E0B]/40 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#FDE68A]">
              Pending Approval ({pendingMembers.length})
            </h2>
            {isFull && (
              <span className="text-xs text-[#FCA5A5]">Circle is at 10-member limit</span>
            )}
          </div>

          <div className="divide-y divide-[#1E2F4D]">
            {pendingMembers.map((member) => (
              <div
                key={member.uid}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-sm font-semibold text-[#F8FAFC]">{member.displayName}</p>
                  {member.joinMessage && (
                    <p className="text-xs text-[#94A3B8] truncate">&ldquo;{member.joinMessage}&rdquo;</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    disabled={isFull || busyUid === member.uid}
                    onClick={() => handleApprove(member)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#16A34A] transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    Approve
                  </button>
                  <button
                    disabled={busyUid === member.uid}
                    onClick={() => handleReject(member)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#16243D] border border-[#2A3F63] text-[#FECACA] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#1E2F4D] transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <UserX className="w-4 h-4" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Approved Roster */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2F4D] flex items-center justify-between">
          <h2 className="text-base font-bold text-[#F8FAFC]">Approved Members</h2>
          <span className="text-xs text-[#94A3B8]">
            {approvedMembers.filter((m) => m.sharingState === 'active').length} sharing live
          </span>
        </div>

        <div className="divide-y divide-[#1E2F4D]">
          {approvedMembers.map((member) => {
            const isSelf = member.uid === user.uid;
            const ringTone = member.sosActive
              ? 'border-[#EF4444] text-[#FCA5A5] bg-[#EF4444]/15'
              : member.sharingState === 'active'
                ? 'border-[#22C55E]/70 text-[#86EFAC] bg-[#22C55E]/10'
                : 'border-[#F59E0B]/70 text-[#FDE68A] bg-[#F59E0B]/10';

            return (
              <div
                key={member.uid}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#132038]/50 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-full border-2 flex items-center justify-center text-sm font-bold shrink-0 ${ringTone}`}
                  >
                    {getInitials(member.displayName)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#F8FAFC] truncate">
                        {member.displayName}
                        {isSelf ? ' (You)' : ''}
                      </p>
                      <span className="text-xs text-[#64748B]" aria-hidden="true">·</span>
                      <span className="text-xs text-[#94A3B8] capitalize">{member.role}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#94A3B8]">
                      <MemberStateLabel member={member} compact />
                      <span className="text-[#64748B]" aria-hidden="true">·</span>
                      <span>
                        {member.hasLocation
                          ? `Last fix ${formatRelativeTime(member.lastLocationAtIso)}`
                          : 'No GPS fix shared yet'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => navigate(AppScreen.LIVE_MAP, { memberUid: member.uid })}
                    className="min-h-[40px] px-3 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5 hover:bg-[#1E2F4D] transition-colors cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Locate
                  </button>

                  {isAdmin && !isSelf && (
                    <>
                      <button
                        disabled={busyUid === member.uid}
                        onClick={() => handleToggleRole(member)}
                        aria-label={member.role === 'admin' ? 'Set as member' : 'Promote to admin'}
                        title={member.role === 'admin' ? 'Demote to Member' : 'Promote to Admin'}
                        className="min-h-[40px] px-3 rounded-xl bg-[#070D19] border border-[#1E2F4D] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-1.5 hover:border-[#2A3F63] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        {member.role === 'admin' ? (
                          <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                        ) : (
                          <Shield className="w-3.5 h-3.5" />
                        )}
                        {member.role === 'admin' ? 'Admin' : 'Make Admin'}
                      </button>

                      <button
                        disabled={busyUid === member.uid}
                        onClick={() => handleRemove(member)}
                        aria-label={`Remove ${member.displayName}`}
                        title="Remove from circle"
                        className="min-w-[40px] min-h-[40px] rounded-xl bg-[#070D19] border border-[#1E2F4D] text-[#FCA5A5] flex items-center justify-center hover:bg-[#EF4444]/15 hover:border-[#EF4444]/40 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

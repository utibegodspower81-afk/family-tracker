import { useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Bell,
  Clock,
  MapPin,
  Navigation,
  PauseCircle,
  Radio,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppScreen, MAX_FAMILY_MEMBERS } from '../types/models';
import { MemberStateLabel } from '../components/StatusIndicators';
import { formatRelativeTime, getInitials } from '../utils/formatters';

export function DashboardScreen() {
  const {
    family,
    ownMembership,
    approvedMembers,
    pendingMembers,
    isAdmin,
    activeSosAlerts,
    notifications,
    unreadCount,
    gpsState,
    toggleSharing,
    navigate,
    pushToast,
  } = useApp();

  const [toggling, setToggling] = useState(false);

  if (!family || !ownMembership) return null;

  const activeCount = approvedMembers.filter((m) => m.sharingState === 'active').length;
  const pausedCount = approvedMembers.filter((m) => m.sharingState !== 'active').length;
  const isSharing = ownMembership.sharingState === 'active';

  const handleQuickToggle = async () => {
    setToggling(true);
    try {
      await toggleSharing(isSharing ? 'paused' : 'active');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to update sharing status.', 'error');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-medium text-[#94A3B8]">
            {family.name} · {family.approvedCount}/{MAX_FAMILY_MEMBERS} approved members
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
            Family Safety Overview
          </h1>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => navigate(AppScreen.LIVE_MAP)}
            className="min-h-[44px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-sm font-semibold text-[#F8FAFC] inline-flex items-center gap-2 hover:bg-[#1E2F4D] transition-colors cursor-pointer whitespace-nowrap"
          >
            <MapPin className="w-4 h-4 text-[#22C55E]" />
            Open Live Map
          </button>
          <button
            onClick={() => navigate(AppScreen.SOS)}
            className="min-h-[44px] px-4 rounded-xl bg-[#EF4444] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-[#DC2626] transition-colors cursor-pointer whitespace-nowrap"
          >
            <AlertOctagon className="w-4 h-4" />
            SOS
          </button>
        </div>
      </div>

      {/* Pending admin request banner */}
      {isAdmin && pendingMembers.length > 0 && (
        <button
          onClick={() => navigate(AppScreen.MEMBERS)}
          className="w-full text-left p-4 rounded-2xl bg-[#281E0B] border border-[#F59E0B]/40 flex items-center justify-between gap-3 hover:border-[#F59E0B]/70 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#FDE68A]">
              {pendingMembers.length} pending join request{pendingMembers.length > 1 ? 's' : ''}
            </p>
            <p className="text-xs text-[#FCD34D]/80 truncate">
              Review and approve before they can access the family circle.
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#F59E0B] shrink-0" />
        </button>
      )}

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#22C55E]">
            <Navigation className="w-4 h-4" />
            Sharing Live
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-[#F8FAFC]">
            {activeCount}
          </p>
          <p className="text-xs text-[#94A3B8]">Actively opted in</p>
        </div>

        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#F59E0B]">
            <PauseCircle className="w-4 h-4" />
            Paused
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-[#F8FAFC]">
            {pausedCount}
          </p>
          <p className="text-xs text-[#94A3B8]">Location private</p>
        </div>

        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#EF4444]">
            <AlertOctagon className="w-4 h-4" />
            SOS Active
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-[#F8FAFC]">
            {activeSosAlerts.length}
          </p>
          <p className="text-xs text-[#94A3B8]">
            {activeSosAlerts.length === 0 ? 'All clear' : 'Needs attention'}
          </p>
        </div>

        <div className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-[#94A3B8]">
            <Users className="w-4 h-4" />
            Circle Size
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-[#F8FAFC]">
            {family.approvedCount}
            <span className="text-lg text-[#64748B]">/{MAX_FAMILY_MEMBERS}</span>
          </p>
          <p className="text-xs text-[#94A3B8]">Approved members</p>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left column: Own Sharing Control + Roster */}
        <div className="lg:col-span-7 space-y-5">
          {/* Your Voluntary Sharing Card */}
          <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
                <Radio className={`w-4 h-4 ${isSharing ? 'text-[#22C55E]' : 'text-[#F59E0B]'}`} />
                Your Location Sharing
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {isSharing
                  ? gpsState.lastError
                    ? gpsState.lastError
                    : gpsState.lastFix
                      ? `Sharing ${ownMembership.sharingPrecision} browser GPS · last fix ${formatRelativeTime(gpsState.lastFix.recordedAtIso)}.`
                      : 'Waiting for your browser to acquire a real GPS fix…'
                  : 'Your location is currently paused and not updating.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                disabled={toggling}
                onClick={handleQuickToggle}
                className={`min-h-[44px] px-4 rounded-xl text-sm font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                  isSharing
                    ? 'bg-[#281E0B] border border-[#F59E0B]/50 text-[#FDE68A] hover:bg-[#36280E]'
                    : 'bg-[#22C55E] text-[#052E16] hover:bg-[#16A34A]'
                }`}
              >
                {toggling ? 'Updating…' : isSharing ? 'Pause Sharing' : 'Start Sharing'}
              </button>
              <button
                onClick={() => navigate(AppScreen.SHARING)}
                className="min-h-[44px] px-3 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap"
              >
                Controls
              </button>
            </div>
          </section>

          {/* Family Members Snapshot */}
          <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1E2F4D] flex items-center justify-between">
              <h2 className="text-base font-bold text-[#F8FAFC]">Circle Status</h2>
              <button
                onClick={() => navigate(AppScreen.MEMBERS)}
                className="text-xs font-semibold text-[#22C55E] hover:underline cursor-pointer"
              >
                Manage members
              </button>
            </div>

            <div className="divide-y divide-[#1E2F4D]">
              {approvedMembers.map((member) => (
                <button
                  key={member.uid}
                  onClick={() => navigate(AppScreen.LIVE_MAP, { memberUid: member.uid })}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#132038]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full border-2 flex items-center justify-center text-xs font-bold shrink-0 ${
                        member.sosActive
                          ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#FCA5A5]'
                          : member.sharingState === 'active'
                            ? 'border-[#22C55E]/70 bg-[#22C55E]/10 text-[#86EFAC]'
                            : 'border-[#F59E0B]/70 bg-[#F59E0B]/10 text-[#FDE68A]'
                      }`}
                    >
                      {getInitials(member.displayName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F8FAFC] truncate">
                        {member.displayName}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate">
                        {member.hasLocation
                          ? `${formatRelativeTime(member.lastLocationAtIso)} · ±${member.lastAccuracyMeters}m`
                          : 'No GPS position shared'}
                      </p>
                    </div>
                  </div>
                  <MemberStateLabel member={member} compact />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right column: Safety Note + Recent Activity */}
        <div className="lg:col-span-5 space-y-5">
          {family.safetyNote && (
            <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-5 space-y-2">
              <h2 className="text-sm font-bold text-[#F8FAFC]">Household Safety Note</h2>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">{family.safetyNote}</p>
            </section>
          )}

          <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1E2F4D] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#94A3B8]" />
                <h2 className="text-base font-bold text-[#F8FAFC]">Recent Activity</h2>
                {unreadCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[#F59E0B]">
                    · {unreadCount} unread
                  </span>
                )}
              </div>
              <button
                onClick={() => navigate(AppScreen.NOTIFICATIONS)}
                className="text-xs font-semibold text-[#22C55E] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>

            {notifications.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-1">
                <p className="text-sm font-medium text-[#CBD5E1]">No activity yet</p>
                <p className="text-xs text-[#94A3B8]">
                  Member approvals, sharing updates, and SOS events appear here in real time.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#1E2F4D]">
                {notifications.slice(0, 5).map((item) => (
                  <div key={item.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm font-semibold truncate ${
                          item.severity === 'emergency'
                            ? 'text-[#FCA5A5]'
                            : item.severity === 'warning'
                              ? 'text-[#FDE68A]'
                              : 'text-[#F8FAFC]'
                        }`}
                      >
                        {item.title}
                      </p>
                      <span className="text-[11px] text-[#64748B] whitespace-nowrap shrink-0">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">{item.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <button
            onClick={() => navigate(AppScreen.HISTORY)}
            className="w-full p-4 rounded-2xl bg-[#0F1A2E] border border-[#1E2F4D] hover:border-[#2A3F63] flex items-center justify-between gap-3 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Clock className="w-5 h-5 text-[#94A3B8] shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#F8FAFC]">Location History</p>
                <p className="text-xs text-[#94A3B8]">Inspect real opted-in breadcrumbs</p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#64748B] shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
}

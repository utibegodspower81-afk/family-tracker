import { useMemo, useState } from 'react';
import { AlertOctagon, Bell, BellOff, CheckCheck, Info, PauseCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { markAllNotificationsRead, markNotificationRead } from '../services/databaseService';
import type { FamilyNotification } from '../types/models';
import { formatExactTimestamp, formatRelativeTime } from '../utils/formatters';

type NotifFilter = 'all' | 'emergency' | 'membership' | 'sharing';

export function NotificationsScreen() {
  const {
    user,
    family,
    notifications,
    unreadCount,
    browserNotifPermission,
    enableBrowserNotifications,
    pushToast,
  } = useApp();

  const [filter, setFilter] = useState<NotifFilter>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const filtered = useMemo(() => {
    return notifications.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'emergency') return item.severity === 'emergency';
      if (filter === 'membership') {
        return (
          item.type === 'member_joined' ||
          item.type === 'member_approved' ||
          item.type === 'member_removed'
        );
      }
      return item.type === 'sharing_active' || item.type === 'sharing_paused';
    });
  }, [notifications, filter]);

  if (!family || !user) return null;

  const handleMarkOne = async (item: FamilyNotification) => {
    if (item.readByUids.includes(user.uid) || item.readByUids.length >= 10) return;
    try {
      await markNotificationRead(family.id, item.id, user.uid);
    } catch {
      // Logged in databaseService
    }
  };

  const handleMarkAll = async () => {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(family.id, notifications, user.uid);
      pushToast('All notifications marked as read.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to mark notifications read.', 'error');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Notifications</h1>
          <p className="text-sm text-[#94A3B8]">
            Real-time family alerts ·{' '}
            <span className="font-mono tabular-nums text-[#F8FAFC]">{unreadCount}</span> unread
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            disabled={markingAll}
            onClick={handleMarkAll}
            className="min-h-[42px] px-4 rounded-xl bg-[#16243D] border border-[#2A3F63] text-xs font-semibold text-[#F8FAFC] inline-flex items-center gap-2 hover:bg-[#1E2F4D] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <CheckCheck className="w-4 h-4 text-[#22C55E]" />
            Mark All Read
          </button>
        )}
      </div>

      {/* Browser Push Opt-In Bar */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {browserNotifPermission === 'granted' ? (
            <Bell className="w-5 h-5 text-[#22C55E] shrink-0 mt-0.5" />
          ) : (
            <BellOff className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-[#F8FAFC]">
              Browser Notifications:{' '}
              <span className="capitalize">
                {browserNotifPermission === 'default' ? 'Not enabled' : browserNotifPermission}
              </span>
            </p>
            <p className="text-xs text-[#94A3B8]">
              {browserNotifPermission === 'granted'
                ? 'Incoming SOS alerts and family updates can trigger desktop/browser notifications.'
                : browserNotifPermission === 'denied'
                  ? 'Blocked in browser settings. In-app alerts still appear in real time below.'
                  : browserNotifPermission === 'unsupported'
                    ? 'This browser does not support Web Notifications. In-app alerts remain active.'
                    : 'Allow browser alerts so emergency SOS notifications pop up immediately.'}
            </p>
          </div>
        </div>

        {browserNotifPermission === 'default' && (
          <button
            onClick={() => enableBrowserNotifications()}
            className="min-h-[42px] px-4 rounded-xl bg-[#22C55E] text-[#052E16] text-xs font-bold hover:bg-[#16A34A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Enable Browser Alerts
          </button>
        )}
      </section>

      {/* Filter Segmented Control */}
      <div className="flex items-center gap-1.5 p-1 bg-[#0F1A2E] border border-[#1E2F4D] rounded-xl w-fit overflow-x-auto max-w-full">
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'emergency', label: 'Emergency' },
            { key: 'membership', label: 'Membership' },
            { key: 'sharing', label: 'Sharing' },
          ] as { key: NotifFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.key
                ? 'bg-[#16243D] text-[#F8FAFC]'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Alert Feed */}
      <section className="bg-[#0F1A2E] border border-[#1E2F4D] rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center space-y-2">
            <Bell className="w-8 h-8 text-[#64748B] mx-auto" />
            <p className="text-sm font-semibold text-[#CBD5E1]">No notifications in this view</p>
            <p className="text-xs text-[#94A3B8]">
              Real-time SOS alerts, join requests, and sharing changes will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#1E2F4D]">
            {filtered.map((item) => {
              const isRead = item.readByUids.includes(user.uid);
              const Icon =
                item.severity === 'emergency'
                  ? AlertOctagon
                  : item.severity === 'warning'
                    ? PauseCircle
                    : Info;
              const iconColor =
                item.severity === 'emergency'
                  ? 'text-[#EF4444] bg-[#EF4444]/15'
                  : item.severity === 'warning'
                    ? 'text-[#F59E0B] bg-[#F59E0B]/15'
                    : 'text-[#22C55E] bg-[#22C55E]/15';

              return (
                <button
                  key={item.id}
                  onClick={() => handleMarkOne(item)}
                  className={`w-full text-left px-5 py-4 flex items-start gap-3.5 transition-colors cursor-pointer ${
                    isRead ? 'opacity-75 hover:bg-[#132038]/40' : 'bg-[#132038]/60 hover:bg-[#16243D]/70'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${iconColor}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[#F8FAFC]">{item.title}</p>
                      <span className="text-[11px] font-mono tabular-nums text-[#64748B]">
                        {formatRelativeTime(item.createdAt)} · {formatExactTimestamp(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#94A3B8] leading-relaxed">{item.body}</p>
                    {!isRead && (
                      <p className="text-[11px] font-medium text-[#22C55E]">Tap to mark as read</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

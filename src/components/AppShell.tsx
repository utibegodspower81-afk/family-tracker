import { useState, type ReactNode } from 'react';
import {
  AlertOctagon,
  Bell,
  Clock,
  Home,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Radio,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppScreen } from '../types/models';
import { BrandMark, MemberStateLabel } from './StatusIndicators';
import { PWAInstallButton } from './PWAInstallButton';
import { AndroidAppDownloadButton } from './AndroidAppDownloadButton';

interface NavItem {
  screen: AppScreen;
  label: string;
  icon: typeof Home;
  badge?: number;
  tone?: 'danger';
}

export function AppShell({ children }: { children: ReactNode }) {
  const {
    screen,
    navigate,
    family,
    ownMembership,
    activeSosAlerts,
    unreadCount,
    pendingMembers,
    isAdmin,
    handleSignOut,
    toasts,
    dismissToast,
  } = useApp();

  const [moreOpen, setMoreOpen] = useState(false);

  const pendingBadge = isAdmin ? pendingMembers.length : 0;

  const primaryNav: NavItem[] = [
    { screen: AppScreen.DASHBOARD, label: 'Dashboard', icon: Home },
    { screen: AppScreen.LIVE_MAP, label: 'Live Map', icon: MapPin },
    { screen: AppScreen.MEMBERS, label: 'Members', icon: Users, badge: pendingBadge || undefined },
    { screen: AppScreen.SOS, label: 'SOS', icon: AlertOctagon, tone: 'danger' },
  ];

  const secondaryNav: NavItem[] = [
    { screen: AppScreen.SHARING, label: 'Sharing Controls', icon: Radio },
    {
      screen: AppScreen.NOTIFICATIONS,
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount || undefined,
    },
    { screen: AppScreen.HISTORY, label: 'Location History', icon: Clock },
    { screen: AppScreen.PRIVACY, label: 'Privacy', icon: Lock },
    { screen: AppScreen.SETTINGS, label: 'Settings', icon: Settings },
  ];

  const allScreenLabels: Record<AppScreen, string> = {
    [AppScreen.WELCOME]: 'Welcome',
    [AppScreen.AUTH]: 'Sign In',
    [AppScreen.CREATE_FAMILY]: 'Create Family',
    [AppScreen.JOIN_FAMILY]: 'Join Family',
    [AppScreen.DASHBOARD]: 'Dashboard',
    [AppScreen.LIVE_MAP]: 'Live Map',
    [AppScreen.MEMBERS]: 'Family Members',
    [AppScreen.SHARING]: 'Sharing Controls',
    [AppScreen.SOS]: 'Emergency SOS',
    [AppScreen.NOTIFICATIONS]: 'Notifications',
    [AppScreen.HISTORY]: 'Location History',
    [AppScreen.PRIVACY]: 'Privacy',
    [AppScreen.SETTINGS]: 'Settings',
  };

  const isSecondaryActive = secondaryNav.some((item) => item.screen === screen);

  const handleNavClick = (target: AppScreen) => {
    setMoreOpen(false);
    navigate(target);
  };

  return (
    <div className="min-h-screen bg-[#070D19] text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#1E2F4D] bg-[#0B1324] lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 py-5 border-b border-[#1E2F4D]">
          <BrandMark size="md" />
          {family && (
            <p className="mt-2.5 text-xs text-[#94A3B8] truncate">
              {family.name} · {family.approvedCount}/10 members
            </p>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Primary navigation">
          <div className="space-y-1">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = screen === item.screen;
              const isDanger = item.tone === 'danger';
              return (
                <button
                  key={item.screen}
                  onClick={() => handleNavClick(item.screen)}
                  className={`w-full flex items-center justify-between min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? isDanger
                        ? 'bg-[#EF4444]/15 text-[#FCA5A5]'
                        : 'bg-[#16243D] text-[#F8FAFC]'
                      : isDanger
                        ? 'text-[#FCA5A5]/85 hover:bg-[#EF4444]/10 hover:text-[#FCA5A5]'
                        : 'text-[#94A3B8] hover:bg-[#0F1A2E] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="text-xs font-mono tabular-nums text-[#F59E0B]">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#1E2F4D]/80 space-y-1">
            <p className="px-3 pb-1.5 text-xs font-medium text-[#64748B]">Safety & Account</p>
            {secondaryNav.map((item) => {
              const Icon = item.icon;
              const active = screen === item.screen;
              return (
                <button
                  key={item.screen}
                  onClick={() => handleNavClick(item.screen)}
                  className={`w-full flex items-center justify-between min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#16243D] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:bg-[#0F1A2E] hover:text-[#F8FAFC]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="text-xs font-mono tabular-nums text-[#F8FAFC] bg-[#1E2F4D] px-1.5 py-0.5 rounded">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-4 border-t border-[#1E2F4D] space-y-3">
          {ownMembership && (
            <button
              onClick={() => handleNavClick(AppScreen.SHARING)}
              className="w-full text-left p-3 rounded-xl bg-[#0F1A2E] border border-[#1E2F4D] hover:border-[#2A3F63] transition-colors cursor-pointer"
            >
              <p className="text-sm font-semibold text-[#F8FAFC] truncate">{ownMembership.displayName}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <MemberStateLabel member={ownMembership} compact />
                <span className="text-[11px] text-[#64748B] capitalize">{ownMembership.role}</span>
              </div>
            </button>
          )}
          <AndroidAppDownloadButton variant="sidebar" />
          <PWAInstallButton variant="sidebar" />
          <button
            onClick={() => handleSignOut()}
            className="w-full flex items-center justify-center gap-2 min-h-[40px] rounded-xl text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#0F1A2E] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Global Active SOS Banner */}
        {activeSosAlerts.length > 0 && (
          <div
            role="alert"
            className="bg-[#EF4444] text-white px-4 py-2.5 flex items-center justify-between gap-3 shrink-0 z-40"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertOctagon className="w-5 h-5 shrink-0" />
              <p className="text-xs sm:text-sm font-semibold truncate">
                SOS Active: {activeSosAlerts[0].triggeredByName}
                {activeSosAlerts.length > 1 ? ` (+${activeSosAlerts.length - 1} more)` : ''}
              </p>
            </div>
            <button
              onClick={() => handleNavClick(AppScreen.SOS)}
              className="px-3 py-1.5 rounded-lg bg-white text-[#991B1B] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer hover:bg-red-50 transition-colors"
            >
              View SOS
            </button>
          </div>
        )}

        {/* Mobile Compact Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 h-13 px-4 bg-[#070D19]/92 backdrop-blur-md border-b border-[#1E2F4D] flex items-center justify-between gap-3 shrink-0">
          <button
            onClick={() => handleNavClick(AppScreen.DASHBOARD)}
            className="text-left min-w-0 cursor-pointer"
          >
            <span className="block text-sm font-bold tracking-tight text-[#F8FAFC] truncate">
              {allScreenLabels[screen]}
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => handleNavClick(AppScreen.NOTIFICATIONS)}
              aria-label="Notifications"
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setMoreOpen(true)}
              aria-label="More navigation"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Active Screen Viewport */}
        <main
          className={`flex-1 min-w-0 ${
            screen === AppScreen.LIVE_MAP
              ? 'min-h-0 pb-16 lg:pb-0 flex flex-col'
              : 'pb-24 lg:pb-10 px-4 py-5 sm:px-6 lg:px-8 max-w-6xl w-full mx-auto'
          }`}
        >
          {children}
        </main>
      </div>

      {/* Mobile Fixed Thumb-Zone Bottom Tab Bar (<= 64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1324]/95 backdrop-blur-md border-t border-[#1E2F4D] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = screen === item.screen;
            const isDanger = item.tone === 'danger';
            return (
              <button
                key={item.screen}
                onClick={() => handleNavClick(item.screen)}
                className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active
                    ? isDanger
                      ? 'text-[#EF4444]'
                      : 'text-[#22C55E]'
                    : isDanger
                      ? 'text-[#FCA5A5]/80'
                      : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none whitespace-nowrap">
                  {item.screen === AppScreen.LIVE_MAP ? 'Map' : item.label}
                </span>
                {item.badge ? (
                  <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#F59E0B]" />
                ) : null}
              </button>
            );
          })}
          <button
            onClick={() => setMoreOpen(true)}
            className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
              isSecondaryActive ? 'text-[#22C55E]' : 'text-[#94A3B8]'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none whitespace-nowrap">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Bottom Sheet Drawer */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-pointer"
            onClick={() => setMoreOpen(false)}
          />
          <div className="relative bg-[#0F1A2E] border-t border-[#1E2F4D] rounded-t-3xl px-4 pt-3 pb-6 space-y-2 max-h-[82vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-[#2A3F63] rounded-full mx-auto mb-2" />
            <div className="flex items-center justify-between px-2 pb-2 border-b border-[#1E2F4D]">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F8FAFC] truncate">
                  {ownMembership?.displayName || 'Account'}
                </p>
                {family && (
                  <p className="text-xs text-[#94A3B8] truncate">
                    {family.name} · {family.approvedCount}/10 members
                  </p>
                )}
              </div>
              <button
                onClick={() => setMoreOpen(false)}
                aria-label="Close"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-1 space-y-1">
              {secondaryNav.map((item) => {
                const Icon = item.icon;
                const active = screen === item.screen;
                return (
                  <button
                    key={item.screen}
                    onClick={() => handleNavClick(item.screen)}
                    className={`w-full flex items-center justify-between min-h-[48px] px-3 rounded-xl text-sm font-medium cursor-pointer ${
                      active
                        ? 'bg-[#16243D] text-[#F8FAFC]'
                        : 'text-[#CBD5E1] hover:bg-[#16243D]/60'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-5 h-5 text-[#94A3B8]" />
                      {item.label}
                    </span>
                    {item.badge ? (
                      <span className="text-xs font-mono tabular-nums text-[#F59E0B]">{item.badge}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#1E2F4D] space-y-2">
              <AndroidAppDownloadButton variant="drawer" />
              <PWAInstallButton variant="drawer" />
              <button
                onClick={() => {
                  setMoreOpen(false);
                  handleSignOut();
                }}
                className="w-full flex items-center gap-3 min-h-[48px] px-3 rounded-xl text-sm font-medium text-[#FCA5A5] hover:bg-[#EF4444]/10 cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed top-4 left-4 right-4 sm:left-auto sm:right-4 z-[60] flex flex-col gap-2 sm:w-full sm:max-w-sm pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs sm:text-sm shadow-lg max-w-full overflow-hidden ${
                toast.tone === 'error'
                  ? 'bg-[#2A1215] border-[#EF4444]/50 text-[#FECACA]'
                  : toast.tone === 'warning'
                    ? 'bg-[#281E0B] border-[#F59E0B]/50 text-[#FDE68A]'
                    : toast.tone === 'success'
                      ? 'bg-[#0C2417] border-[#22C55E]/50 text-[#BBF7D0]'
                      : 'bg-[#0F1A2E] border-[#2A3F63] text-[#F8FAFC]'
              }`}
            >
              <span className="leading-snug min-w-0 break-words">{toast.message}</span>
              <button
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss message"
                className="text-current opacity-70 hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BrandMark } from './components/StatusIndicators';
import { AppScreen } from './types/models';
import { sanitizeToastMessage } from './utils/formatters';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { AuthScreen } from './screens/AuthScreen';
import { CreateFamilyScreen } from './screens/CreateFamilyScreen';
import { JoinFamilyScreen } from './screens/JoinFamilyScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { LiveMapScreen } from './screens/LiveMapScreen';
import { MembersScreen } from './screens/MembersScreen';
import { SharingControlsScreen } from './screens/SharingControlsScreen';
import { SosScreen } from './screens/SosScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { LocationHistoryScreen } from './screens/LocationHistoryScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { SettingsScreen } from './screens/SettingsScreen';

function AppRouter() {
  const { authReady, user, emailVerified, isApproved, isPending, screen, dataError, clearDataError } =
    useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#070D19] text-[#F8FAFC] flex flex-col items-center justify-center gap-4 p-6">
        <BrandMark size="lg" />
        <p className="text-sm text-[#94A3B8]">Connecting to your family circle…</p>
      </div>
    );
  }

  // Unauthenticated onboarding screens
  if (!user) {
    if (screen === AppScreen.AUTH) return <AuthScreen />;
    return <WelcomeScreen />;
  }

  // Email verification gate (Email/Password signups)
  if (!emailVerified) {
    return <AuthScreen />;
  }

  // Authenticated but pending approval
  if (isPending) {
    return <JoinFamilyScreen />;
  }

  // Authenticated but no family circle yet
  if (!isApproved) {
    if (screen === AppScreen.JOIN_FAMILY) return <JoinFamilyScreen />;
    return <CreateFamilyScreen />;
  }

  // Full authenticated & approved family experience
  const renderApprovedScreen = () => {
    switch (screen) {
      case AppScreen.LIVE_MAP:
        return <LiveMapScreen />;
      case AppScreen.MEMBERS:
        return <MembersScreen />;
      case AppScreen.SHARING:
        return <SharingControlsScreen />;
      case AppScreen.SOS:
        return <SosScreen />;
      case AppScreen.NOTIFICATIONS:
        return <NotificationsScreen />;
      case AppScreen.HISTORY:
        return <LocationHistoryScreen />;
      case AppScreen.PRIVACY:
        return <PrivacyScreen />;
      case AppScreen.SETTINGS:
        return <SettingsScreen />;
      case AppScreen.DASHBOARD:
      default:
        return <DashboardScreen />;
    }
  };

  return (
    <AppShell>
      {dataError && (
        <div className="mb-4 px-4 py-3 rounded-xl bg-[#2A1215] border border-[#EF4444]/40 text-xs text-[#FECACA] flex items-center justify-between gap-3">
          <span className="break-words min-w-0">{sanitizeToastMessage(dataError)}</span>
          <button
            onClick={clearDataError}
            className="text-xs font-semibold underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {renderApprovedScreen()}
    </AppShell>
  );
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <AppProvider>
        <AppRouter />
        <OfflineIndicator />
      </AppProvider>
    </ErrorBoundary>
  );
}

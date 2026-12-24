import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import {
  AppScreen,
  type Family,
  type FamilyMember,
  type FamilyNotification,
  type GpsRuntimeState,
  type HistoryRetentionDays,
  type SharingPrecision,
  type SharingState,
  type SosAlert,
  type ToastMessage,
  type UserProfile,
} from '../types/models';
import {
  refreshCurrentUser,
  resendVerificationEmail,
  signOutUser,
  subscribeToAuthState,
} from '../services/authService';
import {
  backfillLegacyMemberConsent,
  ensureUserProfile,
  publishRealGpsFix,
  subscribeToFamily,
  subscribeToFamilyMembers,
  subscribeToNotifications,
  subscribeToOwnMembership,
  subscribeToSosAlerts,
  subscribeToUserProfile,
  updateSharingSettings,
  updateUserPreferences,
} from '../services/databaseService';
import { sanitizeToastMessage } from '../utils/formatters';
import { testFirestoreConnection } from '../services/firebase';
import {
  applyPrecision,
  haversineDistanceMeters,
  queryGeolocationPermission,
  requestSingleRealFix,
} from '../services/locationService';
import {
  enqueueOfflineFix,
  flushOfflineFixQueue,
  getOfflineQueueCount,
  watchPlatformLocation,
} from '../services/platformLocationService';
import { isAndroidNative } from '../utils/platform';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  type BrowserNotificationPermission,
} from '../services/notificationService';
import { useWakeLock, type WakeLockState } from '../hooks/useWakeLock';

interface AppContextValue {
  // Auth
  authReady: boolean;
  user: User | null;
  emailVerified: boolean;
  profile: UserProfile | null;
  // Navigation
  screen: AppScreen;
  selectedMemberUid: string | null;
  navigate: (screen: AppScreen, options?: { memberUid?: string | null }) => void;
  // Family
  family: Family | null;
  ownMembership: FamilyMember | null;
  members: FamilyMember[];
  approvedMembers: FamilyMember[];
  pendingMembers: FamilyMember[];
  isAdmin: boolean;
  isApproved: boolean;
  isPending: boolean;
  // Safety & Alerts
  sosAlerts: SosAlert[];
  activeSosAlerts: SosAlert[];
  notifications: FamilyNotification[];
  unreadCount: number;
  // One-time plaintext invite code (kept strictly in React memory, never persisted)
  lastGeneratedInviteCode: string | null;
  setLastGeneratedInviteCode: (code: string | null) => void;
  // Real GPS state
  gpsState: GpsRuntimeState;
  requestManualGpsFix: (saveToFamily: boolean) => Promise<void>;
  toggleSharing: (
    nextState: SharingState,
    options?: {
      precision?: SharingPrecision;
      pausedUntilIso?: string;
      historyEnabled?: boolean;
      historyRetentionDays?: HistoryRetentionDays;
      announce?: boolean;
    }
  ) => Promise<void>;
  updateHistoryConsent: (enabled: boolean, retentionDays: HistoryRetentionDays) => Promise<void>;
  // Screen Wake Lock (Keep Screen Awake during active trips)
  wakeLock: WakeLockState;
  // Native Android wrapper runtime info
  isAndroidNativeApp: boolean;
  offlineFixQueueCount: number;
  // Notifications API
  browserNotifPermission: BrowserNotificationPermission;
  enableBrowserNotifications: () => Promise<BrowserNotificationPermission>;
  // Verification & Auth helpers
  handleRefreshVerification: () => Promise<boolean>;
  handleResendVerification: () => Promise<void>;
  handleSignOut: () => Promise<void>;
  // Feedback
  toasts: ToastMessage[];
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  dataError: string | null;
  clearDataError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const INITIAL_GPS_STATE: GpsRuntimeState = {
  permission: 'unknown',
  watching: false,
  lastFix: null,
  lastError: null,
  lastSyncedAtIso: null,
};

const ONBOARDING_SCREENS = new Set<AppScreen>([
  AppScreen.WELCOME,
  AppScreen.AUTH,
  AppScreen.CREATE_FAMILY,
  AppScreen.JOIN_FAMILY,
]);

export function AppProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [screen, setScreen] = useState<AppScreen>(AppScreen.WELCOME);
  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);

  const [family, setFamily] = useState<Family | null>(null);
  const [ownMembership, setOwnMembership] = useState<FamilyMember | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [sosAlerts, setSosAlerts] = useState<SosAlert[]>([]);
  const [notifications, setNotifications] = useState<FamilyNotification[]>([]);

  const [gpsState, setGpsState] = useState<GpsRuntimeState>(INITIAL_GPS_STATE);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<BrowserNotificationPermission>(
    () => getBrowserNotificationPermission()
  );

  const [lastGeneratedInviteCode, setLastGeneratedInviteCode] = useState<string | null>(null);
  const [offlineFixQueueCount, setOfflineFixQueueCount] = useState<number>(() => getOfflineQueueCount());
  const isAndroidNativeApp = isAndroidNative();
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);

  // Refs for GPS throttling & notification deduplication
  const lastSyncRef = useRef<{ timeMs: number; lat: number; lng: number } | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadDoneRef = useRef(false);

  const pushToast = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const clean = sanitizeToastMessage(message);
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message: clean, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearDataError = useCallback(() => setDataError(null), []);

  const navigate = useCallback((next: AppScreen, options?: { memberUid?: string | null }) => {
    if (options && 'memberUid' in options) {
      setSelectedMemberUid(options.memberUid ?? null);
    }
    setScreen(next);
  }, []);

  // Boot Firestore connection check & check initial browser geolocation permission
  useEffect(() => {
    testFirestoreConnection();
    queryGeolocationPermission().then((perm) => {
      setGpsState((prev) => ({ ...prev, permission: perm }));
    });
  }, []);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsub = subscribeToAuthState((fbUser) => {
      setUser(fbUser);
      setEmailVerified(Boolean(fbUser?.emailVerified));
      setAuthReady(true);
      if (!fbUser) {
        setProfile(null);
        setFamily(null);
        setOwnMembership(null);
        setMembers([]);
        setSosAlerts([]);
        setNotifications([]);
        setLastGeneratedInviteCode(null);
        seenNotifIdsRef.current.clear();
        initialNotifLoadDoneRef.current = false;
        setScreen((prev) => (prev === AppScreen.AUTH ? AppScreen.AUTH : AppScreen.WELCOME));
      }
    });
    return unsub;
  }, []);

  // Ensure and subscribe to private user profile once verified
  const uid = user?.uid ?? '';
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !user) return;
    let active = true;
    ensureUserProfile({
      uid,
      email: user.email || '',
      displayName: user.displayName,
    }).catch((err) => {
      if (active) setDataError(err instanceof Error ? err.message : 'Unable to initialize profile.');
    });

    const unsub = subscribeToUserProfile(
      uid,
      (prof) => {
        if (!active) return;
        setProfile(prof);
      },
      (err) => {
        if (active) setDataError(err instanceof Error ? err.message : 'Failed to load profile.');
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [authReady, uid, emailVerified, user]);

  // Determine the family ID to check membership on (active or pending)
  const targetFamilyId = profile?.activeFamilyId || profile?.pendingFamilyId || '';

  // Subscribe to own membership doc inside the target family
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !targetFamilyId) {
      setOwnMembership(null);
      setFamily(null);
      return;
    }

    let cancelled = false;
    const unsubMember = subscribeToOwnMembership(
      targetFamilyId,
      uid,
      (mem) => {
        if (cancelled) return;
        setOwnMembership(mem);
        if (!mem) {
          // Membership was rejected, withdrawn, or removed by an admin
          if (profile?.activeFamilyId === targetFamilyId || profile?.pendingFamilyId === targetFamilyId) {
            updateUserPreferences(uid, { activeFamilyId: '', pendingFamilyId: '' }).catch(() => {});
          }
          setFamily(null);
          setMembers([]);
          setSosAlerts([]);
          setNotifications([]);
        } else if (mem.status === 'approved') {
          if (profile?.activeFamilyId !== targetFamilyId) {
            updateUserPreferences(uid, { activeFamilyId: targetFamilyId, pendingFamilyId: '' }).catch(() => {});
          }
          // One-way backfill for pre-v2 member documents missing consent/retention fields
          if (typeof mem.historyEnabled !== 'boolean' || !mem.historyRetentionDays) {
            backfillLegacyMemberConsent(targetFamilyId, uid).catch(() => {});
          }
        }
      },
      () => {
        if (!cancelled) setOwnMembership(null);
      }
    );

    const unsubFam = subscribeToFamily(
      targetFamilyId,
      (fam) => {
        if (!cancelled) setFamily(fam);
      },
      () => {
        if (!cancelled) setFamily(null);
      }
    );

    return () => {
      cancelled = true;
      unsubMember();
      unsubFam();
    };
  }, [authReady, uid, emailVerified, targetFamilyId, profile?.activeFamilyId, profile?.pendingFamilyId]);

  const isApproved = ownMembership?.status === 'approved';
  const isPending = ownMembership?.status === 'pending';
  const isAdmin = isApproved && ownMembership?.role === 'admin';

  // Keep-screen-awake stays active across screens while signed in and approved
  const wakeLock = useWakeLock(Boolean(uid && emailVerified && isApproved));

  // Subscribe to roster, SOS alerts, and notifications ONLY for approved members
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !targetFamilyId || !isApproved) {
      setMembers([]);
      setSosAlerts([]);
      setNotifications([]);
      seenNotifIdsRef.current.clear();
      initialNotifLoadDoneRef.current = false;
      return;
    }

    const unsubMembers = subscribeToFamilyMembers(
      targetFamilyId,
      setMembers,
      (err) => setDataError(err instanceof Error ? err.message : 'Unable to sync family members.')
    );

    const unsubSos = subscribeToSosAlerts(
      targetFamilyId,
      setSosAlerts,
      (err) => setDataError(err instanceof Error ? err.message : 'Unable to sync SOS alerts.')
    );

    const unsubNotifs = subscribeToNotifications(
      targetFamilyId,
      (items) => {
        if (!initialNotifLoadDoneRef.current) {
          items.forEach((n) => seenNotifIdsRef.current.add(n.id));
          initialNotifLoadDoneRef.current = true;
        } else {
          // Trigger browser notification + toast strictly for newly arriving events from others
          items.forEach((n) => {
            if (seenNotifIdsRef.current.has(n.id)) return;
            seenNotifIdsRef.current.add(n.id);
            if (n.actorUid === uid) return;

            const shouldNotifyCategory =
              (n.severity === 'emergency' && (profile?.notifyOnSos ?? true)) ||
              ((n.type === 'member_joined' || n.type === 'member_approved' || n.type === 'member_removed') &&
                (profile?.notifyOnMembership ?? true)) ||
              ((n.type === 'sharing_active' || n.type === 'sharing_paused') &&
                (profile?.notifyOnSharingChange ?? true));

            if (shouldNotifyCategory) {
              pushToast(n.title, n.severity === 'emergency' ? 'error' : n.severity === 'warning' ? 'warning' : 'info');
              if (profile?.browserNotificationsEnabled && browserNotifPermission === 'granted') {
                showBrowserNotification(n.title, n.body, n.id, n.severity === 'emergency');
              }
            }
          });
        }
        setNotifications(items);
      },
      (err) => setDataError(err instanceof Error ? err.message : 'Unable to sync notifications.')
    );

    return () => {
      unsubMembers();
      unsubSos();
      unsubNotifs();
    };
  }, [
    authReady,
    uid,
    emailVerified,
    targetFamilyId,
    isApproved,
    profile?.notifyOnSos,
    profile?.notifyOnMembership,
    profile?.notifyOnSharingChange,
    profile?.browserNotificationsEnabled,
    browserNotifPermission,
    pushToast,
  ]);

  // Automatic routing gate based on auth, verification, and approval state
  useEffect(() => {
    if (!authReady) return;
    if (!user) return;
    if (!emailVerified) {
      setScreen(AppScreen.AUTH);
      return;
    }
    if (!profile) return;

    if (isApproved) {
      setScreen((prev) => (ONBOARDING_SCREENS.has(prev) ? AppScreen.DASHBOARD : prev));
    } else if (isPending) {
      setScreen(AppScreen.JOIN_FAMILY);
    } else if (!ONBOARDING_SCREENS.has(screen) || screen === AppScreen.AUTH || screen === AppScreen.WELCOME) {
      setScreen(AppScreen.CREATE_FAMILY);
    }
  }, [authReady, user, emailVerified, profile, isApproved, isPending, screen]);

  // Real GPS watching loop — ONLY active while approved AND user explicitly turned sharingState === 'active'
  const shouldWatchGps =
    Boolean(isApproved && ownMembership?.sharingState === 'active' && targetFamilyId && uid);
  const precision: SharingPrecision = ownMembership?.sharingPrecision || 'exact';
  const historyEnabled = Boolean(ownMembership?.historyEnabled);
  const historyRetentionDays: HistoryRetentionDays = ownMembership?.historyRetentionDays ?? 7;
  const intervalMs = (profile?.gpsIntervalSeconds ?? 30) * 1000;
  const distanceThreshold = profile?.distanceThresholdMeters ?? 25;

  useEffect(() => {
    if (!shouldWatchGps) {
      setGpsState((prev) => (prev.watching ? { ...prev, watching: false } : prev));
      return;
    }

    // Check if an optional auto-pause timer already expired
    if (ownMembership?.pausedUntilIso) {
      const pauseAt = Date.parse(ownMembership.pausedUntilIso);
      if (!Number.isNaN(pauseAt) && pauseAt <= Date.now()) {
        updateSharingSettings({
          familyId: targetFamilyId,
          uid,
          displayName: ownMembership.displayName,
          sharingState: 'paused',
          sharingPrecision: precision,
          pausedUntilIso: '',
          announceChange: true,
        }).catch(() => {});
        return;
      }
    }

    setGpsState((prev) => ({ ...prev, watching: true, lastError: null }));

    const stopWatch = watchPlatformLocation(
      (rawFix) => {
        const adjusted = applyPrecision(rawFix.lat, rawFix.lng, rawFix.accuracyMeters, precision);
        const fix = {
          ...rawFix,
          lat: adjusted.lat,
          lng: adjusted.lng,
          accuracyMeters: adjusted.accuracyMeters,
        };

        setGpsState((prev) => ({
          ...prev,
          permission: 'granted',
          watching: true,
          lastFix: fix,
          lastError: null,
        }));

        const now = Date.now();
        const prevSync = lastSyncRef.current;
        const elapsed = prevSync ? now - prevSync.timeMs : Infinity;
        const moved = prevSync
          ? haversineDistanceMeters(prevSync.lat, prevSync.lng, fix.lat, fix.lng)
          : Infinity;

        if (elapsed >= intervalMs || moved >= Math.max(distanceThreshold, 15)) {
          lastSyncRef.current = { timeMs: now, lat: fix.lat, lng: fix.lng };
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            const count = enqueueOfflineFix(fix);
            setOfflineFixQueueCount(count);
            return;
          }
          publishRealGpsFix({
            familyId: targetFamilyId,
            uid,
            fix,
            precision,
            appendToHistory: historyEnabled && (moved >= Math.max(distanceThreshold, 20) || !prevSync),
            historyEnabled,
            historyRetentionDays,
          })
            .then(() => {
              setGpsState((prev) => ({ ...prev, lastSyncedAtIso: fix.recordedAtIso }));
            })
            .catch(() => {
              const count = enqueueOfflineFix(fix);
              setOfflineFixQueueCount(count);
            });
        }
      },
      (message, permissionDenied, isRetrying) => {
        setGpsState((prev) => ({
          ...prev,
          permission: permissionDenied ? 'denied' : prev.permission,
          watching: Boolean(isRetrying),
          lastError: message,
        }));
      },
      precision === 'exact',
      { distanceFilterMeters: Math.max(distanceThreshold, 15) }
    );

    const handleOnlineFlush = () => {
      if (!targetFamilyId || !uid || !isApproved) return;
      flushOfflineFixQueue(async (latestFix) => {
        await publishRealGpsFix({
          familyId: targetFamilyId,
          uid,
          fix: latestFix,
          precision,
          appendToHistory: historyEnabled,
          historyEnabled,
          historyRetentionDays,
        });
        setGpsState((prev) => ({ ...prev, lastSyncedAtIso: latestFix.recordedAtIso }));
      })
        .then(({ remaining }) => setOfflineFixQueueCount(remaining))
        .catch(() => {});
    };
    window.addEventListener('online', handleOnlineFlush);

    return () => {
      window.removeEventListener('online', handleOnlineFlush);
      stopWatch();
    };
  }, [
    shouldWatchGps,
    targetFamilyId,
    uid,
    precision,
    historyEnabled,
    historyRetentionDays,
    intervalMs,
    distanceThreshold,
    ownMembership?.displayName,
    ownMembership?.pausedUntilIso,
  ]);

  const requestManualGpsFix = useCallback(
    async (saveToFamily: boolean) => {
      try {
        const rawFix = await requestSingleRealFix({ enableHighAccuracy: precision === 'exact' });
        const adjusted = applyPrecision(rawFix.lat, rawFix.lng, rawFix.accuracyMeters, precision);
        const fix = {
          ...rawFix,
          lat: adjusted.lat,
          lng: adjusted.lng,
          accuracyMeters: adjusted.accuracyMeters,
        };
        setGpsState((prev) => ({
          ...prev,
          permission: 'granted',
          lastFix: fix,
          lastError: null,
        }));
        if (saveToFamily && targetFamilyId && uid && isApproved) {
          lastSyncRef.current = { timeMs: Date.now(), lat: fix.lat, lng: fix.lng };
          await publishRealGpsFix({
            familyId: targetFamilyId,
            uid,
            fix,
            precision,
            appendToHistory: historyEnabled,
            historyEnabled,
            historyRetentionDays,
          });
          setGpsState((prev) => ({ ...prev, lastSyncedAtIso: fix.recordedAtIso }));
          pushToast('Live GPS position updated.', 'success');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to get your current GPS position.';
        const perm = await queryGeolocationPermission();
        setGpsState((prev) => ({
          ...prev,
          permission: perm,
          lastError: message,
        }));
        pushToast(message, 'warning');
      }
    },
    [precision, historyEnabled, historyRetentionDays, targetFamilyId, uid, isApproved, pushToast]
  );

  const toggleSharing = useCallback(
    async (
      nextState: SharingState,
      options?: {
        precision?: SharingPrecision;
        pausedUntilIso?: string;
        historyEnabled?: boolean;
        historyRetentionDays?: HistoryRetentionDays;
        announce?: boolean;
      }
    ) => {
      if (!targetFamilyId || !uid || !ownMembership) return;
      const nextPrecision = options?.precision ?? ownMembership.sharingPrecision;
      await updateSharingSettings({
        familyId: targetFamilyId,
        uid,
        displayName: ownMembership.displayName,
        sharingState: nextState,
        sharingPrecision: nextPrecision,
        pausedUntilIso: options?.pausedUntilIso ?? '',
        historyEnabled: options?.historyEnabled,
        historyRetentionDays: options?.historyRetentionDays,
        announceChange: options?.announce ?? true,
      });

      if (nextState === 'active') {
        pushToast('Location sharing enabled. Requesting browser GPS…', 'success');
        await requestManualGpsFix(true);
      } else {
        pushToast('Location sharing paused.', 'info');
      }
    },
    [targetFamilyId, uid, ownMembership, pushToast, requestManualGpsFix]
  );

  const updateHistoryConsent = useCallback(
    async (enabled: boolean, retentionDays: HistoryRetentionDays) => {
      if (!targetFamilyId || !uid || !ownMembership) return;
      await updateSharingSettings({
        familyId: targetFamilyId,
        uid,
        displayName: ownMembership.displayName,
        sharingState: ownMembership.sharingState,
        sharingPrecision: ownMembership.sharingPrecision,
        pausedUntilIso: ownMembership.pausedUntilIso,
        historyEnabled: enabled,
        historyRetentionDays: retentionDays,
        announceChange: false,
      });
      pushToast(
        enabled
          ? `Optional location history enabled (${retentionDays}-day retention).`
          : 'Location history paused. New GPS fixes will not be archived.',
        'success'
      );
    },
    [targetFamilyId, uid, ownMembership, pushToast]
  );

  const enableBrowserNotifications = useCallback(async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserNotifPermission(perm);
    if (uid) {
      await updateUserPreferences(uid, {
        browserNotificationsEnabled: perm === 'granted',
      }).catch(() => {});
    }
    if (perm === 'granted') {
      pushToast('Browser notifications enabled.', 'success');
    } else if (perm === 'denied') {
      pushToast('Browser notifications are blocked in your browser settings.', 'warning');
    }
    return perm;
  }, [uid, pushToast]);

  const handleRefreshVerification = useCallback(async () => {
    const updated = await refreshCurrentUser();
    const verified = Boolean(updated?.emailVerified);
    setEmailVerified(verified);
    if (updated) setUser({ ...updated } as User);
    if (verified) {
      pushToast('Email verified. Welcome to FAMILY TRACKER!', 'success');
    } else {
      pushToast('Email is not verified yet. Please click the link in your inbox.', 'warning');
    }
    return verified;
  }, [pushToast]);

  const handleResendVerification = useCallback(async () => {
    await resendVerificationEmail();
    pushToast('Verification email sent. Check your inbox and spam folder.', 'success');
  }, [pushToast]);

  const handleSignOut = useCallback(async () => {
    await wakeLock.release();
    await signOutUser();
    lastSyncRef.current = null;
    setLastGeneratedInviteCode(null);
    setGpsState(INITIAL_GPS_STATE);
    setScreen(AppScreen.WELCOME);
    pushToast('Signed out securely.', 'info');
  }, [pushToast, wakeLock]);

  const approvedMembers = useMemo(
    () => members.filter((m) => m.status === 'approved'),
    [members]
  );
  const pendingMembers = useMemo(
    () => members.filter((m) => m.status === 'pending'),
    [members]
  );
  const activeSosAlerts = useMemo(
    () => sosAlerts.filter((a) => a.status === 'active'),
    [sosAlerts]
  );
  const unreadCount = useMemo(
    () => notifications.filter((n) => uid && !n.readByUids.includes(uid)).length,
    [notifications, uid]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      user,
      emailVerified,
      profile,
      screen,
      selectedMemberUid,
      navigate,
      family,
      ownMembership,
      members,
      approvedMembers,
      pendingMembers,
      isAdmin,
      isApproved,
      isPending,
      sosAlerts,
      activeSosAlerts,
      notifications,
      unreadCount,
      lastGeneratedInviteCode,
      setLastGeneratedInviteCode,
      gpsState,
      requestManualGpsFix,
      toggleSharing,
      updateHistoryConsent,
      wakeLock,
      isAndroidNativeApp,
      offlineFixQueueCount,
      browserNotifPermission,
      enableBrowserNotifications,
      handleRefreshVerification,
      handleResendVerification,
      handleSignOut,
      toasts,
      pushToast,
      dismissToast,
      dataError,
      clearDataError,
    }),
    [
      authReady,
      user,
      emailVerified,
      profile,
      screen,
      selectedMemberUid,
      navigate,
      family,
      ownMembership,
      members,
      approvedMembers,
      pendingMembers,
      isAdmin,
      isApproved,
      isPending,
      sosAlerts,
      activeSosAlerts,
      notifications,
      unreadCount,
      lastGeneratedInviteCode,
      gpsState,
      requestManualGpsFix,
      toggleSharing,
      updateHistoryConsent,
      wakeLock,
      isAndroidNativeApp,
      offlineFixQueueCount,
      browserNotifPermission,
      enableBrowserNotifications,
      handleRefreshVerification,
      handleResendVerification,
      handleSignOut,
      toasts,
      pushToast,
      dismissToast,
      dataError,
      clearDataError,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

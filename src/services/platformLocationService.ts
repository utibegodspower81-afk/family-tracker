import type { RealGpsFix } from '../types/models';
import { getCapacitor, isAndroidNative } from '../utils/platform';
import { watchRealLocation } from './locationService';

const OFFLINE_QUEUE_KEY = 'ft_native_offline_fix_queue';
const MAX_QUEUED_FIXES = 100;

export type AndroidBgPermissionState = 'granted' | 'denied' | 'unknown';

export interface AndroidPermissionStatus {
  notifications: AndroidBgPermissionState;
  location: AndroidBgPermissionState;
}

function readOfflineQueue(): RealGpsFix[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RealGpsFix[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: RealGpsFix[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUED_FIXES)));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineFix(fix: RealGpsFix): number {
  const next = [...readOfflineQueue(), fix].slice(-MAX_QUEUED_FIXES);
  writeOfflineQueue(next);
  return next.length;
}

export function getOfflineQueueCount(): number {
  return readOfflineQueue().length;
}

export function clearOfflineQueue(): void {
  writeOfflineQueue([]);
}

export async function flushOfflineFixQueue(
  publishLatest: (fix: RealGpsFix) => Promise<void>
): Promise<{ flushed: number; remaining: number }> {
  const queued = readOfflineQueue();
  if (queued.length === 0) return { flushed: 0, remaining: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: queued.length };
  }

  // Keep current Firestore writes lean on Starter Tier by publishing the most recent queued fix
  const latest = queued[queued.length - 1];
  try {
    await publishLatest(latest);
    clearOfflineQueue();
    return { flushed: queued.length, remaining: 0 };
  } catch {
    return { flushed: 0, remaining: queued.length };
  }
}

export async function openAndroidAppSettings(): Promise<boolean> {
  const cap = getCapacitor();
  const bg = cap?.Plugins?.BackgroundGeolocation;
  if (bg && typeof bg.openSettings === 'function') {
    await bg.openSettings();
    return true;
  }
  const appPlugin = cap?.Plugins?.App;
  if (appPlugin && typeof appPlugin.openSettings === 'function') {
    await appPlugin.openSettings();
    return true;
  }
  return false;
}

export function readNotificationPermissionState(): AndroidBgPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unknown';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'unknown';
}

/**
 * Platform-aware location watcher:
 * - Inside the Capacitor Android APK: uses the native foreground location service
 *   so updates continue when the app is minimized or the screen is locked.
 * - On Web / PWA / iOS Safari: uses the existing browser Geolocation watcher.
 */
export function watchPlatformLocation(
  onFix: (fix: RealGpsFix) => void,
  onError: (message: string, permissionDenied: boolean, isRetrying?: boolean) => void,
  enableHighAccuracy: boolean,
  options?: {
    distanceFilterMeters?: number;
  }
): () => void {
  const bgPlugin = isAndroidNative() ? getCapacitor()?.Plugins?.BackgroundGeolocation : undefined;

  if (!bgPlugin || typeof bgPlugin.addWatcher !== 'function') {
    return watchRealLocation(onFix, onError, enableHighAccuracy);
  }

  let disposed = false;
  let watcherId: string | null = null;
  let fallbackStop: (() => void) | null = null;
  const distanceFilter = Math.max(0, options?.distanceFilterMeters ?? 25);

  bgPlugin
    .addWatcher(
      {
        backgroundTitle: 'FAMILY TRACKER · Sharing Live',
        backgroundMessage: 'Your location is actively shared with your approved family circle.',
        requestPermissions: true,
        stale: false,
        distanceFilter,
      },
      (location, error) => {
        if (disposed) return;
        if (error) {
          const denied = error.code === 'NOT_AUTHORIZED';
          onError(
            denied
              ? 'Background location permission is required. Open App Settings and set Location to "Allow all the time".'
              : error.message || 'Unable to read native Android GPS position right now.',
            denied,
            !denied
          );
          return;
        }
        if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) {
          return;
        }
        onFix({
          lat: location.latitude,
          lng: location.longitude,
          accuracyMeters: Number.isFinite(location.accuracy)
            ? Math.max(0, Math.round(location.accuracy))
            : 0,
          recordedAtIso: new Date(location.time || Date.now()).toISOString(),
          // Keep 'browser-gps' so deployed Firestore rules remain fully compatible without migration
          source: 'browser-gps',
        });
      }
    )
    .then((id) => {
      if (disposed) {
        bgPlugin.removeWatcher({ id }).catch(() => {});
      } else {
        watcherId = id;
      }
    })
    .catch((err) => {
      if (disposed) return;
      // Graceful fallback to browser geolocation if native plugin initialization fails
      onError(
        err instanceof Error
          ? `Native background service unavailable (${err.message}). Falling back to foreground GPS.`
          : 'Native background service unavailable. Falling back to foreground GPS.',
        false,
        true
      );
      fallbackStop = watchRealLocation(onFix, onError, enableHighAccuracy);
    });

  return () => {
    disposed = true;
    if (fallbackStop) {
      fallbackStop();
      fallbackStop = null;
    }
    if (watcherId && typeof bgPlugin.removeWatcher === 'function') {
      bgPlugin.removeWatcher({ id: watcherId }).catch(() => {});
      watcherId = null;
    }
  };
}

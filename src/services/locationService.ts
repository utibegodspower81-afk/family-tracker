import type { GpsPermissionStatus, RealGpsFix, SharingPrecision } from '../types/models';

export function isGeolocationSupported(): boolean {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

export async function queryGeolocationPermission(): Promise<GpsPermissionStatus> {
  if (!isGeolocationSupported()) return 'unsupported';
  if (typeof navigator.permissions === 'undefined' || !navigator.permissions.query) {
    return 'unknown';
  }
  try {
    const result = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
    if (result.state === 'granted' || result.state === 'prompt' || result.state === 'denied') {
      return result.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export function applyPrecision(
  lat: number,
  lng: number,
  accuracyMeters: number,
  precision: SharingPrecision
): { lat: number; lng: number; accuracyMeters: number } {
  if (precision === 'approximate') {
    // Round to 2 decimal places (~1.1 km neighborhood granularity) when user chooses approximate
    return {
      lat: Math.round(lat * 100) / 100,
      lng: Math.round(lng * 100) / 100,
      accuracyMeters: Math.max(Math.round(accuracyMeters), 500),
    };
  }
  return {
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
    accuracyMeters: Math.max(0, Math.round(accuracyMeters)),
  };
}

export function mapGeolocationError(error: GeolocationPositionError): string {
  switch (error.code) {
    case error.PERMISSION_DENIED:
      return 'Location permission denied. Enable location access in your browser settings to share your real position.';
    case error.POSITION_UNAVAILABLE:
      return 'Your device could not determine a position right now. Turn on your device Location/GPS toggle and Wi-Fi, then try again.';
    case error.TIMEOUT:
      return 'Location request timed out on both GPS and Wi-Fi/network. Make sure your device Location toggle is ON, move near a window or open sky, and retry.';
    default:
      return 'Unable to acquire your current location from this browser.';
  }
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRealGpsFix(position: GeolocationPosition): RealGpsFix {
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracyMeters: Number.isFinite(position.coords.accuracy)
      ? Math.max(0, Math.round(position.coords.accuracy))
      : 0,
    recordedAtIso: new Date(position.timestamp || Date.now()).toISOString(),
    source: 'browser-gps',
  };
}

function getPositionOnce(opts: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, opts);
  });
}

export async function requestSingleRealFix(options?: {
  enableHighAccuracy?: boolean;
  timeoutMs?: number;
}): Promise<RealGpsFix> {
  if (!isGeolocationSupported()) {
    throw new Error('This browser does not support Geolocation.');
  }

  const preferHigh = options?.enableHighAccuracy ?? true;
  const attempts: PositionOptions[] = preferHigh
    ? [
        // 1. High-accuracy GPS satellite fix (accept recent 30s fix)
        { enableHighAccuracy: true, timeout: options?.timeoutMs ?? 15000, maximumAge: 30000 },
        // 2. Fallback: real OS fused Wi-Fi/cell/network fix (much faster indoors)
        { enableHighAccuracy: false, timeout: 25000, maximumAge: 60000 },
        // 3. Final fallback: recent real OS cached fix (up to 5 min old) if live radio times out
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
      ]
    : [
        { enableHighAccuracy: false, timeout: options?.timeoutMs ?? 20000, maximumAge: 60000 },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
      ];

  let lastError: GeolocationPositionError | null = null;

  for (const attempt of attempts) {
    try {
      const position = await getPositionOnce(attempt);
      return toRealGpsFix(position);
    } catch (err) {
      const geoErr = err as GeolocationPositionError;
      lastError = geoErr;
      // Never retry if the user explicitly denied location permission
      if (geoErr && geoErr.code === geoErr.PERMISSION_DENIED) {
        throw new Error(mapGeolocationError(geoErr));
      }
    }
  }

  throw new Error(
    lastError ? mapGeolocationError(lastError) : 'Unable to acquire your current location from this browser.'
  );
}

export function watchRealLocation(
  onFix: (fix: RealGpsFix) => void,
  onError: (message: string, permissionDenied: boolean, isRetrying?: boolean) => void,
  enableHighAccuracy: boolean
): () => void {
  if (!isGeolocationSupported()) {
    onError('This browser does not support Geolocation.', false, false);
    return () => {};
  }

  let disposed = false;
  let activeWatchId: number | null = null;
  let retryTimer: number | null = null;
  let usingHighAccuracy = enableHighAccuracy;
  let retryAttempts = 0;

  const clearActive = () => {
    if (activeWatchId !== null) {
      navigator.geolocation.clearWatch(activeWatchId);
      activeWatchId = null;
    }
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const startWatch = (highAcc: boolean) => {
    if (disposed) return;
    if (activeWatchId !== null) {
      navigator.geolocation.clearWatch(activeWatchId);
      activeWatchId = null;
    }
    usingHighAccuracy = highAcc;

    activeWatchId = navigator.geolocation.watchPosition(
      (position) => {
        if (disposed) return;
        retryAttempts = 0;
        onFix(toRealGpsFix(position));
      },
      (err) => {
        if (disposed) return;

        if (err.code === err.PERMISSION_DENIED) {
          clearActive();
          onError(mapGeolocationError(err), true, false);
          return;
        }

        // Automatically downgrade from strict GPS satellite lock to Wi-Fi/cell fused positioning
        if (usingHighAccuracy) {
          startWatch(false);
          return;
        }

        // Transient timeout or weak signal on fused positioning: keep retrying gracefully
        retryAttempts += 1;
        const delayMs = Math.min(8000 * retryAttempts, 30000);
        if (retryAttempts >= 2) {
          onError(
            'Still acquiring a real device location via GPS/Wi-Fi. Keep your phone Location toggle ON and retry if needed.',
            false,
            true
          );
        }

        if (activeWatchId !== null) {
          navigator.geolocation.clearWatch(activeWatchId);
          activeWatchId = null;
        }
        retryTimer = window.setTimeout(() => {
          retryTimer = null;
          startWatch(false);
        }, delayMs);
      },
      {
        enableHighAccuracy: highAcc,
        timeout: highAcc ? 20000 : 30000,
        maximumAge: highAcc ? 30000 : 60000,
      }
    );
  };

  startWatch(enableHighAccuracy);

  return () => {
    disposed = true;
    clearActive();
  };
}


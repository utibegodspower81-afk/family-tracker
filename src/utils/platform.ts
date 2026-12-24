export type NativePlatform = 'android' | 'ios' | 'web';

export interface CapacitorGlobalLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    BackgroundGeolocation?: BackgroundGeolocationPluginLike;
    App?: {
      openSettings?: () => Promise<void>;
    };
  };
}

export interface BackgroundGeolocationLocationLike {
  latitude: number;
  longitude: number;
  accuracy: number;
  time?: number | null;
}

export interface BackgroundGeolocationErrorLike {
  code?: string;
  message?: string;
}

export interface BackgroundGeolocationPluginLike {
  addWatcher: (
    options: {
      backgroundMessage: string;
      backgroundTitle: string;
      requestPermissions: boolean;
      stale: boolean;
      distanceFilter: number;
    },
    callback: (
      location?: BackgroundGeolocationLocationLike,
      error?: BackgroundGeolocationErrorLike
    ) => void
  ) => Promise<string>;
  removeWatcher: (options: { id: string }) => Promise<void>;
  openSettings?: () => Promise<void>;
}

export function getCapacitor(): CapacitorGlobalLike | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobalLike }).Capacitor;
  return cap ?? null;
}

export function isCapacitorNative(): boolean {
  const cap = getCapacitor();
  return typeof cap?.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
}

export function getNativePlatform(): NativePlatform {
  const cap = getCapacitor();
  if (!isCapacitorNative()) return 'web';
  const raw = typeof cap?.getPlatform === 'function' ? cap.getPlatform().toLowerCase() : '';
  if (raw === 'android') return 'android';
  if (raw === 'ios') return 'ios';
  return 'web';
}

export function isAndroidNative(): boolean {
  return getNativePlatform() === 'android';
}

export function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined' || isCapacitorNative()) return false;
  return /android/i.test(navigator.userAgent);
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return (
    /iphone|ipad|ipod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export interface AndroidReleaseInfo {
  url: string | null;
  isLive: boolean;
  version: string | null;
  sizeLabel: string | null;
  notes: string | null;
  minAndroid: string;
}

function sanitizeHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getAndroidReleaseInfo(): AndroidReleaseInfo {
  const env = import.meta.env as Record<string, unknown>;
  const url = sanitizeHttpsUrl(env.VITE_ANDROID_APK_URL);
  const versionRaw = typeof env.VITE_ANDROID_APK_VERSION === 'string' ? env.VITE_ANDROID_APK_VERSION.trim() : '';
  const sizeRaw = typeof env.VITE_ANDROID_APK_SIZE === 'string' ? env.VITE_ANDROID_APK_SIZE.trim() : '';
  const notesRaw = typeof env.VITE_ANDROID_APK_NOTES === 'string' ? env.VITE_ANDROID_APK_NOTES.trim() : '';

  return {
    url,
    isLive: Boolean(url),
    version: versionRaw || null,
    sizeLabel: sizeRaw || null,
    notes: notesRaw || null,
    minAndroid: 'Android 10+',
  };
}

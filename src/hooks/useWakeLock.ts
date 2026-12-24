import { useCallback, useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'ft_keep_screen_awake';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
  removeEventListener: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

function isWakeLockSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as NavigatorWithWakeLock).wakeLock?.request === 'function'
  );
}

function readStoredPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export interface WakeLockState {
  supported: boolean;
  enabled: boolean;
  isActive: boolean;
  error: string | null;
  setEnabled: (next: boolean) => void;
  toggle: () => void;
  release: () => Promise<void>;
}

/**
 * Manages the Screen Wake Lock API so an approved member can keep their screen
 * awake during active trips and let the open browser tab continue streaming GPS.
 * Automatically re-acquires when returning to a visible tab.
 */
export function useWakeLock(allowLock: boolean): WakeLockState {
  const supported = isWakeLockSupported();
  const [enabled, setEnabledState] = useState<boolean>(() =>
    typeof window !== 'undefined' ? readStoredPreference() : false
  );
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const onReleaseRef = useRef<(() => void) | null>(null);

  const release = useCallback(async () => {
    const current = sentinelRef.current;
    sentinelRef.current = null;
    if (current) {
      if (onReleaseRef.current) {
        current.removeEventListener('release', onReleaseRef.current);
      }
      if (!current.released) {
        try {
          await current.release();
        } catch {
          // Ignore release failures when already detached by the OS
        }
      }
    }
    setIsActive(false);
  }, []);

  const acquire = useCallback(async () => {
    if (!supported || !allowLock || !enabled) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (sentinelRef.current && !sentinelRef.current.released) {
      setIsActive(true);
      return;
    }

    try {
      const wakeLock = (navigator as NavigatorWithWakeLock).wakeLock;
      if (!wakeLock) return;
      const sentinel = await wakeLock.request('screen');
      const handleRelease = () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setIsActive(false);
        }
      };
      onReleaseRef.current = handleRelease;
      sentinel.addEventListener('release', handleRelease);
      sentinelRef.current = sentinel;
      setIsActive(true);
      setError(null);
    } catch {
      setIsActive(false);
      setError(
        'Could not keep screen awake right now. Battery saver mode or browser settings may block it.'
      );
    }
  }, [supported, allowLock, enabled]);

  useEffect(() => {
    if (!enabled || !allowLock || !supported) {
      void release();
      if (!enabled) setError(null);
      return;
    }

    void acquire();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      } else {
        setIsActive(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void release();
    };
  }, [enabled, allowLock, supported, acquire, release]);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    setError(null);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage quota/private mode errors
    }
  }, []);

  const toggle = useCallback(() => {
    setEnabled(!enabled);
  }, [enabled, setEnabled]);

  return {
    supported,
    enabled,
    isActive,
    error,
    setEnabled,
    toggle,
    release,
  };
}

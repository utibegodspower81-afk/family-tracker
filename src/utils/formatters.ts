import type { Timestamp } from 'firebase/firestore';

export function generateEntityId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

export function generateInviteCode(length = 8): string {
  // Exclude confusing characters (0/O, 1/I) for human readability
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  const values = new Uint32Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values);
    for (let i = 0; i < length; i++) {
      result += alphabet[values[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      result += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return result;
}

export function formatRelativeTime(isoOrTimestamp: string | Timestamp | null | undefined): string {
  if (!isoOrTimestamp) return 'No timestamp';
  let ms = 0;
  if (typeof isoOrTimestamp === 'string') {
    ms = Date.parse(isoOrTimestamp);
  } else if (typeof isoOrTimestamp.toMillis === 'function') {
    ms = isoOrTimestamp.toMillis();
  }
  if (!ms || Number.isNaN(ms)) return 'No timestamp';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSeconds < 10) return 'Just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays}d ago`;
}

export function formatExactTimestamp(isoOrTimestamp: string | Timestamp | null | undefined): string {
  if (!isoOrTimestamp) return '—';
  let date: Date | null = null;
  if (typeof isoOrTimestamp === 'string') {
    const parsed = Date.parse(isoOrTimestamp);
    if (!Number.isNaN(parsed)) date = new Date(parsed);
  } else if (typeof isoOrTimestamp.toDate === 'function') {
    date = isoOrTimestamp.toDate();
  }
  if (!date) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatCoords(lat: number, lng: number, precision: 'exact' | 'approximate' = 'exact'): string {
  const decimals = precision === 'approximate' ? 2 : 6;
  return `${lat.toFixed(decimals)}, ${lng.toFixed(decimals)}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function sanitizeToastMessage(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"error"')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      const inner = typeof parsed.error === 'string' ? parsed.error : '';
      if (/permission/i.test(inner)) {
        return "You don't have permission to complete this action. Please try refreshing or signing in again.";
      }
      if (/offline|network/i.test(inner)) {
        return 'Connection lost. Please check your internet and try again.';
      }
      if (inner) {
        return inner.length > 140 ? `${inner.slice(0, 137)}…` : inner;
      }
    } catch {
      return 'Something went wrong while syncing with the server. Please try again.';
    }
  }
  return trimmed;
}


import type { Timestamp } from 'firebase/firestore';

// Blueprint-synced limits & constraints
export const MAX_FAMILY_MEMBERS = 10;
export const LIMITS = {
  DISPLAY_NAME_MAX: 80,
  FAMILY_NAME_MAX: 80,
  SAFETY_NOTE_MAX: 240,
  JOIN_MESSAGE_MAX: 160,
  SOS_NOTE_MAX: 280,
  INVITE_CODE_MIN: 6,
  INVITE_CODE_MAX: 12,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  INVITE_CODE_PATTERN: /^[A-Z0-9]+$/,
} as const;

export enum AppScreen {
  WELCOME = 'welcome',
  AUTH = 'auth',
  CREATE_FAMILY = 'create-family',
  JOIN_FAMILY = 'join-family',
  DASHBOARD = 'dashboard',
  LIVE_MAP = 'live-map',
  MEMBERS = 'members',
  SHARING = 'sharing',
  SOS = 'sos',
  NOTIFICATIONS = 'notifications',
  HISTORY = 'history',
  PRIVACY = 'privacy',
  SETTINGS = 'settings',
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type MemberRole = 'admin' | 'member';
export type MemberStatus = 'pending' | 'approved';
export type SharingState = 'active' | 'paused';
export type SharingPrecision = 'exact' | 'approximate';
export type LocationSource = 'none' | 'browser-gps';
export type SosStatus = 'active' | 'resolved';
export type NotificationSeverity = 'emergency' | 'warning' | 'info';
export type NotificationType =
  | 'sos_triggered'
  | 'sos_resolved'
  | 'member_joined'
  | 'member_approved'
  | 'member_removed'
  | 'sharing_active'
  | 'sharing_paused';

export type GpsIntervalOption = 15 | 30 | 60 | 120;
export type DistanceThresholdOption = 0 | 25 | 50 | 100;
export type HistoryRetentionDays = 1 | 7 | 30;

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  activeFamilyId: string;
  pendingFamilyId: string;
  gpsIntervalSeconds: GpsIntervalOption;
  distanceThresholdMeters: DistanceThresholdOption;
  browserNotificationsEnabled: boolean;
  notifyOnSos: boolean;
  notifyOnMembership: boolean;
  notifyOnSharingChange: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FcmTokenRecord {
  tokenHash: string;
  token: string;
  platform: 'web' | 'android' | 'ios';
  updatedAt?: Timestamp | null;
}

export interface InviteHashRecord {
  codeHash: string;
  familyId: string;
  familyName: string;
  createdByUid: string;
  active: boolean;
  expiresAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface Family {
  id: string;
  name: string;
  safetyNote: string;
  inviteCodeHash: string;
  creatorUid: string;
  approvedCount: number;
  activeSosCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FamilyMember {
  uid: string;
  familyId: string;
  displayName: string;
  role: MemberRole;
  status: MemberStatus;
  sharingState: SharingState;
  sharingPrecision: SharingPrecision;
  pausedUntilIso: string;
  historyEnabled: boolean;
  historyRetentionDays: HistoryRetentionDays;
  consentUpdatedAt?: Timestamp | null;
  sosActive: boolean;
  hasLocation: boolean;
  lastLat: number;
  lastLng: number;
  lastAccuracyMeters: number;
  lastLocationAtIso: string;
  lastLocationSource: LocationSource;
  joinMessage: string;
  joinedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MemberLocationState {
  uid: string;
  familyId: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  precision: SharingPrecision;
  source: 'browser-gps';
  recordedAtIso: string;
  updatedAt?: Timestamp | null;
}

export interface LocationPoint {
  id: string;
  uid: string;
  familyId: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  precision: SharingPrecision;
  source: 'browser-gps';
  recordedAtIso: string;
  expiresAt?: Timestamp | null;
  createdAt?: Timestamp | null;
}

export interface SosAlert {
  id: string;
  familyId: string;
  triggeredByUid: string;
  triggeredByName: string;
  note: string;
  status: SosStatus;
  locationAvailable: boolean;
  lat: number;
  lng: number;
  accuracyMeters: number;
  resolvedByUid: string;
  resolvedByName: string;
  resolvedAtIso: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FamilyNotification {
  id: string;
  familyId: string;
  type: NotificationType;
  actorUid: string;
  actorName: string;
  title: string;
  body: string;
  severity: NotificationSeverity;
  readByUids: string[];
  createdAt?: Timestamp | null;
}

export interface RealGpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  recordedAtIso: string;
  source: 'browser-gps';
}

export type GpsPermissionStatus = 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';

export interface GpsRuntimeState {
  permission: GpsPermissionStatus;
  watching: boolean;
  lastFix: RealGpsFix | null;
  lastError: string | null;
  lastSyncedAtIso: string | null;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

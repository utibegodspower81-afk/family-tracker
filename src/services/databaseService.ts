import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  LIMITS,
  MAX_FAMILY_MEMBERS,
  OperationType,
  type DistanceThresholdOption,
  type Family,
  type FamilyMember,
  type FamilyNotification,
  type GpsIntervalOption,
  type HistoryRetentionDays,
  type InviteHashRecord,
  type LocationPoint,
  type MemberRole,
  type NotificationSeverity,
  type NotificationType,
  type RealGpsFix,
  type SharingPrecision,
  type SharingState,
  type SosAlert,
  type UserProfile,
} from '../types/models';
import { normalizeInviteCode, sha256Hex } from '../utils/crypto';
import { generateEntityId, generateInviteCode } from '../utils/formatters';
import { auth, db, handleFirestoreError } from './firebase';

const INVITE_TTL_DAYS = 7;
const MS_PER_DAY = 86_400_000;

function futureTimestampDays(days: number): Timestamp {
  return Timestamp.fromMillis(Date.now() + days * MS_PER_DAY);
}

function safeDisplayName(name: string | null | undefined, email: string | null | undefined): string {
  const clean = (name || '').trim();
  if (clean) return clean.slice(0, LIMITS.DISPLAY_NAME_MAX);
  const emailPrefix = (email || '').split('@')[0]?.trim();
  if (emailPrefix) return emailPrefix.slice(0, LIMITS.DISPLAY_NAME_MAX);
  return 'Family Member';
}

function makeNotificationPayload(params: {
  id: string;
  familyId: string;
  type: NotificationType;
  actorUid: string;
  actorName: string;
  title: string;
  body: string;
  severity: NotificationSeverity;
}) {
  return {
    id: params.id,
    familyId: params.familyId,
    type: params.type,
    actorUid: params.actorUid,
    actorName: params.actorName.slice(0, 80),
    title: params.title.slice(0, 100),
    body: params.body.slice(0, 280),
    severity: params.severity,
    readByUids: [] as string[],
    createdAt: serverTimestamp(),
  };
}

// ============================================================
// USER PROFILE (Strictly Private Owner Document)
// ============================================================

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string | null;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const userRef = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const profile = {
      uid: params.uid,
      email: (params.email || 'user@familytracker.local').trim().slice(0, 254),
      displayName: safeDisplayName(params.displayName, params.email),
      activeFamilyId: '',
      pendingFamilyId: '',
      gpsIntervalSeconds: 30 as GpsIntervalOption,
      distanceThresholdMeters: 25 as DistanceThresholdOption,
      browserNotificationsEnabled: false,
      notifyOnSos: true,
      notifyOnMembership: true,
      notifyOnSharingChange: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, profile);
    return {
      ...profile,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<{
    displayName: string;
    gpsIntervalSeconds: GpsIntervalOption;
    distanceThresholdMeters: DistanceThresholdOption;
    browserNotificationsEnabled: boolean;
    notifyOnSos: boolean;
    notifyOnMembership: boolean;
    notifyOnSharingChange: boolean;
    activeFamilyId: string;
    pendingFamilyId: string;
  }>,
  activeFamilyIdForMemberSync?: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      payload.displayName = updates.displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX) || 'Family Member';
    }
    if (updates.gpsIntervalSeconds !== undefined) payload.gpsIntervalSeconds = updates.gpsIntervalSeconds;
    if (updates.distanceThresholdMeters !== undefined) {
      payload.distanceThresholdMeters = updates.distanceThresholdMeters;
    }
    if (updates.browserNotificationsEnabled !== undefined) {
      payload.browserNotificationsEnabled = updates.browserNotificationsEnabled;
    }
    if (updates.notifyOnSos !== undefined) payload.notifyOnSos = updates.notifyOnSos;
    if (updates.notifyOnMembership !== undefined) payload.notifyOnMembership = updates.notifyOnMembership;
    if (updates.notifyOnSharingChange !== undefined) {
      payload.notifyOnSharingChange = updates.notifyOnSharingChange;
    }
    if (updates.activeFamilyId !== undefined) payload.activeFamilyId = updates.activeFamilyId;
    if (updates.pendingFamilyId !== undefined) payload.pendingFamilyId = updates.pendingFamilyId;

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), payload);

    if (updates.displayName !== undefined && activeFamilyIdForMemberSync) {
      batch.update(doc(db, 'families', activeFamilyIdForMemberSync, 'members', uid), {
        displayName: payload.displayName,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================
// FCM TOKENS (Owner-Isolated, Hashed Document IDs)
// ============================================================

export async function saveFcmToken(
  uid: string,
  token: string,
  platform: 'web' | 'android' | 'ios' = 'web'
): Promise<string> {
  const tokenHash = await sha256Hex(token);
  const path = `users/${uid}/fcmTokens/${tokenHash}`;
  try {
    await setDoc(doc(db, 'users', uid, 'fcmTokens', tokenHash), {
      tokenHash,
      token,
      platform,
      updatedAt: serverTimestamp(),
    });
    return tokenHash;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFcmToken(uid: string, token: string): Promise<void> {
  const tokenHash = await sha256Hex(token);
  const path = `users/${uid}/fcmTokens/${tokenHash}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'fcmTokens', tokenHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// HASHED INVITE CODES & FAMILY CREATION / JOINING
// ============================================================

export async function lookupInviteCode(rawCode: string): Promise<InviteHashRecord | null> {
  const code = normalizeInviteCode(rawCode);
  if (code.length < LIMITS.INVITE_CODE_MIN || code.length > LIMITS.INVITE_CODE_MAX) {
    return null;
  }
  const codeHash = await sha256Hex(code);
  const path = `inviteHashes/${codeHash}`;
  try {
    const snap = await getDoc(doc(db, 'inviteHashes', codeHash));
    if (!snap.exists()) return null;
    const data = snap.data() as InviteHashRecord;
    const expiresAtMs = data.expiresAt?.toMillis?.() ?? 0;
    if (!data.active || expiresAtMs <= Date.now()) {
      return null;
    }
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createFamilyCircle(params: {
  uid: string;
  displayName: string;
  familyName: string;
  safetyNote: string;
}): Promise<{ familyId: string; inviteCode: string; inviteCodeHash: string }> {
  const cleanName = params.familyName.trim().slice(0, LIMITS.FAMILY_NAME_MAX);
  const cleanNote = params.safetyNote.trim().slice(0, LIMITS.SAFETY_NOTE_MAX);
  if (!cleanName) throw new Error('Please enter a family name.');

  const familyId = generateEntityId('fam');
  let inviteCode = generateInviteCode(10);
  let inviteCodeHash = await sha256Hex(inviteCode);
  for (let i = 0; i < 4; i++) {
    const existingInvite = await lookupInviteCode(inviteCode);
    if (!existingInvite) break;
    inviteCode = generateInviteCode(10);
    inviteCodeHash = await sha256Hex(inviteCode);
  }

  const memberName = safeDisplayName(params.displayName, auth.currentUser?.email);
  const batch = writeBatch(db);

  batch.set(doc(db, 'families', familyId), {
    id: familyId,
    name: cleanName,
    safetyNote: cleanNote,
    inviteCodeHash,
    creatorUid: params.uid,
    approvedCount: 1,
    activeSosCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'families', familyId, 'members', params.uid), {
    uid: params.uid,
    familyId,
    displayName: memberName,
    role: 'admin',
    status: 'approved',
    sharingState: 'paused', // Voluntary sharing starts paused until user opts in!
    sharingPrecision: 'exact',
    pausedUntilIso: '',
    historyEnabled: false, // Optional location history starts OFF until explicit opt-in!
    historyRetentionDays: 7,
    consentUpdatedAt: serverTimestamp(),
    sosActive: false,
    hasLocation: false,
    lastLat: 0,
    lastLng: 0,
    lastAccuracyMeters: 0,
    lastLocationAtIso: '',
    lastLocationSource: 'none',
    joinMessage: '',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'inviteHashes', inviteCodeHash), {
    codeHash: inviteCodeHash,
    familyId,
    familyName: cleanName,
    createdByUid: params.uid,
    active: true,
    expiresAt: futureTimestampDays(INVITE_TTL_DAYS),
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.uid), {
    activeFamilyId: familyId,
    pendingFamilyId: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { familyId, inviteCode, inviteCodeHash };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}`);
  }
}

export async function requestToJoinFamily(params: {
  uid: string;
  displayName: string;
  inviteCode: string;
  joinMessage: string;
}): Promise<{ familyId: string; familyName: string }> {
  const invite = await lookupInviteCode(params.inviteCode);
  if (!invite) {
    throw new Error('Invalid or expired invitation code.');
  }

  const familyId = invite.familyId;
  const memberName = safeDisplayName(params.displayName, auth.currentUser?.email);
  const cleanMsg = params.joinMessage.trim().slice(0, LIMITS.JOIN_MESSAGE_MAX);

  // Check if user already has a membership record for this family
  const memberRef = doc(db, 'families', familyId, 'members', params.uid);
  const existingSnap = await getDoc(memberRef).catch(() => null);
  if (existingSnap?.exists()) {
    const existingData = existingSnap.data() as FamilyMember;
    if (existingData.status === 'approved') {
      await updateUserPreferences(params.uid, { activeFamilyId: familyId, pendingFamilyId: '' });
      return { familyId, familyName: invite.familyName };
    }
    await updateUserPreferences(params.uid, { pendingFamilyId: familyId });
    return { familyId, familyName: invite.familyName };
  }

  const notificationId = generateEntityId('ntf');
  const batch = writeBatch(db);

  batch.set(memberRef, {
    uid: params.uid,
    familyId,
    displayName: memberName,
    role: 'member',
    status: 'pending',
    sharingState: 'paused',
    sharingPrecision: 'exact',
    pausedUntilIso: '',
    historyEnabled: false,
    historyRetentionDays: 7,
    consentUpdatedAt: serverTimestamp(),
    sosActive: false,
    hasLocation: false,
    lastLat: 0,
    lastLng: 0,
    lastAccuracyMeters: 0,
    lastLocationAtIso: '',
    lastLocationSource: 'none',
    joinMessage: cleanMsg,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'families', familyId, 'notifications', notificationId),
    makeNotificationPayload({
      id: notificationId,
      familyId,
      type: 'member_joined',
      actorUid: params.uid,
      actorName: memberName,
      title: 'Join request received',
      body: cleanMsg
        ? `${memberName} requested to join: "${cleanMsg}"`
        : `${memberName} requested to join your family circle.`,
      severity: 'info',
    })
  );

  batch.update(doc(db, 'users', params.uid), {
    pendingFamilyId: familyId,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { familyId, familyName: invite.familyName };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `families/${familyId}/members/${params.uid}`);
  }
}

export async function cancelPendingJoinRequest(uid: string, familyId: string): Promise<void> {
  const path = `families/${familyId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'families', familyId, 'members', uid));
    batch.update(doc(db, 'users', uid), {
      pendingFamilyId: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function rotateFamilyInviteCode(params: {
  familyId: string;
  familyName: string;
  oldInviteCodeHash?: string;
  adminUid: string;
}): Promise<{ inviteCode: string; inviteCodeHash: string }> {
  const newCode = generateInviteCode(10);
  const newCodeHash = await sha256Hex(newCode);
  const path = `families/${params.familyId}`;
  try {
    const famRef = doc(db, 'families', params.familyId);
    const famSnap = await getDoc(famRef);
    const famData = famSnap.exists() ? (famSnap.data() as Record<string, unknown>) : {};
    const hasLegacyInviteCode = 'inviteCode' in famData;

    const batch = writeBatch(db);
    batch.set(doc(db, 'inviteHashes', newCodeHash), {
      codeHash: newCodeHash,
      familyId: params.familyId,
      familyName: params.familyName.slice(0, LIMITS.FAMILY_NAME_MAX),
      createdByUid: params.adminUid,
      active: true,
      expiresAt: futureTimestampDays(INVITE_TTL_DAYS),
      createdAt: serverTimestamp(),
    });

    const familyUpdate: Record<string, unknown> = {
      inviteCodeHash: newCodeHash,
      updatedAt: serverTimestamp(),
    };
    // One-way cleanup of legacy plaintext inviteCode field from v1 families
    if (hasLegacyInviteCode) {
      familyUpdate.inviteCode = deleteField();
    }
    batch.update(famRef, familyUpdate);

    // Only delete the previous invite hash if it is a valid SHA-256 hash and exists
    if (
      params.oldInviteCodeHash &&
      /^[a-f0-9]{64}$/.test(params.oldInviteCodeHash) &&
      params.oldInviteCodeHash !== newCodeHash
    ) {
      const oldRef = doc(db, 'inviteHashes', params.oldInviteCodeHash);
      const oldSnap = await getDoc(oldRef).catch(() => null);
      if (oldSnap?.exists()) {
        batch.delete(oldRef);
      }
    }

    await batch.commit();
    return { inviteCode: newCode, inviteCodeHash: newCodeHash };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function backfillLegacyMemberConsent(familyId: string, uid: string): Promise<void> {
  const path = `families/${familyId}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'families', familyId, 'members', uid), {
      historyEnabled: false,
      historyRetentionDays: 7,
      consentUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking best-effort migration for pre-v2 membership docs
  }
}

export async function updateFamilyDetails(
  familyId: string,
  name: string,
  safetyNote: string,
  inviteCodeHash?: string
): Promise<void> {
  const path = `families/${familyId}`;
  try {
    const cleanName = name.trim().slice(0, LIMITS.FAMILY_NAME_MAX);
    const cleanNote = safetyNote.trim().slice(0, LIMITS.SAFETY_NOTE_MAX);
    const batch = writeBatch(db);
    batch.update(doc(db, 'families', familyId), {
      name: cleanName,
      safetyNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
    if (inviteCodeHash) {
      const inviteSnap = await getDoc(doc(db, 'inviteHashes', inviteCodeHash)).catch(() => null);
      if (inviteSnap?.exists()) {
        batch.update(doc(db, 'inviteHashes', inviteCodeHash), {
          familyName: cleanName,
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================
// MEMBER MANAGEMENT (Admin Approval & 10-Member Ceiling)
// ============================================================

export async function approvePendingMember(params: {
  familyId: string;
  currentApprovedCount: number;
  member: FamilyMember;
  adminUid: string;
  adminName: string;
}): Promise<void> {
  if (params.currentApprovedCount >= MAX_FAMILY_MEMBERS) {
    throw new Error(`Your family circle has reached the maximum limit of ${MAX_FAMILY_MEMBERS} approved members.`);
  }
  const path = `families/${params.familyId}/members/${params.member.uid}`;
  const notificationId = generateEntityId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'families', params.familyId, 'members', params.member.uid), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'families', params.familyId), {
      approvedCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'families', params.familyId, 'notifications', notificationId),
      makeNotificationPayload({
        id: notificationId,
        familyId: params.familyId,
        type: 'member_approved',
        actorUid: params.adminUid,
        actorName: params.adminName,
        title: 'Member approved',
        body: `${params.member.displayName} is now an approved member of your family circle.`,
        severity: 'info',
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectPendingMember(familyId: string, memberUid: string): Promise<void> {
  const path = `families/${familyId}/members/${memberUid}`;
  try {
    await deleteDoc(doc(db, 'families', familyId, 'members', memberUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeApprovedMember(params: {
  familyId: string;
  member: FamilyMember;
  adminUid: string;
  adminName: string;
}): Promise<void> {
  const path = `families/${params.familyId}/members/${params.member.uid}`;
  const notificationId = generateEntityId('ntf');
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'families', params.familyId, 'members', params.member.uid));
    batch.update(doc(db, 'families', params.familyId), {
      approvedCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'families', params.familyId, 'notifications', notificationId),
      makeNotificationPayload({
        id: notificationId,
        familyId: params.familyId,
        type: 'member_removed',
        actorUid: params.adminUid,
        actorName: params.adminName,
        title: 'Member removed',
        body: `${params.member.displayName} was removed from the family circle and lost access immediately.`,
        severity: 'warning',
      })
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateMemberRole(
  familyId: string,
  memberUid: string,
  role: MemberRole
): Promise<void> {
  const path = `families/${familyId}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'families', familyId, 'members', memberUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function leaveFamilyCircle(params: {
  uid: string;
  displayName: string;
  familyId: string;
  approvedCount: number;
  hasActiveSos: boolean;
}): Promise<void> {
  const path = `families/${params.familyId}/members/${params.uid}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'families', params.familyId, 'members', params.uid, 'state', 'current'));
    batch.delete(doc(db, 'families', params.familyId, 'members', params.uid));
    if (params.approvedCount > 1) {
      const famUpdates: Record<string, unknown> = {
        approvedCount: increment(-1),
        updatedAt: serverTimestamp(),
      };
      batch.update(doc(db, 'families', params.familyId), famUpdates);
    }
    if (params.hasActiveSos && params.approvedCount > 1) {
      const notificationId = generateEntityId('ntf');
      batch.set(
        doc(db, 'families', params.familyId, 'notifications', notificationId),
        makeNotificationPayload({
          id: notificationId,
          familyId: params.familyId,
          type: 'member_removed',
          actorUid: params.uid,
          actorName: params.displayName,
          title: 'Member left family',
          body: `${params.displayName} left the family circle.`,
          severity: 'info',
        })
      );
    }
    batch.update(doc(db, 'users', params.uid), {
      activeFamilyId: '',
      pendingFamilyId: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================
// SHARING CONTROLS & REAL GPS UPDATES
// ============================================================

export async function updateSharingSettings(params: {
  familyId: string;
  uid: string;
  displayName: string;
  sharingState: SharingState;
  sharingPrecision: SharingPrecision;
  pausedUntilIso: string;
  historyEnabled?: boolean;
  historyRetentionDays?: HistoryRetentionDays;
  announceChange: boolean;
}): Promise<void> {
  const path = `families/${params.familyId}/members/${params.uid}`;
  try {
    const batch = writeBatch(db);
    const memberPayload: Record<string, unknown> = {
      sharingState: params.sharingState,
      sharingPrecision: params.sharingPrecision,
      pausedUntilIso: params.sharingState === 'active' ? '' : params.pausedUntilIso,
      consentUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.historyEnabled !== undefined) {
      memberPayload.historyEnabled = params.historyEnabled;
    }
    if (params.historyRetentionDays !== undefined) {
      memberPayload.historyRetentionDays = params.historyRetentionDays;
    }
    batch.update(doc(db, 'families', params.familyId, 'members', params.uid), memberPayload);

    if (params.announceChange) {
      const notificationId = generateEntityId('ntf');
      const isActive = params.sharingState === 'active';
      batch.set(
        doc(db, 'families', params.familyId, 'notifications', notificationId),
        makeNotificationPayload({
          id: notificationId,
          familyId: params.familyId,
          type: isActive ? 'sharing_active' : 'sharing_paused',
          actorUid: params.uid,
          actorName: params.displayName,
          title: isActive ? 'Location sharing resumed' : 'Location sharing paused',
          body: isActive
            ? `${params.displayName} voluntarily started sharing (${params.sharingPrecision}).`
            : `${params.displayName} paused live location sharing.`,
          severity: isActive ? 'info' : 'warning',
        })
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function publishRealGpsFix(params: {
  familyId: string;
  uid: string;
  fix: RealGpsFix;
  precision: SharingPrecision;
  appendToHistory: boolean;
  historyEnabled: boolean;
  historyRetentionDays: HistoryRetentionDays;
}): Promise<void> {
  const path = `families/${params.familyId}/members/${params.uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'families', params.familyId, 'members', params.uid), {
      hasLocation: true,
      lastLat: params.fix.lat,
      lastLng: params.fix.lng,
      lastAccuracyMeters: params.fix.accuracyMeters,
      lastLocationAtIso: params.fix.recordedAtIso,
      lastLocationSource: 'browser-gps',
      updatedAt: serverTimestamp(),
    });

    // Write isolated current location document (enforced by consent gate in rules)
    batch.set(doc(db, 'families', params.familyId, 'members', params.uid, 'state', 'current'), {
      uid: params.uid,
      familyId: params.familyId,
      lat: params.fix.lat,
      lng: params.fix.lng,
      accuracyMeters: params.fix.accuracyMeters,
      precision: params.precision,
      source: 'browser-gps',
      recordedAtIso: params.fix.recordedAtIso,
      updatedAt: serverTimestamp(),
    });

    // Only persist optional history when user explicitly opted in
    if (params.appendToHistory && params.historyEnabled) {
      const pointId = generateEntityId('loc');
      batch.set(doc(db, 'families', params.familyId, 'members', params.uid, 'history', pointId), {
        uid: params.uid,
        familyId: params.familyId,
        lat: params.fix.lat,
        lng: params.fix.lng,
        accuracyMeters: params.fix.accuracyMeters,
        precision: params.precision,
        source: 'browser-gps',
        recordedAtIso: params.fix.recordedAtIso,
        expiresAt: futureTimestampDays(params.historyRetentionDays),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearMyLocationHistory(familyId: string, uid: string): Promise<number> {
  const path = `families/${familyId}/members/${uid}/history`;
  try {
    const q = query(collection(db, 'families', familyId, 'members', uid, 'history'), limit(200));
    const snap = await getDocs(q);

    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    // Always delete isolated current state document and reset live snapshot for full privacy erase
    batch.delete(doc(db, 'families', familyId, 'members', uid, 'state', 'current'));
    batch.update(doc(db, 'families', familyId, 'members', uid), {
      hasLocation: false,
      lastLat: 0,
      lastLng: 0,
      lastAccuracyMeters: 0,
      lastLocationAtIso: '',
      lastLocationSource: 'none',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMemberLocationHistory(
  familyId: string,
  memberUid: string,
  maxItems = 100
): Promise<LocationPoint[]> {
  const path = `families/${familyId}/members/${memberUid}/history`;
  try {
    const q = query(
      collection(db, 'families', familyId, 'members', memberUid, 'history'),
      orderBy('createdAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LocationPoint, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================
// SOS EMERGENCY ALERTS
// ============================================================

export async function triggerSosAlert(params: {
  familyId: string;
  uid: string;
  displayName: string;
  note: string;
  fix: RealGpsFix | null;
}): Promise<string> {
  const alertId = generateEntityId('sos');
  const notificationId = generateEntityId('ntf');
  const cleanNote = params.note.trim().slice(0, LIMITS.SOS_NOTE_MAX);
  const path = `families/${params.familyId}/sosAlerts/${alertId}`;

  try {
    const batch = writeBatch(db);

    batch.set(doc(db, 'families', params.familyId, 'sosAlerts', alertId), {
      id: alertId,
      familyId: params.familyId,
      triggeredByUid: params.uid,
      triggeredByName: params.displayName.slice(0, 80),
      note: cleanNote,
      status: 'active',
      locationAvailable: Boolean(params.fix),
      lat: params.fix ? params.fix.lat : 0,
      lng: params.fix ? params.fix.lng : 0,
      accuracyMeters: params.fix ? params.fix.accuracyMeters : 0,
      resolvedByUid: '',
      resolvedByName: '',
      resolvedAtIso: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const memberUpdate: Record<string, unknown> = {
      sosActive: true,
      updatedAt: serverTimestamp(),
    };
    if (params.fix) {
      memberUpdate.hasLocation = true;
      memberUpdate.lastLat = params.fix.lat;
      memberUpdate.lastLng = params.fix.lng;
      memberUpdate.lastAccuracyMeters = params.fix.accuracyMeters;
      memberUpdate.lastLocationAtIso = params.fix.recordedAtIso;
      memberUpdate.lastLocationSource = 'browser-gps';
    }
    batch.update(doc(db, 'families', params.familyId, 'members', params.uid), memberUpdate);

    if (params.fix) {
      batch.set(doc(db, 'families', params.familyId, 'members', params.uid, 'state', 'current'), {
        uid: params.uid,
        familyId: params.familyId,
        lat: params.fix.lat,
        lng: params.fix.lng,
        accuracyMeters: params.fix.accuracyMeters,
        precision: 'exact',
        source: 'browser-gps',
        recordedAtIso: params.fix.recordedAtIso,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'families', params.familyId), {
      activeSosCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    const bodyText = cleanNote
      ? `${params.displayName}: ${cleanNote}`
      : params.fix
        ? `${params.displayName} triggered an SOS alert with a live GPS position.`
        : `${params.displayName} triggered an SOS alert. GPS location was unavailable.`;

    batch.set(
      doc(db, 'families', params.familyId, 'notifications', notificationId),
      makeNotificationPayload({
        id: notificationId,
        familyId: params.familyId,
        type: 'sos_triggered',
        actorUid: params.uid,
        actorName: params.displayName,
        title: `SOS Alert: ${params.displayName}`,
        body: bodyText,
        severity: 'emergency',
      })
    );

    await batch.commit();
    return alertId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resolveSosAlert(params: {
  familyId: string;
  alert: SosAlert;
  resolverUid: string;
  resolverName: string;
  currentActiveSosCount: number;
}): Promise<void> {
  const path = `families/${params.familyId}/sosAlerts/${params.alert.id}`;
  const notificationId = generateEntityId('ntf');
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'families', params.familyId, 'sosAlerts', params.alert.id), {
      status: 'resolved',
      resolvedByUid: params.resolverUid,
      resolvedByName: params.resolverName.slice(0, 80),
      resolvedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'families', params.familyId, 'members', params.alert.triggeredByUid), {
      sosActive: false,
      updatedAt: serverTimestamp(),
    });

    if (params.currentActiveSosCount > 0) {
      batch.update(doc(db, 'families', params.familyId), {
        activeSosCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(
      doc(db, 'families', params.familyId, 'notifications', notificationId),
      makeNotificationPayload({
        id: notificationId,
        familyId: params.familyId,
        type: 'sos_resolved',
        actorUid: params.resolverUid,
        actorName: params.resolverName,
        title: 'SOS resolved',
        body: `${params.resolverName} marked ${params.alert.triggeredByName}'s SOS alert as safe/resolved.`,
        severity: 'info',
      })
    );

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ============================================================
// NOTIFICATIONS MARK READ
// ============================================================

export async function markNotificationRead(
  familyId: string,
  notificationId: string,
  uid: string
): Promise<void> {
  const path = `families/${familyId}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'families', familyId, 'notifications', notificationId), {
      readByUids: arrayUnion(uid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  familyId: string,
  notifications: FamilyNotification[],
  uid: string
): Promise<void> {
  const unread = notifications.filter((n) => !n.readByUids.includes(uid) && n.readByUids.length < 10);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.slice(0, 40).forEach((n) => {
      batch.update(doc(db, 'families', familyId, 'notifications', n.id), {
        readByUids: arrayUnion(uid),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `families/${familyId}/notifications`);
  }
}

// ============================================================
// LIVE REAL-TIME SUBSCRIPTIONS (Single Bounded onSnapshot Each)
// ============================================================

export function subscribeToOwnMembership(
  familyId: string,
  uid: string,
  onData: (member: FamilyMember | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}/members/${uid}`;
  return onSnapshot(
    doc(db, 'families', familyId, 'members', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as FamilyMember) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeToFamily(
  familyId: string,
  onData: (family: Family | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}`;
  return onSnapshot(
    doc(db, 'families', familyId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as Family) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeToFamilyMembers(
  familyId: string,
  onData: (members: FamilyMember[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}/members`;
  const q = query(collection(db, 'families', familyId, 'members'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => d.data() as FamilyMember);
      list.sort((a, b) => {
        if (a.sosActive !== b.sosActive) return a.sosActive ? -1 : 1;
        if (a.status !== b.status) return a.status === 'approved' ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeToSosAlerts(
  familyId: string,
  onData: (alerts: SosAlert[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}/sosAlerts`;
  const q = query(
    collection(db, 'families', familyId, 'sosAlerts'),
    orderBy('createdAt', 'desc'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as SosAlert));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeToNotifications(
  familyId: string,
  onData: (items: FamilyNotification[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `families/${familyId}/notifications`;
  const q = query(
    collection(db, 'families', familyId, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as FamilyNotification));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

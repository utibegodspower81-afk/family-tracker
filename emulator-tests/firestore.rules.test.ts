import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const PROJECT_ID = 'family-tracker-rules-test';
const SAMPLE_HASH = 'a'.repeat(64);
const ALT_HASH = 'b'.repeat(64);
const TOKEN_HASH = 'c'.repeat(64);
const FAMILY_ID = 'fam_alpha_01';

let testEnv: RulesTestEnvironment;

function makeMemberData(
  uid: string,
  overrides: Record<string, unknown> = {},
  familyId = FAMILY_ID
) {
  return {
    uid,
    familyId,
    displayName: `Member ${uid}`,
    role: 'member',
    status: 'approved',
    sharingState: 'paused',
    sharingPrecision: 'exact',
    pausedUntilIso: '',
    historyEnabled: false,
    historyRetentionDays: 7,
    consentUpdatedAt: Timestamp.now(),
    sosActive: false,
    hasLocation: false,
    lastLat: 0,
    lastLng: 0,
    lastAccuracyMeters: 0,
    lastLocationAtIso: '',
    lastLocationSource: 'none',
    joinMessage: '',
    joinedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

function makeFamilyData(approvedCount = 2, overrides: Record<string, unknown> = {}) {
  return {
    id: FAMILY_ID,
    name: 'Test Family',
    safetyNote: 'Library meetup',
    inviteCodeHash: SAMPLE_HASH,
    creatorUid: 'admin_1',
    approvedCount,
    activeSosCount: 0,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

function makeUserProfile(uid: string) {
  return {
    uid,
    email: `${uid}@example.com`,
    displayName: `User ${uid}`,
    activeFamilyId: '',
    pendingFamilyId: '',
    gpsIntervalSeconds: 30,
    distanceThresholdMeters: 25,
    browserNotificationsEnabled: false,
    notifyOnSos: true,
    notifyOnMembership: true,
    notifyOnSharingChange: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function authedDb(uid: string, emailVerified = true) {
  return testEnv
    .authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: emailVerified })
    .firestore();
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync(resolve(__dirname, '../firestore.rules'), 'utf8'),
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

async function seedFamilyWithAdminAndMember(options?: {
  approvedCount?: number;
  memberSharingState?: 'active' | 'paused';
  memberHistoryEnabled?: boolean;
}) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families', FAMILY_ID), makeFamilyData(options?.approvedCount ?? 2));
    await setDoc(
      doc(db, 'families', FAMILY_ID, 'members', 'admin_1'),
      makeMemberData('admin_1', { role: 'admin', status: 'approved' })
    );
    await setDoc(
      doc(db, 'families', FAMILY_ID, 'members', 'member_1'),
      makeMemberData('member_1', {
        role: 'member',
        status: 'approved',
        sharingState: options?.memberSharingState ?? 'paused',
        historyEnabled: options?.memberHistoryEnabled ?? false,
      })
    );
    await setDoc(
      doc(db, 'families', FAMILY_ID, 'members', 'pending_1'),
      makeMemberData('pending_1', { role: 'member', status: 'pending' })
    );
    await setDoc(doc(db, 'inviteHashes', SAMPLE_HASH), {
      codeHash: SAMPLE_HASH,
      familyId: FAMILY_ID,
      familyName: 'Test Family',
      createdByUid: 'admin_1',
      active: true,
      expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
      createdAt: Timestamp.now(),
    });
  });
}

describe('FAMILY TRACKER v2 Firestore Security Rules', () => {
  it('denies unauthenticated and unverified accounts by default', async () => {
    await seedFamilyWithAdminAndMember();
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    const unverifiedDb = authedDb('outsider_1', false);

    await assertFails(getDoc(doc(unauthDb, 'families', FAMILY_ID)));
    await assertFails(getDoc(doc(unauthDb, 'inviteHashes', SAMPLE_HASH)));
    await assertFails(getDoc(doc(unverifiedDb, 'inviteHashes', SAMPLE_HASH)));
    await assertFails(setDoc(doc(unverifiedDb, 'users', 'outsider_1'), makeUserProfile('outsider_1')));
  });

  it('enforces strict owner isolation on users and fcmTokens', async () => {
    const dbA = authedDb('user_a');
    const dbB = authedDb('user_b');

    await assertSucceeds(setDoc(doc(dbA, 'users', 'user_a'), makeUserProfile('user_a')));
    await assertFails(getDoc(doc(dbB, 'users', 'user_a')));
    await assertFails(getDocs(collection(dbA, 'users')));

    await assertSucceeds(
      setDoc(doc(dbA, 'users', 'user_a', 'fcmTokens', TOKEN_HASH), {
        tokenHash: TOKEN_HASH,
        token: 'fcm_token_placeholder_123456',
        platform: 'web',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(dbB, 'users', 'user_a', 'fcmTokens', TOKEN_HASH)));
    await assertFails(deleteDoc(doc(dbB, 'users', 'user_a', 'fcmTokens', TOKEN_HASH)));
  });

  it('blocks legacy /invites and prevents /inviteHashes enumeration', async () => {
    await seedFamilyWithAdminAndMember();
    const adminDb = authedDb('admin_1');
    const outsiderDb = authedDb('outsider_1');

    // Legacy plaintext collection locked down
    await assertFails(getDoc(doc(adminDb, 'invites', 'ABC12345')));
    await assertFails(setDoc(doc(adminDb, 'invites', 'ABC12345'), { familyId: FAMILY_ID }));

    // Listing inviteHashes denied to prevent enumeration
    await assertFails(getDocs(collection(outsiderDb, 'inviteHashes')));
    await assertSucceeds(getDoc(doc(outsiderDb, 'inviteHashes', SAMPLE_HASH)));

    // Non-admin cannot forge invite hash pointing at family
    await assertFails(
      setDoc(doc(outsiderDb, 'inviteHashes', ALT_HASH), {
        codeHash: ALT_HASH,
        familyId: FAMILY_ID,
        familyName: 'Test Family',
        createdByUid: 'outsider_1',
        active: true,
        expiresAt: Timestamp.fromMillis(Date.now() + 7 * 86_400_000),
        createdAt: serverTimestamp(),
      })
    );
  });

  it('blocks pending members from reading roster, state/current, or history', async () => {
    await seedFamilyWithAdminAndMember({ memberSharingState: 'active', memberHistoryEnabled: true });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'families', FAMILY_ID, 'members', 'member_1', 'state', 'current'), {
        uid: 'member_1',
        familyId: FAMILY_ID,
        lat: 37.77,
        lng: -122.41,
        accuracyMeters: 10,
        precision: 'exact',
        source: 'browser-gps',
        recordedAtIso: new Date().toISOString(),
        updatedAt: Timestamp.now(),
      });
    });

    const pendingDb = authedDb('pending_1');
    await assertSucceeds(getDoc(doc(pendingDb, 'families', FAMILY_ID, 'members', 'pending_1')));
    await assertFails(getDocs(collection(pendingDb, 'families', FAMILY_ID, 'members')));
    await assertFails(
      getDoc(doc(pendingDb, 'families', FAMILY_ID, 'members', 'member_1', 'state', 'current'))
    );
    await assertFails(
      getDocs(collection(pendingDb, 'families', FAMILY_ID, 'members', 'member_1', 'history'))
    );
  });

  it('enforces the atomic 10-member cap on approval', async () => {
    await seedFamilyWithAdminAndMember({ approvedCount: 9 });
    const adminDb = authedDb('admin_1');

    // 9 -> 10 succeeds
    const okBatch = writeBatch(adminDb);
    okBatch.update(doc(adminDb, 'families', FAMILY_ID, 'members', 'pending_1'), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
    okBatch.update(doc(adminDb, 'families', FAMILY_ID), {
      approvedCount: 10,
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(okBatch.commit());

    // Add 11th pending member and try 10 -> 11 (must fail!)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), 'families', FAMILY_ID, 'members', 'pending_2'),
        makeMemberData('pending_2', { status: 'pending' })
      );
    });
    const overBatch = writeBatch(adminDb);
    overBatch.update(doc(adminDb, 'families', FAMILY_ID, 'members', 'pending_2'), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
    overBatch.update(doc(adminDb, 'families', FAMILY_ID), {
      approvedCount: 11,
      updatedAt: serverTimestamp(),
    });
    await assertFails(overBatch.commit());
  });

  it('prevents cross-member GPS/state/history writes', async () => {
    await seedFamilyWithAdminAndMember({ memberSharingState: 'active', memberHistoryEnabled: true });
    const adminDb = authedDb('admin_1');

    await assertFails(
      updateDoc(doc(adminDb, 'families', FAMILY_ID, 'members', 'member_1'), {
        hasLocation: true,
        lastLat: 37.77,
        lastLng: -122.41,
        lastAccuracyMeters: 10,
        lastLocationAtIso: new Date().toISOString(),
        lastLocationSource: 'browser-gps',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(adminDb, 'families', FAMILY_ID, 'members', 'member_1', 'state', 'current'), {
        uid: 'member_1',
        familyId: FAMILY_ID,
        lat: 37.77,
        lng: -122.41,
        accuracyMeters: 10,
        precision: 'exact',
        source: 'browser-gps',
        recordedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it('enforces consent gate on member GPS updates and state/current writes', async () => {
    await seedFamilyWithAdminAndMember({ memberSharingState: 'paused' });
    const memberDb = authedDb('member_1');

    // Paused & no SOS -> GPS write MUST fail
    await assertFails(
      updateDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1'), {
        hasLocation: true,
        lastLat: 37.77,
        lastLng: -122.41,
        lastAccuracyMeters: 10,
        lastLocationAtIso: new Date().toISOString(),
        lastLocationSource: 'browser-gps',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1', 'state', 'current'), {
        uid: 'member_1',
        familyId: FAMILY_ID,
        lat: 37.77,
        lng: -122.41,
        accuracyMeters: 10,
        precision: 'exact',
        source: 'browser-gps',
        recordedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      })
    );

    // Same-batch SOS activation + state/current write SUCCEEDS
    const sosBatch = writeBatch(memberDb);
    sosBatch.update(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1'), {
      sosActive: true,
      hasLocation: true,
      lastLat: 37.77,
      lastLng: -122.41,
      lastAccuracyMeters: 12,
      lastLocationAtIso: new Date().toISOString(),
      lastLocationSource: 'browser-gps',
      updatedAt: serverTimestamp(),
    });
    sosBatch.set(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1', 'state', 'current'), {
      uid: 'member_1',
      familyId: FAMILY_ID,
      lat: 37.77,
      lng: -122.41,
      accuracyMeters: 12,
      precision: 'exact',
      source: 'browser-gps',
      recordedAtIso: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(sosBatch.commit());
  });

  it('enforces historyEnabled opt-in and 30-day max TTL expiresAt', async () => {
    await seedFamilyWithAdminAndMember({
      memberSharingState: 'active',
      memberHistoryEnabled: false,
    });
    const memberDb = authedDb('member_1');
    const adminDb = authedDb('admin_1');

    const pointPayload = (daysAhead: number) => ({
      uid: 'member_1',
      familyId: FAMILY_ID,
      lat: 37.77,
      lng: -122.41,
      accuracyMeters: 15,
      precision: 'exact',
      source: 'browser-gps',
      recordedAtIso: new Date().toISOString(),
      expiresAt: Timestamp.fromMillis(Date.now() + daysAhead * 86_400_000),
      createdAt: serverTimestamp(),
    });

    // Disabled history -> denied
    await assertFails(
      setDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1', 'history', 'pt_1'), pointPayload(7))
    );

    // Enable history consent
    await assertSucceeds(
      updateDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1'), {
        historyEnabled: true,
        historyRetentionDays: 7,
        consentUpdatedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Beyond 30 days TTL -> denied
    await assertFails(
      setDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1', 'history', 'pt_bad'), pointPayload(35))
    );

    // Valid 7-day TTL -> succeeds
    await assertSucceeds(
      setDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1', 'history', 'pt_ok'), pointPayload(7))
    );

    // Non-owner cannot delete history; owner can
    await assertFails(deleteDoc(doc(adminDb, 'families', FAMILY_ID, 'members', 'member_1', 'history', 'pt_ok')));
    await assertSucceeds(deleteDoc(doc(memberDb, 'families', FAMILY_ID, 'members', 'member_1', 'history', 'pt_ok')));
  });

  it('locks resolved SOS alerts and blocks auditLogs client writes', async () => {
    await seedFamilyWithAdminAndMember();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'families', FAMILY_ID, 'sosAlerts', 'sos_1'), {
        id: 'sos_1',
        familyId: FAMILY_ID,
        triggeredByUid: 'member_1',
        triggeredByName: 'Member member_1',
        note: 'Need pickup',
        status: 'resolved',
        locationAvailable: false,
        lat: 0,
        lng: 0,
        accuracyMeters: 0,
        resolvedByUid: 'admin_1',
        resolvedByName: 'Admin',
        resolvedAtIso: new Date().toISOString(),
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });

    const adminDb = authedDb('admin_1');
    await assertFails(
      updateDoc(doc(adminDb, 'families', FAMILY_ID, 'sosAlerts', 'sos_1'), {
        status: 'active',
        updatedAt: serverTimestamp(),
      })
    );

    await assertFails(
      setDoc(doc(adminDb, 'families', FAMILY_ID, 'auditLogs', 'log_1'), {
        action: 'spoof',
        actorUid: 'admin_1',
      })
    );
    await assertSucceeds(getDocs(collection(adminDb, 'families', FAMILY_ID, 'auditLogs')));
  });

  it('revokes access immediately when a member is removed', async () => {
    await seedFamilyWithAdminAndMember();
    const adminDb = authedDb('admin_1');
    const memberDb = authedDb('member_1');

    await assertSucceeds(getDoc(doc(memberDb, 'families', FAMILY_ID)));

    const removeBatch = writeBatch(adminDb);
    removeBatch.delete(doc(adminDb, 'families', FAMILY_ID, 'members', 'member_1'));
    removeBatch.update(doc(adminDb, 'families', FAMILY_ID), {
      approvedCount: 1,
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(removeBatch.commit());

    await assertFails(getDoc(doc(memberDb, 'families', FAMILY_ID)));
    await assertFails(getDocs(collection(memberDb, 'families', FAMILY_ID, 'members')));
  });
});

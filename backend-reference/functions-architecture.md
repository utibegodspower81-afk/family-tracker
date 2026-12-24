# FAMILY TRACKER — Cloud Functions v2 Reference Blueprint

> **Post-Upgrade Reference Only (Blaze Plan Required)**
>
> The live FAMILY TRACKER web app currently runs on the **Starter Tier** Firebase project (`hardy-axe-j9v0l`), where Cloud Functions and Cloud Billing are not provisioned. This file is a **reference blueprint** for migrating sensitive server-side workflows once you upgrade to a dedicated Blaze-plan Firebase project. **Do NOT wire `firebase-admin` or deploy this code against `hardy-axe-j9v0l`.**

## Why Upgrade Later?
- **Server-side HMAC peppering** (`INVITE_HMAC_PEPPER` secret) prevents offline dictionary guessing of invite codes.
- **Per-user rate limiting** (`rateLimits/{uid}`) stops invite enumeration attempts completely.
- **True server-enforced membership transitions** & immutable `auditLogs/{logId}` writes.
- **Reliable push notifications (FCM fan-out)** to closed/backgrounded devices on SOS trigger/resolution.
- **Scheduled retention cleanup** as a backup to Firestore TTL (`history.expiresAt`).

## Recommended Functions v2 Modules (`functions/src/index.ts`)

```ts
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { createHmac, randomBytes } from 'node:crypto';

initializeApp();
const db = getFirestore();
const INVITE_HMAC_PEPPER = defineSecret('INVITE_HMAC_PEPPER');

const MAX_MEMBERS = 10;
const INVITE_TTL_MS = 7 * 86_400_000;

function hmacInviteCode(rawCode: string, pepper: string): string {
  const normalized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return createHmac('sha256', pepper).update(normalized).digest('hex');
}

function generateReadableCode(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

// 1. Create family group with HMAC-hashed invite + audit log
export const createFamilyGroup = onCall(
  { secrets: [INVITE_HMAC_PEPPER] },
  async (request) => {
    if (!request.auth?.token.email_verified) {
      throw new HttpsError('unauthenticated', 'Verified account required.');
    }
    const uid = request.auth.uid;
    const familyName = String(request.data?.familyName ?? '').trim().slice(0, 80);
    if (!familyName) throw new HttpsError('invalid-argument', 'Family name is required.');

    const familyRef = db.collection('families').doc();
    const inviteCode = generateReadableCode(10);
    const codeHash = hmacInviteCode(inviteCode, INVITE_HMAC_PEPPER.value());
    const now = FieldValue.serverTimestamp();

    await db.runTransaction(async (tx) => {
      tx.set(familyRef, {
        id: familyRef.id,
        name: familyName,
        safetyNote: String(request.data?.safetyNote ?? '').trim().slice(0, 240),
        inviteCodeHash: codeHash,
        creatorUid: uid,
        approvedCount: 1,
        activeSosCount: 0,
        createdAt: now,
        updatedAt: now,
      });
      tx.set(familyRef.collection('members').doc(uid), {
        uid,
        familyId: familyRef.id,
        displayName: String(request.data?.displayName ?? 'Admin').slice(0, 80),
        role: 'admin',
        status: 'approved',
        sharingState: 'paused',
        sharingPrecision: 'exact',
        pausedUntilIso: '',
        historyEnabled: false,
        historyRetentionDays: 7,
        consentUpdatedAt: now,
        sosActive: false,
        hasLocation: false,
        lastLat: 0,
        lastLng: 0,
        lastAccuracyMeters: 0,
        lastLocationAtIso: '',
        lastLocationSource: 'none',
        joinMessage: '',
        joinedAt: now,
        updatedAt: now,
      });
      tx.set(db.collection('inviteHashes').doc(codeHash), {
        codeHash,
        familyId: familyRef.id,
        familyName,
        createdByUid: uid,
        active: true,
        expiresAt: Timestamp.fromMillis(Date.now() + INVITE_TTL_MS),
        createdAt: now,
      });
      tx.set(familyRef.collection('auditLogs').doc(), {
        action: 'family_created',
        actorUid: uid,
        createdAt: now,
      });
    });

    // Returned ONCE to caller; never persisted in plaintext
    return { familyId: familyRef.id, inviteCode };
  }
);

// 2. Rotate invite code (invalidates old hash, writes audit log)
export const rotateInviteCode = onCall(
  { secrets: [INVITE_HMAC_PEPPER] },
  async (request) => {
    const uid = request.auth?.uid;
    const familyId = String(request.data?.familyId ?? '');
    if (!uid || !familyId) throw new HttpsError('unauthenticated', 'Auth required.');

    const newCode = generateReadableCode(10);
    const newHash = hmacInviteCode(newCode, INVITE_HMAC_PEPPER.value());
    const now = FieldValue.serverTimestamp();

    await db.runTransaction(async (tx) => {
      const famRef = db.collection('families').doc(familyId);
      const memberRef = famRef.collection('members').doc(uid);
      const [famSnap, memSnap] = await Promise.all([tx.get(famRef), tx.get(memberRef)]);
      if (!famSnap.exists || memSnap.data()?.role !== 'admin' || memSnap.data()?.status !== 'approved') {
        throw new HttpsError('permission-denied', 'Family admin access required.');
      }
      const oldHash = famSnap.data()?.inviteCodeHash;
      if (oldHash) tx.delete(db.collection('inviteHashes').doc(oldHash));

      tx.set(db.collection('inviteHashes').doc(newHash), {
        codeHash: newHash,
        familyId,
        familyName: famSnap.data()?.name ?? 'Family',
        createdByUid: uid,
        active: true,
        expiresAt: Timestamp.fromMillis(Date.now() + INVITE_TTL_MS),
        createdAt: now,
      });
      tx.update(famRef, { inviteCodeHash: newHash, updatedAt: now });
      tx.set(famRef.collection('auditLogs').doc(), {
        action: 'invite_rotated',
        actorUid: uid,
        createdAt: now,
      });
    });

    return { inviteCode: newCode };
  }
);

// 3. Rate-limited join request (prevents brute-force enumeration)
export const requestJoinByCode = onCall(
  { secrets: [INVITE_HMAC_PEPPER] },
  async (request) => {
    if (!request.auth?.token.email_verified) {
      throw new HttpsError('unauthenticated', 'Verified account required.');
    }
    const uid = request.auth.uid;
    const rawCode = String(request.data?.inviteCode ?? '');
    const rateRef = db.collection('rateLimits').doc(`join_${uid}`);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(rateRef);
      const nowMs = Date.now();
      const windowStart = snap.data()?.windowStartMs ?? nowMs;
      const attempts = nowMs - windowStart < 600_000 ? (snap.data()?.attempts ?? 0) : 0;
      if (attempts >= 5) {
        throw new HttpsError('resource-exhausted', 'Too many attempts. Try again later.');
      }
      tx.set(rateRef, { windowStartMs: nowMs - windowStart < 600_000 ? windowStart : nowMs, attempts: attempts + 1 });
    });

    const codeHash = hmacInviteCode(rawCode, INVITE_HMAC_PEPPER.value());
    const inviteSnap = await db.collection('inviteHashes').doc(codeHash).get();
    const expiresAtMs = inviteSnap.data()?.expiresAt?.toMillis?.() ?? 0;
    if (!inviteSnap.exists || !inviteSnap.data()?.active || expiresAtMs <= Date.now()) {
      // Uniform non-enumerating error message
      throw new HttpsError('not-found', 'Invalid or expired invitation code.');
    }

    const familyId = inviteSnap.data()!.familyId;
    const now = FieldValue.serverTimestamp();
    await db.collection('families').doc(familyId).collection('members').doc(uid).set({
      uid,
      familyId,
      displayName: String(request.data?.displayName ?? 'Member').slice(0, 80),
      role: 'member',
      status: 'pending',
      sharingState: 'paused',
      sharingPrecision: 'exact',
      pausedUntilIso: '',
      historyEnabled: false,
      historyRetentionDays: 7,
      consentUpdatedAt: now,
      sosActive: false,
      hasLocation: false,
      lastLat: 0,
      lastLng: 0,
      lastAccuracyMeters: 0,
      lastLocationAtIso: '',
      lastLocationSource: 'none',
      joinMessage: String(request.data?.joinMessage ?? '').slice(0, 160),
      joinedAt: now,
      updatedAt: now,
    });
    return { familyId, status: 'pending' };
  }
);

// 4. Transactional member approval enforcing the 10-member cap
export const approveMember = onCall(async (request) => {
  const adminUid = request.auth?.uid;
  const familyId = String(request.data?.familyId ?? '');
  const targetUid = String(request.data?.memberUid ?? '');
  if (!adminUid || !familyId || !targetUid) {
    throw new HttpsError('invalid-argument', 'Missing required fields.');
  }

  await db.runTransaction(async (tx) => {
    const famRef = db.collection('families').doc(familyId);
    const adminRef = famRef.collection('members').doc(adminUid);
    const targetRef = famRef.collection('members').doc(targetUid);
    const [famSnap, adminSnap, targetSnap] = await Promise.all([
      tx.get(famRef),
      tx.get(adminRef),
      tx.get(targetRef),
    ]);
    if (adminSnap.data()?.role !== 'admin' || adminSnap.data()?.status !== 'approved') {
      throw new HttpsError('permission-denied', 'Only family admins can approve members.');
    }
    if (!targetSnap.exists || targetSnap.data()?.status !== 'pending') {
      throw new HttpsError('failed-precondition', 'Member is not pending approval.');
    }
    const count = famSnap.data()?.approvedCount ?? 0;
    if (count >= MAX_MEMBERS) {
      throw new HttpsError('resource-exhausted', `Family limit of ${MAX_MEMBERS} reached.`);
    }
    const now = FieldValue.serverTimestamp();
    tx.update(targetRef, { status: 'approved', updatedAt: now });
    tx.update(famRef, { approvedCount: count + 1, updatedAt: now });
    tx.set(famRef.collection('auditLogs').doc(), {
      action: 'member_approved',
      actorUid: adminUid,
      targetUid,
      createdAt: now,
    });
  });
});

// 5. FCM fan-out on SOS creation (with automatic stale token pruning)
export const onSosCreated = onDocumentCreated(
  'families/{familyId}/sosAlerts/{alertId}',
  async (event) => {
    const data = event.data?.data();
    if (!data) return;
    const { familyId } = event.params;

    const membersSnap = await db
      .collection('families')
      .doc(familyId)
      .collection('members')
      .where('status', '==', 'approved')
      .get();

    const tokenDocs: Array<{ ref: FirebaseFirestore.DocumentReference; token: string }> = [];
    for (const member of membersSnap.docs) {
      if (member.id === data.triggeredByUid) continue;
      const tokens = await db.collection('users').doc(member.id).collection('fcmTokens').get();
      tokens.forEach((t) => tokenDocs.push({ ref: t.ref, token: t.data().token }));
    }
    if (tokenDocs.length === 0) return;

    const res = await getMessaging().sendEachForMulticast({
      tokens: tokenDocs.map((t) => t.token),
      notification: {
        title: `SOS Alert: ${data.triggeredByName}`,
        body: data.note || 'Emergency alert triggered in your family circle.',
      },
      data: { familyId, alertId: event.params.alertId, type: 'sos_triggered' },
    });

    const batch = db.batch();
    res.responses.forEach((r, idx) => {
      const code = r.error?.code;
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
        batch.delete(tokenDocs[idx].ref);
      }
    });
    await batch.commit();
  }
);

// 6. Scheduled fallback cleanup for expired location history points
export const purgeExpiredHistory = onSchedule('every 24 hours', async () => {
  const now = Timestamp.now();
  const expiredSnap = await db
    .collectionGroup('history')
    .where('expiresAt', '<=', now)
    .limit(400)
    .get();
  if (expiredSnap.empty) return;
  const batch = db.batch();
  expiredSnap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
});
```

## Secret Provisioning Checklist (Blaze Only)
1. Set `INVITE_HMAC_PEPPER` using `firebase functions:secrets:set INVITE_HMAC_PEPPER` (never commit or ship in client code).
2. Lock down `inviteHashes` client `get`/`create`/`update`/`delete` rules to `allow read, write: if false;` once `createFamilyGroup`, `rotateInviteCode`, and `requestJoinByCode` are live.
3. Configure Firestore TTL policy from `firestore.indexes.json` (`fieldOverrides` on `history.expiresAt`).
4. Run `emulator-tests` in CI before every rules or Functions deploy.

# FAMILY TRACKER — Firestore Security Rules Emulator Tests

This standalone suite tests every core authorization, privacy, consent, retention, and concurrency invariant enforced by `../firestore.rules`.

## Prerequisites
- Node.js 20+
- Java 11+ (required by the Firebase Firestore Emulator)
- Firebase CLI (`npm install -g firebase-tools`)

## Run
```bash
cd emulator-tests
npm install
npm test
```

## Covered Invariants
1. Unauthenticated and unverified email accounts are denied by default.
2. Strict owner isolation on `/users/{uid}` and `/users/{uid}/fcmTokens/{tokenHash}`.
3. Legacy plaintext `/invites/{code}` collection is fully blocked.
4. SHA-256 `/inviteHashes/{codeHash}` blocks `list` enumeration and non-admin creation/spoofing.
5. Pending members cannot read the family roster, live `state/current`, or `/history`.
6. Atomic 10-member cap (`approvedCount` 10 succeeds, 11 is rejected).
7. Members cannot modify another member's GPS snapshot, `state/current`, or `/history`.
8. Consent gate blocks GPS snapshot and `state/current` writes when `sharingState == 'paused'` and `sosActive == false`.
9. Optional `/history` writes fail when `historyEnabled == false` or `expiresAt > 30 days`.
10. History deletion is strictly owner-only; non-owners cannot delete another member's points.
11. Terminal SOS locking (`resolved -> active` transition rejected).
12. Removing a member immediately revokes their access to family data.
13. Client writes to `/families/{familyId}/auditLogs/{logId}` are denied (server/Functions only).

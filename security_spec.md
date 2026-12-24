# FAMILY TRACKER Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: User email addresses and private preferences exist strictly under `/users/{userId}` and are readable/writable only by `request.auth.uid == userId`. Family member documents contain zero email fields.
2. **10-Member Approved Cap**: `/families/{familyId}.approvedCount` is an integer strictly bounded `1 <= approvedCount <= 10`. Admin approval atomically increments `approvedCount` and is rejected if the result exceeds `10`.
3. **Voluntary Membership & Consent**: Joining via `/invites/{inviteCode}` creates a `pending` member with `role: 'member'`, `sharingState: 'paused'`, `hasLocation: false`, and `sosActive: false`. Unapproved (`pending`) users cannot read other members, history, SOS alerts, or notifications.
4. **Authentic Location Ownership**: Only the owning approved member (`memberId == request.auth.uid`) can write their own live coordinates or append to their own `/history` subcollection, and `source` must equal `'browser-gps'`. Only the owning member can delete their own history.
5. **Immutable Audit Fields & Server Timestamps**: `uid`, `familyId`, `creatorUid`, `triggeredByUid`, `actorUid`, and `createdAt` are immutable after creation. All `createdAt`/`updatedAt` timestamps must match `request.time`.
6. **Terminal State Locking on SOS**: Once an `sosAlerts/{alertId}` document transitions from `'active'` to `'resolved'`, it can never be reopened or edited.
7. **Zero Unverified Writes**: Write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Identity Spoofing on Profile**: Create `/users/victimUid` with `{ uid: "attackerUid", ... }` as `attackerUid`.
2. **Cross-User PII Read**: Read `/users/otherUserUid` as `attackerUid`.
3. **Self-Approved Join**: Create `/families/fam1/members/attackerUid` with `{ status: "approved", role: "admin" }`.
4. **11th Member Bypass**: Admin updates `/families/fam1` setting `approvedCount: 11`.
5. **Shadow Ghost Field**: Update `/families/fam1/members/u1` injecting `{ isVerified: true }`.
6. **Location Spoofing for Another Member**: Member A updates Member B's `lastLat`, `lastLng`, or appends to Member B's `/history`.
7. **Fake Location Source**: Append to `/history` with `{ source: "simulated" }`.
8. **Pending Member Scraping**: Pending user calls `list` on `/families/fam1/members`.
9. **Reopening Resolved SOS**: Update `/families/fam1/sosAlerts/a1` from `status: "resolved"` back to `"active"`.
10. **Client-Forged Timestamp**: Create `/families/fam1/sosAlerts/a2` with `createdAt: "2020-01-01T00:00:00Z"`.
11. **ID Poisoning**: Create `/families/<150-char-junk>` or `/invites/bad$code!`.
12. **Blanket Unauthenticated List**: Unauthenticated or non-member calls `list` on `/families` or `/invites`.

# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Isolation**: A user may never create or update `players_public/{uid}` or `players_private/{uid}` where `{uid} != request.auth.uid`, unless `isSuperAdmin()`.
2. **Privilege Escalation Prevention**: Only a verified Google user with email `pandurizky377@gmail.com` (`request.auth.token.email_verified == true`) can hold `role == 'super_admin'` or read `/activity_logs`. Any non-admin attempting to set `role: 'super_admin'` is rejected.
3. **PII Protection**: Email addresses and private inventory/save data reside solely in `/players_private/{uid}` and can never be read or listed by other players.
4. **Immutable Ownership & Timestamps**: `createdAt`, `uid`, `sellerUid`, `senderUid`, `fromUid`, and `actorUid` are immutable after creation; timestamps must equal `request.time`.
5. **Terminal State Locking**: Once a `market_listings` document transitions to `sold` or `cancelled`, or a `trade_offers` document transitions to `accepted`, `rejected`, or `cancelled`, no non-admin can mutate it.
6. **Master Gate on Guild Subcollections**: `/guilds/{guildId}/members/{memberUid}` writes require the parent `/guilds/{guildId}` document to exist.
7. **String & Array Bounds**: Every string and array is bounded in length to prevent resource exhaustion.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Assigned Super Admin**: Normal player creates `/players_public/{uid}` with `role: 'super_admin'`.
2. **Email Spoof Admin**: Unverified token (`email_verified: false`) with `email: 'pandurizky377@gmail.com'` attempts to read `/activity_logs`.
3. **PII Leak Read**: Player A tries to `get` `/players_private/{playerB_uid}`.
4. **PII Blanket List**: Player A tries to `list` `/players_private`.
5. **Shadow Ghost Field**: Player A includes `isBanned: false` when updating `/players_public/{uid}`.
6. **ID Poisoning**: Player creates `/market_listings/a...200chars...` exceeding 128 chars or containing invalid symbols (`$bad`).
7. **Market Price Tampering**: Buyer changes `price` of an active listing during purchase update.
8. **Post-Sale Tampering**: Seller tries to re-activate a `sold` market listing (`status: 'active'`).
9. **Trade Hijacking**: Player C (neither `fromUid` nor `toUid`) tries to `get` or `update` a private trade offer.
10. **Forged Timestamp**: Player submits `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
11. **Orphan Guild Member**: Player writes `/guilds/nonexistent_guild/members/{uid}`.
12. **Chat Impersonation**: Player A creates a `/chat_messages` doc with `senderUid: playerB_uid`.

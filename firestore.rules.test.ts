// Security verification suite specification for Firestore rules (Dirty Dozen payloads)
export const dirtyDozenPayloads = [
  { name: 'Self-Assigned Super Admin', path: '/players_public/userA', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Email Spoof Admin', path: '/activity_logs', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'PII Leak Read', path: '/players_private/userB', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'PII Blanket List', path: '/players_private', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Ghost Field', path: '/players_public/userA', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'ID Poisoning', path: '/market_listings/' + 'a'.repeat(160), op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Market Price Tampering', path: '/market_listings/listing1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Post-Sale Tampering', path: '/market_listings/listing1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Trade Hijacking', path: '/trade_offers/trade1', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Forged Timestamp', path: '/chat_messages/msg1', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Orphan Guild Member', path: '/guilds/missing/members/userA', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Chat Impersonation', path: '/chat_messages/msg2', op: 'create', expected: 'PERMISSION_DENIED' },
];

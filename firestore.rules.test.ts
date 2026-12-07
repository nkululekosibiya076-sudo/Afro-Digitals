// Security rule contract test matrix for Afro Digitals (verified against firestore.rules)
export const DIRTY_DOZEN_CASES = [
  { name: 'Spoofed shop ownerUid', path: '/shops/shop-1', expected: 'PERMISSION_DENIED' },
  { name: 'Ghost field isVerified on shop', path: '/shops/shop-1', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-owner private payout read', path: '/shops/shop-1/private/payout', expected: 'PERMISSION_DENIED' },
  { name: 'Orphaned product for foreign shop', path: '/products/prod-1', expected: 'PERMISSION_DENIED' },
  { name: 'Immutable shopId change on product', path: '/products/prod-1', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped order list query', path: '/orders', expected: 'PERMISSION_DENIED' },
  { name: 'Post-creation order total tampering', path: '/orders/ord-1', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized document ID poisoning', path: '/products/' + 'a'.repeat(160), expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded tags list (>15)', path: '/products/prod-1', expected: 'PERMISSION_DENIED' },
  { name: 'Review for nonexistent product', path: '/reviews/rev-1', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user workspace read', path: '/users/other-uid', expected: 'PERMISSION_DENIED' },
  { name: 'Foreign message injection into thread', path: '/threads/t-1/messages/m-1', expected: 'PERMISSION_DENIED' },
];

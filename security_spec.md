# Afro Digitals Security Specification

## Data Invariants
1. A Shop document must be owned by the authenticated user creating it (`ownerUid == request.auth.uid`), with verified email.
2. Private payout settings under `/shops/{shopId}/private/{docId}` are readable and writable only by the shop's `ownerUid`.
3. A Product listing can only be created, updated, or deleted by the authenticated owner of its referenced `shopId`.
4. Reviews require an existing `productId` and `authorUid == request.auth.uid`.
5. Orders are readable only by `buyerUid` or `sellerUid`, and immutable once created with terminal status.
6. Message threads and subcollection messages are accessible only to `buyerUid` or `sellerUid`.
7. User workspace data (`/users/{userId}`) is strictly scoped to `request.auth.uid == userId`.

## Dirty Dozen Attack Vectors Blocked
1. Spoofing `ownerUid` when creating a Shop (`ownerUid != request.auth.uid`).
2. Injecting ghost field `isVerified: true` into a Shop or Product write (`hasOnly` rejection).
3. Reading another shop's private payout settings (`/shops/{shopId}/private/payout`).
4. Creating a Product referencing a Shop owned by another user.
5. Updating an immutable field (`ownerUid`, `createdAt`, `shopId`) on a Product.
6. Listing Orders without matching `buyerUid` or `sellerUid`.
7. Modifying an Order's `total` or `status` after creation.
8. Injecting an oversized `id` (>128 chars) or invalid characters into document IDs.
9. Writing an unbounded tags array (>15 items) onto a Product.
10. Posting a Review for a non-existent `productId`.
11. Reading another user's `/users/{otherUid}` private workspace.
12. Posting a ThreadMessage into a thread where the user is neither `buyerUid` nor `sellerUid`.

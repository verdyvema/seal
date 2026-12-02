# SEAL Security Specification (Payload-First TDD)

## 1. Data Invariants
1. **Catalog Integrity**: Only verified admins (`isAdmin()`) may create, edit pricing/metadata, or delete documents in `/numbers/{numberId}`.
2. **Valid Countries & Pricing**: Every `VirtualNumber` must belong strictly to `['USA', 'UK', 'Germany', 'Netherlands']` with numeric `priceNgn` bounded between `1` and `1000000`.
3. **Atomic Purchase & Anti-Double-Spend**: A verified buyer may only transition a `/numbers/{numberId}` document from `status: 'available'` to `status: 'sold'` (setting `reservedByUid == request.auth.uid`), and only when atomically creating a matching `/orders/{orderId}` document whose `priceNgn`, `country`, and `phoneNumber` match the inventory document.
4. **PII Isolation**: Buyer PII (`buyerEmail`, `buyerName`) is never stored on `/numbers/{numberId}` and resides exclusively in `/orders/{orderId}`, readable only by the owning `buyerUid` or an `Admin`.
5. **Privilege Escalation Prevention**: Non-admin users cannot create or modify `/admins/{adminId}` documents, and email checks always require `request.auth.token.email_verified == true`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `createdAt` is immutable on updates.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Number Creation**: Anonymous client attempts `create` on `/numbers/num_1` -> `PERMISSION_DENIED`.
2. **Buyer Price Tampering**: Verified non-admin buyer updates `/numbers/num_1` `priceNgn` from `80` to `1` -> `PERMISSION_DENIED`.
3. **Double-Buy Race**: Buyer attempts to buy `/numbers/num_1` when `status == 'sold'` -> `PERMISSION_DENIED`.
4. **Orphaned Order Creation**: Buyer creates `/orders/ord_1` without updating `/numbers/num_1` to `'sold'` in the same batch -> `PERMISSION_DENIED`.
5. **Order Price Forgery**: Buyer creates `/orders/ord_1` with `priceNgn: 5` while `/numbers/num_1` has `priceNgn: 80` -> `PERMISSION_DENIED`.
6. **Identity Spoofing on Order**: Buyer A creates `/orders/ord_1` with `buyerUid: 'buyer_B'` -> `PERMISSION_DENIED`.
7. **Shadow Ghost Field Injection**: Admin or buyer appends `{ isPromoted: true }` to `/numbers/num_1` -> `PERMISSION_DENIED`.
8. **Invalid Country Injection**: Admin attempts to create `/numbers/num_1` with `country: 'Mars'` -> `PERMISSION_DENIED`.
9. **ID Poisoning**: Client writes `/numbers/` with a 200-char ID containing `$` or `/` -> `PERMISSION_DENIED`.
10. **Unverified Admin Email Spoof**: User with `email: 'vemaverdy@gmail.com'` and `email_verified: false` attempts admin write -> `PERMISSION_DENIED`.
11. **Cross-User Order Read (PII Leak)**: Buyer A attempts `get` or `list` on Buyer B's `/orders/ord_b` -> `PERMISSION_DENIED`.
12. **Self-Promoted Admin**: Non-admin buyer attempts `create` on `/admins/{ownUid}` -> `PERMISSION_DENIED`.

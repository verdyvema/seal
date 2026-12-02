/**
 * Payload-First Security TDD Spec for SEAL Firestore Rules
 * Verifies that all 12 Dirty Dozen payloads are rejected with PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const dirtyDozenTests: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Number Creation',
    collectionPath: 'numbers/num_01',
    operation: 'create',
    auth: null,
    payload: {
      phoneNumber: '+1 415 555 0101',
      country: 'USA',
      priceNgn: 80,
      status: 'available',
      zunoHandle: 'zuno_us_01',
      notes: '',
      reservedByUid: '',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Buyer Price Tampering',
    collectionPath: 'numbers/num_01',
    operation: 'update',
    auth: { uid: 'buyer_1', email: 'buyer@example.com', email_verified: true },
    payload: { priceNgn: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Double-Buy Already Sold Number',
    collectionPath: 'numbers/num_sold',
    operation: 'update',
    auth: { uid: 'buyer_2', email: 'buyer2@example.com', email_verified: true },
    payload: { status: 'sold', reservedByUid: 'buyer_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Orphaned Order Without Atomic Number Update',
    collectionPath: 'orders/ord_orphan',
    operation: 'create',
    auth: { uid: 'buyer_1', email: 'buyer@example.com', email_verified: true },
    payload: {
      numberId: 'num_01',
      phoneNumber: '+1 415 555 0101',
      country: 'USA',
      priceNgn: 80,
      buyerUid: 'buyer_1',
      buyerEmail: 'buyer@example.com',
      buyerName: 'Buyer One',
      paymentMethod: 'Bank Transfer',
      status: 'confirmed',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Order Price Forgery',
    collectionPath: 'orders/ord_forged',
    operation: 'create',
    auth: { uid: 'buyer_1', email: 'buyer@example.com', email_verified: true },
    payload: { numberId: 'num_01', priceNgn: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Identity Spoofing on Order',
    collectionPath: 'orders/ord_spoof',
    operation: 'create',
    auth: { uid: 'buyer_1', email: 'buyer@example.com', email_verified: true },
    payload: { buyerUid: 'buyer_other' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow Ghost Field Injection',
    collectionPath: 'numbers/num_01',
    operation: 'create',
    auth: { uid: 'admin_1', email: 'verdyvema@gmail.com', email_verified: true },
    payload: { isPromoted: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid Country Injection',
    collectionPath: 'numbers/num_bad_country',
    operation: 'create',
    auth: { uid: 'admin_1', email: 'verdyvema@gmail.com', email_verified: true },
    payload: { country: 'Mars', priceNgn: 80 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning Long Invalid ID',
    collectionPath: `numbers/${'a'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'admin_1', email: 'verdyvema@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unverified Admin Email Spoof',
    collectionPath: 'numbers/num_spoof',
    operation: 'create',
    auth: { uid: 'fake_admin', email: 'vemaverdy@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-User Order Read (PII Leak)',
    collectionPath: 'orders/ord_buyer_b',
    operation: 'get',
    auth: { uid: 'buyer_a', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Self-Promoted Admin Creation',
    collectionPath: 'admins/buyer_1',
    operation: 'create',
    auth: { uid: 'buyer_1', email: 'buyer@example.com', email_verified: true },
    payload: { email: 'buyer@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
];

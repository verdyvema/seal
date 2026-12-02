import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

type CountryCode = 'USA' | 'UK' | 'Germany' | 'Netherlands';
type UserRegion = CountryCode | 'Nigeria' | 'Other';
type NumberStatus = 'available' | 'reserved' | 'sold';
type PaymentMethod = 'Bank Transfer' | 'Card' | 'Wallet' | 'Flutterwave';
type OrderStatus = 'confirmed' | 'fulfilled' | 'cancelled';

type TransactionType = 'deposit' | 'purchase' | 'referral_bonus';
type FlutterwavePaymentStatus = 'pending' | 'successful' | 'failed';

interface StoredUser {
  uid: string;
  phone: string;
  username: string;
  country: UserRegion;
  passwordHash: string;
  depositBalanceNgn?: number;
  referralBonusNgn?: number;
  pendingReferralDepositNgn?: number;
  referralCode?: string;
  referredByUid?: string;
  createdAt: string;
}

interface StoredTransaction {
  id: string;
  uid: string;
  type: TransactionType;
  amountNgn: number;
  signedAmountNgn: number;
  description: string;
  balanceAfterNgn: number;
  sourceUid?: string;
  createdAt: string;
}

interface StoredNumber {
  id: string;
  phoneNumber: string;
  country: CountryCode;
  priceNgn: number;
  status: NumberStatus;
  zunoHandle: string;
  notes: string;
  reservedByUid: string;
  createdAt: string;
  updatedAt: string;
}

interface OrderLineItem {
  numberId: string;
  phoneNumber: string;
  country: CountryCode;
  priceNgn: number;
  zunoHandle?: string;
}

interface StoredOrder {
  id: string;
  items?: OrderLineItem[];
  quantity?: number;
  totalPriceNgn?: number;
  // Legacy single-item fields kept optional for backward compatibility
  numberId?: string;
  phoneNumber?: string;
  country?: CountryCode;
  priceNgn?: number;
  buyerUid: string;
  buyerPhone: string;
  buyerUsername: string;
  buyerName: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  createdAt: string;
}

type DepositRequestStatus = 'pending' | 'approved' | 'rejected';

interface BankDetails {
  accountNumber: string;
  accountName: string;
  bankName: string;
  updatedAt?: string;
}

interface StoredDepositRequest {
  id: string;
  uid: string;
  username: string;
  phone: string;
  amountNgn: number;
  method: PaymentMethod;
  proofImageDataUrl: string;
  senderBankName: string;
  senderAccountNumber: string;
  senderNote: string;
  bankAccountNumber: string;
  bankAccountName: string;
  bankName: string;
  status: DepositRequestStatus;
  adminNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

const MIN_ORDER_NUMBERS = 5;
const MAX_ORDER_NUMBERS = 200;
const MIN_DEPOSIT_NGN = 50;
const MAX_DEPOSIT_NGN = 10_000_000;
const MAX_PROOF_DATA_URL_LENGTH = 3_000_000;

const DEFAULT_BANK_DETAILS: BankDetails = {
  accountNumber: '0424979416',
  accountName: 'BUSUYI VICTOR ENDURNCE',
  bankName: 'WEMA BANK',
};

interface StoredFlutterwavePayment {
  id: string;
  txRef: string;
  uid: string;
  username: string;
  phone: string;
  email: string;
  amountNgn: number;
  paymentLink: string;
  flwTransactionId?: string;
  status: FlutterwavePaymentStatus;
  createdAt: string;
  verifiedAt?: string;
}

interface StoreData {
  adminAuth: {
    passwordHash: string;
    claimedAt: string;
  } | null;
  bankDetails?: BankDetails;
  users: StoredUser[];
  numbers: StoredNumber[];
  orders: StoredOrder[];
  transactions: StoredTransaction[];
  depositRequests: StoredDepositRequest[];
  flutterwavePayments?: StoredFlutterwavePayment[];
}

interface SessionUser {
  uid: string;
  role: 'user' | 'admin';
  phone: string;
  username: string;
  country: UserRegion;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: SessionUser;
}

const VALID_COUNTRIES: readonly CountryCode[] = ['USA', 'UK', 'Germany', 'Netherlands'];
const VALID_REGIONS: readonly UserRegion[] = ['Nigeria', 'USA', 'UK', 'Germany', 'Netherlands', 'Other'];
const VALID_STATUSES: readonly NumberStatus[] = ['available', 'reserved', 'sold'];
const VALID_PAYMENTS: readonly PaymentMethod[] = ['Bank Transfer', 'Card', 'Wallet', 'Flutterwave'];
const VALID_ORDER_STATUSES: readonly OrderStatus[] = ['confirmed', 'fulfilled', 'cancelled'];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'seal-store.json');

const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function normalizePhone(raw: string): string {
  return raw.trim().replace(/[\s\-().]/g, '');
}

const ADMIN_PHONE = normalizePhone(process.env.ADMIN_PHONE || '07019936564');

function isValidPhone(normalized: string): boolean {
  return /^\+?[0-9]{6,20}$/.test(normalized);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hexHash, 'hex');
  if (derivedBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, storedBuf);
}

function verifyPlainSecretConstantTime(input: string, expected: string): boolean {
  const inputHash = crypto.createHash('sha256').update(input).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

function signSessionToken(user: Omit<SessionUser, 'exp'>): string {
  const payload: SessionUser = {
    ...user,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifySessionToken(token: string): SessionUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as SessionUser;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isValidProofImageDataUrl(value: string): boolean {
  if (!value || value.length > MAX_PROOF_DATA_URL_LENGTH) return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function getEffectiveBankDetails(store: StoreData): BankDetails {
  const b = store.bankDetails;
  if (
    b &&
    typeof b.accountNumber === 'string' &&
    b.accountNumber.trim().length >= 6 &&
    typeof b.accountName === 'string' &&
    b.accountName.trim().length >= 2 &&
    typeof b.bankName === 'string' &&
    b.bankName.trim().length >= 2
  ) {
    return {
      accountNumber: b.accountNumber.trim(),
      accountName: b.accountName.trim(),
      bankName: b.bankName.trim(),
      updatedAt: b.updatedAt,
    };
  }
  return { ...DEFAULT_BANK_DETAILS };
}

function ensureStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      adminAuth: null,
      bankDetails: { ...DEFAULT_BANK_DETAILS },
      users: [],
      numbers: [],
      orders: [],
      transactions: [],
      depositRequests: [],
      flutterwavePayments: [],
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  const parsed = JSON.parse(raw) as Partial<StoreData>;
  return {
    adminAuth: parsed.adminAuth ?? null,
    bankDetails: parsed.bankDetails ?? { ...DEFAULT_BANK_DETAILS },
    users: Array.isArray(parsed.users) ? parsed.users : [],
    numbers: Array.isArray(parsed.numbers) ? parsed.numbers : [],
    orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    depositRequests: Array.isArray(parsed.depositRequests) ? parsed.depositRequests : [],
    flutterwavePayments: Array.isArray(parsed.flutterwavePayments)
      ? parsed.flutterwavePayments
      : [],
  };
}

function getFlutterwaveSecretKey(): string {
  return (process.env.FLUTTERWAVE_SECRET_KEY || '').trim();
}

function getFlutterwaveWebhookHash(): string {
  return (process.env.FLUTTERWAVE_WEBHOOK_HASH || '').trim();
}

function getSafeAppOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to request headers
    }
  }
  const rawProto = (req.header('x-forwarded-proto') || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = rawProto === 'http' ? 'http' : 'https';
  const rawHost = (req.header('x-forwarded-host') || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(rawHost) ? rawHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

function applySuccessfulDepositCredit(
  store: StoreData,
  user: StoredUser,
  amountNgn: number,
  description: string,
  now: string
): StoredTransaction {
  ensureUserWalletDefaults(store, user);
  user.depositBalanceNgn = (user.depositBalanceNgn || 0) + amountNgn;
  const newTotal = (user.depositBalanceNgn || 0) + (user.referralBonusNgn || 0);

  const tx: StoredTransaction = {
    id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
    uid: user.uid,
    type: 'deposit',
    amountNgn,
    signedAmountNgn: amountNgn,
    description,
    balanceAfterNgn: newTotal,
    createdAt: now,
  };
  store.transactions.push(tx);

  // 10% non-withdrawable referral bonus: unlocked after referred user has both deposited and bought
  if (user.referredByUid) {
    const referrer = store.users.find((u) => u.uid === user.referredByUid);
    if (referrer) {
      ensureUserWalletDefaults(store, referrer);
      const hasCompletedPurchase = store.orders.some(
        (o) => o.buyerUid === user.uid && o.status !== 'cancelled'
      );
      if (hasCompletedPurchase) {
        const commission = Math.floor(amountNgn * 0.1);
        if (commission > 0) {
          referrer.referralBonusNgn = (referrer.referralBonusNgn || 0) + commission;
          const refTotal =
            (referrer.depositBalanceNgn || 0) + (referrer.referralBonusNgn || 0);
          store.transactions.push({
            id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
            uid: referrer.uid,
            type: 'referral_bonus',
            amountNgn: commission,
            signedAmountNgn: commission,
            description: `10% referral bonus from @${user.username} deposit`,
            balanceAfterNgn: refTotal,
            sourceUid: user.uid,
            createdAt: now,
          });
        }
      } else {
        user.pendingReferralDepositNgn = (user.pendingReferralDepositNgn || 0) + amountNgn;
      }
    }
  }

  return tx;
}

function generateUniqueReferralCode(store: StoreData): string {
  for (let i = 0; i < 12; i += 1) {
    const candidate = `SEAL${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (!store.users.some((u) => u.referralCode === candidate)) {
      return candidate;
    }
  }
  return `SEAL${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function ensureUserWalletDefaults(store: StoreData, user: StoredUser): boolean {
  let changed = false;
  if (typeof user.depositBalanceNgn !== 'number' || !Number.isFinite(user.depositBalanceNgn)) {
    user.depositBalanceNgn = 0;
    changed = true;
  }
  if (typeof user.referralBonusNgn !== 'number' || !Number.isFinite(user.referralBonusNgn)) {
    user.referralBonusNgn = 0;
    changed = true;
  }
  if (
    typeof user.pendingReferralDepositNgn !== 'number' ||
    !Number.isFinite(user.pendingReferralDepositNgn)
  ) {
    user.pendingReferralDepositNgn = 0;
    changed = true;
  }
  if (!user.referralCode) {
    user.referralCode = generateUniqueReferralCode(store);
    changed = true;
  }
  return changed;
}

function buildWalletSummary(store: StoreData, user: StoredUser) {
  ensureUserWalletDefaults(store, user);
  const depositBalanceNgn = user.depositBalanceNgn || 0;
  const referralBonusNgn = user.referralBonusNgn || 0;
  const referredUsers = store.users.filter((u) => u.referredByUid === user.uid);
  const referralCount = referredUsers.length;
  const successfulReferralCount = referredUsers.filter((refUser) => {
    const hasDeposited = store.transactions.some(
      (t) => t.uid === refUser.uid && t.type === 'deposit'
    );
    const hasPurchased = store.orders.some(
      (o) => o.buyerUid === refUser.uid && o.status !== 'cancelled'
    );
    return hasDeposited && hasPurchased;
  }).length;
  const pendingReferralBonusNgn = referredUsers.reduce(
    (sum, refUser) => sum + Math.floor((refUser.pendingReferralDepositNgn || 0) * 0.1),
    0
  );
  const totalReferralEarnedNgn = store.transactions
    .filter((t) => t.uid === user.uid && t.type === 'referral_bonus')
    .reduce((sum, t) => sum + t.amountNgn, 0);
  const hasCompletedFirstPurchase = store.orders.some(
    (o) => o.buyerUid === user.uid && o.status !== 'cancelled'
  );

  return {
    depositBalanceNgn,
    referralBonusNgn,
    totalBalanceNgn: depositBalanceNgn + referralBonusNgn,
    referralCode: user.referralCode || '',
    referralCount,
    successfulReferralCount,
    pendingReferralBonusNgn,
    totalReferralEarnedNgn,
    hasCompletedFirstPurchase,
  };
}

let writeQueue = Promise.resolve();

function withStoreLock<T>(fn: (store: StoreData) => { result: T; save: boolean }): Promise<T> {
  const task = writeQueue.then(() => {
    const store = ensureStore();
    const { result, save } = fn(store);
    if (save) {
      const tmpPath = `${STORE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmpPath, STORE_PATH);
    }
    return result;
  });
  writeQueue = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

function isAdminConfigured(store: StoreData): boolean {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  return Boolean(envPass || store.adminAuth?.passwordHash);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifySessionToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  req.authUser = decoded;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    next();
  });
}

function sanitizePublicNumber(item: StoredNumber) {
  return {
    id: item.id,
    phoneNumber: item.phoneNumber,
    country: item.country,
    priceNgn: item.priceNgn,
    status: item.status,
    zunoHandle: item.zunoHandle,
    notes: item.notes,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function normalizeOrder(order: StoredOrder) {
  if (Array.isArray(order.items) && order.items.length > 0) {
    const totalPriceNgn =
      typeof order.totalPriceNgn === 'number'
        ? order.totalPriceNgn
        : order.items.reduce((sum, item) => sum + (Number(item.priceNgn) || 0), 0);
    return {
      id: order.id,
      items: order.items,
      quantity: order.items.length,
      totalPriceNgn,
      buyerUid: order.buyerUid,
      buyerPhone: order.buyerPhone,
      buyerUsername: order.buyerUsername,
      buyerName: order.buyerName,
      paymentMethod: order.paymentMethod,
      status: order.status,
      createdAt: order.createdAt,
    };
  }

  const fallbackItem: OrderLineItem = {
    numberId: order.numberId || '',
    phoneNumber: order.phoneNumber || '',
    country: order.country || 'USA',
    priceNgn: Number(order.priceNgn) || 0,
  };
  return {
    id: order.id,
    items: [fallbackItem],
    quantity: 1,
    totalPriceNgn: fallbackItem.priceNgn,
    buyerUid: order.buyerUid,
    buyerPhone: order.buyerPhone,
    buyerUsername: order.buyerUsername,
    buyerName: order.buyerName,
    paymentMethod: order.paymentMethod,
    status: order.status,
    createdAt: order.createdAt,
  };
}

const STARTER_NUMBERS: Array<{
  phoneNumber: string;
  country: CountryCode;
  priceNgn: number;
  zunoHandle: string;
  notes: string;
}> = [
  {
    phoneNumber: '+31 6 4829 1034',
    country: 'Netherlands',
    priceNgn: 50,
    zunoHandle: 'zuno_nl_1034',
    notes: 'Fresh Amsterdam Zuno Connect account',
  },
  {
    phoneNumber: '+31 6 9104 7721',
    country: 'Netherlands',
    priceNgn: 50,
    zunoHandle: 'zuno_nl_7721',
    notes: 'Verified Dutch line, ready for transfer',
  },
  {
    phoneNumber: '+31 6 3381 5209',
    country: 'Netherlands',
    priceNgn: 50,
    zunoHandle: 'zuno_nl_5209',
    notes: 'Rotterdam Zuno Connect profile',
  },
  {
    phoneNumber: '+44 7700 900412',
    country: 'UK',
    priceNgn: 60,
    zunoHandle: 'zuno_uk_0412',
    notes: 'Clean UK mobile number on Zuno',
  },
  {
    phoneNumber: '+44 7911 823190',
    country: 'UK',
    priceNgn: 60,
    zunoHandle: 'zuno_uk_3190',
    notes: 'London Zuno Connect profile active',
  },
  {
    phoneNumber: '+44 7418 552019',
    country: 'UK',
    priceNgn: 60,
    zunoHandle: 'zuno_uk_2019',
    notes: 'Manchester clean Zuno virtual line',
  },
  {
    phoneNumber: '+49 151 2849 3301',
    country: 'Germany',
    priceNgn: 70,
    zunoHandle: 'zuno_de_3301',
    notes: 'Berlin Zuno virtual line',
  },
  {
    phoneNumber: '+49 176 9042 5518',
    country: 'Germany',
    priceNgn: 70,
    zunoHandle: 'zuno_de_5518',
    notes: 'Instant Zuno Connect handoff',
  },
  {
    phoneNumber: '+49 160 7731 8402',
    country: 'Germany',
    priceNgn: 70,
    zunoHandle: 'zuno_de_8402',
    notes: 'Munich Zuno Connect line',
  },
  {
    phoneNumber: '+1 (415) 890-4412',
    country: 'USA',
    priceNgn: 80,
    zunoHandle: 'zuno_us_4412',
    notes: 'US West Coast clean digit line',
  },
  {
    phoneNumber: '+1 (212) 641-9085',
    country: 'USA',
    priceNgn: 80,
    zunoHandle: 'zuno_us_9085',
    notes: 'New York Zuno Connect account',
  },
  {
    phoneNumber: '+1 (305) 742-6619',
    country: 'USA',
    priceNgn: 80,
    zunoHandle: 'zuno_us_6619',
    notes: 'Miami Zuno virtual account',
  },
];

async function createApp() {
  ensureStore();
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // --- Auth Endpoints ---
  app.get('/api/auth/admin-status', async (_req: Request, res: Response) => {
    const configured = await withStoreLock((store) => ({
      result: isAdminConfigured(store),
      save: false,
    }));
    res.json({ configured, adminPhone: ADMIN_PHONE });
  });

  app.post('/api/auth/admin-claim', async (req: Request, res: Response) => {
    const body = req.body as { phone?: unknown; password?: unknown };
    const phone = typeof body.phone === 'string' ? normalizePhone(body.phone) : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (phone !== ADMIN_PHONE) {
      res.status(403).json({ error: 'Phone number does not match the authorized admin number.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    type ClaimOutcome =
      | { conflict: true }
      | { conflict: false; token: string; user: Omit<SessionUser, 'exp'> };

    try {
      const outcome = await withStoreLock<ClaimOutcome>((store) => {
        if (isAdminConfigured(store)) {
          return { result: { conflict: true }, save: false };
        }
        store.adminAuth = {
          passwordHash: hashPassword(password),
          claimedAt: new Date().toISOString(),
        };
        const userPayload: Omit<SessionUser, 'exp'> = {
          uid: 'admin',
          role: 'admin',
          phone: ADMIN_PHONE,
          username: 'SEAL Admin',
          country: 'Nigeria',
        };
        const token = signSessionToken(userPayload);
        return {
          result: { conflict: false, token, user: userPayload },
          save: true,
        };
      });

      if (outcome.conflict) {
        res.status(409).json({ error: 'Admin password is already configured.' });
        return;
      }
      res.status(201).json({ token: outcome.token, user: outcome.user });
    } catch {
      res.status(500).json({ error: 'Unable to claim admin access.' });
    }
  });

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const body = req.body as {
      phone?: unknown;
      username?: unknown;
      password?: unknown;
      country?: unknown;
      referralCode?: unknown;
    };

    const phone = typeof body.phone === 'string' ? normalizePhone(body.phone) : '';
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const country: UserRegion =
      typeof body.country === 'string' && (VALID_REGIONS as readonly string[]).includes(body.country)
        ? (body.country as UserRegion)
        : 'Nigeria';
    const rawRefCode =
      typeof body.referralCode === 'string' ? body.referralCode.trim().toUpperCase() : '';

    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Enter a valid phone number (6 to 20 digits).' });
      return;
    }
    if (phone === ADMIN_PHONE) {
      res.status(403).json({ error: 'This phone number is reserved. Please sign in instead.' });
      return;
    }
    if (username.length < 2 || username.length > 40) {
      res.status(400).json({ error: 'Username must be between 2 and 40 characters.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    type RegisterOutcome =
      | { status: 409 | 400; error: string }
      | {
          status: 201;
          token: string;
          user: Omit<SessionUser, 'exp'>;
          wallet: ReturnType<typeof buildWalletSummary>;
        };

    const result = await withStoreLock<RegisterOutcome>((store) => {
      const exists = store.users.some((u) => u.phone === phone);
      if (exists) {
        return {
          result: { status: 409, error: 'An account with this phone number already exists.' },
          save: false,
        };
      }

      let referredByUid: string | undefined;
      if (rawRefCode) {
        for (const candidate of store.users) {
          ensureUserWalletDefaults(store, candidate);
        }
        const referrer = store.users.find((u) => u.referralCode === rawRefCode);
        if (!referrer) {
          return {
            result: { status: 400, error: 'Referral code not found. Check the code or leave it blank.' },
            save: false,
          };
        }
        referredByUid = referrer.uid;
      }

      const newUser: StoredUser = {
        uid: `usr_${crypto.randomUUID()}`,
        phone,
        username,
        country,
        passwordHash: hashPassword(password),
        depositBalanceNgn: 0,
        referralBonusNgn: 0,
        pendingReferralDepositNgn: 0,
        referralCode: generateUniqueReferralCode(store),
        referredByUid,
        createdAt: new Date().toISOString(),
      };
      store.users.push(newUser);

      const sessionUser: Omit<SessionUser, 'exp'> = {
        uid: newUser.uid,
        role: 'user',
        phone: newUser.phone,
        username: newUser.username,
        country: newUser.country,
      };
      const token = signSessionToken(sessionUser);
      const wallet = buildWalletSummary(store, newUser);
      return {
        result: { status: 201, token, user: sessionUser, wallet },
        save: true,
      };
    });

    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({ token: result.token, user: result.user, wallet: result.wallet });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const body = req.body as { phone?: unknown; password?: unknown };
    const phone = typeof body.phone === 'string' ? normalizePhone(body.phone) : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!isValidPhone(phone) || !password) {
      res.status(400).json({ error: 'Phone number and password are required.' });
      return;
    }

    type LoginOutcome =
      | { status: 401; error: string; code?: string }
      | { status: 428; error: string; code: string }
      | {
          status: 200;
          token: string;
          user: Omit<SessionUser, 'exp'>;
          wallet: ReturnType<typeof buildWalletSummary> | null;
        };

    const outcome = await withStoreLock<LoginOutcome>((store) => {
      if (phone === ADMIN_PHONE) {
        const envPass = process.env.ADMIN_PASSWORD?.trim();
        if (envPass) {
          if (!verifyPlainSecretConstantTime(password, envPass)) {
            return { result: { status: 401, error: 'Invalid admin credentials.' }, save: false };
          }
        } else if (store.adminAuth?.passwordHash) {
          if (!verifyScryptHash(password, store.adminAuth.passwordHash)) {
            return { result: { status: 401, error: 'Invalid admin credentials.' }, save: false };
          }
        } else {
          return {
            result: {
              status: 428,
              code: 'ADMIN_UNCLAIMED',
              error: 'Admin password has not been claimed yet. Complete first-time setup.',
            },
            save: false,
          };
        }

        const adminPayload: Omit<SessionUser, 'exp'> = {
          uid: 'admin',
          role: 'admin',
          phone: ADMIN_PHONE,
          username: 'SEAL Admin',
          country: 'Nigeria',
        };
        return {
          result: {
            status: 200,
            token: signSessionToken(adminPayload),
            user: adminPayload,
            wallet: null,
          },
          save: false,
        };
      }

      const found = store.users.find((u) => u.phone === phone);
      if (!found || !verifyScryptHash(password, found.passwordHash)) {
        return {
          result: { status: 401, error: 'Incorrect phone number or password.' },
          save: false,
        };
      }

      const backfilled = ensureUserWalletDefaults(store, found);
      const userPayload: Omit<SessionUser, 'exp'> = {
        uid: found.uid,
        role: 'user',
        phone: found.phone,
        username: found.username,
        country: found.country,
      };
      return {
        result: {
          status: 200,
          token: signSessionToken(userPayload),
          user: userPayload,
          wallet: buildWalletSummary(store, found),
        },
        save: backfilled,
      };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error, code: outcome.code });
      return;
    }
    res.json({ token: outcome.token, user: outcome.user, wallet: outcome.wallet });
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    if (authUser.role === 'admin') {
      res.json({ user: authUser, wallet: null });
      return;
    }
    const wallet = await withStoreLock((store) => {
      const user = store.users.find((u) => u.uid === authUser.uid);
      if (!user) return { result: null, save: false };
      const changed = ensureUserWalletDefaults(store, user);
      return { result: buildWalletSummary(store, user), save: changed };
    });
    res.json({ user: authUser, wallet });
  });

  // --- Wallet, Deposits & Transactions Endpoints ---
  app.get('/api/wallet', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    if (authUser.role === 'admin') {
      res.json({ wallet: null });
      return;
    }
    const wallet = await withStoreLock((store) => {
      const user = store.users.find((u) => u.uid === authUser.uid);
      if (!user) return { result: null, save: false };
      const changed = ensureUserWalletDefaults(store, user);
      return { result: buildWalletSummary(store, user), save: changed };
    });
    res.json({ wallet });
  });

  // --- Bank Details Endpoints ---
  app.get('/api/bank-details', async (_req: Request, res: Response) => {
    const bankDetails = await withStoreLock((store) => ({
      result: getEffectiveBankDetails(store),
      save: false,
    }));
    res.json({ bankDetails });
  });

  app.patch('/api/bank-details', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      accountNumber?: unknown;
      accountName?: unknown;
      bankName?: unknown;
    };

    const accountNumber =
      typeof body.accountNumber === 'string' ? body.accountNumber.trim().slice(0, 30) : '';
    const accountName =
      typeof body.accountName === 'string' ? body.accountName.trim().slice(0, 100) : '';
    const bankName =
      typeof body.bankName === 'string' ? body.bankName.trim().slice(0, 80) : '';

    if (!/^[0-9A-Za-z\s-]{6,30}$/.test(accountNumber)) {
      res.status(400).json({ error: 'Enter a valid account number (6 to 30 characters).' });
      return;
    }
    if (accountName.length < 2) {
      res.status(400).json({ error: 'Account name must be at least 2 characters.' });
      return;
    }
    if (bankName.length < 2) {
      res.status(400).json({ error: 'Bank name must be at least 2 characters.' });
      return;
    }

    const updated = await withStoreLock((store) => {
      const next: BankDetails = {
        accountNumber,
        accountName,
        bankName,
        updatedAt: new Date().toISOString(),
      };
      store.bankDetails = next;
      return { result: next, save: true };
    });

    res.json({ bankDetails: updated });
  });

  // --- Flutterwave Gateway Endpoints ---
  app.get('/api/payments/flutterwave/status', (req: Request, res: Response) => {
    const authHeader = req.header('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const session = token ? verifySessionToken(token) : null;
    const configured = Boolean(getFlutterwaveSecretKey());
    if (session?.role === 'admin') {
      res.json({
        configured,
        webhookConfigured: Boolean(getFlutterwaveWebhookHash()),
      });
      return;
    }
    res.json({ configured });
  });

  app.get('/api/payments/flutterwave', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    const payments = await withStoreLock((store) => {
      const list = store.flutterwavePayments || [];
      const filtered =
        authUser.role === 'admin' ? [...list] : list.filter((p) => p.uid === authUser.uid);
      filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { result: filtered, save: false };
    });
    res.json({ payments });
  });

  app.post(
    '/api/payments/flutterwave/initiate',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const authUser = req.authUser!;
      if (authUser.role === 'admin') {
        res.status(400).json({ error: 'Switch to a buyer account to deposit funds.' });
        return;
      }

      const flwSecret = getFlutterwaveSecretKey();
      if (!flwSecret) {
        res.status(503).json({
          error:
            'Flutterwave is not configured yet. Ask the admin to set FLUTTERWAVE_SECRET_KEY in Settings -> Secrets.',
        });
        return;
      }

      const body = req.body as { amountNgn?: unknown; email?: unknown };
      const amountNgn = Math.round(Number(body.amountNgn));
      const email = typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '';

      if (
        !Number.isFinite(amountNgn) ||
        amountNgn < MIN_DEPOSIT_NGN ||
        amountNgn > MAX_DEPOSIT_NGN
      ) {
        res.status(400).json({
          error: `Deposit amount must be between ₦${MIN_DEPOSIT_NGN.toLocaleString('en-NG')} and ₦${MAX_DEPOSIT_NGN.toLocaleString('en-NG')}.`,
        });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid email address for Flutterwave checkout.' });
        return;
      }

      const userCheck = await withStoreLock((store) => {
        const user = store.users.find((u) => u.uid === authUser.uid);
        return {
          result: user ? { uid: user.uid, phone: user.phone, username: user.username } : null,
          save: false,
        };
      });
      if (!userCheck) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const txRef = `seal_fw_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const origin = getSafeAppOrigin(req);
      const redirectUrl = `${origin}/?fw_tx_ref=${encodeURIComponent(txRef)}`;

      let paymentLink = '';
      try {
        const flwRes = await fetch('https://api.flutterwave.com/v3/payments', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${flwSecret}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            tx_ref: txRef,
            amount: amountNgn,
            currency: 'NGN',
            redirect_url: redirectUrl,
            customer: {
              email,
              phonenumber: userCheck.phone,
              name: userCheck.username,
            },
            customizations: {
              title: 'SEAL Wallet Deposit',
              description: 'Fund wallet for Zuno Connect virtual numbers',
            },
          }),
          signal: AbortSignal.timeout(15000),
        });

        const flwJson = (await flwRes.json().catch(() => ({}))) as {
          status?: string;
          message?: string;
          data?: { link?: string };
        };

        const rawLink = typeof flwJson.data?.link === 'string' ? flwJson.data.link.trim() : '';
        let safeUrl: URL | null = null;
        try {
          safeUrl = rawLink ? new URL(rawLink) : null;
        } catch {
          safeUrl = null;
        }

        if (!flwRes.ok || flwJson.status !== 'success' || !safeUrl || safeUrl.protocol !== 'https:') {
          res.status(502).json({
            error: flwJson.message || 'Unable to create Flutterwave payment session.',
          });
          return;
        }
        paymentLink = safeUrl.toString();
      } catch {
        res.status(502).json({ error: 'Unable to reach Flutterwave right now. Please try again.' });
        return;
      }

      const payment: StoredFlutterwavePayment = {
        id: `fw_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        txRef,
        uid: userCheck.uid,
        username: userCheck.username,
        phone: userCheck.phone,
        email,
        amountNgn,
        paymentLink,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      await withStoreLock((store) => {
        if (!Array.isArray(store.flutterwavePayments)) {
          store.flutterwavePayments = [];
        }
        store.flutterwavePayments.push(payment);
        return { result: true, save: true };
      });

      res.status(201).json({ payment, paymentLink });
    }
  );

  app.post(
    '/api/payments/flutterwave/verify',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const authUser = req.authUser!;
      const flwSecret = getFlutterwaveSecretKey();
      if (!flwSecret) {
        res.status(503).json({ error: 'Flutterwave is not configured on the server.' });
        return;
      }

      const body = req.body as { txRef?: unknown; transactionId?: unknown };
      const txRef = typeof body.txRef === 'string' ? body.txRef.trim() : '';
      const transactionId =
        typeof body.transactionId === 'string' ? body.transactionId.trim() : '';

      if (!/^[a-zA-Z0-9_-]{6,80}$/.test(txRef)) {
        res.status(400).json({ error: 'Invalid payment reference.' });
        return;
      }
      if (transactionId && !/^[0-9]{1,30}$/.test(transactionId)) {
        res.status(400).json({ error: 'Invalid Flutterwave transaction ID.' });
        return;
      }

      type PreCheck =
        | { status: 403 | 404; error: string }
        | {
            status: 200;
            alreadyCredited: true;
            payment: StoredFlutterwavePayment;
            wallet: ReturnType<typeof buildWalletSummary>;
          }
        | {
            status: 100;
            payment: StoredFlutterwavePayment;
          };

      const pre = await withStoreLock<PreCheck>((store) => {
        const payment = (store.flutterwavePayments || []).find((p) => p.txRef === txRef);
        if (!payment) {
          return { result: { status: 404, error: 'Payment record not found.' }, save: false };
        }
        if (payment.uid !== authUser.uid && authUser.role !== 'admin') {
          return { result: { status: 403, error: 'Access denied for this payment.' }, save: false };
        }
        if (payment.status === 'successful') {
          const user = store.users.find((u) => u.uid === payment.uid);
          if (!user) {
            return { result: { status: 404, error: 'Account not found.' }, save: false };
          }
          return {
            result: {
              status: 200,
              alreadyCredited: true,
              payment,
              wallet: buildWalletSummary(store, user),
            },
            save: false,
          };
        }
        return { result: { status: 100, payment }, save: false };
      });

      if (pre.status === 200) {
        res.json({
          alreadyCredited: true,
          payment: pre.payment,
          wallet: pre.wallet,
        });
        return;
      }
      if (pre.status !== 100) {
        res.status(pre.status).json({ error: pre.error });
        return;
      }

      const verifyUrl = transactionId
        ? `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`
        : `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`;

      let flwData: {
        id?: number | string;
        tx_ref?: string;
        amount?: number;
        currency?: string;
        status?: string;
      } | null = null;

      try {
        const flwRes = await fetch(verifyUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${flwSecret}`,
          },
          signal: AbortSignal.timeout(15000),
        });
        const flwJson = (await flwRes.json().catch(() => ({}))) as {
          status?: string;
          message?: string;
          data?: {
            id?: number | string;
            tx_ref?: string;
            amount?: number;
            currency?: string;
            status?: string;
          };
        };
        if (!flwRes.ok || flwJson.status !== 'success' || !flwJson.data) {
          res.status(409).json({
            error:
              flwJson.message ||
              'Payment not confirmed by Flutterwave yet. Complete checkout and click Verify again.',
          });
          return;
        }
        flwData = flwJson.data;
      } catch {
        res.status(502).json({ error: 'Unable to verify payment with Flutterwave right now.' });
        return;
      }

      const remoteStatus = String(flwData.status || '').toLowerCase();
      if (remoteStatus === 'failed' || remoteStatus === 'cancelled') {
        await withStoreLock((store) => {
          const p = (store.flutterwavePayments || []).find((item) => item.txRef === txRef);
          if (p && p.status === 'pending') {
            p.status = 'failed';
            return { result: true, save: true };
          }
          return { result: false, save: false };
        });
        res.status(400).json({ error: 'Flutterwave reported this payment as failed or cancelled.' });
        return;
      }

      if (
        remoteStatus !== 'successful' ||
        flwData.tx_ref !== pre.payment.txRef ||
        String(flwData.currency || '').toUpperCase() !== 'NGN' ||
        Number(flwData.amount) < pre.payment.amountNgn
      ) {
        res.status(409).json({
          error: 'Payment has not completed on Flutterwave yet. Finish checkout and verify again.',
        });
        return;
      }

      const flwTxId = flwData.id !== undefined ? String(flwData.id) : transactionId;

      type CommitOutcome =
        | { status: 404; error: string }
        | {
            status: 200;
            alreadyCredited: boolean;
            payment: StoredFlutterwavePayment;
            wallet: ReturnType<typeof buildWalletSummary>;
          };

      const commit = await withStoreLock<CommitOutcome>((store) => {
        const payment = (store.flutterwavePayments || []).find((p) => p.txRef === txRef);
        if (!payment) {
          return { result: { status: 404, error: 'Payment record not found.' }, save: false };
        }
        const user = store.users.find((u) => u.uid === payment.uid);
        if (!user) {
          return { result: { status: 404, error: 'Account not found.' }, save: false };
        }

        if (payment.status === 'successful') {
          return {
            result: {
              status: 200,
              alreadyCredited: true,
              payment,
              wallet: buildWalletSummary(store, user),
            },
            save: false,
          };
        }

        const now = new Date().toISOString();
        payment.status = 'successful';
        payment.flwTransactionId = flwTxId || payment.flwTransactionId;
        payment.verifiedAt = now;

        applySuccessfulDepositCredit(
          store,
          user,
          payment.amountNgn,
          `Flutterwave deposit (${payment.txRef})`,
          now
        );

        return {
          result: {
            status: 200,
            alreadyCredited: false,
            payment,
            wallet: buildWalletSummary(store, user),
          },
          save: true,
        };
      });

      if (commit.status !== 200) {
        res.status(commit.status).json({ error: commit.error });
        return;
      }
      res.json({
        alreadyCredited: commit.alreadyCredited,
        payment: commit.payment,
        wallet: commit.wallet,
      });
    }
  );

  app.post('/api/payments/flutterwave/webhook', async (req: Request, res: Response) => {
    const expectedHash = getFlutterwaveWebhookHash();
    const receivedHash = req.header('verif-hash') || '';
    if (
      !expectedHash ||
      !receivedHash ||
      !verifyPlainSecretConstantTime(receivedHash, expectedHash)
    ) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const flwSecret = getFlutterwaveSecretKey();
    if (!flwSecret) {
      res.status(503).json({ error: 'Flutterwave secret key not configured.' });
      return;
    }

    const body = req.body as {
      event?: unknown;
      data?: { id?: unknown; tx_ref?: unknown; status?: unknown };
    };
    const txRef = typeof body.data?.tx_ref === 'string' ? body.data.tx_ref.trim() : '';
    const flwId =
      body.data?.id !== undefined && body.data?.id !== null ? String(body.data.id).trim() : '';

    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(txRef) || !/^[0-9]{1,30}$/.test(flwId)) {
      res.status(200).json({ ok: true });
      return;
    }

    const pendingRecord = await withStoreLock((store) => {
      const p = (store.flutterwavePayments || []).find((item) => item.txRef === txRef);
      return {
        result: p && p.status === 'pending' ? { amountNgn: p.amountNgn, txRef: p.txRef } : null,
        save: false,
      };
    });

    if (!pendingRecord) {
      res.status(200).json({ ok: true });
      return;
    }

    try {
      const flwRes = await fetch(
        `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(flwId)}/verify`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${flwSecret}` },
          signal: AbortSignal.timeout(15000),
        }
      );
      const flwJson = (await flwRes.json().catch(() => ({}))) as {
        status?: string;
        data?: {
          id?: number | string;
          tx_ref?: string;
          amount?: number;
          currency?: string;
          status?: string;
        };
      };
      if (
        flwRes.ok &&
        flwJson.status === 'success' &&
        flwJson.data &&
        String(flwJson.data.status || '').toLowerCase() === 'successful' &&
        flwJson.data.tx_ref === pendingRecord.txRef &&
        String(flwJson.data.currency || '').toUpperCase() === 'NGN' &&
        Number(flwJson.data.amount) >= pendingRecord.amountNgn
      ) {
        await withStoreLock((store) => {
          const payment = (store.flutterwavePayments || []).find((p) => p.txRef === txRef);
          if (!payment || payment.status === 'successful') {
            return { result: false, save: false };
          }
          const user = store.users.find((u) => u.uid === payment.uid);
          if (!user) {
            return { result: false, save: false };
          }
          const now = new Date().toISOString();
          payment.status = 'successful';
          payment.flwTransactionId = flwId;
          payment.verifiedAt = now;
          applySuccessfulDepositCredit(
            store,
            user,
            payment.amountNgn,
            `Flutterwave deposit (${payment.txRef})`,
            now
          );
          return { result: true, save: true };
        });
      }
    } catch {
      // Allow Flutterwave webhook retry on transient network failure
      res.status(500).json({ error: 'Verification retry required.' });
      return;
    }

    res.status(200).json({ ok: true });
  });

  // --- Deposit Proof Submission & Admin Verification Endpoints ---
  app.post('/api/wallet/deposit', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    if (authUser.role === 'admin') {
      res.status(400).json({ error: 'Switch to a buyer account to deposit funds.' });
      return;
    }

    const body = req.body as {
      amountNgn?: unknown;
      method?: unknown;
      proofImageDataUrl?: unknown;
      senderBankName?: unknown;
      senderAccountNumber?: unknown;
      senderNote?: unknown;
    };
    const amountNgn = Math.round(Number(body.amountNgn));
    const method: PaymentMethod =
      typeof body.method === 'string' && (VALID_PAYMENTS as readonly string[]).includes(body.method)
        ? (body.method as PaymentMethod)
        : 'Bank Transfer';
    const proofImageDataUrl =
      typeof body.proofImageDataUrl === 'string' ? body.proofImageDataUrl.trim() : '';
    const senderBankName =
      typeof body.senderBankName === 'string' ? body.senderBankName.trim().slice(0, 80) : '';
    const senderAccountNumber =
      typeof body.senderAccountNumber === 'string'
        ? body.senderAccountNumber.trim().slice(0, 30)
        : '';
    const senderNote =
      typeof body.senderNote === 'string' ? body.senderNote.trim().slice(0, 120) : '';

    if (!Number.isFinite(amountNgn) || amountNgn < MIN_DEPOSIT_NGN || amountNgn > MAX_DEPOSIT_NGN) {
      res.status(400).json({
        error: `Deposit amount must be between ₦${MIN_DEPOSIT_NGN.toLocaleString('en-NG')} and ₦${MAX_DEPOSIT_NGN.toLocaleString('en-NG')}.`,
      });
      return;
    }
    if (senderBankName.length < 2) {
      res.status(400).json({ error: 'Enter the bank name you used for the transfer.' });
      return;
    }
    if (!/^[0-9A-Za-z\s-]{6,30}$/.test(senderAccountNumber)) {
      res.status(400).json({
        error: 'Enter a valid account number you transferred from (6 to 30 characters).',
      });
      return;
    }
    if (!isValidProofImageDataUrl(proofImageDataUrl)) {
      res.status(400).json({
        error: 'Upload a valid PNG, JPG, WEBP, or GIF screenshot as proof of payment (max 2MB).',
      });
      return;
    }

    type DepositOutcome =
      | { status: 404; error: string }
      | {
          status: 201;
          depositRequest: StoredDepositRequest;
          wallet: ReturnType<typeof buildWalletSummary>;
          transaction: StoredTransaction;
        };

    const outcome = await withStoreLock<DepositOutcome>((store) => {
      const user = store.users.find((u) => u.uid === authUser.uid);
      if (!user) {
        return { result: { status: 404, error: 'Account not found.' }, save: false };
      }

      ensureUserWalletDefaults(store, user);
      const bank = getEffectiveBankDetails(store);
      const now = new Date().toISOString();
      const depositId = `dep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

      const depositRequest: StoredDepositRequest = {
        id: depositId,
        uid: user.uid,
        username: user.username,
        phone: user.phone,
        amountNgn,
        method,
        proofImageDataUrl,
        senderBankName,
        senderAccountNumber,
        senderNote,
        bankAccountNumber: bank.accountNumber,
        bankAccountName: bank.accountName,
        bankName: bank.bankName,
        status: 'pending',
        createdAt: now,
      };
      store.depositRequests.push(depositRequest);

      // Credit balance immediately upon proof submission so buyers can purchase as far as their balance permits
      user.depositBalanceNgn = (user.depositBalanceNgn || 0) + amountNgn;
      const newTotal = (user.depositBalanceNgn || 0) + (user.referralBonusNgn || 0);

      const tx: StoredTransaction = {
        id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        uid: user.uid,
        type: 'deposit',
        amountNgn,
        signedAmountNgn: amountNgn,
        description: `Deposit from ${senderBankName} (${senderAccountNumber}) · ${depositId}`,
        balanceAfterNgn: newTotal,
        createdAt: now,
      };
      store.transactions.push(tx);

      // 10% non-withdrawable referral bonus: only credited after the referred user has both deposited and bought
      if (user.referredByUid) {
        const referrer = store.users.find((u) => u.uid === user.referredByUid);
        if (referrer) {
          ensureUserWalletDefaults(store, referrer);
          const hasCompletedPurchase = store.orders.some(
            (o) => o.buyerUid === user.uid && o.status !== 'cancelled'
          );
          if (hasCompletedPurchase) {
            const commission = Math.floor(amountNgn * 0.1);
            if (commission > 0) {
              referrer.referralBonusNgn = (referrer.referralBonusNgn || 0) + commission;
              const refTotal =
                (referrer.depositBalanceNgn || 0) + (referrer.referralBonusNgn || 0);
              store.transactions.push({
                id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
                uid: referrer.uid,
                type: 'referral_bonus',
                amountNgn: commission,
                signedAmountNgn: commission,
                description: `10% referral bonus from @${user.username} deposit (non-withdrawable)`,
                balanceAfterNgn: refTotal,
                sourceUid: user.uid,
                createdAt: now,
              });
            }
          } else {
            user.pendingReferralDepositNgn =
              (user.pendingReferralDepositNgn || 0) + amountNgn;
          }
        }
      }

      return {
        result: {
          status: 201,
          depositRequest,
          wallet: buildWalletSummary(store, user),
          transaction: tx,
        },
        save: true,
      };
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.status(201).json({
      depositRequest: outcome.depositRequest,
      wallet: outcome.wallet,
      transaction: outcome.transaction,
    });
  });

  app.get('/api/deposits', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    const depositRequests = await withStoreLock((store) => {
      const list =
        authUser.role === 'admin'
          ? [...store.depositRequests]
          : store.depositRequests.filter((d) => d.uid === authUser.uid);
      list.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
      return { result: list, save: false };
    });
    res.json({ depositRequests });
  });

  app.patch('/api/deposits/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = req.body as { action?: unknown; adminNote?: unknown };
    const action = body.action;
    const adminNote =
      typeof body.adminNote === 'string' ? body.adminNote.trim().slice(0, 140) : '';

    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'Action must be approve or reject.' });
      return;
    }

    type ReviewOutcome =
      | { status: 404 | 409; error: string }
      | { status: 200; depositRequest: StoredDepositRequest };

    const outcome = await withStoreLock<ReviewOutcome>((store) => {
      const target = store.depositRequests.find((d) => d.id === id);
      if (!target) {
        return { result: { status: 404, error: 'Deposit request not found.' }, save: false };
      }
      if (target.status !== 'pending') {
        return {
          result: { status: 409, error: `Deposit is already ${target.status}.` },
          save: false,
        };
      }

      const now = new Date().toISOString();
      target.reviewedAt = now;
      if (adminNote) target.adminNote = adminNote;

      const user = store.users.find((u) => u.uid === target.uid);
      const alreadyCredited = store.transactions.some(
        (t) => t.uid === target.uid && t.type === 'deposit' && t.description.includes(target.id)
      );

      if (action === 'reject') {
        target.status = 'rejected';
        if (user && alreadyCredited) {
          ensureUserWalletDefaults(store, user);
          const deduct = Math.min(user.depositBalanceNgn || 0, target.amountNgn);
          user.depositBalanceNgn = Math.max(0, (user.depositBalanceNgn || 0) - deduct);
          user.pendingReferralDepositNgn = Math.max(
            0,
            (user.pendingReferralDepositNgn || 0) - target.amountNgn
          );
          if (deduct > 0) {
            const newTotal = (user.depositBalanceNgn || 0) + (user.referralBonusNgn || 0);
            store.transactions.push({
              id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
              uid: user.uid,
              type: 'purchase',
              amountNgn: deduct,
              signedAmountNgn: -deduct,
              description: `Deposit reversed after proof rejection (${target.id})`,
              balanceAfterNgn: newTotal,
              createdAt: now,
            });
          }
        }
        return { result: { status: 200, depositRequest: target }, save: true };
      }

      if (!user) {
        return { result: { status: 404, error: 'Buyer account not found.' }, save: false };
      }

      ensureUserWalletDefaults(store, user);
      target.status = 'approved';

      // Credit only if this record was created before immediate-credit mode
      if (!alreadyCredited) {
        user.depositBalanceNgn = (user.depositBalanceNgn || 0) + target.amountNgn;
        const newTotal = (user.depositBalanceNgn || 0) + (user.referralBonusNgn || 0);

        store.transactions.push({
          id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          uid: user.uid,
          type: 'deposit',
          amountNgn: target.amountNgn,
          signedAmountNgn: target.amountNgn,
          description: `Verified ${target.bankName} deposit (${target.id})`,
          balanceAfterNgn: newTotal,
          createdAt: now,
        });

        if (user.referredByUid) {
          const referrer = store.users.find((u) => u.uid === user.referredByUid);
          if (referrer) {
            ensureUserWalletDefaults(store, referrer);
            const hasCompletedPurchase = store.orders.some(
              (o) => o.buyerUid === user.uid && o.status !== 'cancelled'
            );
            if (hasCompletedPurchase) {
              const commission = Math.floor(target.amountNgn * 0.1);
              if (commission > 0) {
                referrer.referralBonusNgn = (referrer.referralBonusNgn || 0) + commission;
                const refTotal =
                  (referrer.depositBalanceNgn || 0) + (referrer.referralBonusNgn || 0);
                store.transactions.push({
                  id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
                  uid: referrer.uid,
                  type: 'referral_bonus',
                  amountNgn: commission,
                  signedAmountNgn: commission,
                  description: `10% referral bonus from @${user.username} deposit (non-withdrawable)`,
                  balanceAfterNgn: refTotal,
                  sourceUid: user.uid,
                  createdAt: now,
                });
              }
            } else {
              user.pendingReferralDepositNgn =
                (user.pendingReferralDepositNgn || 0) + target.amountNgn;
            }
          }
        }
      }

      return { result: { status: 200, depositRequest: target }, save: true };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ depositRequest: outcome.depositRequest });
  });

  app.get('/api/referrals', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    const data = await withStoreLock<{
      wallet: ReturnType<typeof buildWalletSummary> | null;
      referrals: Array<{
        uid: string;
        username: string;
        joinedAt: string;
        hasDeposited: boolean;
        totalDepositedNgn: number;
        hasPurchased: boolean;
        bonusEarnedNgn: number;
        pendingBonusNgn: number;
        status: 'joined' | 'deposited' | 'successful';
      }>;
    }>((store) => {
      const user = store.users.find((u) => u.uid === authUser.uid);
      if (!user) {
        return { result: { wallet: null, referrals: [] }, save: false };
      }

      const wallet = buildWalletSummary(store, user);
      const referredUsers = store.users
        .filter((u) => u.referredByUid === user.uid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const referrals = referredUsers.map((refUser) => {
        const totalDepositedNgn = store.transactions
          .filter((t) => t.uid === refUser.uid && t.type === 'deposit')
          .reduce((sum, t) => sum + t.amountNgn, 0);
        const hasDeposited = totalDepositedNgn > 0;
        const hasPurchased = store.orders.some(
          (o) => o.buyerUid === refUser.uid && o.status !== 'cancelled'
        );
        const bonusEarnedNgn = store.transactions
          .filter(
            (t) =>
              t.uid === user.uid &&
              t.type === 'referral_bonus' &&
              (t.sourceUid === refUser.uid ||
                (!t.sourceUid && t.description.includes(`@${refUser.username} `)))
          )
          .reduce((sum, t) => sum + t.amountNgn, 0);
        const pendingBonusNgn = Math.floor((refUser.pendingReferralDepositNgn || 0) * 0.1);
        const status: 'joined' | 'deposited' | 'successful' =
          hasDeposited && hasPurchased
            ? 'successful'
            : hasDeposited
              ? 'deposited'
              : 'joined';

        return {
          uid: refUser.uid,
          username: refUser.username,
          joinedAt: refUser.createdAt,
          hasDeposited,
          totalDepositedNgn,
          hasPurchased,
          bonusEarnedNgn,
          pendingBonusNgn,
          status,
        };
      });

      return { result: { wallet, referrals }, save: false };
    });

    res.json(data);
  });

  app.get('/api/transactions', requireAuth, async (req: AuthedRequest, res: Response) => {
    const authUser = req.authUser!;
    const data = await withStoreLock((store) => {
      const list = store.transactions
        .filter((t) => t.uid === authUser.uid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const depositRequests = store.depositRequests
        .filter((d) => d.uid === authUser.uid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const user = store.users.find((u) => u.uid === authUser.uid);
      const wallet = user ? buildWalletSummary(store, user) : null;
      return { result: { transactions: list, depositRequests, wallet }, save: false };
    });
    res.json(data);
  });

  // --- Public Catalog Summary (No phone numbers exposed prior to payment) ---
  app.get('/api/catalog', async (_req: Request, res: Response) => {
    const defaultPrices: Record<CountryCode, number> = {
      Netherlands: 50,
      UK: 60,
      Germany: 70,
      USA: 80,
    };

    const countries = await withStoreLock((store) => {
      const summaries = VALID_COUNTRIES.map((code) => {
        const available = store.numbers
          .filter((n) => n.country === code && n.status === 'available')
          .sort((a, b) => a.priceNgn - b.priceNgn || a.createdAt.localeCompare(b.createdAt));

        return {
          code,
          availableCount: available.length,
          unitPriceNgn: available[0]?.priceNgn ?? defaultPrices[code],
          availablePrices: available.map((n) => n.priceNgn),
        };
      });
      return { result: summaries, save: false };
    });

    res.json({ countries });
  });

  // --- Virtual Numbers Endpoints (Admin Only) ---
  app.get('/api/numbers', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const items = await withStoreLock((store) => ({
      result: [...store.numbers]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(sanitizePublicNumber),
      save: false,
    }));
    res.json({ numbers: items });
  });

  app.post('/api/numbers', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      phoneNumber?: unknown;
      country?: unknown;
      priceNgn?: unknown;
      status?: unknown;
      zunoHandle?: unknown;
      notes?: unknown;
    };

    const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 32) : '';
    const country = body.country as CountryCode;
    const priceNgn = Number(body.priceNgn);
    const status = (typeof body.status === 'string' ? body.status : 'available') as NumberStatus;
    const zunoHandle = typeof body.zunoHandle === 'string' ? body.zunoHandle.trim().slice(0, 64) : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 140) : '';

    if (phoneNumber.length < 6) {
      res.status(400).json({ error: 'Virtual number must be at least 6 characters.' });
      return;
    }
    if (!(VALID_COUNTRIES as readonly string[]).includes(country)) {
      res.status(400).json({ error: 'Invalid country selected.' });
      return;
    }
    if (!Number.isFinite(priceNgn) || priceNgn < 1 || priceNgn > 1000000) {
      res.status(400).json({ error: 'Price must be between 1 and 1,000,000 Naira.' });
      return;
    }
    if (!(VALID_STATUSES as readonly string[]).includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const now = new Date().toISOString();
    const created: StoredNumber = {
      id: `num_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      phoneNumber,
      country,
      priceNgn: Math.round(priceNgn),
      status,
      zunoHandle,
      notes,
      reservedByUid: '',
      createdAt: now,
      updatedAt: now,
    };

    await withStoreLock((store) => {
      store.numbers.push(created);
      return { result: true, save: true };
    });

    res.status(201).json({ number: sanitizePublicNumber(created) });
  });

  app.post('/api/numbers/seed-starter', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const added = await withStoreLock((store) => {
      if (store.numbers.length > 0) {
        return { result: 0, save: false };
      }
      const now = new Date().toISOString();
      STARTER_NUMBERS.forEach((item, idx) => {
        store.numbers.push({
          id: `num_seed_${Date.now()}_${idx}`,
          phoneNumber: item.phoneNumber,
          country: item.country,
          priceNgn: item.priceNgn,
          status: 'available',
          zunoHandle: item.zunoHandle,
          notes: item.notes,
          reservedByUid: '',
          createdAt: now,
          updatedAt: now,
        });
      });
      return { result: STARTER_NUMBERS.length, save: true };
    });

    res.json({ added });
  });

  app.patch('/api/numbers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = req.body as {
      phoneNumber?: unknown;
      country?: unknown;
      priceNgn?: unknown;
      status?: unknown;
      zunoHandle?: unknown;
      notes?: unknown;
    };

    const updated = await withStoreLock((store) => {
      const target = store.numbers.find((n) => n.id === id);
      if (!target) return { result: null, save: false };

      if (typeof body.phoneNumber === 'string') {
        const clean = body.phoneNumber.trim().slice(0, 32);
        if (clean.length >= 6) target.phoneNumber = clean;
      }
      if (typeof body.country === 'string' && (VALID_COUNTRIES as readonly string[]).includes(body.country)) {
        target.country = body.country as CountryCode;
      }
      if (body.priceNgn !== undefined) {
        const parsed = Number(body.priceNgn);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000000) {
          target.priceNgn = Math.round(parsed);
        }
      }
      if (typeof body.status === 'string' && (VALID_STATUSES as readonly string[]).includes(body.status)) {
        target.status = body.status as NumberStatus;
        if (target.status === 'available') {
          target.reservedByUid = '';
        }
      }
      if (typeof body.zunoHandle === 'string') {
        target.zunoHandle = body.zunoHandle.trim().slice(0, 64);
      }
      if (typeof body.notes === 'string') {
        target.notes = body.notes.trim().slice(0, 140);
      }
      target.updatedAt = new Date().toISOString();

      return { result: sanitizePublicNumber(target), save: true };
    });

    if (!updated) {
      res.status(404).json({ error: 'Number listing not found.' });
      return;
    }
    res.json({ number: updated });
  });

  app.delete('/api/numbers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const deleted = await withStoreLock((store) => {
      const idx = store.numbers.findIndex((n) => n.id === id);
      if (idx === -1) return { result: false, save: false };
      store.numbers.splice(idx, 1);
      return { result: true, save: true };
    });
    if (!deleted) {
      res.status(404).json({ error: 'Number listing not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/numbers/bulk-delete', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const body = req.body as { ids?: unknown };
    const rawIds = Array.isArray(body.ids)
      ? body.ids
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      : [];
    const ids = Array.from(new Set(rawIds));

    if (ids.length === 0) {
      res.status(400).json({ error: 'Select at least one number to delete.' });
      return;
    }
    if (ids.length > 500) {
      res.status(400).json({ error: 'Maximum 500 numbers can be deleted at once.' });
      return;
    }

    const idSet = new Set(ids);
    const deletedCount = await withStoreLock((store) => {
      const before = store.numbers.length;
      store.numbers = store.numbers.filter((n) => !idSet.has(n.id));
      const removed = before - store.numbers.length;
      return { result: removed, save: removed > 0 };
    });

    res.json({ deletedCount });
  });

  // --- Orders Endpoints ---
  app.get('/api/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const orders = await withStoreLock((store) => {
      const filtered =
        user.role === 'admin'
          ? store.orders
          : store.orders.filter((o) => o.buyerUid === user.uid);
      return {
        result: [...filtered]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(normalizeOrder),
        save: false,
      };
    });
    res.json({ orders });
  });

  app.post('/api/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.role === 'admin') {
      res.status(400).json({ error: 'Please sign in with a buyer account to purchase numbers.' });
      return;
    }

    const body = req.body as {
      requests?: unknown;
      buyerName?: unknown;
      paymentMethod?: unknown;
    };

    const parsedMap = new Map<CountryCode, number>();
    if (Array.isArray(body.requests)) {
      for (const entry of body.requests) {
        if (!entry || typeof entry !== 'object') continue;
        const rawCountry = (entry as { country?: unknown }).country;
        const rawQty = Number((entry as { quantity?: unknown }).quantity);
        if (
          typeof rawCountry === 'string' &&
          (VALID_COUNTRIES as readonly string[]).includes(rawCountry) &&
          Number.isFinite(rawQty) &&
          rawQty > 0
        ) {
          const code = rawCountry as CountryCode;
          const cleanQty = Math.floor(rawQty);
          parsedMap.set(code, (parsedMap.get(code) || 0) + cleanQty);
        }
      }
    }

    const requests = Array.from(parsedMap.entries()).map(([country, quantity]) => ({
      country,
      quantity,
    }));
    const totalRequested = requests.reduce((sum, r) => sum + r.quantity, 0);

    const buyerName =
      typeof body.buyerName === 'string' && body.buyerName.trim().length > 0
        ? body.buyerName.trim().slice(0, 80)
        : user.username;
    const paymentMethod: PaymentMethod =
      typeof body.paymentMethod === 'string' && (VALID_PAYMENTS as readonly string[]).includes(body.paymentMethod)
        ? (body.paymentMethod as PaymentMethod)
        : 'Wallet';

    if (totalRequested === 0) {
      res.status(400).json({ error: 'Specify how many Zuno numbers you want to purchase.' });
      return;
    }
    if (totalRequested > MAX_ORDER_NUMBERS) {
      res.status(400).json({
        error: `Maximum ${MAX_ORDER_NUMBERS} numbers allowed per single order.`,
      });
      return;
    }

    type OrderOutcome =
      | { status: 400 | 402 | 404 | 409; error: string; code?: string }
      | {
          status: 201;
          order: ReturnType<typeof normalizeOrder>;
          wallet: ReturnType<typeof buildWalletSummary>;
        };

    const outcome = await withStoreLock<OrderOutcome>((store) => {
      const buyer = store.users.find((u) => u.uid === user.uid);
      if (!buyer) {
        return { result: { status: 404, error: 'Buyer account not found.' }, save: false };
      }
      ensureUserWalletDefaults(store, buyer);

      const hasCompletedFirstPurchase = store.orders.some(
        (o) => o.buyerUid === user.uid && o.status !== 'cancelled'
      );
      const requiredMinimum = hasCompletedFirstPurchase ? 1 : MIN_ORDER_NUMBERS;
      if (totalRequested < requiredMinimum) {
        return {
          result: {
            status: 400,
            error: `Your first purchase requires at least ${MIN_ORDER_NUMBERS} Zuno numbers. After that, you can buy any quantity.`,
          },
          save: false,
        };
      }

      const shuffleWithCrypto = <T,>(list: T[]): T[] => {
        const copy = [...list];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = crypto.randomInt(0, i + 1);
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };

      const allocatedNums: StoredNumber[] = [];
      for (const reqItem of requests) {
        const rawAvailable = store.numbers.filter(
          (n) => n.country === reqItem.country && n.status === 'available'
        );

        if (rawAvailable.length < reqItem.quantity) {
          return {
            result: {
              status: 409,
              error: `Only ${rawAvailable.length} ${reqItem.country} ${rawAvailable.length === 1 ? 'number is' : 'numbers are'} currently available.`,
            },
            save: false,
          };
        }

        // Cryptographically shuffle all available accounts so buyers never get them in arrangement order
        const shuffledForCountry = shuffleWithCrypto(rawAvailable);
        allocatedNums.push(...shuffledForCountry.slice(0, reqItem.quantity));
      }

      const shuffledOrderNums = shuffleWithCrypto(allocatedNums);
      const totalPriceNgn = shuffledOrderNums.reduce((sum, num) => sum + num.priceNgn, 0);
      const availableTotal = (buyer.depositBalanceNgn || 0) + (buyer.referralBonusNgn || 0);
      if (availableTotal < totalPriceNgn) {
        return {
          result: {
            status: 402,
            code: 'INSUFFICIENT_BALANCE',
            error: `Insufficient wallet balance. You need ₦${(totalPriceNgn - availableTotal).toLocaleString('en-NG')} more.`,
          },
          save: false,
        };
      }

      // Spend referral bonus first, then deposited funds
      const bonusUsed = Math.min(buyer.referralBonusNgn || 0, totalPriceNgn);
      const depositUsed = totalPriceNgn - bonusUsed;
      buyer.referralBonusNgn = (buyer.referralBonusNgn || 0) - bonusUsed;
      buyer.depositBalanceNgn = (buyer.depositBalanceNgn || 0) - depositUsed;

      const now = new Date().toISOString();
      const items: OrderLineItem[] = shuffledOrderNums.map((num) => {
        num.status = 'sold';
        num.reservedByUid = user.uid;
        num.updatedAt = now;
        return {
          numberId: num.id,
          phoneNumber: num.phoneNumber,
          country: num.country,
          priceNgn: num.priceNgn,
          zunoHandle: num.zunoHandle || undefined,
        };
      });

      const order: StoredOrder = {
        id: `ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        items,
        quantity: items.length,
        totalPriceNgn,
        buyerUid: user.uid,
        buyerPhone: user.phone,
        buyerUsername: user.username,
        buyerName,
        paymentMethod,
        status: 'confirmed',
        createdAt: now,
      };
      store.orders.push(order);

      const newBalance = (buyer.depositBalanceNgn || 0) + (buyer.referralBonusNgn || 0);
      store.transactions.push({
        id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        uid: buyer.uid,
        type: 'purchase',
        amountNgn: totalPriceNgn,
        signedAmountNgn: -totalPriceNgn,
        description: `Purchased ${items.length} Zuno ${items.length === 1 ? 'number' : 'numbers'} (${order.id})`,
        balanceAfterNgn: newBalance,
        createdAt: now,
      });

      // Credit pending 10% referral bonus now that the referred user has both deposited and bought
      if (buyer.referredByUid && (buyer.pendingReferralDepositNgn || 0) > 0) {
        const referrer = store.users.find((u) => u.uid === buyer.referredByUid);
        if (referrer) {
          ensureUserWalletDefaults(store, referrer);
          const pendingDeposits = buyer.pendingReferralDepositNgn || 0;
          const commission = Math.floor(pendingDeposits * 0.1);
          if (commission > 0) {
            referrer.referralBonusNgn = (referrer.referralBonusNgn || 0) + commission;
            const refTotal =
              (referrer.depositBalanceNgn || 0) + (referrer.referralBonusNgn || 0);
            store.transactions.push({
              id: `tx_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
              uid: referrer.uid,
              type: 'referral_bonus',
              amountNgn: commission,
              signedAmountNgn: commission,
              description: `10% referral bonus unlocked after @${buyer.username} deposited & purchased (non-withdrawable)`,
              balanceAfterNgn: refTotal,
              sourceUid: buyer.uid,
              createdAt: now,
            });
          }
        }
        buyer.pendingReferralDepositNgn = 0;
      }

      return {
        result: {
          status: 201,
          order: normalizeOrder(order),
          wallet: buildWalletSummary(store, buyer),
        },
        save: true,
      };
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error, code: outcome.code });
      return;
    }
    res.status(201).json({ order: outcome.order, wallet: outcome.wallet });
  });

  app.patch('/api/orders/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
    const id = String(req.params.id || '');
    const body = req.body as { status?: unknown };
    if (
      typeof body.status !== 'string' ||
      !(VALID_ORDER_STATUSES as readonly string[]).includes(body.status)
    ) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }

    const updated = await withStoreLock((store) => {
      const order = store.orders.find((o) => o.id === id);
      if (!order) return { result: null, save: false };
      order.status = body.status as OrderStatus;
      return { result: normalizeOrder(order), save: true };
    });

    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: updated });
  });

  // --- Vite / Static Frontend Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SEAL server listening on http://0.0.0.0:${port}`);
  });
}

void createApp();

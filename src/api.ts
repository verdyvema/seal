import type {
  AuthUser,
  BankDetails,
  CountryCatalogSummary,
  CountryCode,
  CountryOrderRequest,
  DepositRequest,
  FlutterwaveGatewayStatus,
  FlutterwavePayment,
  NumberStatus,
  OrderStatus,
  PaymentMethod,
  PurchaseOrder,
  ReferralMember,
  UserRegion,
  VirtualNumber,
  WalletSummary,
  WalletTransaction,
} from './types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & T;

  if (!res.ok) {
    throw new ApiError(data.error || 'Request failed.', res.status, data.code);
  }
  return data;
}

export async function getAdminStatus(): Promise<{ configured: boolean; adminPhone: string }> {
  return apiFetch('/api/auth/admin-status');
}

export async function claimAdminPassword(
  phone: string,
  password: string
): Promise<{ token: string; user: AuthUser; wallet?: WalletSummary | null }> {
  return apiFetch('/api/auth/admin-claim', {
    method: 'POST',
    body: JSON.stringify({ phone, password }),
  });
}

export async function registerUser(payload: {
  phone: string;
  username: string;
  password: string;
  country: UserRegion;
  referralCode?: string;
}): Promise<{ token: string; user: AuthUser; wallet: WalletSummary }> {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: {
  phone: string;
  password: string;
}): Promise<{ token: string; user: AuthUser; wallet: WalletSummary | null }> {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchWallet(token: string): Promise<WalletSummary | null> {
  const res = await apiFetch<{ wallet: WalletSummary | null }>('/api/wallet', {}, token);
  return res.wallet;
}

export async function fetchBankDetails(): Promise<BankDetails> {
  const res = await apiFetch<{ bankDetails: BankDetails }>('/api/bank-details');
  return res.bankDetails;
}

export async function updateBankDetails(
  token: string,
  payload: { accountNumber: string; accountName: string; bankName: string }
): Promise<BankDetails> {
  const res = await apiFetch<{ bankDetails: BankDetails }>(
    '/api/bank-details',
    { method: 'PATCH', body: JSON.stringify(payload) },
    token
  );
  return res.bankDetails;
}

export async function depositFunds(
  token: string,
  payload: {
    amountNgn: number;
    method: PaymentMethod;
    proofImageDataUrl: string;
    senderBankName: string;
    senderAccountNumber: string;
    senderNote?: string;
  }
): Promise<{
  depositRequest: DepositRequest;
  wallet: WalletSummary;
  transaction: WalletTransaction;
}> {
  return apiFetch(
    '/api/wallet/deposit',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchFlutterwaveStatus(
  token?: string | null
): Promise<FlutterwaveGatewayStatus> {
  return apiFetch('/api/payments/flutterwave/status', {}, token);
}

export async function fetchFlutterwavePayments(token: string): Promise<FlutterwavePayment[]> {
  const res = await apiFetch<{ payments: FlutterwavePayment[] }>(
    '/api/payments/flutterwave',
    {},
    token
  );
  return res.payments;
}

export async function initiateFlutterwaveDeposit(
  token: string,
  payload: { amountNgn: number; email: string }
): Promise<{ payment: FlutterwavePayment; paymentLink: string }> {
  return apiFetch(
    '/api/payments/flutterwave/initiate',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function verifyFlutterwaveDeposit(
  token: string,
  payload: { txRef: string; transactionId?: string }
): Promise<{
  alreadyCredited: boolean;
  payment: FlutterwavePayment;
  wallet: WalletSummary;
}> {
  return apiFetch(
    '/api/payments/flutterwave/verify',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function fetchReferrals(
  token: string
): Promise<{ wallet: WalletSummary | null; referrals: ReferralMember[] }> {
  return apiFetch('/api/referrals', {}, token);
}

export async function fetchDepositRequests(token: string): Promise<DepositRequest[]> {
  const res = await apiFetch<{ depositRequests: DepositRequest[] }>('/api/deposits', {}, token);
  return res.depositRequests;
}

export async function reviewDepositRequest(
  token: string,
  id: string,
  action: 'approve' | 'reject',
  adminNote?: string
): Promise<DepositRequest> {
  const res = await apiFetch<{ depositRequest: DepositRequest }>(
    `/api/deposits/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify({ action, adminNote }) },
    token
  );
  return res.depositRequest;
}

export async function fetchTransactions(
  token: string
): Promise<{
  transactions: WalletTransaction[];
  depositRequests: DepositRequest[];
  wallet: WalletSummary | null;
}> {
  return apiFetch('/api/transactions', {}, token);
}

export async function fetchCatalog(): Promise<CountryCatalogSummary[]> {
  const res = await apiFetch<{ countries: CountryCatalogSummary[] }>('/api/catalog');
  return res.countries;
}

export async function fetchNumbers(token: string): Promise<VirtualNumber[]> {
  const res = await apiFetch<{ numbers: VirtualNumber[] }>('/api/numbers', {}, token);
  return res.numbers;
}

export async function createNumber(
  token: string,
  payload: {
    phoneNumber: string;
    country: CountryCode;
    priceNgn: number;
    status: NumberStatus;
    zunoHandle: string;
    notes: string;
  }
): Promise<VirtualNumber> {
  const res = await apiFetch<{ number: VirtualNumber }>(
    '/api/numbers',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
  return res.number;
}

export async function seedStarterNumbers(token: string): Promise<number> {
  const res = await apiFetch<{ added: number }>(
    '/api/numbers/seed-starter',
    { method: 'POST' },
    token
  );
  return res.added;
}

export async function updateNumber(
  token: string,
  id: string,
  payload: Partial<{
    phoneNumber: string;
    country: CountryCode;
    priceNgn: number;
    status: NumberStatus;
    zunoHandle: string;
    notes: string;
  }>
): Promise<VirtualNumber> {
  const res = await apiFetch<{ number: VirtualNumber }>(
    `/api/numbers/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    token
  );
  return res.number;
}

export async function deleteNumber(token: string, id: string): Promise<void> {
  await apiFetch(
    `/api/numbers/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    token
  );
}

export async function bulkDeleteNumbers(token: string, ids: string[]): Promise<number> {
  const res = await apiFetch<{ deletedCount: number }>(
    '/api/numbers/bulk-delete',
    { method: 'POST', body: JSON.stringify({ ids }) },
    token
  );
  return res.deletedCount;
}

export async function fetchOrders(token: string): Promise<PurchaseOrder[]> {
  const res = await apiFetch<{ orders: PurchaseOrder[] }>('/api/orders', {}, token);
  return res.orders;
}

export async function createOrder(
  token: string,
  payload: {
    requests: CountryOrderRequest[];
    buyerName: string;
    paymentMethod: PaymentMethod;
  }
): Promise<{ order: PurchaseOrder; wallet: WalletSummary }> {
  return apiFetch<{ order: PurchaseOrder; wallet: WalletSummary }>(
    '/api/orders',
    { method: 'POST', body: JSON.stringify(payload) },
    token
  );
}

export async function updateOrderStatus(
  token: string,
  id: string,
  status: OrderStatus
): Promise<PurchaseOrder> {
  const res = await apiFetch<{ order: PurchaseOrder }>(
    `/api/orders/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify({ status }) },
    token
  );
  return res.order;
}

export type CountryCode = 'USA' | 'UK' | 'Germany' | 'Netherlands';

export type UserRegion = CountryCode | 'Nigeria' | 'Other';

export type NumberStatus = 'available' | 'reserved' | 'sold';

export type PaymentMethod = 'Bank Transfer' | 'Card' | 'Wallet' | 'Flutterwave';

export type OrderStatus = 'confirmed' | 'fulfilled' | 'cancelled';

export type TransactionType = 'deposit' | 'purchase' | 'referral_bonus';
export type DepositRequestStatus = 'pending' | 'approved' | 'rejected';
export type FlutterwavePaymentStatus = 'pending' | 'successful' | 'failed';

export interface FlutterwaveGatewayStatus {
  configured: boolean;
  webhookConfigured?: boolean;
}

export interface FlutterwavePayment {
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

export interface BankDetails {
  accountNumber: string;
  accountName: string;
  bankName: string;
  updatedAt?: string;
}

export interface DepositRequest {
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

export type ReferralProgressStatus = 'joined' | 'deposited' | 'successful';

export interface ReferralMember {
  uid: string;
  username: string;
  joinedAt: string;
  hasDeposited: boolean;
  totalDepositedNgn: number;
  hasPurchased: boolean;
  bonusEarnedNgn: number;
  pendingBonusNgn: number;
  status: ReferralProgressStatus;
}

export interface AuthUser {
  uid: string;
  role: 'user' | 'admin';
  phone: string;
  username: string;
  country: UserRegion;
}

export interface WalletSummary {
  depositBalanceNgn: number;
  referralBonusNgn: number;
  totalBalanceNgn: number;
  referralCode: string;
  referralCount: number;
  successfulReferralCount: number;
  pendingReferralBonusNgn: number;
  totalReferralEarnedNgn: number;
  hasCompletedFirstPurchase: boolean;
}

export interface WalletTransaction {
  id: string;
  type: TransactionType;
  amountNgn: number;
  signedAmountNgn: number;
  description: string;
  balanceAfterNgn: number;
  createdAt: string;
}

export interface VirtualNumber {
  id: string;
  phoneNumber: string;
  country: CountryCode;
  priceNgn: number;
  status: NumberStatus;
  zunoHandle: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CountryCatalogSummary {
  code: CountryCode;
  availableCount: number;
  unitPriceNgn: number;
  availablePrices: number[];
}

export interface CountryOrderRequest {
  country: CountryCode;
  quantity: number;
}

export const MIN_ORDER_NUMBERS = 5;

export interface OrderLineItem {
  numberId: string;
  phoneNumber: string;
  country: CountryCode;
  priceNgn: number;
  zunoHandle?: string;
}

export interface PurchaseOrder {
  id: string;
  items: OrderLineItem[];
  quantity: number;
  totalPriceNgn: number;
  buyerUid: string;
  buyerPhone: string;
  buyerUsername: string;
  buyerName: string;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  createdAt: string;
}

export interface CountryMeta {
  code: CountryCode;
  label: string;
  dialCode: string;
  defaultPriceNgn: number;
  subtitle: string;
  priceTextClass: string;
  accentBarClass: string;
  selectedBorderClass: string;
  softBgClass: string;
}

export const COUNTRIES: CountryMeta[] = [
  {
    code: 'Netherlands',
    label: 'Netherlands',
    dialCode: '+31',
    defaultPriceNgn: 50,
    subtitle: 'Amsterdam · +31',
    priceTextClass: 'text-orange-600',
    accentBarClass: 'bg-orange-500',
    selectedBorderClass: 'border-orange-500 ring-2 ring-orange-500/20',
    softBgClass: 'bg-orange-50/70',
  },
  {
    code: 'UK',
    label: 'United Kingdom',
    dialCode: '+44',
    defaultPriceNgn: 60,
    subtitle: 'London · +44',
    priceTextClass: 'text-blue-700',
    accentBarClass: 'bg-blue-600',
    selectedBorderClass: 'border-blue-600 ring-2 ring-blue-600/20',
    softBgClass: 'bg-blue-50/70',
  },
  {
    code: 'Germany',
    label: 'Germany',
    dialCode: '+49',
    defaultPriceNgn: 70,
    subtitle: 'Berlin · +49',
    priceTextClass: 'text-amber-700',
    accentBarClass: 'bg-amber-500',
    selectedBorderClass: 'border-amber-500 ring-2 ring-amber-500/20',
    softBgClass: 'bg-amber-50/70',
  },
  {
    code: 'USA',
    label: 'United States',
    dialCode: '+1',
    defaultPriceNgn: 80,
    subtitle: 'New York · +1',
    priceTextClass: 'text-teal-700',
    accentBarClass: 'bg-teal-600',
    selectedBorderClass: 'border-teal-600 ring-2 ring-teal-600/20',
    softBgClass: 'bg-teal-50/70',
  },
];

export const USER_REGIONS: UserRegion[] = [
  'Nigeria',
  'USA',
  'UK',
  'Germany',
  'Netherlands',
  'Other',
];

export const COUNTRY_DEFAULT_PRICE: Record<CountryCode, number> = {
  Netherlands: 50,
  UK: 60,
  Germany: 70,
  USA: 80,
};

export const COUNTRY_DIAL_CODE: Record<CountryCode, string> = {
  Netherlands: '+31',
  UK: '+44',
  Germany: '+49',
  USA: '+1',
};

export const FIELD_LIMITS = {
  phoneMin: 6,
  phoneMax: 32,
  handleMax: 64,
  notesMax: 140,
  usernameMin: 2,
  usernameMax: 40,
  buyerNameMin: 1,
  buyerNameMax: 80,
  priceMin: 1,
  priceMax: 1000000,
  depositMin: 50,
  depositMax: 10000000,
  senderNoteMax: 120,
  senderBankNameMax: 80,
  senderAccountNumberMax: 30,
  bankAccountNumberMax: 30,
  bankAccountNameMax: 100,
  bankNameMax: 80,
} as const;

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

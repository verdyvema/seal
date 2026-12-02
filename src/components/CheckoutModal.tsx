import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { ApiError, createOrder } from '../api';
import {
  COUNTRIES,
  FIELD_LIMITS,
  MIN_ORDER_NUMBERS,
  formatNaira,
  type AuthUser,
  type CountryCatalogSummary,
  type CountryOrderRequest,
  type PurchaseOrder,
  type WalletSummary,
} from '../types';
import { CountryFlag } from './CountryFlag';

interface CheckoutModalProps {
  requests: CountryOrderRequest[];
  catalog: CountryCatalogSummary[];
  currentUser: AuthUser | null;
  authToken: string | null;
  wallet: WalletSummary | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onOpenDeposit: () => void;
  onSuccessOrder: (wallet: WalletSummary) => void;
}

export function CheckoutModal({
  requests,
  catalog,
  currentUser,
  authToken,
  wallet,
  onClose,
  onOpenAuth,
  onOpenDeposit,
  onSuccessOrder,
}: CheckoutModalProps) {
  const [buyerName, setBuyerName] = useState(currentUser?.username || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<PurchaseOrder | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.username && !buyerName) {
      setBuyerName(currentUser.username);
    }
  }, [currentUser, buyerName]);

  const breakdown = useMemo(() => {
    const catalogMap = new Map(catalog.map((c) => [c.code, c]));
    const metaMap = new Map(COUNTRIES.map((c) => [c.code, c]));

    return requests
      .filter((r) => r.quantity > 0)
      .map((r) => {
        const summary = catalogMap.get(r.country);
        const meta = metaMap.get(r.country);
        const prices = summary?.availablePrices || [];
        const unitPrice = summary?.unitPriceNgn ?? meta?.defaultPriceNgn ?? 0;
        let subtotal = 0;
        for (let i = 0; i < r.quantity; i++) {
          subtotal += prices[i] ?? unitPrice;
        }
        return {
          country: r.country,
          label: meta?.label || r.country,
          dialCode: meta?.dialCode || '',
          quantity: r.quantity,
          subtotalNgn: subtotal,
        };
      });
  }, [requests, catalog]);

  const totalQuantity = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.quantity, 0),
    [breakdown]
  );

  const totalNgn = useMemo(
    () => breakdown.reduce((sum, item) => sum + item.subtotalNgn, 0),
    [breakdown]
  );

  if (totalQuantity === 0 && !confirmedOrder) return null;

  const isFirstTimeBuyer = !wallet?.hasCompletedFirstPurchase;
  const requiredMin = isFirstTimeBuyer ? MIN_ORDER_NUMBERS : 1;
  const meetsMinimum = totalQuantity >= requiredMin;
  const availableBalance = wallet?.totalBalanceNgn || 0;
  const hasEnoughBalance = availableBalance >= totalNgn;
  const shortfall = Math.max(0, totalNgn - availableBalance);

  const handlePurchase = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      setErrorMsg('Please sign in to complete your purchase.');
      return;
    }
    if (!meetsMinimum) {
      setErrorMsg(`Your first purchase requires at least ${MIN_ORDER_NUMBERS} Zuno numbers.`);
      return;
    }
    if (!hasEnoughBalance) {
      setErrorMsg(`Insufficient balance. Deposit at least ${formatNaira(shortfall)} more.`);
      return;
    }

    const cleanName = (buyerName || currentUser.username)
      .trim()
      .slice(0, FIELD_LIMITS.buyerNameMax);

    if (cleanName.length < FIELD_LIMITS.buyerNameMin) {
      setErrorMsg('Please enter your name or username for the receipt.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await createOrder(authToken, {
        requests: breakdown.map((item) => ({
          country: item.country,
          quantity: item.quantity,
        })),
        buyerName: cleanName,
        paymentMethod: 'Wallet',
      });
      setConfirmedOrder(res.order);
      onSuccessOrder(res.wallet);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INSUFFICIENT_BALANCE') {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to complete purchase.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySingle = (numberId: string, phoneNumber: string) => {
    void navigator.clipboard?.writeText(phoneNumber).then(() => {
      setCopiedItemId(numberId);
      window.setTimeout(() => {
        setCopiedItemId((prev) => (prev === numberId ? null : prev));
      }, 1800);
    });
  };

  const handleCopyAllNumbers = () => {
    if (!confirmedOrder) return;
    const text = confirmedOrder.items
      .map((item, index) => {
        const handlePart = item.zunoHandle
          ? ` · @${item.zunoHandle.replace(/^@/, '')}`
          : '';
        return `${index + 1}. ${item.country}: ${item.phoneNumber}${handlePart}`;
      })
      .join('\n');

    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 1800);
    });
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-title"
      >
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
            <h2 id="checkout-title" className="font-display text-lg font-semibold text-slate-900">
              {confirmedOrder
                ? 'Your Assigned Zuno Numbers'
                : `Order Request · ${totalQuantity} ${totalQuantity === 1 ? 'Number' : 'Numbers'}`}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6">
            {confirmedOrder ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-5"
              >
                <div className="flex items-start justify-between gap-3 p-4 rounded-xl bg-teal-50 border border-teal-200/80">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {confirmedOrder.quantity} Zuno virtual {confirmedOrder.quantity === 1 ? 'number' : 'numbers'} assigned
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        Order <span className="font-mono">{confirmedOrder.id}</span> saved to My Orders.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAllNumbers}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-white border border-teal-200 rounded-lg hover:bg-teal-100/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedAll ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy All
                      </>
                    )}
                  </button>
                </div>

                <div className="border border-slate-200 rounded-xl bg-slate-50/70 overflow-hidden">
                  <div className="px-4 py-2 border-b border-slate-200/80 bg-white flex items-center justify-between text-[11px] font-medium text-slate-500">
                    <span>Assigned Numbers &amp; Countries</span>
                    <span>Click Copy on any line</span>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-200/70 px-4">
                    {confirmedOrder.items.map((item, idx) => {
                      const isItemCopied = copiedItemId === item.numberId;
                      return (
                        <div
                          key={item.numberId}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {idx + 1}.
                              </span>
                              <span className="font-mono font-semibold text-slate-900 tabular-nums select-all">
                                {item.phoneNumber}
                              </span>
                            </div>
                            <div className="text-slate-600 inline-flex items-center gap-1.5 mt-0.5 pl-4">
                              <CountryFlag country={item.country} className="w-3.5 h-2.5" />
                              <span className="font-medium">{item.country}</span>
                              {item.zunoHandle && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-slate-500">
                                    @{item.zunoHandle.replace(/^@/, '')}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-semibold text-slate-700 tabular-nums">
                              {formatNaira(item.priceNgn)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySingle(item.numberId, item.phoneNumber)}
                              aria-label={`Copy ${item.country} number ${item.phoneNumber}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                                isItemCopied
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                              }`}
                            >
                              {isItemCopied ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-sm">
                    <span className="text-slate-600">Total Paid ({confirmedOrder.quantity} lines)</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatNaira(confirmedOrder.totalPriceNgn)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </motion.div>
            ) : (
              <div className="space-y-5">
                <div className="border border-slate-200 rounded-xl bg-slate-50/60 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
                    <span>Requested Allocation ({totalQuantity} total)</span>
                    <span>{isFirstTimeBuyer ? `First order min ${MIN_ORDER_NUMBERS}` : 'Any quantity'}</span>
                  </div>
                  <div className="divide-y divide-slate-200/70 px-4">
                    {breakdown.map((item) => (
                      <div key={item.country} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-slate-900">
                          <CountryFlag country={item.country} className="w-4 h-3" />
                          <span>{item.label}</span>
                          <span className="font-mono text-slate-500">× {item.quantity}</span>
                        </span>
                        <span className="font-mono font-semibold text-teal-700 tabular-nums shrink-0">
                          {formatNaira(item.subtotalNgn)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="px-4 py-2.5 border-t border-slate-200/70 bg-slate-50 flex items-center gap-2 text-[11px] text-slate-500">
                    <Lock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>Exact Zuno phone numbers & handles are revealed immediately after payment.</span>
                  </div>
                  <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-700">Order Total</span>
                    <span className="font-mono text-base font-bold text-teal-700 tabular-nums">
                      {formatNaira(totalNgn)}
                    </span>
                  </div>
                </div>

                {!currentUser || !authToken ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
                      <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                        <ShieldCheck className="w-4 h-4 text-teal-700" />
                        Sign in to pay and reveal your numbers
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Sign in with your phone number and password, deposit funds, and pay directly from your SEAL balance.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Sign In or Register
                    </button>
                  </div>
                ) : currentUser.role === 'admin' ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    Sign in with a buyer account to purchase Zuno virtual numbers using wallet balance.
                  </div>
                ) : (
                  <form onSubmit={handlePurchase} className="space-y-4">
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <Wallet className="w-3.5 h-3.5 text-teal-700" />
                          Your SEAL Balance
                        </span>
                        <span
                          className={`font-mono font-bold tabular-nums ${
                            hasEnoughBalance ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {formatNaira(availableBalance)}
                        </span>
                      </div>
                      {!hasEnoughBalance && (
                        <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-200/70">
                          <span className="text-xs font-medium text-rose-700 tabular-nums">
                            Short by {formatNaira(shortfall)}
                          </span>
                          <button
                            type="button"
                            onClick={onOpenDeposit}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Deposit Funds
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="buyer-name"
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Your Name / Username
                      </label>
                      <input
                        id="buyer-name"
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.buyerNameMax}
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Enter name for receipt"
                        className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                      />
                    </div>

                    {errorMsg && (
                      <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        {errorMsg}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || !meetsMinimum || !hasEnoughBalance}
                      className="w-full py-2.5 px-4 text-sm font-medium text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      {submitting
                        ? 'Assigning Your Numbers...'
                        : `Pay ${formatNaira(totalNgn)} & Reveal Numbers`}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

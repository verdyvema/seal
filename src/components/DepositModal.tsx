import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  fetchFlutterwaveStatus,
  initiateFlutterwaveDeposit,
  verifyFlutterwaveDeposit,
} from '../api';
import {
  FIELD_LIMITS,
  formatNaira,
  type AuthUser,
  type FlutterwavePayment,
  type WalletSummary,
} from '../types';

interface DepositModalProps {
  isOpen: boolean;
  currentUser: AuthUser | null;
  authToken: string | null;
  wallet: WalletSummary | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onSuccessDeposit: (wallet: WalletSummary) => void;
}

const PRESET_AMOUNTS = [500, 1000, 2500, 5000] as const;

export function DepositModal({
  isOpen,
  currentUser,
  authToken,
  wallet,
  onClose,
  onOpenAuth,
  onSuccessDeposit,
}: DepositModalProps) {
  const [gatewayConfigured, setGatewayConfigured] = useState<boolean | null>(null);
  const [amountInput, setAmountInput] = useState('1000');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingPayment, setPendingPayment] = useState<FlutterwavePayment | null>(null);
  const [verifiedPayment, setVerifiedPayment] = useState<FlutterwavePayment | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void fetchFlutterwaveStatus(authToken)
      .then((res) => {
        if (!cancelled) {
          setGatewayConfigured(res.configured);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGatewayConfigured(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, authToken]);

  const handleVerifyPayment = useCallback(
    async (txRefToCheck?: string, silent = false) => {
      const targetRef = txRefToCheck || pendingPayment?.txRef;
      if (!authToken || !targetRef) return;

      if (!silent) {
        setErrorMsg('');
      }
      setVerifying(true);
      try {
        const res = await verifyFlutterwaveDeposit(authToken, { txRef: targetRef });
        onSuccessDeposit(res.wallet);
        setVerifiedPayment(res.payment);
        setPendingPayment(null);
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Payment not confirmed yet. Complete checkout and verify again.'
          );
        }
      } finally {
        setVerifying(false);
      }
    },
    [authToken, onSuccessDeposit, pendingPayment?.txRef]
  );

  // Auto-verify silently when the buyer returns to this tab from Flutterwave checkout
  useEffect(() => {
    if (!isOpen || !pendingPayment || verifiedPayment) return;
    const onFocus = () => {
      void handleVerifyPayment(pendingPayment.txRef, true);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isOpen, pendingPayment, verifiedPayment, handleVerifyPayment]);

  if (!isOpen) return null;

  const handleClose = () => {
    setVerifiedPayment(null);
    setPendingPayment(null);
    setErrorMsg('');
    onClose();
  };

  const handleInitiateFlutterwave = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      setErrorMsg('Please sign in first to deposit funds.');
      return;
    }

    const parsed = Math.round(Number(amountInput));
    if (
      !Number.isFinite(parsed) ||
      parsed < FIELD_LIMITS.depositMin ||
      parsed > FIELD_LIMITS.depositMax
    ) {
      setErrorMsg(
        `Enter an amount between ${formatNaira(FIELD_LIMITS.depositMin)} and ${formatNaira(FIELD_LIMITS.depositMax)}.`
      );
      return;
    }

    const cleanEmail = email.trim().slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Enter a valid email address for your Flutterwave receipt.');
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await initiateFlutterwaveDeposit(authToken, {
        amountNgn: parsed,
        email: cleanEmail,
      });
      setPendingPayment(res.payment);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start Flutterwave deposit.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deposit-modal-title"
      >
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
            <h2 id="deposit-modal-title" className="font-display text-lg font-bold text-slate-900">
              {verifiedPayment
                ? 'Deposit Confirmed'
                : pendingPayment
                  ? 'Complete Flutterwave Payment'
                  : 'Deposit via Flutterwave'}
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close deposit modal"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 max-h-[82vh] overflow-y-auto">
            {verifiedPayment ? (
              <div className="space-y-5">
                <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {formatNaira(verifiedPayment.amountNgn)} added to your SEAL balance
                    </p>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Updated balance:{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {formatNaira(wallet?.totalBalanceNgn || 0)}
                      </span>
                      . Reference <span className="font-mono">{verifiedPayment.txRef}</span> verified via Flutterwave.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : !currentUser || !authToken ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  Sign in with your phone number and password to fund your SEAL wallet with Flutterwave.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onOpenAuth();
                  }}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Sign In or Register
                </button>
              </div>
            ) : currentUser.role === 'admin' ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">
                  You are signed in as Seller Admin. Switch to a buyer account to make a deposit.
                </p>
                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full py-2.5 px-4 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
            ) : pendingPayment ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-900 text-white space-y-2">
                  <div className="flex items-center justify-between text-xs text-teal-200">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <CreditCard className="w-3.5 h-3.5" />
                      Flutterwave Checkout Ready
                    </span>
                    <span className="font-mono font-bold text-white">
                      {formatNaira(pendingPayment.amountNgn)}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-300 truncate">
                    Ref: {pendingPayment.txRef}
                  </p>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  Click below to pay securely on Flutterwave (card, bank transfer, or USSD). Once paid, return here and verify to credit your balance automatically.
                </p>

                {errorMsg && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                <a
                  href={pendingPayment.paymentLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <span>Pay {formatNaira(pendingPayment.amountNgn)} on Flutterwave</span>
                  <ExternalLink className="w-4 h-4" />
                </a>

                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => void handleVerifyPayment(pendingPayment.txRef, false)}
                  className="w-full py-2.5 px-4 text-xs font-semibold text-slate-900 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {verifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  {verifying ? 'Verifying with Flutterwave...' : "I've Completed Payment — Verify Now"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPendingPayment(null);
                    setErrorMsg('');
                  }}
                  className="w-full py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Change amount
                </button>
              </div>
            ) : (
              <form onSubmit={handleInitiateFlutterwave} className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between">
                  <div>
                    <span className="text-xs text-teal-200 font-medium block">
                      Current SEAL Balance
                    </span>
                    <span className="font-mono text-xl font-bold tabular-nums">
                      {formatNaira(wallet?.totalBalanceNgn || 0)}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-200 bg-white/10 px-3 py-1.5 rounded-lg">
                    <ShieldCheck className="w-4 h-4" />
                    Flutterwave
                  </div>
                </div>

                {gatewayConfigured === false && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
                    Flutterwave is awaiting API configuration by the seller admin.
                  </p>
                )}

                <div>
                  <label htmlFor="deposit-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Amount to Deposit (₦)
                  </label>
                  <input
                    id="deposit-amount"
                    type="number"
                    required
                    min={FIELD_LIMITS.depositMin}
                    max={FIELD_LIMITS.depositMax}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-base font-mono font-semibold tabular-nums bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <div className="grid grid-cols-4 gap-2 mt-2">
                    {PRESET_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmountInput(String(amt))}
                        className={`py-1.5 px-2 text-xs font-mono font-medium rounded-lg border transition-colors cursor-pointer tabular-nums ${
                          Number(amountInput) === amt
                            ? 'bg-teal-50 border-teal-700 text-teal-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {formatNaira(amt)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="flw-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email for Receipt
                  </label>
                  <input
                    id="flw-email"
                    type="email"
                    required
                    maxLength={120}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || gatewayConfigured === false}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CreditCard className="w-4 h-4" />
                  )}
                  {submitting
                    ? 'Connecting to Flutterwave...'
                    : `Continue with Flutterwave (${formatNaira(Math.max(0, Math.round(Number(amountInput) || 0)))})`}
                </button>
              </form>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Gift, Plus, ReceiptText } from 'lucide-react';
import { fetchTransactions } from '../api';
import {
  formatNaira,
  type AuthUser,
  type DepositRequest,
  type TransactionType,
  type WalletSummary,
  type WalletTransaction,
} from '../types';
import { SealLoader } from './SealLoader';

interface TransactionsViewProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  wallet: WalletSummary | null;
  onWalletSync: (wallet: WalletSummary | null) => void;
  onBackToHome: () => void;
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
}

export function TransactionsView({
  currentUser,
  authToken,
  wallet,
  onWalletSync,
  onBackToHome,
  onOpenDeposit,
  onOpenAuth,
}: TransactionsViewProps) {
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filter, setFilter] = useState<'ALL' | TransactionType>('ALL');

  useEffect(() => {
    if (!currentUser || !authToken) {
      setTransactions([]);
      setDepositRequests([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    void fetchTransactions(authToken)
      .then((res) => {
        if (!cancelled) {
          setTransactions(res.transactions);
          setDepositRequests(res.depositRequests || []);
          if (res.wallet !== undefined) {
            onWalletSync(res.wallet);
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load transaction history.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, authToken, wallet?.totalBalanceNgn, onWalletSync]);

  const filteredTransactions = useMemo(() => {
    if (filter === 'ALL') return transactions;
    return transactions.filter((t) => t.type === filter);
  }, [transactions, filter]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Transaction History
          </h1>
          {currentUser && (
            <p className="text-xs text-slate-500 mt-1">
              @{currentUser.username} · {currentUser.phone}
            </p>
          )}
        </div>

        {currentUser && currentUser.role !== 'admin' && (
          <button
            type="button"
            onClick={onOpenDeposit}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Deposit Funds
          </button>
        )}
      </div>

      {!currentUser || !authToken ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-lg mx-auto">
          <ReceiptText className="w-8 h-8 text-teal-700 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Sign in to view your transactions
          </h2>
          <p className="text-sm text-slate-600 mt-2 mb-6">
            Track your wallet deposits, number purchases, and 10% referral bonuses.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Sign In or Register
          </button>
        </div>
      ) : (
        <>
          {wallet && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Available Balance</p>
                <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatNaira(wallet.totalBalanceNgn)}
                </p>
              </div>
              <span className="text-xs text-slate-500">
                Includes deposits &amp; unlocked referral credits
              </span>
            </div>
          )}

          {depositRequests.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Submitted Deposit Proofs
                </h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {depositRequests.length} {depositRequests.length === 1 ? 'submission' : 'submissions'}
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {depositRequests.map((dep) => (
                  <div
                    key={dep.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={dep.proofImageDataUrl}
                        alt={`Proof ${dep.id}`}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">
                          {formatNaira(dep.amountNgn)} · From {dep.senderBankName || dep.bankName}{' '}
                          {dep.senderAccountNumber ? `(${dep.senderAccountNumber})` : ''}
                        </p>
                        <p className="text-slate-500 mt-0.5 tabular-nums">
                          To {dep.bankName} ({dep.bankAccountNumber}) ·{' '}
                          {new Date(dep.createdAt).toLocaleString()}
                          {dep.senderNote ? ` · ${dep.senderNote}` : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`font-semibold capitalize px-2.5 py-1 rounded-md ${
                        dep.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700'
                          : dep.status === 'rejected'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-teal-50 text-teal-800'
                      }`}
                    >
                      {dep.status === 'pending' ? 'Credited · Review Pending' : dep.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'deposit', label: 'Deposits' },
                    { id: 'purchase', label: 'Purchases' },
                    { id: 'referral_bonus', label: 'Referral 10%' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      filter === item.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {filteredTransactions.length} {filteredTransactions.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {loading ? (
              <SealLoader label="Loading transactions..." />
            ) : errorMsg ? (
              <div className="p-6 text-sm text-rose-700">{errorMsg}</div>
            ) : filteredTransactions.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No transactions yet. Deposit funds or refer a friend to get started.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredTransactions.map((tx) => {
                  const isCredit = tx.signedAmountNgn >= 0;
                  return (
                    <div
                      key={tx.id}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            tx.type === 'deposit'
                              ? 'bg-emerald-50 text-emerald-700'
                              : tx.type === 'referral_bonus'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {tx.type === 'deposit' ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : tx.type === 'referral_bonus' ? (
                            <Gift className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{tx.description}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {new Date(tx.createdAt).toLocaleString()} · <span className="font-mono">{tx.id}</span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono text-sm font-bold tabular-nums ${
                            isCredit ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {isCredit ? `+${formatNaira(tx.amountNgn)}` : `-${formatNaira(tx.amountNgn)}`}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                          Bal: {formatNaira(tx.balanceAfterNgn)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </motion.section>
  );
}

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Users,
} from 'lucide-react';
import { fetchReferrals } from '../api';
import {
  formatNaira,
  type AuthUser,
  type ReferralMember,
  type WalletSummary,
} from '../types';
import { SealLoader } from './SealLoader';

interface ReferralsViewProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  wallet: WalletSummary | null;
  onWalletSync: (wallet: WalletSummary | null) => void;
  onBackToHome: () => void;
  onOpenAuth: () => void;
}

export function ReferralsView({
  currentUser,
  authToken,
  wallet,
  onWalletSync,
  onBackToHome,
  onOpenAuth,
}: ReferralsViewProps) {
  const [referrals, setReferrals] = useState<ReferralMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!currentUser || !authToken || currentUser.role === 'admin') {
      setReferrals([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    void fetchReferrals(authToken)
      .then((res) => {
        if (!cancelled) {
          setReferrals(res.referrals);
          if (res.wallet !== undefined) {
            onWalletSync(res.wallet);
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load referrals.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, authToken, wallet?.totalBalanceNgn, onWalletSync]);

  const handleCopyCode = () => {
    if (!wallet?.referralCode) return;
    void navigator.clipboard?.writeText(wallet.referralCode).then(() => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    });
  };

  const handleCopyLink = () => {
    if (!wallet?.referralCode) return;
    const link = `${window.location.origin}/?ref=${encodeURIComponent(wallet.referralCode)}`;
    void navigator.clipboard?.writeText(link).then(() => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6"
    >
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
          Referrals
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Earn 10% when friends join, deposit, and complete a purchase.
        </p>
      </div>

      {!currentUser || !authToken ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-md mx-auto">
          <Users className="w-7 h-7 text-teal-700 mx-auto mb-3" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Sign in to view referrals
          </h2>
          <p className="text-xs text-slate-600 mt-1.5 mb-5">
            Get your invite link and track your referral bonuses.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Sign In or Register
          </button>
        </div>
      ) : currentUser.role === 'admin' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
          Sign in with a buyer account to view personal referrals.
        </div>
      ) : (
        <>
          {wallet && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-5">
              <div className="flex flex-wrap items-center gap-4">
                <div>
                  <span className="block text-[11px] font-medium text-slate-500">Invite Code</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono text-lg font-bold text-slate-900">
                      {wallet.referralCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl hover:bg-teal-100/80 transition-colors cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Link Copied' : 'Copy Invite Link'}
                </button>
              </div>

              <div className="flex items-center gap-6 text-xs tabular-nums">
                <div>
                  <span className="block text-slate-400">Invited</span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {wallet.referralCount}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-400">Successful</span>
                  <span className="font-mono text-sm font-bold text-slate-900">
                    {wallet.successfulReferralCount}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-400">Earned</span>
                  <span className="font-mono text-sm font-bold text-teal-700">
                    {formatNaira(wallet.totalReferralEarnedNgn)}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {loading ? (
              <SealLoader label="Loading referrals..." />
            ) : errorMsg ? (
              <div className="p-6 text-sm text-rose-700">{errorMsg}</div>
            ) : referrals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No referrals yet. Share your invite link above to get started.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-5">User</th>
                      <th className="py-3 px-5">Deposited</th>
                      <th className="py-3 px-5">First Buy</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">10% Bonus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {referrals.map((ref) => (
                      <tr key={ref.uid} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-slate-900">@{ref.username}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(ref.joinedAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 font-mono tabular-nums text-slate-700">
                          {ref.hasDeposited ? formatNaira(ref.totalDepositedNgn) : '—'}
                        </td>
                        <td className="py-3.5 px-5">
                          {ref.hasPurchased ? (
                            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Done
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-400">
                              <Clock className="w-3.5 h-3.5" />
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md font-medium ${
                              ref.status === 'successful'
                                ? 'bg-emerald-50 text-emerald-700'
                                : ref.status === 'deposited'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {ref.status === 'successful'
                              ? 'Successful'
                              : ref.status === 'deposited'
                                ? 'Awaiting Buy'
                                : 'Joined'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums">
                          {ref.bonusEarnedNgn > 0 ? (
                            <span className="font-bold text-emerald-700">
                              +{formatNaira(ref.bonusEarnedNgn)}
                            </span>
                          ) : ref.pendingBonusNgn > 0 ? (
                            <span className="font-medium text-amber-700">
                              {formatNaira(ref.pendingBonusNgn)} pending
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </motion.section>
  );
}

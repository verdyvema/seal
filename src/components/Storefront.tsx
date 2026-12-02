import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronDown,
  History,
  Minus,
  Plus,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import {
  COUNTRIES,
  MIN_ORDER_NUMBERS,
  formatNaira,
  type AuthUser,
  type CountryCatalogSummary,
  type CountryCode,
  type WalletSummary,
} from '../types';
import { CountryFlag } from './CountryFlag';
import { SealLoader } from './SealLoader';

interface StorefrontProps {
  catalog: CountryCatalogSummary[];
  loading: boolean;
  currentUser: AuthUser | null;
  wallet: WalletSummary | null;
  requestedQuantities: Record<CountryCode, number>;
  onChangeQuantity: (country: CountryCode, quantity: number) => void;
  onClearQuantities: () => void;
  onProceedCheckout: () => void;
  onOpenDeposit: () => void;
  onOpenTransactions: () => void;
  onOpenAuth: () => void;
  resetSignal?: number;
}

export function Storefront({
  catalog,
  loading,
  currentUser,
  wallet,
  requestedQuantities,
  onChangeQuantity,
  onClearQuantities,
  onProceedCheckout,
  onOpenDeposit,
  onOpenTransactions,
  onOpenAuth,
  resetSignal = 0,
}: StorefrontProps) {
  const [activeCountries, setActiveCountries] = useState<Partial<Record<CountryCode, boolean>>>({});

  useEffect(() => {
    if (resetSignal > 0) {
      setActiveCountries({});
    }
  }, [resetSignal]);

  const isFirstTimeBuyer = !wallet?.hasCompletedFirstPurchase;
  const minRequired = isFirstTimeBuyer ? MIN_ORDER_NUMBERS : 1;

  const catalogByCode = useMemo(() => {
    const map = new Map<CountryCode, CountryCatalogSummary>();
    for (const item of catalog) {
      map.set(item.code, item);
    }
    return map;
  }, [catalog]);

  const { totalRequested, totalPriceNgn, costByCountry } = useMemo(() => {
    let count = 0;
    let total = 0;
    const costs: Record<CountryCode, number> = {
      Netherlands: 0,
      UK: 0,
      Germany: 0,
      USA: 0,
    };

    for (const c of COUNTRIES) {
      const summary = catalogByCode.get(c.code);
      const maxAvail = summary?.availableCount ?? 0;
      const qty = Math.max(0, Math.min(requestedQuantities[c.code] || 0, maxAvail));
      count += qty;
      if (qty > 0 && summary) {
        const prices = summary.availablePrices;
        let sub = 0;
        for (let i = 0; i < qty; i++) {
          sub += prices[i] ?? summary.unitPriceNgn;
        }
        costs[c.code] = sub;
        total += sub;
      }
    }

    return { totalRequested: count, totalPriceNgn: total, costByCountry: costs };
  }, [catalogByCode, requestedQuantities]);

  const remainingToMinimum = Math.max(0, minRequired - totalRequested);
  const canCheckout = totalRequested >= minRequired;

  const toggleCountry = (code: CountryCode, availableCount: number, qty: number) => {
    if (availableCount === 0 && qty === 0) return;
    setActiveCountries((prev) => {
      const nextOpen = !(prev[code] || qty > 0);
      if (!nextOpen && qty > 0) {
        onChangeQuantity(code, 0);
      }
      return { ...prev, [code]: nextOpen };
    });
  };

  const handleResetAll = () => {
    setActiveCountries({});
    onClearQuantities();
  };

  return (
    <div
      id="home"
      className="bg-gradient-to-b from-teal-50/50 via-sky-50/20 to-[#F8F9FA] pb-28"
    >
      {/* Minimal Balance & Deposit Header */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 pb-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 text-white p-6 sm:p-7 shadow-lg"
        >
          <div
            className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-orange-500 via-teal-400 to-blue-500"
            aria-hidden="true"
          />

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-teal-200/90">
                <Wallet className="w-4 h-4" />
                <span>
                  {currentUser && currentUser.role !== 'admin'
                    ? `@${currentUser.username} · Balance`
                    : 'SEAL Balance'}
                </span>
              </div>
              <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums mt-1.5">
                {currentUser && currentUser.role !== 'admin'
                  ? formatNaira(wallet?.totalBalanceNgn || 0)
                  : formatNaira(0)}
              </p>
              <p className="text-xs text-teal-100/75 mt-1.5">
                {!currentUser
                  ? 'Sign in to deposit funds and buy Zuno Connect numbers.'
                  : isFirstTimeBuyer
                    ? `First purchase requires ${MIN_ORDER_NUMBERS} numbers minimum. Afterward buy any quantity.`
                    : 'Deposit and buy as many numbers as your balance covers.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={currentUser ? onOpenDeposit : onOpenAuth}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white rounded-xl hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {currentUser ? 'Deposit' : 'Sign In & Deposit'}
              </button>
              <button
                type="button"
                onClick={onOpenTransactions}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-white bg-white/10 border border-white/15 rounded-xl hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                History
              </button>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Minimal Click-to-Select Countries */}
      <section id="regions" className="max-w-5xl mx-auto px-4 sm:px-6 pt-2 pb-10">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              Select Country
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any country, choose quantity, and pay to reveal &amp; copy your numbers.
            </p>
          </div>
          {totalRequested > 0 && (
            <button
              type="button"
              onClick={handleResetAll}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-slate-900 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl">
            <SealLoader label="Loading countries..." />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            {COUNTRIES.map((c, idx) => {
              const summary = catalogByCode.get(c.code);
              const availableCount = summary?.availableCount ?? 0;
              const unitPriceNgn = summary?.unitPriceNgn ?? c.defaultPriceNgn;
              const qty = Math.max(0, Math.min(requestedQuantities[c.code] || 0, availableCount));
              const subtotal = costByCountry[c.code] || 0;
              const isExpanded = Boolean(activeCountries[c.code] || qty > 0);
              const disabled = availableCount === 0;

              return (
                <motion.div
                  key={c.code}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: 0.03 * idx, ease: [0.16, 1, 0.3, 1] }}
                  className={`bg-white rounded-2xl border overflow-hidden transition-all ${
                    qty > 0
                      ? `${c.selectedBorderClass} shadow-md`
                      : isExpanded
                        ? 'border-slate-400 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className={`h-1 w-full ${c.accentBarClass}`} aria-hidden="true" />

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleCountry(c.code, availableCount, qty)}
                    className={`w-full p-4 text-left flex items-center justify-between gap-3 transition-colors ${
                      disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CountryFlag country={c.code} className="w-6 h-4 shrink-0" />
                      <div className="min-w-0">
                        <h2 className="font-display text-base font-bold text-slate-900 truncate">
                          {c.label}
                        </h2>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {availableCount > 0 ? `${availableCount} available` : 'Out of stock'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`font-mono text-base font-bold tabular-nums ${c.priceTextClass}`}>
                        {formatNaira(unitPriceNgn)}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180 text-slate-700' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isExpanded && availableCount > 0 && (
                    <div
                      className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-3 bg-slate-50/40"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-600">Quantity</span>
                        <div className="inline-flex items-center border border-slate-200 rounded-xl bg-white p-0.5">
                          <button
                            type="button"
                            disabled={qty <= 0}
                            onClick={() => onChangeQuantity(c.code, Math.max(0, qty - 1))}
                            aria-label={`Decrease ${c.label} quantity`}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoFocus
                            value={qty === 0 ? '' : String(qty)}
                            placeholder="0"
                            aria-label={`${c.label} quantity`}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/[^0-9]/g, '');
                              if (!digits) {
                                onChangeQuantity(c.code, 0);
                                return;
                              }
                              const parsed = Number.parseInt(digits, 10);
                              onChangeQuantity(
                                c.code,
                                Math.max(0, Math.min(parsed, availableCount))
                              );
                            }}
                            className="w-10 text-center font-mono text-sm font-bold text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={qty >= availableCount}
                            onClick={() =>
                              onChangeQuantity(c.code, Math.min(availableCount, qty + 1))
                            }
                            aria-label={`Increase ${c.label} quantity`}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatNaira(subtotal)}
                        </span>
                        <button
                          type="button"
                          disabled={qty === 0 || !canCheckout}
                          onClick={onProceedCheckout}
                          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                            qty > 0 && canCheckout
                              ? 'bg-teal-700 text-white hover:bg-teal-800 cursor-pointer'
                              : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {qty > 0 && !canCheckout ? `Need ${remainingToMinimum} more` : 'Buy'}
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      {/* Compact Bottom Checkout Bar */}
      {totalRequested > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <ShoppingBag className="w-4 h-4 text-teal-700 shrink-0" />
              <div className="text-sm font-semibold text-slate-900 tabular-nums truncate">
                {totalRequested} {totalRequested === 1 ? 'number' : 'numbers'} ·{' '}
                <span className="font-mono text-teal-700">{formatNaira(totalPriceNgn)}</span>
                {remainingToMinimum > 0 && (
                  <span className="text-xs font-normal text-amber-700 ml-2">
                    (Add {remainingToMinimum} more)
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetAll}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={!canCheckout}
                onClick={onProceedCheckout}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  canCheckout
                    ? 'bg-teal-700 text-white hover:bg-teal-800 cursor-pointer'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {canCheckout ? `Buy (${totalRequested})` : `Min ${MIN_ORDER_NUMBERS}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

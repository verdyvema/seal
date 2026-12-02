import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Copy, ReceiptText } from 'lucide-react';
import { fetchOrders } from '../api';
import { MIN_ORDER_NUMBERS, formatNaira, type AuthUser, type PurchaseOrder } from '../types';
import { CountryFlag } from './CountryFlag';
import { SealLoader } from './SealLoader';

interface MyOrdersViewProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  onBackToStore: () => void;
  onOpenAuth: () => void;
}

export function MyOrdersView({
  currentUser,
  authToken,
  onBackToStore,
  onOpenAuth,
}: MyOrdersViewProps) {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!currentUser || !authToken) {
      setOrders([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');

    void fetchOrders(authToken)
      .then((list) => {
        if (!cancelled) {
          setOrders(list);
          if (list.length > 0) {
            setExpandedOrderIds((prev) =>
              Object.keys(prev).length === 0 ? { [list[0].id]: true } : prev
            );
          }
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load orders.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, authToken]);

  const toggleExpand = (orderId: string) => {
    setExpandedOrderIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const handleCopyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    });
  };

  const handleCopyAllForOrder = (order: PurchaseOrder) => {
    const text = order.items
      .map((item, idx) => {
        const handlePart = item.zunoHandle
          ? ` · @${item.zunoHandle.replace(/^@/, '')}`
          : '';
        return `${idx + 1}. ${item.country}: ${item.phoneNumber}${handlePart}`;
      })
      .join('\n');
    handleCopyText(`all_${order.id}`, text);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-5xl mx-auto px-4 sm:px-6 py-12"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            My Orders
          </h1>
          {currentUser && (
            <p className="text-xs text-slate-500 mt-1">
              @{currentUser.username} · {currentUser.phone} · {currentUser.country}
            </p>
          )}
        </div>
      </div>

      {!currentUser || !authToken ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-lg mx-auto">
          <ReceiptText className="w-8 h-8 text-teal-700 mx-auto mb-3" />
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Sign in to view your orders
          </h2>
          <p className="text-sm text-slate-600 mt-2 mb-6">
            Sign in with your phone number and password to view purchased Zuno numbers.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Sign In or Register
          </button>
        </div>
      ) : loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl">
          <SealLoader label="Fetching your orders..." />
        </div>
      ) : errorMsg ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <p className="font-display text-base font-semibold text-slate-900">No purchases yet</p>
          <p className="text-sm text-slate-600 mt-1 mb-5">
            Choose a country and quantity on Home to buy your first {MIN_ORDER_NUMBERS} Zuno Connect numbers.
          </p>
          <button
            type="button"
            onClick={onBackToStore}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors cursor-pointer"
          >
            Buy Numbers
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const expanded = Boolean(expandedOrderIds[order.id]);
            const firstItem = order.items[0];
            const isAllCopied = copiedKey === `all_${order.id}`;

            return (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
              >
                <div className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{order.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-medium text-slate-700">
                        {order.quantity} {order.quantity === 1 ? 'number' : 'numbers'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{order.paymentMethod}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-medium text-slate-800">{order.status}</span>
                    </div>
                    {firstItem && (
                      <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {firstItem.phoneNumber} · <span className="font-sans text-xs font-medium text-slate-600">{firstItem.country}</span>
                        {order.items.length > 1 && (
                          <span className="font-sans text-xs font-normal text-slate-500 ml-2">
                            +{order.items.length - 1} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-base font-bold text-slate-900 tabular-nums mr-1.5">
                      {formatNaira(order.totalPriceNgn)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyAllForOrder(order)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                        isAllCopied
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100/80'
                      }`}
                    >
                      {isAllCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied All
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy All
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleExpand(order.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {expanded ? 'Hide' : 'View Numbers'}
                      {expanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 divide-y divide-slate-200/70">
                    {order.items.map((item, idx) => {
                      const rowKey = `${order.id}_${item.numberId}_${idx}`;
                      const isRowCopied = copiedKey === rowKey;
                      return (
                        <div
                          key={rowKey}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums w-5">
                              {idx + 1}.
                            </span>
                            <CountryFlag country={item.country} />
                            <span className="font-medium text-slate-700 min-w-[5.5rem]">
                              {item.country}
                            </span>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums select-all">
                              {item.phoneNumber}
                            </span>
                            {item.zunoHandle && (
                              <span className="font-mono text-slate-500">
                                @{item.zunoHandle.replace(/^@/, '')}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="font-mono font-medium text-slate-700 tabular-nums">
                              {formatNaira(item.priceNgn)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyText(rowKey, item.phoneNumber)}
                              aria-label={`Copy ${item.country} number ${item.phoneNumber}`}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                                isRowCopied
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                              }`}
                            >
                              {isRowCopied ? (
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
                )}
              </div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
}

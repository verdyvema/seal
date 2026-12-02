import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Edit3,
  Eye,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiError,
  bulkDeleteNumbers,
  claimAdminPassword,
  createNumber,
  deleteNumber,
  fetchDepositRequests,
  fetchFlutterwavePayments,
  fetchFlutterwaveStatus,
  fetchOrders,
  getAdminStatus,
  loginUser,
  reviewDepositRequest,
  seedStarterNumbers,
  updateNumber,
  updateOrderStatus,
} from '../api';
import {
  COUNTRIES,
  COUNTRY_DEFAULT_PRICE,
  FIELD_LIMITS,
  formatNaira,
  type AuthUser,
  type CountryCode,
  type DepositRequest,
  type FlutterwaveGatewayStatus,
  type FlutterwavePayment,
  type NumberStatus,
  type OrderStatus,
  type PurchaseOrder,
  type VirtualNumber,
} from '../types';
import { CountryFlag } from './CountryFlag';
import { SealLoader } from './SealLoader';

interface AdminPortalProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  numbers: VirtualNumber[];
  onRefreshNumbers: () => Promise<void>;
  onAuthSuccess: (token: string, user: AuthUser) => void;
  onSignOut: () => void;
  onBackToStore: () => void;
}

export function AdminPortal({
  currentUser,
  authToken,
  numbers,
  onRefreshNumbers,
  onAuthSuccess,
  onSignOut,
  onBackToStore,
}: AdminPortalProps) {
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminPhoneHint, setAdminPhoneHint] = useState('07019936564');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Dashboard tabs
  const [activeTab, setActiveTab] = useState<'inventory' | 'orders' | 'flutterwave' | 'deposits'>('inventory');
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  // Flutterwave & legacy deposit proofs state
  const [flwStatus, setFlwStatus] = useState<FlutterwaveGatewayStatus | null>(null);
  const [flwPayments, setFlwPayments] = useState<FlutterwavePayment[]>([]);
  const [flwLoading, setFlwLoading] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>([]);
  const [depositsLoading, setDepositsLoading] = useState(false);
  const [reviewingDepositId, setReviewingDepositId] = useState<string | null>(null);
  const [previewProof, setPreviewProof] = useState<DepositRequest | null>(null);

  // Add number form
  const [country, setCountry] = useState<CountryCode>('Netherlands');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [priceNgn, setPriceNgn] = useState<string>(String(COUNTRY_DEFAULT_PRICE.Netherlands));
  const [zunoHandle, setZunoHandle] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<NumberStatus>('available');
  const [savingNew, setSavingNew] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [filterCountry, setFilterCountry] = useState<'ALL' | CountryCode>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | NumberStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Edit / delete state
  const [editingItem, setEditingItem] = useState<VirtualNumber | null>(null);
  const [editPhone, setEditPhone] = useState('');
  const [editCountry, setEditCountry] = useState<CountryCode>('USA');
  const [editPrice, setEditPrice] = useState('80');
  const [editHandle, setEditHandle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<NumberStatus>('available');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const isAdmin = Boolean(currentUser && currentUser.role === 'admin' && authToken);

  useEffect(() => {
    if (isAdmin) return;
    void getAdminStatus()
      .then((res) => {
        setAdminConfigured(res.configured);
        setAdminPhoneHint(res.adminPhone);
        setLoginPhone((prev) => prev || res.adminPhone);
      })
      .catch(() => {
        setAdminConfigured(true);
      });
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin || !authToken) {
      setOrders([]);
      setDepositRequests([]);
      setFlwPayments([]);
      setFlwStatus(null);
      return;
    }

    let cancelled = false;
    setOrdersLoading(true);
    setDepositsLoading(true);
    setFlwLoading(true);

    void fetchOrders(authToken)
      .then((list) => {
        if (!cancelled) {
          setOrders(list);
          setOrdersLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setOrdersLoading(false);
      });

    void fetchDepositRequests(authToken)
      .then((list) => {
        if (!cancelled) {
          setDepositRequests(list);
          setDepositsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setDepositsLoading(false);
      });

    void fetchFlutterwaveStatus(authToken)
      .then((status) => {
        if (!cancelled) setFlwStatus(status);
      })
      .catch(() => {
        if (!cancelled) setFlwStatus(null);
      });

    void fetchFlutterwavePayments(authToken)
      .then((list) => {
        if (!cancelled) {
          setFlwPayments(list);
          setFlwLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFlwLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, authToken]);

  const pendingDepositsCount = useMemo(
    () => depositRequests.filter((d) => d.status === 'pending').length,
    [depositRequests]
  );

  const stats = useMemo(() => {
    const available = numbers.filter((n) => n.status === 'available').length;
    const reserved = numbers.filter((n) => n.status === 'reserved').length;
    const soldInStore = numbers.filter((n) => n.status === 'sold').length;
    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    const soldFromOrders = activeOrders.reduce((sum, o) => sum + (Number(o.quantity) || 0), 0);
    const sold = Math.max(soldInStore, soldFromOrders);
    const revenue = activeOrders.reduce((sum, o) => sum + (Number(o.totalPriceNgn) || 0), 0);
    return { total: numbers.length, available, reserved, sold, revenue };
  }, [numbers, orders]);

  const filteredNumbers = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return numbers.filter((item) => {
      if (filterCountry !== 'ALL' && item.country !== filterCountry) return false;
      if (filterStatus !== 'ALL' && item.status !== filterStatus) return false;
      if (term) {
        const hay = `${item.phoneNumber} ${item.zunoHandle} ${item.notes} ${item.country}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [numbers, filterCountry, filterStatus, searchTerm]);

  useEffect(() => {
    const validIds = new Set(numbers.map((n) => n.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [numbers]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected =
    filteredNumbers.length > 0 && filteredNumbers.every((item) => selectedIdSet.has(item.id));

  const handleAdminLoginOrClaim = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      if (adminConfigured === false) {
        const res = await claimAdminPassword(loginPhone, loginPassword);
        setAdminConfigured(true);
        onAuthSuccess(res.token, res.user);
      } else {
        const res = await loginUser({ phone: loginPhone, password: loginPassword });
        onAuthSuccess(res.token, res.user);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ADMIN_UNCLAIMED') {
        setAdminConfigured(false);
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCountrySelect = (nextCountry: CountryCode) => {
    setCountry(nextCountry);
    setPriceNgn(String(COUNTRY_DEFAULT_PRICE[nextCountry]));
  };

  const handleAddNumber = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setFormFeedback(null);

    const cleanPhone = phoneNumber.trim().slice(0, FIELD_LIMITS.phoneMax);
    const parsedPrice = Number(priceNgn);
    const cleanHandle = zunoHandle.trim().slice(0, FIELD_LIMITS.handleMax);
    const cleanNotes = notes.trim().slice(0, FIELD_LIMITS.notesMax);

    if (cleanPhone.length < FIELD_LIMITS.phoneMin) {
      setFormFeedback({ type: 'err', text: 'Enter a valid virtual phone number (at least 6 characters).' });
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < FIELD_LIMITS.priceMin || parsedPrice > FIELD_LIMITS.priceMax) {
      setFormFeedback({ type: 'err', text: 'Price must be between ₦1 and ₦1,000,000.' });
      return;
    }

    setSavingNew(true);
    try {
      await createNumber(authToken, {
        phoneNumber: cleanPhone,
        country,
        priceNgn: Math.round(parsedPrice),
        status,
        zunoHandle: cleanHandle,
        notes: cleanNotes,
      });
      await onRefreshNumbers();
      setPhoneNumber('');
      setZunoHandle('');
      setNotes('');
      setStatus('available');
      setFormFeedback({
        type: 'ok',
        text: `Added ${cleanPhone} (${country}) at ${formatNaira(Math.round(parsedPrice))}.`,
      });
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save number.',
      });
    } finally {
      setSavingNew(false);
    }
  };

  const handleSeedStarter = async () => {
    if (!authToken) return;
    setSeedingStarter(true);
    setFormFeedback(null);
    try {
      const added = await seedStarterNumbers(authToken);
      await onRefreshNumbers();
      setFormFeedback({
        type: 'ok',
        text: `Loaded ${added} starter Zuno numbers across all 4 countries.`,
      });
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load starter numbers.',
      });
    } finally {
      setSeedingStarter(false);
    }
  };

  const handleQuickStatus = async (item: VirtualNumber, nextStatus: NumberStatus) => {
    if (!authToken || item.status === nextStatus) return;
    setBusyRowId(item.id);
    try {
      await updateNumber(authToken, item.id, { status: nextStatus });
      await onRefreshNumbers();
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update status.',
      });
    } finally {
      setBusyRowId(null);
    }
  };

  const openEditModal = (item: VirtualNumber) => {
    setEditingItem(item);
    setEditPhone(item.phoneNumber);
    setEditCountry(item.country);
    setEditPrice(String(item.priceNgn));
    setEditHandle(item.zunoHandle);
    setEditNotes(item.notes);
    setEditStatus(item.status);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem || !authToken) return;
    const cleanPhone = editPhone.trim().slice(0, FIELD_LIMITS.phoneMax);
    const parsedPrice = Number(editPrice);
    if (cleanPhone.length < FIELD_LIMITS.phoneMin || !Number.isFinite(parsedPrice) || parsedPrice < 1) {
      return;
    }

    setSavingEdit(true);
    try {
      await updateNumber(authToken, editingItem.id, {
        phoneNumber: cleanPhone,
        country: editCountry,
        priceNgn: Math.round(parsedPrice),
        zunoHandle: editHandle.trim().slice(0, FIELD_LIMITS.handleMax),
        notes: editNotes.trim().slice(0, FIELD_LIMITS.notesMax),
        status: editStatus,
      });
      await onRefreshNumbers();
      setEditingItem(null);
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update number.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteNumber = async (id: string) => {
    if (!authToken) return;
    setBusyRowId(id);
    try {
      await deleteNumber(authToken, id);
      await onRefreshNumbers();
      setConfirmDeleteId(null);
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete number.',
      });
    } finally {
      setBusyRowId(null);
    }
  };

  const handleToggleSelectRow = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAllFiltered = () => {
    setConfirmBulkDelete(false);
    const filteredIds = filteredNumbers.map((item) => item.id);
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredIds);
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleBulkDelete = async () => {
    if (!authToken || selectedIds.length === 0) return;
    setBulkDeleting(true);
    setFormFeedback(null);
    try {
      const deletedCount = await bulkDeleteNumbers(authToken, selectedIds);
      await onRefreshNumbers();
      setSelectedIds([]);
      setConfirmBulkDelete(false);
      setFormFeedback({
        type: 'ok',
        text: `Deleted ${deletedCount} selected Zuno ${deletedCount === 1 ? 'number' : 'numbers'}.`,
      });
    } catch (err) {
      setFormFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete selected numbers.',
      });
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleOrderStatusChange = async (order: PurchaseOrder, nextStatus: OrderStatus) => {
    if (!authToken) return;
    try {
      const updated = await updateOrderStatus(authToken, order.id, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    } catch (err) {
      console.error(err);
    }
  };

  const handleReviewDeposit = async (id: string, action: 'approve' | 'reject') => {
    if (!authToken) return;
    setReviewingDepositId(id);
    try {
      const updated = await reviewDepositRequest(authToken, id, action);
      setDepositRequests((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      if (previewProof?.id === updated.id) {
        setPreviewProof(updated);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReviewingDepositId(null);
    }
  };

  const handleCopyWebhook = () => {
    const url = `${window.location.origin}/api/payments/flutterwave/webhook`;
    void navigator.clipboard?.writeText(url).then(() => {
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    });
  };

  if (!isAdmin) {
    const signedInNonAdmin = currentUser && currentUser.role !== 'admin';

    return (
      <section className="max-w-md mx-auto px-4 sm:px-6 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-2.5 text-slate-900 mb-2">
            <Lock className="w-5 h-5 text-teal-700" />
            <h1 className="font-display text-xl font-bold tracking-tight">
              {adminConfigured === false ? 'Activate Admin Access' : 'SEAL Inventory Login'}
            </h1>
          </div>

          {signedInNonAdmin ? (
            <div className="space-y-4 mt-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                Signed in as <span className="font-semibold">@{currentUser.username}</span> ({currentUser.phone}), which is a buyer account.
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex-1 py-2.5 px-4 text-sm font-medium text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Sign Out & Switch
                </button>
                <button
                  type="button"
                  onClick={onBackToStore}
                  className="py-2.5 px-4 text-sm font-medium text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Storefront
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAdminLoginOrClaim} className="space-y-4 mt-4">
              {adminConfigured === false && (
                <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="w-4 h-4 text-teal-700" />
                    First-time admin setup
                  </div>
                  <p>
                    Set your password for admin number <span className="font-mono font-semibold">{adminPhoneHint}</span> to unlock the dashboard.
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="admin-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-phone"
                    type="tel"
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder={adminPhoneHint}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-pass"
                    type="password"
                    required
                    minLength={6}
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={adminConfigured === false ? 'Choose admin password' : 'Enter password'}
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>
              </div>

              {authError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy || adminConfigured === null}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {adminConfigured === false ? 'Set Password & Enter' : 'Sign In'}
              </button>
            </form>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            SEAL Seller Control · {currentUser?.phone}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-0.5">
            Zuno Inventory & Sales
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'inventory'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Inventory ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Customer Orders ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('flutterwave')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'flutterwave'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Flutterwave ({flwPayments.length})
            </button>
            {depositRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('deposits')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === 'deposits'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Legacy Proofs {pendingDepositsCount > 0 ? `(${pendingDepositsCount})` : ''}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Available Lines</p>
          <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.available}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Reserved Lines</p>
          <p className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.reserved}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Sold Lines</p>
          <p className="font-display text-2xl font-bold text-teal-700 tabular-nums mt-1">
            {stats.sold}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Sales</p>
          <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {formatNaira(stats.revenue)}
          </p>
        </div>
      </div>

      {activeTab === 'inventory' ? (
        <div className="space-y-8">
          {/* Add New Zuno Number Form */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Add Zuno Virtual Number
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Selecting a country applies its default SEAL Naira price, which you can adjust anytime.
                </p>
              </div>
              {numbers.length === 0 && (
                <button
                  type="button"
                  disabled={seedingStarter}
                  onClick={() => void handleSeedStarter()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100/70 transition-colors cursor-pointer"
                >
                  {seedingStarter ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Load 12 Starter Numbers
                </button>
              )}
            </div>

            <form onSubmit={handleAddNumber} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
              <div className="lg:col-span-1">
                <label htmlFor="add-country" className="block text-xs font-medium text-slate-700 mb-1">
                  Country
                </label>
                <select
                  id="add-country"
                  value={country}
                  onChange={(e) => handleCountrySelect(e.target.value as CountryCode)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({formatNaira(c.defaultPriceNgn)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <label htmlFor="add-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Virtual Number
                </label>
                <input
                  id="add-phone"
                  type="text"
                  required
                  minLength={FIELD_LIMITS.phoneMin}
                  maxLength={FIELD_LIMITS.phoneMax}
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+31 6 4829 1034"
                  className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <div className="lg:col-span-1">
                <label htmlFor="add-price" className="block text-xs font-medium text-slate-700 mb-1">
                  Price (₦)
                </label>
                <input
                  id="add-price"
                  type="number"
                  required
                  min={FIELD_LIMITS.priceMin}
                  max={FIELD_LIMITS.priceMax}
                  value={priceNgn}
                  onChange={(e) => setPriceNgn(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <div className="lg:col-span-1">
                <label htmlFor="add-handle" className="block text-xs font-medium text-slate-700 mb-1">
                  Zuno Handle
                </label>
                <input
                  id="add-handle"
                  type="text"
                  maxLength={FIELD_LIMITS.handleMax}
                  value={zunoHandle}
                  onChange={(e) => setZunoHandle(e.target.value)}
                  placeholder="zuno_nl_01"
                  className="w-full px-3 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <div className="lg:col-span-1">
                <label htmlFor="add-status" className="block text-xs font-medium text-slate-700 mb-1">
                  Initial Status
                </label>
                <select
                  id="add-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as NumberStatus)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                >
                  <option value="available">Available</option>
                  <option value="reserved">Reserved</option>
                  <option value="sold">Sold</option>
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <label htmlFor="add-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Listing Note (Optional)
                </label>
                <input
                  id="add-notes"
                  type="text"
                  maxLength={FIELD_LIMITS.notesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Clean digit pattern, instant Zuno Connect activation"
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={savingNew}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {savingNew ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add Number to Catalog
                </button>
              </div>
            </form>

            {formFeedback && (
              <p
                className={`mt-4 text-xs rounded-lg px-3.5 py-2.5 border ${
                  formFeedback.type === 'ok'
                    ? 'bg-teal-50 border-teal-200 text-teal-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {formFeedback.text}
              </p>
            )}
          </div>

          {/* Inventory List & Controls */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['ALL', 'Netherlands', 'UK', 'Germany', 'USA'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setFilterCountry(c)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        filterCountry === c
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {c === 'ALL' ? 'All Countries' : c}
                    </button>
                  ))}
                </div>

                <select
                  aria-label="Filter by status"
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as 'ALL' | NumberStatus)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="available">Available</option>
                  <option value="reserved">Reserved</option>
                  <option value="sold">Sold</option>
                </select>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search number or handle..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700"
                />
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {selectedIds.length} {selectedIds.length === 1 ? 'number' : 'numbers'} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds([]);
                      setConfirmBulkDelete(false);
                    }}
                    className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline cursor-pointer"
                  >
                    Clear selection
                  </button>
                </div>

                {confirmBulkDelete ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-rose-800">
                      Delete {selectedIds.length} listed {selectedIds.length === 1 ? 'number' : 'numbers'}?
                    </span>
                    <button
                      type="button"
                      disabled={bulkDeleting}
                      onClick={() => void handleBulkDelete()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800 disabled:opacity-60 cursor-pointer"
                    >
                      {bulkDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      disabled={bulkDeleting}
                      onClick={() => setConfirmBulkDelete(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmBulkDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-rose-700 rounded-lg hover:bg-rose-800 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Selected ({selectedIds.length})
                  </button>
                )}
              </div>
            )}

            {filteredNumbers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No Zuno virtual numbers match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3.5 pl-5 pr-2 w-10">
                        <input
                          type="checkbox"
                          aria-label="Select all visible numbers"
                          checked={allFilteredSelected}
                          onChange={handleToggleSelectAllFiltered}
                          className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
                        />
                      </th>
                      <th className="py-3.5 px-4">Virtual Number</th>
                      <th className="py-3.5 px-5">Country</th>
                      <th className="py-3.5 px-5">Zuno Handle</th>
                      <th className="py-3.5 px-5 text-right">Price</th>
                      <th className="py-3.5 px-5">Availability Status</th>
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredNumbers.map((item) => {
                      const isRowSelected = selectedIdSet.has(item.id);
                      return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${
                          isRowSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50/50'
                        }`}
                      >
                        <td className="py-4 pl-5 pr-2">
                          <input
                            type="checkbox"
                            aria-label={`Select ${item.phoneNumber}`}
                            checked={isRowSelected}
                            onChange={() => handleToggleSelectRow(item.id)}
                            className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
                          />
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {item.phoneNumber}
                          </div>
                          {item.notes && (
                            <div className="text-xs text-slate-500 mt-0.5 truncate max-w-xs">
                              {item.notes}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-5">
                          <span className="inline-flex items-center gap-2 text-slate-700">
                            <CountryFlag country={item.country} />
                            {item.country}
                          </span>
                        </td>
                        <td className="py-4 px-5 font-mono text-xs text-slate-600">
                          {item.zunoHandle || '—'}
                        </td>
                        <td className="py-4 px-5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {formatNaira(item.priceNgn)}
                        </td>
                        <td className="py-4 px-5">
                          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                            {(['available', 'reserved', 'sold'] as NumberStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={busyRowId === item.id}
                                onClick={() => void handleQuickStatus(item, st)}
                                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                                  item.status === st
                                    ? st === 'available'
                                      ? 'bg-white text-teal-800 shadow-sm'
                                      : st === 'reserved'
                                        ? 'bg-white text-amber-800 shadow-sm'
                                        : 'bg-white text-slate-900 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-4 px-5 text-right">
                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyRowId === item.id}
                                onClick={() => void handleDeleteNumber(item.id)}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-rose-700 rounded-md hover:bg-rose-800 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                aria-label={`Edit ${item.phoneNumber}`}
                                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Delete ${item.phoneNumber}`}
                                className="p-2 text-slate-500 hover:text-rose-700 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'orders' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {ordersLoading ? (
            <SealLoader label="Loading customer orders..." />
          ) : orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No purchases recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3.5 px-5">Buyer</th>
                    <th className="py-3.5 px-5">Zuno Numbers</th>
                    <th className="py-3.5 px-5">Payment</th>
                    <th className="py-3.5 px-5 text-right">Total</th>
                    <th className="py-3.5 px-5">Fulfillment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {orders.map((order) => (
                    <tr key={order.id} className="hover:bg-slate-50/50 transition-colors align-top">
                      <td className="py-4 px-5">
                        <div className="font-medium text-slate-900">
                          {order.buyerName} (@{order.buyerUsername})
                        </div>
                        <div className="text-xs font-mono text-slate-500">{order.buyerPhone}</div>
                      </td>
                      <td className="py-4 px-5">
                        <div className="text-xs font-medium text-slate-700 tabular-nums mb-1.5">
                          {order.quantity} {order.quantity === 1 ? 'number' : 'numbers'}
                        </div>
                        <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                          {order.items.map((item, idx) => (
                            <div
                              key={`${order.id}_${item.numberId}_${idx}`}
                              className="flex items-center gap-2 text-xs font-mono text-slate-700 tabular-nums"
                            >
                              <CountryFlag country={item.country} className="w-3.5 h-2.5 shrink-0" />
                              <span>{item.phoneNumber}</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-4 px-5 text-slate-600">{order.paymentMethod}</td>
                      <td className="py-4 px-5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatNaira(order.totalPriceNgn)}
                      </td>
                      <td className="py-4 px-5">
                        <select
                          aria-label={`Order status for ${order.id}`}
                          value={order.status}
                          onChange={(e) =>
                            void handleOrderStatusChange(order, e.target.value as OrderStatus)
                          }
                          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-teal-700"
                        >
                          <option value="confirmed">Confirmed</option>
                          <option value="fulfilled">Fulfilled</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : activeTab === 'deposits' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {depositsLoading ? (
            <SealLoader label="Loading deposit proofs..." />
          ) : depositRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No deposit payment screenshots submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3.5 px-5">Buyer</th>
                    <th className="py-3.5 px-5">Amount &amp; Transfer Details</th>
                    <th className="py-3.5 px-5">Screenshot Proof</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5 text-right">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {depositRequests.map((dep) => {
                    const isBusy = reviewingDepositId === dep.id;
                    return (
                      <tr key={dep.id} className="hover:bg-slate-50/50 transition-colors align-middle">
                        <td className="py-4 px-5">
                          <div className="font-medium text-slate-900">@{dep.username}</div>
                          <div className="text-xs font-mono text-slate-500">{dep.phone}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                            {new Date(dep.createdAt).toLocaleString()}
                          </div>
                        </td>
                        <td className="py-4 px-5">
                          <div className="font-mono font-bold text-slate-900 tabular-nums">
                            {formatNaira(dep.amountNgn)}
                          </div>
                          <div className="text-xs font-medium text-slate-800 mt-0.5">
                            From: {dep.senderBankName || '—'} ·{' '}
                            <span className="font-mono tabular-nums">
                              {dep.senderAccountNumber || '—'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            To: {dep.bankName} ·{' '}
                            <span className="font-mono tabular-nums">{dep.bankAccountNumber}</span>
                          </div>
                          {dep.senderNote && (
                            <div className="text-xs text-slate-500 mt-0.5">
                              Note: {dep.senderNote}
                            </div>
                          )}
                        </td>
                        <td className="py-4 px-5">
                          <button
                            type="button"
                            onClick={() => setPreviewProof(dep)}
                            className="inline-flex items-center gap-2 group cursor-pointer"
                          >
                            <img
                              src={dep.proofImageDataUrl}
                              alt={`Screenshot from @${dep.username}`}
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 group-hover:border-teal-600 transition-colors"
                            />
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:text-teal-800">
                              <Eye className="w-3.5 h-3.5" />
                              View Proof
                            </span>
                          </button>
                        </td>
                        <td className="py-4 px-5">
                          <span
                            className={`inline-block px-2.5 py-1 text-xs font-semibold rounded-md ${
                              dep.status === 'approved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : dep.status === 'rejected'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {dep.status === 'approved'
                              ? 'Confirmed'
                              : dep.status === 'rejected'
                                ? 'Rejected & Reversed'
                                : 'Credited · Audit Pending'}
                          </span>
                        </td>
                        <td className="py-4 px-5 text-right">
                          {dep.status === 'pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReviewDeposit(dep.id, 'approve')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleReviewDeposit(dep.id, 'reject')}
                                className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                              >
                                Reject &amp; Reverse
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {dep.reviewedAt ? new Date(dep.reviewedAt).toLocaleDateString() : 'Reviewed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5 text-slate-900">
                <CreditCard className="w-5 h-5 text-teal-700" />
                <div>
                  <h2 className="font-display text-lg font-bold">Flutterwave Payment Gateway</h2>
                  <p className="text-xs text-slate-500">
                    Buyers deposit automatically via Flutterwave checkout instead of manual transfers.
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 text-xs font-semibold rounded-md shrink-0 ${
                  flwStatus?.configured
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {flwStatus?.configured ? 'Active' : 'Setup Needed'}
              </span>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">
                    Configure Your Flutterwave API Key in Server Secrets
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    Open <strong>Settings → Secrets</strong> in AI Studio and add your secret key as{' '}
                    <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">
                      FLUTTERWAVE_SECRET_KEY
                    </code>
                    . Keep secret keys out of the browser so only your server can initiate and verify payments.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                <div className="bg-white rounded-lg border border-slate-200 p-3">
                  <span className="block text-[11px] text-slate-500">FLUTTERWAVE_SECRET_KEY</span>
                  <span
                    className={`font-semibold mt-0.5 block ${
                      flwStatus?.configured ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {flwStatus?.configured ? 'Configured on server' : 'Not set yet'}
                  </span>
                </div>
                <div className="bg-white rounded-lg border border-slate-200 p-3">
                  <span className="block text-[11px] text-slate-500">FLUTTERWAVE_WEBHOOK_HASH</span>
                  <span
                    className={`font-semibold mt-0.5 block ${
                      flwStatus?.webhookConfigured ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {flwStatus?.webhookConfigured ? 'Configured on server' : 'Optional (recommended)'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[11px] text-slate-500">Webhook URL (optional)</span>
                  <span className="font-mono text-[11px] text-slate-800 break-all">
                    {window.location.origin}/api/payments/flutterwave/webhook
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyWebhook}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
                >
                  {copiedWebhook ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedWebhook ? 'Copied' : 'Copy URL'}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Flutterwave Deposits
              </h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {flwPayments.length} {flwPayments.length === 1 ? 'payment' : 'payments'}
              </span>
            </div>
            {flwLoading ? (
              <SealLoader label="Loading Flutterwave deposits..." />
            ) : flwPayments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No Flutterwave deposits initiated yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3.5 px-5">Buyer</th>
                      <th className="py-3.5 px-5">Reference</th>
                      <th className="py-3.5 px-5 text-right">Amount</th>
                      <th className="py-3.5 px-5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {flwPayments.map((pay) => (
                      <tr key={pay.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-slate-900">@{pay.username}</div>
                          <div className="text-slate-500">{pay.email}</div>
                        </td>
                        <td className="py-3.5 px-5 font-mono text-slate-600">
                          <div>{pay.txRef}</div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {new Date(pay.createdAt).toLocaleString()}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {formatNaira(pay.amountNgn)}
                        </td>
                        <td className="py-3.5 px-5">
                          <span
                            className={`inline-block px-2.5 py-1 font-semibold rounded-md capitalize ${
                              pay.status === 'successful'
                                ? 'bg-emerald-50 text-emerald-700'
                                : pay.status === 'failed'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {pay.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Number Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-display text-lg font-semibold text-slate-900">Edit Listing</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Virtual Number</label>
                <input
                  type="text"
                  required
                  minLength={FIELD_LIMITS.phoneMin}
                  maxLength={FIELD_LIMITS.phoneMax}
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
                  <select
                    value={editCountry}
                    onChange={(e) => setEditCountry(e.target.value as CountryCode)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Price (₦)</label>
                  <input
                    type="number"
                    required
                    min={FIELD_LIMITS.priceMin}
                    max={FIELD_LIMITS.priceMax}
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Zuno Handle</label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.handleMax}
                    value={editHandle}
                    onChange={(e) => setEditHandle(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as NumberStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="available">Available</option>
                    <option value="reserved">Reserved</option>
                    <option value="sold">Sold</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notesMax}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Proof of Payment Screenshot Lightbox */}
      {previewProof && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Payment Proof · {formatNaira(previewProof.amountNgn)}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  @{previewProof.username} ({previewProof.phone})
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  From: {previewProof.senderBankName || '—'} (
                  <span className="font-mono tabular-nums">
                    {previewProof.senderAccountNumber || '—'}
                  </span>
                  ) → To: {previewProof.bankName} (
                  <span className="font-mono tabular-nums">{previewProof.bankAccountNumber}</span>)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                aria-label="Close proof preview"
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 bg-slate-50 flex items-center justify-center max-h-[65vh] overflow-auto">
              <img
                src={previewProof.proofImageDataUrl}
                alt={`Payment proof from @${previewProof.username}`}
                className="max-h-[58vh] w-auto rounded-lg border border-slate-200 bg-white object-contain"
              />
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-600 truncate">
                {previewProof.senderNote
                  ? `Note: ${previewProof.senderNote}`
                  : previewProof.status === 'pending'
                    ? 'Credited · Audit pending'
                    : previewProof.status === 'approved'
                      ? 'Status: Confirmed'
                      : 'Status: Rejected & reversed'}
              </span>
              {previewProof.status === 'pending' ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={reviewingDepositId === previewProof.id}
                    onClick={() => void handleReviewDeposit(previewProof.id, 'reject')}
                    className="px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 cursor-pointer"
                  >
                    Reject &amp; Reverse
                  </button>
                  <button
                    type="button"
                    disabled={reviewingDepositId === previewProof.id}
                    onClick={() => void handleReviewDeposit(previewProof.id, 'approve')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Confirm Transfer
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPreviewProof(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

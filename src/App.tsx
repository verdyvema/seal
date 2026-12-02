import { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { fetchCatalog, fetchNumbers, fetchWallet, verifyFlutterwaveDeposit } from './api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar, type ActivePage } from './components/TopBar';
import { WelcomePage } from './components/WelcomePage';
import { Storefront } from './components/Storefront';
import { CheckoutModal } from './components/CheckoutModal';
import { DepositModal } from './components/DepositModal';
import { MyOrdersView } from './components/MyOrdersView';
import { TransactionsView } from './components/TransactionsView';
import { ReferralsView } from './components/ReferralsView';
import { AdminPortal } from './components/AdminPortal';
import { AuthModal } from './components/AuthModal';
import {
  COUNTRIES,
  type AuthUser,
  type CountryCatalogSummary,
  type CountryCode,
  type CountryOrderRequest,
  type VirtualNumber,
  type WalletSummary,
} from './types';

function isManualAdminRoute(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  return path === '/admin' || hash === '#admin' || hash === '#/admin';
}

const EMPTY_QUANTITIES: Record<CountryCode, number> = {
  Netherlands: 0,
  UK: 0,
  Germany: 0,
  USA: 0,
};

function SealApp() {
  const [activePage, setActivePage] = useState<ActivePage>(() =>
    isManualAdminRoute() ? 'admin' : 'welcome'
  );
  // Session token and user stored strictly in React memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);

  const [catalog, setCatalog] = useState<CountryCatalogSummary[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [numbers, setNumbers] = useState<VirtualNumber[]>([]);
  const [requestedQuantities, setRequestedQuantities] =
    useState<Record<CountryCode, number>>(EMPTY_QUANTITIES);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [orderResetSignal, setOrderResetSignal] = useState(0);

  const isAdminSignedIn = Boolean(currentUser && currentUser.role === 'admin' && authToken);

  const refreshCatalog = useCallback(async () => {
    try {
      const countries = await fetchCatalog();
      setCatalog(countries);
      const availMap = new Map(countries.map((c) => [c.code, c.availableCount]));
      setRequestedQuantities((prev) => ({
        Netherlands: Math.min(prev.Netherlands, availMap.get('Netherlands') ?? 0),
        UK: Math.min(prev.UK, availMap.get('UK') ?? 0),
        Germany: Math.min(prev.Germany, availMap.get('Germany') ?? 0),
        USA: Math.min(prev.USA, availMap.get('USA') ?? 0),
      }));
    } catch (err) {
      console.error('Failed to load catalog:', err);
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const refreshNumbers = useCallback(async () => {
    if (!authToken || currentUser?.role !== 'admin') {
      setNumbers([]);
      return;
    }
    try {
      const list = await fetchNumbers(authToken);
      setNumbers(list);
    } catch (err) {
      console.error('Failed to load admin numbers:', err);
    }
  }, [authToken, currentUser?.role]);

  const refreshWallet = useCallback(async (token: string) => {
    try {
      const summary = await fetchWallet(token);
      setWallet(summary);
    } catch (err) {
      console.error('Failed to load wallet:', err);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    if (isAdminSignedIn) {
      void refreshNumbers();
    } else {
      setNumbers([]);
    }
  }, [isAdminSignedIn, refreshNumbers]);

  useEffect(() => {
    if (!authToken || currentUser?.role === 'admin') return;
    const params = new URLSearchParams(window.location.search);
    const fwTxRef = params.get('fw_tx_ref') || params.get('tx_ref');
    const transactionId = params.get('transaction_id') || undefined;
    if (!fwTxRef || !/^[a-zA-Z0-9_-]{6,80}$/.test(fwTxRef)) return;

    void verifyFlutterwaveDeposit(authToken, { txRef: fwTxRef, transactionId })
      .then((res) => {
        setWallet(res.wallet);
        setActivePage('home');
        params.delete('fw_tx_ref');
        params.delete('tx_ref');
        params.delete('transaction_id');
        params.delete('status');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      })
      .catch(() => {
        // Leave query untouched if user hasn't finished checkout yet
      });
  }, [authToken, currentUser?.role]);

  useEffect(() => {
    const onHashChange = () => {
      if (isManualAdminRoute()) {
        setActivePage('admin');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const activeRequests = useMemo<CountryOrderRequest[]>(
    () =>
      COUNTRIES.map((c) => ({
        country: c.code,
        quantity: requestedQuantities[c.code] || 0,
      })).filter((r) => r.quantity > 0),
    [requestedQuantities]
  );

  const handleNavigate = (page: ActivePage) => {
    setActivePage(page);
    if (authToken && currentUser?.role !== 'admin') {
      void refreshWallet(authToken);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeQuantity = (country: CountryCode, quantity: number) => {
    setRequestedQuantities((prev) => ({
      ...prev,
      [country]: Math.max(0, Math.floor(quantity)),
    }));
  };

  const handleClearQuantities = () => {
    setRequestedQuantities(EMPTY_QUANTITIES);
  };

  const handleAdminInventoryRefresh = useCallback(async () => {
    await Promise.all([refreshNumbers(), refreshCatalog()]);
  }, [refreshNumbers, refreshCatalog]);

  const handleAuthSuccess = (
    token: string,
    user: AuthUser,
    nextWallet: WalletSummary | null = null
  ) => {
    setAuthToken(token);
    setCurrentUser(user);
    setWallet(nextWallet);
    if (user.role !== 'admin' && nextWallet === null) {
      void refreshWallet(token);
    }
    if (user.role === 'admin' && !checkoutOpen && !depositOpen) {
      setActivePage('admin');
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setWallet(null);
    setNumbers([]);
    if (activePage === 'admin') {
      setActivePage('home');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] text-slate-900">
      <TopBar
        activePage={activePage}
        currentUser={currentUser}
        isAdminSignedIn={isAdminSignedIn}
        onNavigate={handleNavigate}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="flex-1">
        {activePage === 'welcome' && (
          <WelcomePage onEnterHome={() => handleNavigate('home')} />
        )}

        {activePage === 'home' && (
          <Storefront
            catalog={catalog}
            loading={catalogLoading}
            currentUser={currentUser}
            wallet={wallet}
            requestedQuantities={requestedQuantities}
            onChangeQuantity={handleChangeQuantity}
            onClearQuantities={handleClearQuantities}
            onProceedCheckout={() => setCheckoutOpen(true)}
            onOpenDeposit={() => setDepositOpen(true)}
            onOpenTransactions={() => handleNavigate('transactions')}
            onOpenAuth={() => setAuthModalOpen(true)}
            resetSignal={orderResetSignal}
          />
        )}

        {activePage === 'orders' && (
          <MyOrdersView
            currentUser={currentUser}
            authToken={authToken}
            onBackToStore={() => handleNavigate('home')}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activePage === 'transactions' && (
          <TransactionsView
            currentUser={currentUser}
            authToken={authToken}
            wallet={wallet}
            onWalletSync={setWallet}
            onBackToHome={() => handleNavigate('home')}
            onOpenDeposit={() => setDepositOpen(true)}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activePage === 'referrals' && (
          <ReferralsView
            currentUser={currentUser}
            authToken={authToken}
            wallet={wallet}
            onWalletSync={setWallet}
            onBackToHome={() => handleNavigate('home')}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activePage === 'admin' && (
          <AdminPortal
            currentUser={currentUser}
            authToken={authToken}
            numbers={numbers}
            onRefreshNumbers={handleAdminInventoryRefresh}
            onAuthSuccess={(token, user) => handleAuthSuccess(token, user, null)}
            onSignOut={handleSignOut}
            onBackToStore={() => handleNavigate('home')}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-slate-900">SEAL</span>
            <span aria-hidden="true">·</span>
            <span>Zuno Connect Virtual Numbers</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => handleNavigate('welcome')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Welcome
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('orders')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              My Orders
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('transactions')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              History
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('referrals')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Referrals
            </button>
            {isAdminSignedIn && (
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Inventory
              </button>
            )}
          </div>
        </div>
      </footer>

      {checkoutOpen && (
        <CheckoutModal
          requests={activeRequests}
          catalog={catalog}
          currentUser={currentUser}
          authToken={authToken}
          wallet={wallet}
          onClose={() => setCheckoutOpen(false)}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenDeposit={() => setDepositOpen(true)}
          onSuccessOrder={(updatedWallet) => {
            setWallet(updatedWallet);
            setRequestedQuantities(EMPTY_QUANTITIES);
            setOrderResetSignal((prev) => prev + 1);
            void refreshCatalog();
          }}
        />
      )}

      <DepositModal
        isOpen={depositOpen}
        currentUser={currentUser}
        authToken={authToken}
        wallet={wallet}
        onClose={() => setDepositOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSuccessDeposit={(updatedWallet) => {
          setWallet(updatedWallet);
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <SealApp />
      </MotionConfig>
    </ErrorBoundary>
  );
}

import type { AuthUser } from '../types';

export type ActivePage = 'welcome' | 'home' | 'orders' | 'transactions' | 'referrals' | 'admin';

interface TopBarProps {
  activePage: ActivePage;
  currentUser: AuthUser | null;
  isAdminSignedIn: boolean;
  onNavigate: (page: ActivePage) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export function TopBar({
  activePage,
  currentUser,
  isAdminSignedIn,
  onNavigate,
  onOpenAuth,
  onSignOut,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('welcome')}
          className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-sm"
        >
          SEAL
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden sm:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigate('welcome')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
              activePage === 'welcome'
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Welcome
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
              activePage === 'home'
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
              activePage === 'orders'
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => onNavigate('transactions')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
              activePage === 'transactions'
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            History
          </button>
          <button
            type="button"
            onClick={() => onNavigate('referrals')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
              activePage === 'referrals'
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900 hover:border-slate-300'
            }`}
          >
            Referrals
          </button>
          {isAdminSignedIn && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1 border-b-2 ${
                activePage === 'admin'
                  ? 'text-slate-900 border-teal-700'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              Inventory
            </button>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {currentUser ? (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[160px] truncate"
              title={`Signed in as ${currentUser.username} (${currentUser.phone})`}
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="sm:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium text-slate-600"
      >
        {(
          [
            { id: 'welcome', label: 'Welcome' },
            { id: 'home', label: 'Home' },
            { id: 'orders', label: 'My Orders' },
            { id: 'transactions', label: 'History' },
            { id: 'referrals', label: 'Referrals' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 transition-colors ${
              activePage === item.id
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
        {isAdminSignedIn && (
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b-2 transition-colors ${
              activePage === 'admin'
                ? 'text-slate-900 border-teal-700'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            Inventory
          </button>
        )}
      </nav>
    </header>
  );
}

import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Compass, LayoutDashboard, Menu, PenLine, Receipt, WifiOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCredits, LOW_BALANCE_CREDITS } from '../utils/credits';
import { SetupProgressDock } from './overlays/SetupProgressDock';
import { SignInOverlay } from './overlays/SignInOverlay';
import { CreditOverlay } from './overlays/CreditOverlay';
import { AccountOverlay } from './overlays/AccountOverlay';
import { ChatStartOverlay } from './overlays/ChatStartOverlay';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    session,
    balanceCredits,
    isOnline,
    openCredit,
    openAccount,
    toast,
    clearToast,
  } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  const creditClass =
    balanceCredits === 0
      ? 'credit-pill empty tabular'
      : balanceCredits <= LOW_BALANCE_CREDITS
        ? 'credit-pill low tabular'
        : 'credit-pill tabular';

  const initials = session?.displayName?.trim().charAt(0) || session?.email?.charAt(0) || 'R';
  const isLanding = location.pathname === '/';

  return (
    <div className={isLanding ? 'landing-shell' : 'app-shell'}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {isLanding ? (
        <header className="landing-header">
          <div className="landing-header-inner">
            <Link to="/" className="brand-link" aria-label="Pennyread home">
              <span className="brand-mark" aria-hidden="true">
                P
              </span>
              <span>Pennyread</span>
            </Link>

            <nav className="landing-nav" aria-label="Primary navigation">
              <Link to="/explore" className="landing-nav-link">
                Explore
              </Link>
              <Link to="/publish" className="landing-nav-link">
                Publish
              </Link>
              <Link to="/dashboard" className="landing-nav-link">
                Dashboard
              </Link>
            </nav>

            <div className="header-actions">
              {session ? (
                <>
                  <button
                    type="button"
                    className={creditClass}
                    onClick={openCredit}
                    aria-label={`Your balance: ${formatCredits(balanceCredits)}`}
                  >
                    <span>{formatCredits(balanceCredits)}</span>
                  </button>
                  <button
                    type="button"
                    className="account-btn"
                    onClick={openAccount}
                    aria-label="Open account menu"
                  >
                    <span className="account-avatar" aria-hidden="true">
                      {initials}
                    </span>
                  </button>
                </>
              ) : (
                <Link to="/explore" className="btn btn-primary btn-sm">
                  Start reading
                </Link>
              )}
            </div>
          </div>
        </header>
      ) : (
        <>
          <header className="mobile-topbar">
            <div className="mobile-topbar-left">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setSidebarOpen((prev) => !prev)}
                aria-expanded={sidebarOpen}
                aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
              >
                {sidebarOpen ? (
                  <X size={20} aria-hidden="true" />
                ) : (
                  <Menu size={20} aria-hidden="true" />
                )}
              </button>
              <Link to="/" className="brand-link" aria-label="Pennyread home">
                <span className="brand-mark" aria-hidden="true">
                  P
                </span>
                <span>Pennyread</span>
              </Link>
            </div>

            {session && (
              <div className="header-actions">
                <button
                  type="button"
                  className={creditClass}
                  onClick={openCredit}
                  aria-label={`Your balance: ${formatCredits(balanceCredits)}`}
                >
                  <span>{formatCredits(balanceCredits)}</span>
                </button>
                <button
                  type="button"
                  className="account-btn"
                  onClick={openAccount}
                  aria-label="Open account menu"
                >
                  <span className="account-avatar" aria-hidden="true">
                    {initials}
                  </span>
                </button>
              </div>
            )}
          </header>

          {sidebarOpen && (
            <div
              className="sidebar-backdrop"
              aria-hidden="true"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          <aside
            className={`site-sidebar${sidebarOpen ? ' open' : ''}`}
            aria-label="Sidebar navigation"
          >
            <div className="sidebar-head">
              <Link to="/" className="brand-link" aria-label="Pennyread home">
                <span className="brand-mark" aria-hidden="true">
                  P
                </span>
                <span>Pennyread</span>
              </Link>
              <button
                type="button"
                className="sidebar-close-btn"
                onClick={() => setSidebarOpen(false)}
                aria-label="Close navigation"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <nav className="sidebar-nav" aria-label="Primary navigation">
              <NavLink
                to="/explore"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <Compass size={17} aria-hidden="true" />
                <span>Explore</span>
              </NavLink>
              <NavLink
                to="/publish"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <PenLine size={17} aria-hidden="true" />
                <span>Publish</span>
              </NavLink>
              <NavLink
                to="/dashboard"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <LayoutDashboard size={17} aria-hidden="true" />
                <span>Dashboard</span>
              </NavLink>
              {session && (
                <NavLink
                  to="/receipts"
                  className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                >
                  <Receipt size={17} aria-hidden="true" />
                  <span>Receipts</span>
                </NavLink>
              )}
            </nav>

            {session && (
              <div className="sidebar-footer">
                <button
                  type="button"
                  className={`${creditClass} sidebar-credit-btn`}
                  onClick={openCredit}
                  aria-label={`Your balance: ${formatCredits(balanceCredits)}`}
                >
                  <span>Your balance</span>
                  <span>{formatCredits(balanceCredits)}</span>
                </button>
                <button
                  type="button"
                  className="sidebar-account-btn"
                  onClick={openAccount}
                  aria-label="Open account menu"
                >
                  <span className="account-avatar" aria-hidden="true">
                    {initials}
                  </span>
                  <span className="sidebar-account-meta">
                    <span className="sidebar-account-name">{session.displayName}</span>
                    <span className="sidebar-account-email">{session.email}</span>
                  </span>
                </button>
              </div>
            )}
          </aside>
        </>
      )}

      <div className="app-content">
        {!isOnline && (
          <div className="offline-strip" role="status">
            <WifiOff size={15} aria-hidden="true" />
            <span>You’re offline. Some actions need a connection to finish.</span>
          </div>
        )}

        <main id="main-content" className="app-main">
          {children}
        </main>

        {isLanding && (
          <footer className="site-footer">
            <div className="footer-inner">
              <span>Pennyread: Read, learn, and talk to the person behind the work.</span>
              <div className="footer-links">
                <Link to="/explore">Explore</Link>
                <Link to="/publish">Publish</Link>
                <Link to="/dashboard">Dashboard</Link>
                <Link to="/receipts">Receipts</Link>
              </div>
            </div>
          </footer>
        )}
      </div>

      <SetupProgressDock />
      <SignInOverlay />
      <CreditOverlay />
      <AccountOverlay />
      <ChatStartOverlay />

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`toast ${toast.tone}`}>
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label="Dismiss message"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'inherit',
                padding: 4,
                display: 'inline-flex',
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

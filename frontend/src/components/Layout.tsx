import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Compass,
  LayoutDashboard,
  LogIn,
  Menu,
  PanelLeftClose,
  PenLine,
  Receipt,
  Settings,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCredits, LOW_BALANCE_CREDITS } from '../utils/credits';
import { SetupProgressDock } from './overlays/SetupProgressDock';
import { SignInOverlay } from './overlays/SignInOverlay';
import { CreditOverlay } from './overlays/CreditOverlay';
import { AccountOverlay } from './overlays/AccountOverlay';
import { ChatStartOverlay } from './overlays/ChatStartOverlay';
import { BrandLogo } from './BrandLogo';

const SIDEBAR_COLLAPSED_KEY = 'pennyread.sidebarCollapsed.v1';

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readSidebarCollapsed);
  const suppressHoverExpandRef = useRef(false);
  const location = useLocation();

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  function setCollapsedPersisted(next: boolean) {
    setSidebarCollapsed(next);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  function handleMinimizeSidebar() {
    suppressHoverExpandRef.current = true;
    setCollapsedPersisted(true);
  }

  function handleSidebarMouseEnter() {
    if (sidebarCollapsed && !suppressHoverExpandRef.current) {
      setCollapsedPersisted(false);
    }
  }

  function handleSidebarMouseLeave() {
    suppressHoverExpandRef.current = false;
  }

  const creditClass =
    balanceCredits === 0
      ? 'credit-pill empty tabular'
      : balanceCredits <= LOW_BALANCE_CREDITS
        ? 'credit-pill low tabular'
        : 'credit-pill tabular';

  const initials = session?.displayName?.trim().charAt(0) || session?.email?.charAt(0) || 'R';
  const isStandalone = location.pathname === '/' || location.pathname === '/login';

  return (
    <div className={isStandalone ? 'landing-shell' : 'app-shell'}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {!isStandalone && (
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
              <span className="brand-link" aria-label="Pennyread">
                <BrandLogo size={24} />
                <span>Pennyread</span>
              </span>
            </div>

            <div className="header-actions">
              {session && (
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
              )}
            </div>
          </header>

          {sidebarOpen && (
            <div
              className="sidebar-backdrop"
              aria-hidden="true"
              onClick={() => setSidebarOpen(false)}
            />
          )}

          <aside
            className={`site-sidebar${sidebarOpen ? ' open' : ''}${sidebarCollapsed ? ' collapsed' : ''}`}
            aria-label="Sidebar navigation"
            onMouseEnter={handleSidebarMouseEnter}
            onMouseLeave={handleSidebarMouseLeave}
          >
            <div className="sidebar-head">
              <span className="brand-link sidebar-brand-link" aria-label="Pennyread">
                <BrandLogo size={24} />
                <span className="sidebar-text">Pennyread</span>
              </span>

              {!sidebarCollapsed && (
                <button
                  type="button"
                  className="sidebar-collapse-btn"
                  onClick={handleMinimizeSidebar}
                  aria-label="Minimize sidebar"
                  title="Minimize sidebar"
                >
                  <PanelLeftClose size={17} aria-hidden="true" />
                </button>
              )}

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
                title="Explore"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <Compass size={17} aria-hidden="true" />
                <span className="sidebar-text">Explore</span>
              </NavLink>
              <NavLink
                to="/publish"
                title="Publish"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <PenLine size={17} aria-hidden="true" />
                <span className="sidebar-text">Publish</span>
              </NavLink>
              <NavLink
                to="/dashboard"
                title="Dashboard"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <LayoutDashboard size={17} aria-hidden="true" />
                <span className="sidebar-text">Dashboard</span>
              </NavLink>
              {session && (
                <NavLink
                  to="/receipts"
                  title="Receipts"
                  className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
                >
                  <Receipt size={17} aria-hidden="true" />
                  <span className="sidebar-text">Receipts</span>
                </NavLink>
              )}
              <NavLink
                to="/profile"
                title="Profile"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <User size={17} aria-hidden="true" />
                <span className="sidebar-text">Profile</span>
              </NavLink>
              <NavLink
                to="/settings"
                title="Settings"
                className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}
              >
                <Settings size={17} aria-hidden="true" />
                <span className="sidebar-text">Settings</span>
              </NavLink>
            </nav>

            <div className="sidebar-footer">
              {session ? (
                <>
                  <button
                    type="button"
                    className={`${creditClass} sidebar-credit-btn`}
                    onClick={openCredit}
                    aria-label={`Your balance: ${formatCredits(balanceCredits)}`}
                    title={formatCredits(balanceCredits)}
                  >
                    <span className="sidebar-text">Your balance</span>
                    <span className="sidebar-credit-value">
                      {sidebarCollapsed ? balanceCredits : formatCredits(balanceCredits)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="sidebar-account-btn"
                    onClick={openAccount}
                    aria-label="Open account menu"
                    title={session.email}
                  >
                    <span className="account-avatar" aria-hidden="true">
                      {initials}
                    </span>
                    <span className="sidebar-account-meta sidebar-text">
                      <span className="sidebar-account-name">{session.displayName}</span>
                      <span className="sidebar-account-email">{session.email}</span>
                    </span>
                  </button>
                </>
              ) : (
                <Link to="/login" className="sidebar-link" title="Log in">
                  <LogIn size={17} aria-hidden="true" />
                  <span className="sidebar-text">Log in</span>
                </Link>
              )}
            </div>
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

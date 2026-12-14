import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, Copy, LogOut, Moon, Sun } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { isAppError } from '../services/errors';
import { formatCredits } from '../utils/credits';

export function SettingsPage() {
  const { session, balanceCredits, theme, setTheme, signOut, cashOut, showToast } = useApp();

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);

  async function handleCopyAddress() {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.accountAddress);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Couldn’t copy the address.', 'error');
    }
  }

  async function handleCashOut() {
    setCashingOut(true);
    try {
      await cashOut();
    } catch (err) {
      showToast(
        isAppError(err) ? err.userMessage : 'We couldn’t complete that. Try again.',
        'error',
      );
    } finally {
      setCashingOut(false);
    }
  }

  return (
    <section className="page-section">
      <div className="reading-wrap">
        <p className="eyebrow">Settings</p>
        <h1 className="h1-page">Preferences &amp; account</h1>
        <p className="muted" style={{ margin: '8px 0 28px', fontSize: 15 }}>
          Choose how Pennyread looks and manage your account details.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Appearance / Theme */}
          <div className="card">
            <h2 className="h2-section" style={{ fontSize: 22, marginBottom: 6 }}>
              Appearance
            </h2>
            <p className="muted" style={{ margin: '0 0 18px', fontSize: 14 }}>
              Switch between light and dark mode for reading and publishing.
            </p>

            <div className="theme-picker-grid" role="radiogroup" aria-label="Theme">
              <button
                type="button"
                role="radio"
                aria-checked={theme === 'light'}
                className={`theme-choice${theme === 'light' ? ' selected' : ''}`}
                onClick={() => setTheme('light')}
              >
                <div className="theme-swatch theme-swatch-light" aria-hidden="true">
                  <div className="theme-swatch-bar" />
                  <div className="theme-swatch-line" />
                  <div className="theme-swatch-line short" />
                </div>
                <div className="theme-choice-foot">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Sun size={15} aria-hidden="true" />
                    Light
                  </span>
                  {theme === 'light' && <Check size={15} aria-hidden="true" />}
                </div>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={theme === 'dark'}
                className={`theme-choice${theme === 'dark' ? ' selected' : ''}`}
                onClick={() => setTheme('dark')}
              >
                <div className="theme-swatch theme-swatch-dark" aria-hidden="true">
                  <div className="theme-swatch-bar" />
                  <div className="theme-swatch-line" />
                  <div className="theme-swatch-line short" />
                </div>
                <div className="theme-choice-foot">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    <Moon size={15} aria-hidden="true" />
                    Dark
                  </span>
                  {theme === 'dark' && <Check size={15} aria-hidden="true" />}
                </div>
              </button>
            </div>
          </div>

          {/* Account & Details */}
          <div className="card">
            <h2 className="h2-section" style={{ fontSize: 22, marginBottom: 6 }}>
              Account
            </h2>

            {!session ? (
              <div style={{ paddingTop: 6 }}>
                <p className="muted" style={{ margin: '0 0 16px', fontSize: 14 }}>
                  Sign in to manage your balance, receipts, and account details.
                </p>
                <Link to="/login" state={{ from: '/settings' }} className="btn btn-primary">
                  Log in
                </Link>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 14 }}>
                <div className="settings-summary-row">
                  <div>
                    <div className="quiet" style={{ fontSize: 12 }}>
                      Signed in as
                    </div>
                    <div style={{ fontSize: 15, marginTop: 2 }}>{session.email}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="quiet" style={{ fontSize: 12 }}>
                      Your balance
                    </div>
                    <div className="tabular" style={{ fontSize: 16, marginTop: 2 }}>
                      {formatCredits(balanceCredits)}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setDetailsOpen((prev) => !prev)}
                    aria-expanded={detailsOpen}
                    style={{
                      width: '100%',
                      minHeight: 44,
                      padding: '0 16px',
                      background: 'var(--surface)',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: 14,
                    }}
                  >
                    <span>Details</span>
                    {detailsOpen ? (
                      <ChevronDown size={16} aria-hidden="true" />
                    ) : (
                      <ChevronRight size={16} aria-hidden="true" />
                    )}
                  </button>

                  {detailsOpen && (
                    <div
                      style={{
                        padding: '14px 16px 16px',
                        borderTop: '1px solid var(--border)',
                        background: 'var(--bg)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 14,
                      }}
                    >
                      <div>
                        <div className="quiet" style={{ fontSize: 12, marginBottom: 6 }}>
                          Account address
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--surface)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          <code className="mono" style={{ fontSize: 12, flex: 1 }}>
                            {session.accountAddress}
                          </code>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={handleCopyAddress}
                            aria-label="Copy account address"
                          >
                            {copied ? (
                              <Check size={15} aria-hidden="true" />
                            ) : (
                              <Copy size={15} aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={cashingOut || balanceCredits === 0}
                          onClick={handleCashOut}
                        >
                          {cashingOut ? 'Returning credit...' : 'Cash out'}
                        </button>
                        <p className="field-hint" style={{ margin: '6px 0 0' }}>
                          Returns your remaining balance to your account address.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => void signOut()}
                    style={{ color: 'var(--danger)', marginLeft: -12 }}
                  >
                    <LogOut size={15} aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

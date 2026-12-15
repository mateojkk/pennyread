import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, Copy, Check, LogOut, Receipt, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isAppError } from '../../services/errors';
import { formatCredits } from '../../utils/credits';
import { UserAvatar } from '../UserAvatar';

export function AccountOverlay() {
  const { activeOverlay, closeOverlay, session, balanceCredits, signOut, cashOut, showToast } =
    useApp();
  const navigate = useNavigate();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);

  if (activeOverlay !== 'account' || !session) return null;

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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-overlay-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOverlay();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <UserAvatar seed={session.email} size={40} label={session.displayName} />
            <div style={{ minWidth: 0 }}>
              <h2 id="account-overlay-title" className="modal-title" style={{ fontSize: 18 }}>
                {session.displayName}
              </h2>
              <p className="muted" style={{ margin: '2px 0 0', fontSize: 13 }}>
                {session.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={closeOverlay}
            aria-label="Close account overlay"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          style={{
            padding: '16px 18px',
            borderRadius: 12,
            background: 'var(--surface-muted)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <span style={{ fontSize: 14, color: 'var(--ink-secondary)' }}>Your balance</span>
          <span className="tabular" style={{ fontSize: 18, fontWeight: 500 }}>
            {formatCredits(balanceCredits)}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            style={{ justifyContent: 'space-between' }}
            onClick={() => {
              closeOverlay();
              navigate('/receipts');
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Receipt size={16} aria-hidden="true" />
              Receipts
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>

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
                fontWeight: 500,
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
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'var(--ink-muted)',
                      marginBottom: 6,
                    }}
                  >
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
                      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    disabled={cashingOut || balanceCredits === 0}
                    onClick={handleCashOut}
                  >
                    {cashingOut ? 'Returning credit…' : 'Cash out'}
                  </button>
                  <p className="field-hint" style={{ margin: '6px 0 0' }}>
                    Returns your remaining balance to your account address.
                  </p>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-full"
            onClick={() => void signOut()}
            style={{ color: 'var(--danger)' }}
          >
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

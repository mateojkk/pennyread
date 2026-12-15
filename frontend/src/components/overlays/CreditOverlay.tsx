import { AlertTriangle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { fiber } from '../../services/fiber';
import { formatCredits, LOW_BALANCE_CREDITS } from '../../utils/credits';

export function CreditOverlay() {
  const { activeOverlay, closeOverlay, openAccount, balanceCredits, session } = useApp();

  if (activeOverlay !== 'credit' || !session) return null;

  const isEmpty = balanceCredits === 0;
  const isLow = balanceCredits > 0 && balanceCredits <= LOW_BALANCE_CREDITS;
  const topUpAvailable = fiber.canTopUp();

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="credit-overlay-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOverlay();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 id="credit-overlay-title" className="modal-title">
              Your balance
            </h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
              {session.email}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={closeOverlay}
            aria-label="Close balance overlay"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          style={{
            padding: '22px 20px',
            borderRadius: 'var(--radius-md)',
            background: isEmpty
              ? 'var(--danger-soft)'
              : isLow
                ? 'var(--warn-soft)'
                : 'var(--surface-muted)',
            border: `1px solid ${
              isEmpty ? 'var(--danger-border)' : isLow ? 'var(--warn-border)' : 'var(--border)'
            }`,
            marginBottom: 18,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', marginBottom: 4 }}>
            Remaining credit
          </div>
          <div
            className="tabular"
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: 30,
              fontWeight: 500,
              letterSpacing: '-0.03em',
              lineHeight: 1.1,
              color: isEmpty ? 'var(--danger)' : isLow ? 'var(--warn)' : 'var(--ink)',
            }}
          >
            {formatCredits(balanceCredits)}
          </div>

          {isEmpty && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 12,
                fontSize: 13,
                color: 'var(--danger)',
                fontWeight: 500,
              }}
            >
              <AlertTriangle size={15} aria-hidden="true" />
              <span>You’re out of credit.</span>
            </div>
          )}

          {isLow && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                marginTop: 12,
                fontSize: 13,
                color: 'var(--warn)',
                fontWeight: 500,
              }}
            >
              <AlertTriangle size={15} aria-hidden="true" />
              <span>Your credit is running low.</span>
            </div>
          )}
        </div>

        <p className="muted" style={{ fontSize: 14, margin: '0 0 18px', lineHeight: 1.55 }}>
          {isEmpty
            ? 'Starter credit is granted once per account. You can still read the opening section of any piece for free.'
            : 'Credits unlock sections with one tap and pay for live chats by the minute.'}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {topUpAvailable && (
            <button type="button" className="btn btn-primary btn-full">
              Add credit
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-full" onClick={openAccount}>
            Account &amp; details
          </button>
        </div>
      </div>
    </div>
  );
}

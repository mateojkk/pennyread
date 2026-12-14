import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { isAppError } from '../../services/errors';
import { fiber } from '../../services/fiber';
import { formatCreditsAsUsd, useCreditUsdRate } from '../../services/pricing';
import type { AuthSession, PublisherBalance, PublisherPayout } from '../../types/models';
import {
  creditsToShannons,
  formatCredits,
  formatShannonsAsCredits,
  formatShortDate,
  formatTimeOfDay,
  shannonsToCredits,
} from '../../utils/credits';

interface WithdrawSheetProps {
  open: boolean;
  onClose: () => void;
  balance: PublisherBalance;
  payouts: PublisherPayout[];
  onBalanceUpdated: (next: PublisherBalance) => void;
  onPayoutCompleted: () => Promise<void> | void;
}

function formatPayoutStatus(status: PublisherPayout['status']): string {
  if (status === 'paid') return 'Sent';
  if (status === 'pending') return 'In progress';
  return 'Failed';
}

export function WithdrawSheet({
  open,
  onClose,
  balance,
  payouts,
  onBalanceUpdated,
  onPayoutCompleted,
}: WithdrawSheetProps) {
  const { session, isOnline, requireReadyAccount } = useApp();
  const usdPerCredit = useCreditUsdRate();

  const availableCredits = shannonsToCredits(balance.availableShannons);
  const minCredits = Math.max(1, shannonsToCredits(balance.minPayoutShannons));

  const [amountInput, setAmountInput] = useState<string>(
    availableCredits > 0 ? String(availableCredits) : '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Keeps the active payment request per amount so a double tap sends the exact same request
  const activeRequestRef = useRef<{ amountShannons: string; paymentRequest: string } | null>(null);
  const inFlightRef = useRef(false);

  // Sync default amount when sheet opens
  useEffect(() => {
    if (!open) return;
    setAmountInput(availableCredits > 0 ? String(availableCredits) : '');
    setError(null);
    setSuccessMessage(null);
    activeRequestRef.current = null;
  }, [open, availableCredits]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, submitting]);

  const executeWithdraw = useCallback(
    async (activeSession: AuthSession, wholeCredits: number) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setSubmitting(true);
      setError(null);
      setSuccessMessage(null);

      const amountShannons = creditsToShannons(wholeCredits);

      try {
        let paymentRequest: string;
        if (activeRequestRef.current?.amountShannons === amountShannons) {
          paymentRequest = activeRequestRef.current.paymentRequest;
        } else {
          paymentRequest = await fiber.createPayoutRequest(amountShannons);
          activeRequestRef.current = { amountShannons, paymentRequest };
        }

        const payout = await api.requestPublisherPayout(paymentRequest);

        if (paymentRequest.startsWith('fibt-mock-') && payout.status === 'paid') {
          fiber.creditBalance(activeSession.email, payout.amountShannons);
        }

        const movedCredits = shannonsToCredits(payout.amountShannons);
        setSuccessMessage(`Done. ${formatCredits(movedCredits)} moved to your balance.`);
        activeRequestRef.current = null;
        await onPayoutCompleted();
      } catch (err) {
        if (isAppError(err)) {
          if (err.code === 'INSUFFICIENT_BALANCE') {
            activeRequestRef.current = null;
            const rawAvail = err.extra?.availableShannons;
            if (typeof rawAvail === 'string') {
              const updatedCredits = shannonsToCredits(rawAvail);
              onBalanceUpdated({
                ...balance,
                availableShannons: rawAvail,
              });
              setAmountInput(updatedCredits > 0 ? String(updatedCredits) : '');
              setError(
                updatedCredits > 0
                  ? `You have ${formatCredits(updatedCredits)} available. Enter that amount or less to try again.`
                  : 'Your earnings will appear here.',
              );
            } else {
              setError('That amount is more than your available earnings. Try a smaller amount.');
            }
          } else if (err.code === 'INVALID_INPUT') {
            activeRequestRef.current = null;
            const rawMin = err.extra?.minPayoutShannons;
            const serverMin =
              typeof rawMin === 'string' ? Math.max(1, shannonsToCredits(rawMin)) : minCredits;
            setError(`Minimum withdrawal is ${formatCredits(serverMin)}.`);
          } else if (err.code === 'PAYOUT_FAILED') {
            activeRequestRef.current = null;
            setError('We couldn’t send that. Try again.');
          } else {
            setError(err.userMessage);
          }
        } else {
          setError('We couldn’t send that. Try again.');
        }
      } finally {
        inFlightRef.current = false;
        setSubmitting(false);
      }
    },
    [balance, minCredits, onBalanceUpdated, onPayoutCompleted],
  );

  if (!open || !session) return null;

  const availableUsd = formatCreditsAsUsd(availableCredits, usdPerCredit);
  const enteredCredits = /^\d+$/.test(amountInput.trim())
    ? Number.parseInt(amountInput.trim(), 10)
    : 0;
  const enteredUsd = enteredCredits > 0 ? formatCreditsAsUsd(enteredCredits, usdPerCredit) : null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || inFlightRef.current) return;

    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }

    if (availableCredits <= 0) {
      setError('Your earnings will appear here.');
      return;
    }

    const trimmed = amountInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setError(`Enter a whole number of credits. Minimum withdrawal is ${formatCredits(minCredits)}.`);
      return;
    }

    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < minCredits) {
      setError(`Minimum withdrawal is ${formatCredits(minCredits)}.`);
      return;
    }

    if (parsed > availableCredits) {
      setError(
        `You have ${formatCredits(availableCredits)} available. Enter ${formatCredits(availableCredits)} or less.`,
      );
      return;
    }

    setError(null);
    requireReadyAccount((activeSession) => {
      void executeWithdraw(activeSession, parsed);
    });
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-sheet-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="modal-panel withdraw-sheet-panel">
        <div className="modal-header">
          <div>
            <h2 id="withdraw-sheet-title" className="modal-title">
              Withdraw earnings
            </h2>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
              Move publisher earnings directly to your balance.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close withdraw sheet"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="withdraw-summary-box">
          <div className="withdraw-summary-label">Available earnings</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <div className="withdraw-summary-amount tabular">
              {formatCredits(availableCredits)}
            </div>
            {availableUsd && (
              <span className="quiet tabular" style={{ fontSize: 13 }}>
                {availableUsd} USD
              </span>
            )}
          </div>
          {availableCredits === 0 && (
            <p className="quiet" style={{ margin: '8px 0 0', fontSize: 13 }}>
              Your earnings will appear here.
            </p>
          )}
        </div>

        {successMessage && (
          <div className="withdraw-notice success" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="withdraw-form" noValidate>
          <div className="field">
            <label htmlFor="withdraw-amount-input" className="field-label">
              Amount to withdraw (whole credits)
            </label>
            <input
              id="withdraw-amount-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              className="input tabular"
              value={amountInput}
              disabled={availableCredits === 0 || submitting}
              placeholder={String(minCredits)}
              onChange={(e) => {
                const digitsOnly = e.target.value.replace(/[^\d]/g, '');
                setAmountInput(digitsOnly);
                if (error) setError(null);
              }}
            />
            <span className="field-hint tabular">
              {enteredUsd ? `${enteredUsd} USD · ` : ''}
              Minimum withdrawal is {formatCredits(minCredits)}.
            </span>
          </div>

          {error && (
            <div className="field-error" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={availableCredits === 0 || submitting}
          >
            {submitting ? 'Moving earnings…' : 'Withdraw'}
          </button>
        </form>

        <div className="withdraw-history">
          <h3 className="withdraw-history-title">Past withdrawals</h3>
          {payouts.length === 0 ? (
            <p className="quiet" style={{ margin: 0, fontSize: 13 }}>
              No withdrawals yet.
            </p>
          ) : (
            <div className="withdraw-history-list">
              {payouts.map((item) => {
                const timestamp = item.paidAt ?? item.createdAt;
                return (
                  <div key={item.payoutId} className="withdraw-history-row">
                    <div>
                      <div className="withdraw-history-date">
                        {formatShortDate(timestamp)}
                      </div>
                      <div className="quiet tabular" style={{ fontSize: 12 }}>
                        {formatTimeOfDay(timestamp)}
                      </div>
                    </div>
                    <div className="withdraw-history-right">
                      <span className="tabular" style={{ fontSize: 14, color: 'var(--ink)' }}>
                        {formatShannonsAsCredits(item.amountShannons)}
                        {(() => {
                          const rowUsd = formatCreditsAsUsd(
                            shannonsToCredits(item.amountShannons),
                            usdPerCredit,
                          );
                          return rowUsd ? (
                            <span className="quiet" style={{ fontSize: 12, marginLeft: 6 }}>
                              ({rowUsd})
                            </span>
                          ) : null;
                        })()}
                      </span>
                      <span className={`withdraw-status ${item.status}`}>
                        {formatPayoutStatus(item.status)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

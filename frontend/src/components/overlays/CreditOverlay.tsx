import { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { fiber } from '../../services/fiber';
import { isAppError } from '../../services/errors';
import { formatCredits, LOW_BALANCE_CREDITS } from '../../utils/credits';

const FREE_CREDIT_PAGE = 'https://faucet.nervos.org';

export function CreditOverlay() {
  const { activeOverlay, closeOverlay, openAccount, balanceCredits, session } = useApp();
  const [view, setView] = useState<'main' | 'add'>('main');
  const [simulated, setSimulated] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    if (activeOverlay !== 'credit') {
      setView('main');
      setMessage(null);
      setBusy(false);
      return;
    }
    let cancelled = false;
    void fiber.usesSimulatedPayments().then((value) => {
      if (!cancelled) setSimulated(value);
    });
    return () => {
      cancelled = true;
    };
  }, [activeOverlay]);

  if (activeOverlay !== 'credit' || !session) return null;

  const isEmpty = balanceCredits === 0;
  const isLow = balanceCredits > 0 && balanceCredits <= LOW_BALANCE_CREDITS;
  const topUpAvailable = fiber.canTopUp();
  const email = session.email;
  const accountCode = session.accountAddress ?? '';

  async function copyAccountCode() {
    try {
      await navigator.clipboard.writeText(accountCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage({ tone: 'warn', text: 'Couldn’t copy. Select the text and copy it by hand.' });
    }
  }

  async function addCredit() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fiber.addCredit(email);
      if (res.added) {
        setMessage({ tone: 'ok', text: 'Done. Your balance is updated.' });
      } else {
        setMessage({
          tone: 'warn',
          text: 'Nothing has arrived yet. Claiming can take a minute. Try again shortly.',
        });
      }
    } catch (err) {
      setMessage({
        tone: 'warn',
        text: isAppError(err) ? err.userMessage : 'We couldn’t add credit right now. Try again.',
      });
    } finally {
      setBusy(false);
    }
  }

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
              {view === 'add' ? 'Add credit' : 'Your balance'}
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

        {view === 'main' ? (
          <>
            <p className="muted" style={{ fontSize: 14, margin: '0 0 18px', lineHeight: 1.55 }}>
              {isEmpty
                ? 'Add free credit to keep unlocking. You can still read the opening section of any piece for free.'
                : 'Credits unlock sections with one tap and pay for live chats by the minute.'}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {topUpAvailable && (
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() => {
                    setMessage(null);
                    setView('add');
                  }}
                >
                  Add credit
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-full" onClick={openAccount}>
                Account &amp; details
              </button>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {simulated ? (
              <p className="muted" style={{ fontSize: 14, margin: 0, lineHeight: 1.55 }}>
                Top up your balance with 100 free credits.
              </p>
            ) : (
              <>
                <p className="muted" style={{ fontSize: 14, margin: 0, lineHeight: 1.55 }}>
                  Free credit takes three quick steps.
                </p>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>
                    1. Copy your account address
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                    <code
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--surface-muted)',
                        border: '1px solid var(--border)',
                        fontSize: 12,
                        wordBreak: 'break-all',
                        userSelect: 'all',
                      }}
                    >
                      {accountCode || 'Not available yet'}
                    </code>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => void copyAccountCode()}
                      disabled={!accountCode}
                    >
                      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>
                    2. Paste it on the free credit page and claim
                  </div>
                  <a
                    href={FREE_CREDIT_PAGE}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-full"
                  >
                    Open the free credit page
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                </div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>3. Come back and tap below</div>
              </>
            )}

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={busy}
              onClick={() => void addCredit()}
            >
              {busy
                ? 'Adding to your balance…'
                : simulated
                  ? 'Add 100 credits'
                  : 'I’ve claimed it, add it to my balance'}
            </button>
            {busy && !simulated && (
              <p className="muted" style={{ fontSize: 13, margin: 0, lineHeight: 1.5 }}>
                This can take a minute or two. If we email you a code, enter it when asked.
              </p>
            )}
            {message && (
              <p
                role="status"
                style={{
                  fontSize: 13,
                  margin: 0,
                  fontWeight: 500,
                  color: message.tone === 'ok' ? 'var(--ink)' : 'var(--warn)',
                }}
              >
                {message.text}
              </p>
            )}
            <button type="button" className="btn btn-ghost btn-full" onClick={() => setView('main')}>
              Back
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

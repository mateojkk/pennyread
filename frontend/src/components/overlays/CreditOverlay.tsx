import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { fiber } from '../../services/fiber';
import { isAppError } from '../../services/errors';
import { formatCredits, LOW_BALANCE_CREDITS } from '../../utils/credits';

const FREE_CREDIT_PAGE = 'https://faucet.nervos.org';

type View = 'main' | 'fund';
type Message = { tone: 'ok' | 'warn'; text: string };

export function CreditOverlay() {
  const { activeOverlay, closeOverlay, openAccount, balanceCredits, session, cashOut } = useApp();
  const [view, setView] = useState<View>('main');
  const [simulated, setSimulated] = useState<boolean | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [confirmCashOut, setConfirmCashOut] = useState(false);
  const [cashingOut, setCashingOut] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const checkingRef = useRef(false);
  const doneRef = useRef(false);
  const failuresRef = useRef(0);

  const email = session?.email ?? '';

  useEffect(() => {
    if (activeOverlay !== 'credit') {
      setView('main');
      setMessage(null);
      setClaiming(false);
      setAdding(false);
      setConfirmCashOut(false);
      setCashingOut(false);
      return;
    }
    setClaimed(fiber.hasClaimedFreeCredit(email));
    let cancelled = false;
    void fiber.usesSimulatedPayments().then((value) => {
      if (!cancelled) setSimulated(value);
    });
    return () => {
      cancelled = true;
    };
  }, [activeOverlay, email]);

  // "Fund it yourself": while this screen is open, look for the claimed funds and add them automatically.
  useEffect(() => {
    if (activeOverlay !== 'credit' || view !== 'fund' || simulated !== false || !email) return;
    doneRef.current = false;
    failuresRef.current = 0;
    let stopped = false;
    const timer = window.setInterval(async () => {
      if (stopped || doneRef.current || checkingRef.current || failuresRef.current >= 2) return;
      checkingRef.current = true;
      try {
        const res = await fiber.checkAccountFunds(email);
        if (res.added && !stopped) {
          doneRef.current = true;
          setAdding(false);
          setMessage({ tone: 'ok', text: 'Credit arrived. Your balance is updated.' });
        }
      } catch {
        failuresRef.current += 1;
        setAdding(false);
      } finally {
        checkingRef.current = false;
      }
    }, 6000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [activeOverlay, view, simulated, email]);

  if (activeOverlay !== 'credit' || !session) return null;

  const isEmpty = balanceCredits === 0;
  const isLow = balanceCredits > 0 && balanceCredits <= LOW_BALANCE_CREDITS;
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

  async function claimFree() {
    setClaiming(true);
    setMessage(null);
    try {
      const res = await fiber.claimFreeCredit(email, accountCode);
      if (res.status !== 'busy') setClaimed(true);
      if (res.status === 'added') {
        setMessage({ tone: 'ok', text: 'Free credit added to your balance.' });
      } else if (res.status === 'pending') {
        // The credit is on its way but not spendable yet: show the funding screen, which opens the
        // balance by itself as soon as the funds arrive.
        setMessage({
          tone: 'ok',
          text: 'Your free credit is on its way. Keep this window open and we’ll add it when it arrives.',
        });
        setView('fund');
      } else if (res.status === 'already') {
        setMessage({
          tone: 'warn',
          text: 'You’ve already claimed your free credit. You can fund your balance yourself.',
        });
      } else {
        setMessage({
          tone: 'warn',
          text: 'Free credit is busy right now. Try again soon, or fund your balance yourself.',
        });
      }
    } catch (err) {
      setMessage({
        tone: 'warn',
        text: isAppError(err) ? err.userMessage : 'We couldn’t add credit right now. Try again.',
      });
    } finally {
      setClaiming(false);
    }
  }

  async function doCashOut() {
    setCashingOut(true);
    setMessage(null);
    try {
      const moved = await cashOut();
      setConfirmCashOut(false);
      setMessage({
        tone: 'ok',
        text:
          moved > 0
            ? `${formatCredits(moved)} on the way back to your account.`
            : 'Your balance is already empty.',
      });
    } catch (err) {
      setMessage({
        tone: 'warn',
        text: isAppError(err) ? err.userMessage : 'We couldn’t complete that. Try again.',
      });
    } finally {
      setCashingOut(false);
    }
  }

  async function addSimulated() {
    fiber.addSimulatedCredit(email);
    setMessage({ tone: 'ok', text: 'Credit arrived. Your balance is updated.' });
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
              {view === 'fund' ? 'Fund your balance' : 'Your balance'}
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="muted" style={{ fontSize: 14, margin: '0 0 6px', lineHeight: 1.55 }}>
              Credits unlock sections with one tap and pay for live chats by the minute.
            </p>
            {!claimed && (
              <button
                type="button"
                className="btn btn-primary btn-full"
                disabled={claiming}
                onClick={() => void claimFree()}
              >
                {claiming ? 'Adding your free credit…' : 'Claim free credit'}
              </button>
            )}
            {claiming && simulated === false && (
              <p className="muted" style={{ fontSize: 13, margin: 0, lineHeight: 1.5 }}>
                Preparing your balance… A confirmation popup may appear here, and we may email you a code — enter that code in the popup when it shows. Keep this window open; this can take a minute or two.
              </p>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={() => {
                setMessage(null);
                setView('fund');
              }}
            >
              Fund your balance yourself
            </button>
            {balanceCredits > 0 && !confirmCashOut && (
              <button
                type="button"
                className="btn btn-ghost btn-full"
                onClick={() => {
                  setMessage(null);
                  setConfirmCashOut(true);
                }}
              >
                Cash out
              </button>
            )}
            {confirmCashOut && (
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface-muted)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <p style={{ fontSize: 14, margin: 0, lineHeight: 1.5 }}>
                  Move {formatCredits(balanceCredits)} back to your account address? You can add
                  them again later.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  disabled={cashingOut}
                  onClick={() => void doCashOut()}
                >
                  {cashingOut ? 'Moving your credit…' : `Move ${formatCredits(balanceCredits)} back`}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-full"
                  disabled={cashingOut}
                  onClick={() => setConfirmCashOut(false)}
                >
                  Keep it here
                </button>
              </div>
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
            <button type="button" className="btn btn-ghost btn-full" onClick={openAccount}>
              Account &amp; details
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            <div style={{ fontSize: 13, fontWeight: 500 }}>
              3. Come back here. We add it to your balance by ourselves.
            </div>

            {simulated ? (
              <button type="button" className="btn btn-primary btn-full" onClick={() => void addSimulated()}>
                I’ve claimed it
              </button>
            ) : (
              !message && (
                <p className="muted" style={{ fontSize: 13, margin: 0, lineHeight: 1.5 }} role="status">
                  {adding
                    ? 'Adding to your balance… A confirmation popup may appear here, and we may email you a code — enter that code in the popup when it shows. Keep this window open; this can take a minute or two.'
                    : 'Waiting for credit to arrive. If your account already holds funds, we turn them into spendable credit by ourselves. Keep this window open.'}
                </p>
              )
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

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { isAppError } from '../../services/errors';
import {
  creditsToShannons,
  DEFAULT_CHAT_LIMIT_CREDITS,
  formatCredits,
  shannonsToCredits,
} from '../../utils/credits';

const PRESET_LIMITS = [10, 20, 40, 60];

export function ChatStartOverlay() {
  const {
    activeOverlay,
    chatStartPiece,
    closeOverlay,
    balanceCredits,
    openCredit,
    openSignIn,
    isOnline,
  } = useApp();
  const navigate = useNavigate();

  const [limitCredits, setLimitCredits] = useState<number>(DEFAULT_CHAT_LIMIT_CREDITS);
  const [customText, setCustomText] = useState<string>(String(DEFAULT_CHAT_LIMIT_CREDITS));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeOverlay === 'chat-start' && chatStartPiece) {
      const rate = Math.max(1, shannonsToCredits(chatStartPiece.chatRateShannons));
      const initial = Math.max(rate * 2, DEFAULT_CHAT_LIMIT_CREDITS);
      setLimitCredits(initial);
      setCustomText(String(initial));
      setError(null);
      setBusy(false);
    }
  }, [activeOverlay, chatStartPiece]);

  if (activeOverlay !== 'chat-start' || !chatStartPiece) return null;

  const rateCredits = Math.max(1, shannonsToCredits(chatStartPiece.chatRateShannons));
  const minLimit = rateCredits * 2;
  const maxLimit = 100;

  function selectLimit(val: number) {
    setLimitCredits(val);
    setCustomText(String(val));
    setError(null);
  }

  function onCustomChange(raw: string) {
    const clean = raw.replace(/[^\d]/g, '');
    setCustomText(clean);
    const parsed = parseInt(clean, 10);
    if (!Number.isNaN(parsed)) {
      setLimitCredits(parsed);
    } else {
      setLimitCredits(0);
    }
    setError(null);
  }

  async function onStart(e: React.FormEvent) {
    e.preventDefault();
    if (!chatStartPiece) return;
    if (!isOnline) {
      setError('You’re offline. Check your connection and try again.');
      return;
    }
    if (limitCredits < minLimit) {
      setError(`Choose at least ${formatCredits(minLimit)}.`);
      return;
    }
    if (limitCredits > maxLimit) {
      setError(`Choose ${formatCredits(maxLimit)} or less.`);
      return;
    }
    if (balanceCredits < rateCredits) {
      closeOverlay();
      openCredit();
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const started = await api.startChat(chatStartPiece.id, creditsToShannons(limitCredits));
      closeOverlay();
      navigate(`/chat/${encodeURIComponent(started.chatId)}`, {
        state: {
          pieceId: chatStartPiece.id,
          pieceTitle: chatStartPiece.title,
          publisher: chatStartPiece.publisher,
          chatLabel: chatStartPiece.chatLabel,
        },
      });
    } catch (err) {
      if (isAppError(err)) {
        if (err.code === 'UNAUTHENTICATED') {
          closeOverlay();
          openSignIn();
          return;
        }
        if (err.code === 'INSUFFICIENT_BALANCE') {
          closeOverlay();
          openCredit();
          return;
        }
        if (err.code === 'INVALID_INPUT') {
          setError('Check your limit, or note that you cannot start a chat on your own piece.');
        } else {
          setError(err.userMessage);
        }
      } else {
        setError('We couldn’t start the chat right now. Try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-start-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeOverlay();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 id="chat-start-title" className="modal-title">
              {chatStartPiece.chatLabel}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <span style={{ fontSize: 14 }}>{chatStartPiece.publisher}</span>
              <span className="quiet" style={{ fontSize: 13 }}>·</span>
              {chatStartPiece.publisherOnline ? (
                <span className="meta-status-live">
                  <span className="live-dot live-dot-pulse" aria-hidden="true" />
                  Available now
                </span>
              ) : (
                <span className="quiet" style={{ fontSize: 13 }}>Away right now</span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={closeOverlay}
            aria-label="Close chat setup"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-soft)',
            border: '1px solid var(--accent-border)',
            marginBottom: 18,
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--accent)' }}>
            First minute is free
          </div>
          <div style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
            Then {formatCredits(rateCredits)} per minute, billed automatically while you chat.
          </div>
        </div>

        {!chatStartPiece.publisherOnline && (
          <p
            style={{
              fontSize: 13,
              color: 'var(--warn)',
              background: 'var(--warn-soft)',
              border: '1px solid var(--warn-border)',
              borderRadius: 'var(--radius-md)',
              padding: '10px 12px',
              margin: '0 0 16px',
            }}
          >
            {chatStartPiece.publisher} isn’t active at the moment. If they don’t join within a minute,
            the chat ends automatically with no charge.
          </p>
        )}

        <form onSubmit={onStart} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field">
            <label htmlFor="chat-limit-input" className="field-label">
              Set your spending limit
            </label>
            <div className="preset-grid">
              {PRESET_LIMITS.map((val) => (
                <button
                  key={val}
                  type="button"
                  className={`preset-btn tabular${limitCredits === val ? ' selected' : ''}`}
                  onClick={() => selectLimit(val)}
                >
                  {val}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <input
                id="chat-limit-input"
                type="text"
                inputMode="numeric"
                className="input tabular"
                value={customText}
                onChange={(e) => onCustomChange(e.target.value)}
                aria-label="Spending limit in credits"
              />
              <span style={{ fontSize: 14, color: 'var(--ink-secondary)', whiteSpace: 'nowrap' }}>
                {limitCredits === 1 ? 'credit' : 'credits'}
              </span>
            </div>
            <span className="field-hint">
              Your balance: {formatCredits(balanceCredits)}
            </span>
            {error && <div className="field-error">{error}</div>}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              fontSize: 13,
              color: 'var(--ink-secondary)',
              background: 'var(--surface-muted)',
              padding: '12px 14px',
              borderRadius: 'var(--radius-md)',
            }}
          >
            <ShieldCheck size={17} color="var(--accent)" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>
              You’ll never be charged more than {formatCredits(limitCredits)}, and you can end the chat
              at any time.
            </span>
          </div>

          <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
            {busy ? 'Starting chat…' : 'Start chat'}
          </button>
        </form>
      </div>
    </div>
  );
}

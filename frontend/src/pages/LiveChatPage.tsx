import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AlertTriangle, Clock, Receipt, Send, Sparkles, Square } from 'lucide-react';
import { api, type ChatSocketHandle } from '../services/api';
import { describeStopReason, isAppError } from '../services/errors';
import { fiber } from '../services/fiber';
import type { ChatMessage, ChatSessionDetail, ChatSocketEvent } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import {
  formatCredits,
  formatDuration,
  formatShannonsAsCredits,
  formatTimeOfDay,
  shannonsToCredits,
} from '../utils/credits';

interface ChatRouteState {
  pieceId?: string;
  pieceTitle?: string;
  publisher?: string;
  chatLabel?: string;
}

export function LiveChatPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const routeState = (location.state as ChatRouteState | null) ?? null;

  const { session, isOnline, openSignIn, openCredit, showToast } = useApp();

  const [chat, setChat] = useState<ChatSessionDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [ending, setEnding] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [chargeNotice, setChargeNotice] = useState<string | null>(null);
  const [paymentWarning, setPaymentWarning] = useState<string | null>(null);

  const socketRef = useRef<ChatSocketHandle | null>(null);
  const paidInvoicesRef = useRef<Set<string>>(new Set());
  const messagesBoxRef = useRef<HTMLDivElement | null>(null);
  const chargeTimerRef = useRef<number | null>(null);

  const payDueInvoice = useCallback(
    async (invoiceId: string, invoice: string, amountShannons: string) => {
      if (!session) return;
      if (await fiber.usesSimulatedPayments()) return;
      if (paidInvoicesRef.current.has(invoiceId)) return;
      paidInvoicesRef.current.add(invoiceId);
      try {
        await fiber.pay(invoice, amountShannons, session.email);
      } catch (err) {
        paidInvoicesRef.current.delete(invoiceId);
        if (isAppError(err) && err.code === 'INSUFFICIENT_BALANCE') {
          setPaymentWarning('You’re out of credit. This chat will pause until payment completes.');
          openCredit();
        } else {
          setPaymentWarning('Payment is taking a moment. Chat is paused briefly.');
        }
      }
    },
    [openCredit, session],
  );

  const loadChat = useCallback(
    async (signal?: AbortSignal) => {
      if (!id || !session) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await api.getChat(id, signal);
        setChat(data);
        setMessages(data.messages);
        if (data.status === 'paused') {
          setPaymentWarning('Waiting for payment to finish. Chat is paused for a moment.');
        } else {
          setPaymentWarning(null);
        }
        if (data.pendingInvoice && data.status !== 'ended') {
          void payDueInvoice(
            data.pendingInvoice.invoiceId,
            data.pendingInvoice.invoice,
            data.pendingInvoice.amountShannons,
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (isAppError(err) && err.code === 'UNAUTHENTICATED') {
          openSignIn();
        } else {
          setError(isAppError(err) ? err.userMessage : 'We couldn’t open this chat right now.');
        }
      } finally {
        setLoading(false);
      }
    },
    [id, openSignIn, payDueInvoice, session],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadChat(controller.signal);
    return () => controller.abort();
  }, [loadChat]);

  useEffect(() => {
    if (!id || !session || !chat || chat.status === 'ended') return;

    const handle = api.connectChatSocket(id, session.email, {
      onEvent(event: ChatSocketEvent) {
        if (event.type === 'message') {
          setMessages((prev) => [
            ...prev,
            { from: event.from, text: event.text, at: event.at },
          ]);
        } else if (event.type === 'invoice_due') {
          void payDueInvoice(event.invoiceId, event.invoice, event.amountShannons);
        } else if (event.type === 'payment_confirmed') {
          setPaymentWarning(null);
          setChat((prev) => {
            if (!prev) return prev;
            const nextSpent = (
              BigInt(prev.spentShannons || '0') + BigInt(event.amountShannons || '0')
            ).toString();
            return { ...prev, status: 'active', spentShannons: nextSpent };
          });
          if (chargeTimerRef.current !== null) window.clearTimeout(chargeTimerRef.current);
          setChargeNotice(`Minute billed · ${formatShannonsAsCredits(event.amountShannons)}`);
          chargeTimerRef.current = window.setTimeout(() => {
            setChargeNotice(null);
          }, 5000);
        } else if (event.type === 'warning') {
          setChat((prev) => (prev ? { ...prev, status: 'paused' } : prev));
          setPaymentWarning('Waiting for payment to finish. Chat is paused for a moment.');
        } else if (event.type === 'stopped') {
          setPaymentWarning(null);
          setChat((prev) =>
            prev
              ? {
                  ...prev,
                  status: 'ended',
                  stopReason: event.reason,
                  receiptId: event.receiptId,
                }
              : prev,
          );
        }
      },
    });
    socketRef.current = handle;

    return () => {
      handle.close();
      socketRef.current = null;
      if (chargeTimerRef.current !== null) window.clearTimeout(chargeTimerRef.current);
    };
  }, [chat?.id, chat?.status === 'ended', id, payDueInvoice, session]);

  useEffect(() => {
    if (!chat || chat.status === 'ended') return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [chat]);

  useEffect(() => {
    const el = messagesBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !socketRef.current || !chat || chat.status !== 'active') return;
    if (!isOnline) {
      showToast('You’re offline. Check your connection and try again.', 'warning');
      return;
    }
    socketRef.current.sendMessage(text);
    setDraft('');
  }

  async function handleEndChat() {
    if (!id || ending) return;
    setEnding(true);
    try {
      const res = await api.stopChat(id);
      setChat((prev) =>
        prev
          ? {
              ...prev,
              status: 'ended',
              stopReason: res.reason ?? 'reader_stopped',
              receiptId: res.receiptId,
            }
          : prev,
      );
      setPaymentWarning(null);
    } catch (err) {
      showToast(
        isAppError(err) ? err.userMessage : 'We couldn’t end the chat right now. Try again.',
        'error',
      );
    } finally {
      setEnding(false);
    }
  }

  if (!session) {
    return (
      <section className="page-section">
        <div className="wrap">
          <EmptyState
            title="Sign in to view this chat"
            message="Live chats are linked to your account so you stay in control of your spending limit and receipts."
            action={
              <button type="button" className="btn btn-primary" onClick={() => openSignIn()}>
                Sign in
              </button>
            }
          />
        </div>
      </section>
    );
  }

  if (!isOnline && !chat) {
    return (
      <section className="page-section">
        <div className="wrap">
          <OfflineState onRetry={() => void loadChat()} />
        </div>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <LoadingState lines={3} />
        </div>
      </section>
    );
  }

  if (error || !chat) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <ErrorState
            message={error ?? 'We couldn’t find that chat.'}
            onRetry={() => void loadChat()}
          />
        </div>
      </section>
    );
  }

  const startedMs = Date.parse(chat.startedAt);
  const freeUntilMs = Date.parse(chat.freeUntil);
  const elapsedSeconds = Number.isNaN(startedMs) ? 0 : Math.max(0, Math.floor((nowMs - startedMs) / 1000));
  const freeRemainingSeconds = Number.isNaN(freeUntilMs)
    ? 0
    : Math.max(0, Math.ceil((freeUntilMs - nowMs) / 1000));
  const isInFreeMinute = chat.status !== 'ended' && freeRemainingSeconds > 0;

  const spentCredits = shannonsToCredits(chat.spentShannons);
  const capCredits = Math.max(1, shannonsToCredits(chat.capShannons));
  const rateCredits = shannonsToCredits(chat.rateShannonsPerBlock);
  const meterPct = Math.min(100, Math.round((spentCredits / capCredits) * 100));

  const title = routeState?.publisher
    ? `${routeState.publisher}`
    : 'Live chat';

  return (
    <div className="chat-shell">
      <div className="chat-topbar">
        <div className="chat-topbar-left" style={{ flex: 1 }}>
          <h1 className="chat-title">
            {chat.status !== 'ended' && (
              <span className="live-dot live-dot-pulse" aria-hidden="true" />
            )}
            <span>{title}</span>
          </h1>
          <div className="chat-metrics tabular">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Clock size={14} aria-hidden="true" />
              {formatDuration(elapsedSeconds)}
            </span>
            <span>·</span>
            <span>
              <strong>{spentCredits}</strong> / {formatCredits(capCredits)}
            </span>
            <span>·</span>
            <span>{formatCredits(rateCredits)}/min</span>
          </div>
          <div className="chat-meter-track" aria-hidden="true">
            <div className="chat-meter-fill" style={{ width: `${meterPct}%` }} />
          </div>
        </div>

        {chat.status !== 'ended' && (
          <button
            type="button"
            className="btn btn-danger"
            disabled={ending}
            onClick={() => void handleEndChat()}
          >
            <Square size={14} aria-hidden="true" />
            {ending ? 'Ending…' : 'End chat'}
          </button>
        )}
      </div>

      {isInFreeMinute && (
        <div className="chat-banner free tabular" role="status">
          <Sparkles size={15} aria-hidden="true" />
          <span>First minute free · {formatDuration(freeRemainingSeconds)} remaining</span>
        </div>
      )}

      {paymentWarning && chat.status !== 'ended' && (
        <div className="chat-banner warn" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{paymentWarning}</span>
        </div>
      )}

      {chargeNotice && chat.status === 'active' && !paymentWarning && (
        <div className="chat-banner charge tabular" role="status" aria-live="polite">
          <span>{chargeNotice}</span>
        </div>
      )}

      <div className="chat-messages" ref={messagesBoxRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-empty">
            {chat.status === 'ended'
              ? 'No messages were sent during this chat.'
              : 'Say hello and ask your question. Your first minute is free.'}
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMine = msg.from === 'reader';
            return (
              <div key={msg.id ?? `${msg.at}-${idx}`} className={`msg-row ${isMine ? 'mine' : 'theirs'}`}>
                <div className="msg-bubble">{msg.text}</div>
                <span className="msg-time tabular">{formatTimeOfDay(msg.at)}</span>
              </div>
            );
          })
        )}
      </div>

      {chat.status === 'ended' ? (
        <div className="chat-ended-card" role="status">
          <div>
            <h2 className="h2-section" style={{ fontSize: 22 }}>
              Chat ended
            </h2>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: 15 }}>
              {describeStopReason(chat.stopReason, 'reader')}
            </p>
            <p className="tabular" style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 500 }}>
              Total spent: {formatCredits(spentCredits)}
            </p>
          </div>
          <div className="chat-ended-actions">
            {chat.receiptId && (
              <Link
                to={`/receipts/${encodeURIComponent(chat.receiptId)}`}
                className="btn btn-primary"
              >
                <Receipt size={15} aria-hidden="true" />
                View receipt
              </Link>
            )}
            <Link
              to={routeState?.pieceId ? `/piece/${encodeURIComponent(routeState.pieceId)}` : '/explore'}
              className="btn btn-secondary"
            >
              Back to reading
            </Link>
          </div>
        </div>
      ) : (
        <form className="chat-composer" onSubmit={handleSend}>
          <textarea
            rows={1}
            value={draft}
            disabled={chat.status !== 'active' || !isOnline}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend(e);
              }
            }}
            placeholder={
              chat.status === 'paused'
                ? 'Chat paused while payment finishes…'
                : 'Write a message…'
            }
            aria-label="Message"
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={chat.status !== 'active' || !draft.trim() || !isOnline}
            aria-label="Send message"
          >
            <Send size={16} aria-hidden="true" />
            Send
          </button>
        </form>
      )}
    </div>
  );
}

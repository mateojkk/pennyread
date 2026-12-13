import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Clock, Info, Send, Square } from 'lucide-react';
import { api, type ChatSocketHandle } from '../services/api';
import { describeStopReason, isAppError } from '../services/errors';
import type { ChatMessage, ChatSessionDetail, ChatSocketEvent } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import {
  formatDuration,
  formatShannonsAsCredits,
  formatTimeOfDay,
} from '../utils/credits';

interface AuthorChatState {
  readerLabel?: string;
}

export function AuthorChatPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const routeState = (location.state as AuthorChatState | null) ?? null;

  const { session, isOnline, openSignIn, showToast } = useApp();

  const [chat, setChat] = useState<ChatSessionDetail | null>(null);
  const [readerLabel, setReaderLabel] = useState<string>(routeState?.readerLabel ?? 'Reader');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [ending, setEnding] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const socketRef = useRef<ChatSocketHandle | null>(null);
  const messagesBoxRef = useRef<HTMLDivElement | null>(null);

  const loadChat = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!id || !session) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await api.getChat(id, signal);
        setChat(data);
        if (!silent) {
          setMessages(data.messages);
        }
        if (!routeState?.readerLabel && !silent) {
          api
            .getPublisherDashboard(signal)
            .then((dash) => {
              const found = dash.activeChats.find((c) => c.chatId === id);
              if (found?.readerLabel) setReaderLabel(found.readerLabel);
            })
            .catch(() => {});
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!silent) {
          if (isAppError(err) && err.code === 'UNAUTHENTICATED') {
            openSignIn();
          } else {
            setError(isAppError(err) ? err.userMessage : 'We couldn’t open this chat right now.');
          }
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id, openSignIn, routeState?.readerLabel, session],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadChat(false, controller.signal);
    return () => controller.abort();
  }, [loadChat]);

  // Connect WebSocket, send 10s heartbeat, and sync live earnings from backend
  useEffect(() => {
    if (!id || !session || !chat || chat.status === 'ended') return;

    const handle = api.connectChatSocket(id, session.email, {
      onOpen() {
        handle.sendHeartbeat();
      },
      onEvent(event: ChatSocketEvent) {
        if (event.type === 'message') {
          setMessages((prev) => [
            ...prev,
            { from: event.from, text: event.text, at: event.at },
          ]);
        } else if (event.type === 'stopped') {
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

    const heartbeatTimer = window.setInterval(() => {
      handle.sendHeartbeat();
      if (navigator.onLine) {
        void api.pingPublisherPresence().catch(() => {});
      }
    }, 10_000);

    const earningsSyncTimer = window.setInterval(() => {
      if (navigator.onLine) {
        void loadChat(true);
      }
    }, 5000);

    return () => {
      window.clearInterval(heartbeatTimer);
      window.clearInterval(earningsSyncTimer);
      handle.close();
      socketRef.current = null;
    };
  }, [chat?.id, chat?.status === 'ended', id, loadChat, session]);

  useEffect(() => {
    if (!chat || chat.status === 'ended') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [chat]);

  useEffect(() => {
    const el = messagesBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !socketRef.current || !chat || chat.status === 'ended') return;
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
              stopReason: res.reason ?? 'publisher_stopped',
              receiptId: res.receiptId,
            }
          : prev,
      );
    } catch (err) {
      showToast(
        isAppError(err) ? err.userMessage : 'We couldn’t end this chat right now. Try again.',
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
            title="Sign in to join this chat"
            message="Sign in with your publisher account to reply to readers."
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
          <OfflineState onRetry={() => void loadChat(false)} />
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
            onRetry={() => void loadChat(false)}
          />
        </div>
      </section>
    );
  }

  const startedMs = Date.parse(chat.startedAt);
  const elapsedSeconds = Number.isNaN(startedMs) ? 0 : Math.max(0, Math.floor((nowMs - startedMs) / 1000));

  return (
    <div className="chat-shell">
      <div className="chat-topbar">
        <div className="chat-topbar-left">
          <h1 className="chat-title">
            {chat.status !== 'ended' && (
              <span className="live-dot live-dot-pulse" aria-hidden="true" />
            )}
            <span>{readerLabel}</span>
          </h1>
          <div className="chat-metrics tabular">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Clock size={14} aria-hidden="true" />
              {formatDuration(elapsedSeconds)}
            </span>
            <span>·</span>
            <span className="price-tag">
              Earned: {formatShannonsAsCredits(chat.spentShannons)}
            </span>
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

      {chat.status !== 'ended' && (
        <div className="chat-banner info" role="status">
          <Info size={15} aria-hidden="true" />
          <span>Keep this screen open while you are chatting so the session stays active.</span>
        </div>
      )}

      <div className="chat-messages" ref={messagesBoxRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-empty">
            {chat.status === 'ended'
              ? 'No messages were sent during this chat.'
              : 'Waiting for the reader, or send a quick welcome message.'}
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMine = msg.from === 'publisher';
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
              {describeStopReason(chat.stopReason, 'publisher')}
            </p>
            <p className="tabular" style={{ margin: '10px 0 0', fontSize: 14, fontWeight: 500 }}>
              Total earned from this chat: {formatShannonsAsCredits(chat.spentShannons)}
            </p>
          </div>
          <div className="chat-ended-actions">
            <Link to="/dashboard" className="btn btn-primary">
              Back to dashboard
            </Link>
          </div>
        </div>
      ) : (
        <form className="chat-composer" onSubmit={handleSend}>
          <textarea
            rows={1}
            value={draft}
            disabled={!isOnline}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend(e);
              }
            }}
            placeholder="Write a reply…"
            aria-label="Reply message"
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!draft.trim() || !isOnline}
            aria-label="Send reply"
          >
            <Send size={16} aria-hidden="true" />
            Send
          </button>
        </form>
      )}
    </div>
  );
}

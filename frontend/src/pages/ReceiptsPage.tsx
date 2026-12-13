import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, MessageSquare } from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { ReceiptSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import {
  dayKey,
  formatDayHeading,
  formatShannonsAsCredits,
  formatTimeOfDay,
} from '../utils/credits';

export function ReceiptsPage() {
  const { session, isOnline, openSignIn } = useApp();
  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReceipts = useCallback(
    async (signal?: AbortSignal) => {
      if (!session) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const list = await api.listReceipts(signal);
        setReceipts(list);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (isAppError(err) && err.code === 'UNAUTHENTICATED') {
          openSignIn();
        } else {
          setError(isAppError(err) ? err.userMessage : 'We couldn’t load your receipts right now.');
        }
      } finally {
        setLoading(false);
      }
    },
    [openSignIn, session],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadReceipts(controller.signal);
    return () => controller.abort();
  }, [loadReceipts]);

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; items: ReceiptSummary[] }>();
    for (const r of receipts) {
      const key = dayKey(r.createdAt);
      const existing = map.get(key);
      if (existing) {
        existing.items.push(r);
      } else {
        map.set(key, { label: formatDayHeading(r.createdAt), items: [r] });
      }
    }
    return Array.from(map.entries());
  }, [receipts]);

  if (!session) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <EmptyState
            title="Sign in to view your receipts"
            message="Every section unlock and live chat creates an itemised receipt saved to your account."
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

  return (
    <section className="page-section">
      <div className="reading-wrap">
        <p className="eyebrow">History</p>
        <h1 className="h1-page">Receipts</h1>
        <p className="muted" style={{ margin: '8px 0 28px', fontSize: 15 }}>
          Everything you unlocked or chatted about, grouped by day.
        </p>

        {!isOnline && receipts.length === 0 ? (
          <OfflineState onRetry={() => void loadReceipts()} />
        ) : loading ? (
          <LoadingState lines={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadReceipts()} />
        ) : receipts.length === 0 ? (
          <EmptyState
            title="No receipts yet"
            message="When you unlock a section or finish a live chat, your receipt will appear here."
            action={
              <Link to="/explore" className="btn btn-primary">
                Explore pieces
              </Link>
            }
          />
        ) : (
          groups.map(([key, group]) => (
            <div key={key} className="receipt-group">
              <h2 className="receipt-day-title">{group.label}</h2>
              <div className="receipt-list">
                {group.items.map((item) => {
                  const isChat = item.kind === 'chat';
                  return (
                    <Link
                      key={item.id}
                      to={`/receipts/${encodeURIComponent(item.id)}`}
                      className="receipt-row"
                    >
                      <div className="receipt-row-left">
                        <div className="receipt-kind-icon" aria-hidden="true">
                          {isChat ? <MessageSquare size={17} /> : <BookOpen size={17} />}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div className="receipt-row-title">{item.title}</div>
                          <div className="receipt-row-meta tabular">
                            {isChat ? 'Chat' : 'Unlock'} · {formatTimeOfDay(item.createdAt)}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="receipt-row-amount tabular">
                          {formatShannonsAsCredits(item.totalShannons)}
                        </span>
                        <ChevronRight size={16} color="var(--ink-muted)" aria-hidden="true" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

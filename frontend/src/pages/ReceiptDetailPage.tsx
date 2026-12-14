import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, MessageSquare } from 'lucide-react';
import { api } from '../services/api';
import { describeStopReason, isAppError } from '../services/errors';
import type { ReceiptDetail } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { formatFullDateTime, formatShannonsAsCredits } from '../utils/credits';

function formatLineLabel(label: string, kind: string, minutesBilled?: number): string {
  if (kind === 'chat' && typeof minutesBilled === 'number') {
    const mins = Math.max(0, Math.round(minutesBilled));
    return `Chat time (${mins} billed ${mins === 1 ? 'minute' : 'minutes'}, first minute free)`;
  }
  return label;
}

export function ReceiptDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { session, isOnline, openSignIn } = useApp();

  const [receipt, setReceipt] = useState<ReceiptDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReceipt = useCallback(
    async (signal?: AbortSignal) => {
      if (!id || !session) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      setNotFound(false);
      try {
        const data = await api.getReceipt(id, signal);
        setReceipt(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (isAppError(err)) {
          if (err.code === 'UNAUTHENTICATED') {
            openSignIn();
            return;
          }
          if (err.code === 'NOT_FOUND') {
            setNotFound(true);
            return;
          }
          setError(err.userMessage);
        } else {
          setError('We couldn’t load this receipt right now.');
        }
      } finally {
        setLoading(false);
      }
    },
    [id, openSignIn, session],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadReceipt(controller.signal);
    return () => controller.abort();
  }, [loadReceipt]);

  if (!session) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <EmptyState
            title="Sign in to view this receipt"
            message="Receipts belong to the account that made the payment."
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
        <Link
          to="/receipts"
          className="btn btn-ghost btn-sm"
          style={{ marginLeft: -12, marginBottom: 14 }}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          All receipts
        </Link>

        {!isOnline && !receipt ? (
          <OfflineState onRetry={() => void loadReceipt()} />
        ) : loading ? (
          <LoadingState lines={2} />
        ) : notFound ? (
          <EmptyState
            title="Receipt not found"
            message="We couldn’t find a receipt with that ID on your account."
            action={
              <Link to="/receipts" className="btn btn-secondary">
                Back to receipts
              </Link>
            }
          />
        ) : error || !receipt ? (
          <ErrorState
            message={error ?? 'We couldn’t load this receipt right now.'}
            onRetry={() => void loadReceipt()}
          />
        ) : (
          <div className="receipt-sheet">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <span className="meta-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {receipt.kind === 'chat' ? (
                  <>
                    <MessageSquare size={14} aria-hidden="true" />
                    Chat receipt
                  </>
                ) : (
                  <>
                    <BookOpen size={14} aria-hidden="true" />
                    Unlock receipt
                  </>
                )}
              </span>
            </div>

            <h1 className="h1-page" style={{ fontSize: 28 }}>
              {receipt.title}
            </h1>

            <div className="receipt-total-block">
              <span className="muted" style={{ fontSize: 14, fontWeight: 500 }}>
                Total paid
              </span>
              <span className="receipt-total-value tabular">
                {formatShannonsAsCredits(receipt.totalShannons)}
              </span>
            </div>

            <div style={{ marginBottom: 10, fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Items
            </div>
            <div className="receipt-lines">
              {(receipt.lines ?? []).map((line, idx) => (
                <div key={idx} className="receipt-line">
                  <span>{formatLineLabel(line.label, receipt.kind, receipt.minutesBilled)}</span>
                  <span className="tabular" style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                    {formatShannonsAsCredits(line.amountShannons)}
                  </span>
                </div>
              ))}
            </div>

            {receipt.stopReason && (
              <p
                style={{
                  fontSize: 13,
                  color: 'var(--ink-secondary)',
                  background: 'var(--surface-muted)',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  margin: '0 0 18px',
                }}
              >
                {describeStopReason(receipt.stopReason, 'reader')}
              </p>
            )}

            <div className="receipt-meta-grid">
              <div>
                <div className="receipt-meta-label">Publisher</div>
                <div style={{ fontWeight: 500 }}>{receipt.publisher ?? 'Pennyread publisher'}</div>
              </div>
              <div>
                <div className="receipt-meta-label">Date</div>
                <div style={{ fontWeight: 500 }}>{formatFullDateTime(receipt.createdAt)}</div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="receipt-meta-label">Receipt ID</div>
                <div className="mono" style={{ fontSize: 13 }}>
                  {receipt.id}
                </div>
              </div>
            </div>

            {receipt.pieceId && (
              <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
                <Link
                  to={`/piece/${encodeURIComponent(receipt.pieceId)}`}
                  className="btn btn-secondary"
                >
                  Open piece
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

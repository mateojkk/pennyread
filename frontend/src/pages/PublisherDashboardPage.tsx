import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, MessageSquare, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import { formatCreditsAsUsd, useCreditUsdRate } from '../services/pricing';
import type { PublisherBalance, PublisherDashboard, PublisherPayout } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { WithdrawSheet } from '../components/overlays/WithdrawSheet';
import {
  formatCredits,
  formatShannonsAsCredits,
  formatTimeOfDay,
  shannonsToCredits,
} from '../utils/credits';

const EMPTY_BALANCE: PublisherBalance = {
  earnedShannons: '0',
  paidOutShannons: '0',
  availableShannons: '0',
  minPayoutShannons: '100000000',
};

export function PublisherDashboardPage() {
  const { session, isOnline, openSignIn } = useApp();
  const usdPerCredit = useCreditUsdRate();
  const [dashboard, setDashboard] = useState<PublisherDashboard | null>(null);
  const [balance, setBalance] = useState<PublisherBalance>(EMPTY_BALANCE);
  const [payouts, setPayouts] = useState<PublisherPayout[]>([]);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (silent = false, signal?: AbortSignal) => {
      if (!session) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [data, bal, history] = await Promise.all([
          api.getPublisherDashboard(signal),
          api.getPublisherBalance(signal).catch(() => null),
          api.listPublisherPayouts(signal).catch(() => null),
        ]);
        setDashboard(data);
        if (bal) {
          setBalance(bal);
        } else {
          setBalance((prev) => ({
            ...prev,
            earnedShannons: data.totalEarningsShannons,
          }));
        }
        if (history) {
          setPayouts(history);
        }
        setError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!silent) {
          if (isAppError(err) && err.code === 'UNAUTHENTICATED') {
            openSignIn();
          } else {
            setError(
              isAppError(err) ? err.userMessage : 'We couldn’t load your dashboard right now.',
            );
          }
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [openSignIn, session],
  );

  // Initial fetch + live polling every 4 seconds
  useEffect(() => {
    if (!session) {
      setDashboard(null);
      setBalance(EMPTY_BALANCE);
      setPayouts([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadDashboard(false, controller.signal);

    const poll = window.setInterval(() => {
      if (navigator.onLine) {
        void loadDashboard(true);
      }
    }, 4000);

    return () => {
      controller.abort();
      window.clearInterval(poll);
    };
  }, [loadDashboard, session]);

  // Ping publisher presence immediately and every 10 seconds while dashboard is open
  useEffect(() => {
    if (!session) return;
    const ping = () => {
      if (navigator.onLine) {
        void api.pingPublisherPresence().catch(() => {});
      }
    };
    ping();
    const timer = window.setInterval(ping, 10_000);
    return () => window.clearInterval(timer);
  }, [session]);

  if (!session) {
    return (
      <section className="page-section">
        <div className="wrap">
          <EmptyState
            title="Sign in to view your earnings"
            message="Track your earnings, withdraw credits, and join live reader chats in one place."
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
      <div className="wrap">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 8,
            marginBottom: 20,
          }}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void loadDashboard(false)}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Refresh
          </button>
        </div>

        {!isOnline && !dashboard ? (
          <OfflineState onRetry={() => void loadDashboard(false)} />
        ) : loading ? (
          <LoadingState lines={3} />
        ) : error || !dashboard ? (
          <ErrorState
            message={error ?? 'We couldn’t load your dashboard right now.'}
            onRetry={() => void loadDashboard(false)}
          />
        ) : (
          <>
            {(() => {
              const totalEarnedCredits = shannonsToCredits(dashboard.totalEarningsShannons);
              const totalEarnedUsd = formatCreditsAsUsd(totalEarnedCredits, usdPerCredit);
              return (
                <div className="board-metrics-bar tabular">
                  <span>
                    <b>{formatCredits(totalEarnedCredits)}</b> total earned
                    {totalEarnedUsd && totalEarnedCredits > 0 ? ` (${totalEarnedUsd})` : ''}
                  </span>
                  <span>
                    <b>{dashboard.readers}</b> {dashboard.readers === 1 ? 'reader' : 'readers'}
                  </span>
                  <span>
                    <b>{dashboard.chatSessions}</b>{' '}
                    {dashboard.chatSessions === 1 ? 'chat session' : 'chat sessions'}
                  </span>
                </div>
              );
            })()}

            {(() => {
              const availableCredits = shannonsToCredits(balance.availableShannons);
              const paidOutCredits = shannonsToCredits(balance.paidOutShannons);
              const availableUsd = formatCreditsAsUsd(availableCredits, usdPerCredit);
              return (
                <div className="card earnings-card" style={{ marginBottom: 20 }}>
                  <div className="earnings-card-main">
                    <div>
                      <div className="stat-label" style={{ marginBottom: 6 }}>
                        Earnings available to withdraw
                      </div>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                        <div className="earnings-card-amount tabular">
                          {formatCredits(availableCredits)}
                        </div>
                        {availableUsd && (
                          <span className="quiet tabular" style={{ fontSize: 14 }}>
                            {availableUsd} USD
                          </span>
                        )}
                      </div>
                      <p className="quiet" style={{ margin: '6px 0 0', fontSize: 13 }}>
                        {availableCredits === 0
                          ? 'Your earnings will appear here.'
                          : paidOutCredits > 0
                            ? `${formatCredits(paidOutCredits)} moved to your balance so far.`
                            : 'Ready to move to your balance.'}
                      </p>
                    </div>

                    <div className="earnings-card-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={availableCredits === 0}
                        onClick={() => setWithdrawOpen(true)}
                      >
                        Withdraw
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </button>
                      {availableCredits === 0 && payouts.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setWithdrawOpen(true)}
                        >
                          Past withdrawals
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {dashboard.activeChats.length > 0 && (
              <div className="card active-chats-card" style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                  <span className="live-dot live-dot-pulse" aria-hidden="true" />
                  <h2 className="h2-section" style={{ fontSize: 20 }}>
                    Active chats
                  </h2>
                </div>
                {dashboard.activeChats.map((chat) => (
                  <div key={chat.chatId} className="list-row">
                    <div>
                      <div style={{ fontWeight: 500, fontSize: 15 }}>{chat.readerLabel}</div>
                      <div className="quiet tabular" style={{ fontSize: 13 }}>
                        Started at {formatTimeOfDay(chat.startedAt)}
                      </div>
                    </div>
                    <Link
                      to={`/author/chat/${encodeURIComponent(chat.chatId)}`}
                      state={{ readerLabel: chat.readerLabel }}
                      className="btn btn-primary btn-sm"
                    >
                      Join
                    </Link>
                  </div>
                ))}
              </div>
            )}

            <div className="dashboard-grid">
              <div className="card">
                <h2 className="h2-section" style={{ fontSize: 21, marginBottom: 16 }}>
                  Your pieces
                </h2>
                {dashboard.pieces.length === 0 ? (
                  <div style={{ padding: '18px 0' }}>
                    <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>
                      You haven’t published a piece yet.
                    </p>
                    <Link to="/publish" className="btn btn-primary btn-sm">
                      Publish your first piece
                    </Link>
                  </div>
                ) : (
                  dashboard.pieces.map((p) => (
                    <div key={p.id} className="list-row">
                      <Link
                        to={`/piece/${encodeURIComponent(p.id)}`}
                        style={{ fontWeight: 500, fontSize: 15, flex: 1 }}
                      >
                        {p.title}
                      </Link>
                      <span className="price-tag tabular" style={{ fontSize: 14 }}>
                        {formatShannonsAsCredits(p.earningsShannons)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="card">
                <h2 className="h2-section" style={{ fontSize: 21, marginBottom: 16 }}>
                  Live activity
                </h2>
                {dashboard.recentEvents.length === 0 ? (
                  <p className="muted" style={{ margin: '12px 0', fontSize: 14 }}>
                    Unlocks and chat earnings will appear here as soon as readers interact with your
                    pieces.
                  </p>
                ) : (
                  dashboard.recentEvents.map((ev) => (
                    <div key={ev.id} className="list-row">
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                        <div className="receipt-kind-icon" style={{ width: 32, height: 32 }} aria-hidden="true">
                          {ev.type === 'chat' ? <MessageSquare size={15} /> : <BookOpen size={15} />}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 14, fontWeight: 500 }}>{ev.label}</div>
                          <div className="quiet tabular" style={{ fontSize: 12 }}>
                            {ev.readerLabel} · {formatTimeOfDay(ev.at)}
                          </div>
                        </div>
                      </div>
                      <span className="price-tag tabular" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>
                        +{formatShannonsAsCredits(ev.amountShannons)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <WithdrawSheet
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        balance={balance}
        payouts={payouts}
        onBalanceUpdated={setBalance}
        onPayoutCompleted={() => loadDashboard(true)}
      />
    </section>
  );
}

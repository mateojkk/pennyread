import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Receipt,
  Settings,
} from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { ReceiptSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import {
  formatCredits,
  formatShannonsAsCredits,
  formatTimeOfDay,
  LOW_BALANCE_CREDITS,
} from '../utils/credits';

export function ProfilePage() {
  const { session, balanceCredits, isOnline, openCredit, signOut } = useApp();

  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRecent = useCallback(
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
        setError(isAppError(err) ? err.userMessage : 'We couldn’t load your profile activity.');
      } finally {
        setLoading(false);
      }
    },
    [session],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRecent(controller.signal);
    return () => controller.abort();
  }, [loadRecent]);

  if (!session) {
    return (
      <section className="page-section">
        <div className="wrap">
          <EmptyState
            title="Sign in to view your profile"
            message="See your balance, recent unlocks, and shortcuts to your receipts and settings."
            action={
              <Link to="/login" state={{ from: '/profile' }} className="btn btn-primary">
                Log in
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  const initials = session.displayName.trim().charAt(0) || session.email.charAt(0) || 'R';
  const unlockCount = receipts.filter((r) => r.kind !== 'chat').length;
  const chatCount = receipts.filter((r) => r.kind === 'chat').length;
  const balanceStatus =
    balanceCredits === 0
      ? 'You’re out of credit.'
      : balanceCredits <= LOW_BALANCE_CREDITS
        ? 'Your credit is running low.'
        : 'Ready for one-tap unlocks and live chats.';

  return (
    <section className="page-section">
      <div className="wrap">
        <div className="profile-head-row">
          <div className="profile-identity">
            <span className="profile-avatar" aria-hidden="true">
              {initials}
            </span>
            <div>
              <p className="eyebrow" style={{ marginBottom: 4 }}>
                Profile
              </p>
              <h1 className="h1-page">{session.displayName}</h1>
              <p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
                {session.email}
              </p>
            </div>
          </div>

          <div className="profile-head-actions">
            <Link to="/settings" className="btn btn-secondary">
              <Settings size={15} aria-hidden="true" />
              Settings
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void signOut()}
              style={{ color: 'var(--danger)' }}
            >
              <LogOut size={15} aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Your balance</div>
            <div className="stat-value tabular">{formatCredits(balanceCredits)}</div>
            <p className="quiet" style={{ margin: '10px 0 14px', fontSize: 13 }}>
              {balanceStatus}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={openCredit}>
              Balance details
            </button>
          </div>

          <div className="stat-card">
            <div className="stat-label">Sections unlocked</div>
            <div className="stat-value tabular">{unlockCount}</div>
            <p className="quiet" style={{ margin: '10px 0 14px', fontSize: 13 }}>
              Unlocked sections stay readable on your account.
            </p>
            <Link to="/explore" className="btn btn-secondary btn-sm">
              Explore pieces
            </Link>
          </div>

          <div className="stat-card">
            <div className="stat-label">Live chats</div>
            <div className="stat-value tabular">{chatCount}</div>
            <p className="quiet" style={{ margin: '10px 0 14px', fontSize: 13 }}>
              Every finished chat saves an itemised receipt.
            </p>
            <Link to="/dashboard" className="btn btn-secondary btn-sm">
              <LayoutDashboard size={14} aria-hidden="true" />
              Publisher dashboard
            </Link>
          </div>
        </div>

        <div className="card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 16,
            }}
          >
            <h2 className="h2-section" style={{ fontSize: 24 }}>
              Recent receipts
            </h2>
            <Link to="/receipts" className="btn btn-ghost btn-sm">
              View all
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          {!isOnline && receipts.length === 0 ? (
            <OfflineState onRetry={() => void loadRecent()} />
          ) : loading ? (
            <LoadingState lines={2} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadRecent()} />
          ) : receipts.length === 0 ? (
            <div style={{ padding: '14px 0' }}>
              <p className="muted" style={{ margin: '0 0 14px', fontSize: 14 }}>
                You haven’t unlocked a section or finished a chat yet.
              </p>
              <Link to="/explore" className="btn btn-primary btn-sm">
                <Receipt size={14} aria-hidden="true" />
                Start reading
              </Link>
            </div>
          ) : (
            <div>
              {receipts.slice(0, 5).map((item) => {
                const isChat = item.kind === 'chat';
                return (
                  <Link
                    key={item.id}
                    to={`/receipts/${encodeURIComponent(item.id)}`}
                    className="list-row"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <div className="receipt-kind-icon" style={{ width: 32, height: 32 }} aria-hidden="true">
                        {isChat ? <MessageSquare size={15} /> : <BookOpen size={15} />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 14, color: 'var(--ink)' }}>{item.title}</div>
                        <div className="quiet tabular" style={{ fontSize: 12 }}>
                          {isChat ? 'Chat' : 'Unlock'} · {formatTimeOfDay(item.createdAt)}
                        </div>
                      </div>
                    </div>
                    <span className="tabular" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>
                      {formatShannonsAsCredits(item.totalShannons)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

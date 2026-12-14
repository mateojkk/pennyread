import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, MessageSquare, Pencil, Plus } from 'lucide-react';
import { api } from '../services/api';
import { auth } from '../services/auth';
import { isAppError } from '../services/errors';
import type { PieceSummary, ReceiptSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { UserAvatar } from '../components/UserAvatar';
import {
  formatShannonsAsCredits,
  formatShortDate,
  formatTimeOfDay,
} from '../utils/credits';
import { getSavedBio, saveBio } from '../utils/identity';

type ProfileTab = 'published' | 'reading';

export function ProfilePage() {
  const { session, isOnline, showToast } = useApp();

  const [tab, setTab] = useState<ProfileTab>('published');
  const [myPieces, setMyPieces] = useState<PieceSummary[]>([]);
  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [bioTick, setBioTick] = useState(0);

  const loadProfileData = useCallback(
    async (signal?: AbortSignal) => {
      if (!session) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const [allPieces, dashboard, receiptList] = await Promise.all([
          api.listPieces(undefined, signal),
          api.getPublisherDashboard(signal).catch(() => null),
          api.listReceipts(signal).catch(() => []),
        ]);

        const publishedIds = new Set(dashboard?.pieces.map((p) => p.id) ?? []);
        const nameLower = session.displayName.trim().toLowerCase();
        const emailPrefix = session.email.split('@')[0]?.toLowerCase() ?? '';

        const mine = allPieces.filter(
          (p) =>
            publishedIds.has(p.id) ||
            p.publisher.trim().toLowerCase() === nameLower ||
            p.publisher.trim().toLowerCase() === emailPrefix,
        );

        setMyPieces(mine);
        setReceipts(receiptList);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(isAppError(err) ? err.userMessage : 'We couldn’t load your profile right now.');
      } finally {
        setLoading(false);
      }
    },
    [session],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadProfileData(controller.signal);
    return () => controller.abort();
  }, [loadProfileData]);

  if (!session) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <EmptyState
            title="Sign in to view your profile"
            message="Set up your author bio, showcase your published pieces, and view your reading activity."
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

  const savedBio = getSavedBio(session.email);
  void bioTick;

  function startEditingName() {
    if (!session) return;
    setNameDraft(session.displayName);
    setNameError(null);
    setEditingName(true);
  }

  function submitDisplayName(e: React.FormEvent) {
    e.preventDefault();
    try {
      auth.updateDisplayName(nameDraft);
      setEditingName(false);
      setNameError(null);
      showToast('Display name updated.', 'success');
    } catch (err) {
      setNameError(isAppError(err) ? err.userMessage : 'Enter a valid display name.');
    }
  }

  function startEditingBio() {
    setBioDraft(savedBio);
    setEditingBio(true);
  }

  function submitBio(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    saveBio(session.email, bioDraft);
    setEditingBio(false);
    setBioTick((t) => t + 1);
    showToast('Bio updated.', 'success');
  }

  const unlockCount = receipts.filter((r) => r.kind !== 'chat').length;
  const chatCount = receipts.filter((r) => r.kind === 'chat').length;

  return (
    <section className="page-section">
      <div className="reading-wrap">
        <div className="profile-top" style={{ alignItems: 'flex-start' }}>
          <div className="profile-top-id" style={{ alignItems: 'flex-start', flex: 1 }}>
            <UserAvatar seed={session.email} size={60} label={session.displayName} />
            <div style={{ minWidth: 0, flex: 1 }}>
              {editingName ? (
                <form className="inline-name-form" onSubmit={submitDisplayName}>
                  <input
                    type="text"
                    className="input inline-name-input"
                    value={nameDraft}
                    maxLength={40}
                    autoFocus
                    aria-label="Display name"
                    onChange={(e) => {
                      setNameDraft(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setEditingName(false);
                      setNameError(null);
                    }}
                  >
                    Cancel
                  </button>
                  {nameError && (
                    <span className="field-error" style={{ width: '100%' }}>
                      {nameError}
                    </span>
                  )}
                </form>
              ) : (
                <div className="profile-name-row">
                  <h1 className="profile-top-name" style={{ fontSize: 22 }}>
                    {session.displayName}
                  </h1>
                  <button
                    type="button"
                    className="profile-edit-btn"
                    onClick={startEditingName}
                    aria-label="Edit display name"
                    title="Edit display name"
                  >
                    <Pencil size={13} aria-hidden="true" />
                  </button>
                </div>
              )}

              {editingBio ? (
                <form className="inline-bio-form" onSubmit={submitBio}>
                  <textarea
                    className="textarea inline-bio-input"
                    rows={2}
                    maxLength={240}
                    value={bioDraft}
                    autoFocus
                    placeholder="Add a short bio so readers know what you write or teach..."
                    onChange={(e) => setBioDraft(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save bio
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setEditingBio(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="profile-bio-row">
                  {savedBio ? (
                    <>
                      <p className="profile-bio">{savedBio}</p>
                      <button
                        type="button"
                        className="profile-edit-btn"
                        onClick={startEditingBio}
                        aria-label="Edit bio"
                        title="Edit bio"
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="profile-add-bio-btn"
                      onClick={startEditingBio}
                    >
                      Add a short bio
                    </button>
                  )}
                </div>
              )}

              <p className="profile-stats-inline tabular">
                <b>{myPieces.length}</b> {myPieces.length === 1 ? 'published piece' : 'published pieces'}
                <span>·</span>
                <b>{unlockCount}</b> unlocked
                <span>·</span>
                <b>{chatCount}</b> {chatCount === 1 ? 'chat' : 'chats'}
              </p>
            </div>
          </div>

          <Link to="/publish" className="btn btn-primary btn-sm">
            <Plus size={14} aria-hidden="true" />
            New piece
          </Link>
        </div>

        <div className="filter-row" role="tablist" aria-label="Profile sections" style={{ marginBottom: 18 }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'published'}
            className={`filter-tab${tab === 'published' ? ' active' : ''}`}
            onClick={() => setTab('published')}
          >
            Published {myPieces.length}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'reading'}
            className={`filter-tab${tab === 'reading' ? ' active' : ''}`}
            onClick={() => setTab('reading')}
          >
            Reading {receipts.length}
          </button>
        </div>

        {!isOnline && myPieces.length === 0 && receipts.length === 0 ? (
          <OfflineState onRetry={() => void loadProfileData()} />
        ) : loading ? (
          <LoadingState lines={2} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadProfileData()} />
        ) : tab === 'published' ? (
          myPieces.length === 0 ? (
            <EmptyState
              title="No published pieces yet"
              message="Pieces you publish appear on your public author profile so readers can browse all your work."
              action={
                <Link to="/publish" className="btn btn-primary">
                  Publish your first piece
                </Link>
              }
            />
          ) : (
            <div className="piece-feed">
              {myPieces.map((piece) => (
                <Link
                  key={piece.id}
                  to={`/piece/${encodeURIComponent(piece.id)}`}
                  className="piece-row"
                >
                  <div className="piece-row-body">
                    <h2 className="piece-row-title">{piece.title}</h2>
                    <div className="piece-row-meta">
                      <span>{piece.category}</span>
                      <span>·</span>
                      <span className="tabular">
                        {piece.sectionCount} {piece.sectionCount === 1 ? 'section' : 'sections'}
                      </span>
                    </div>
                  </div>
                  <div className="piece-row-right">
                    <span className="price-tag tabular" style={{ fontSize: 14 }}>
                      From {formatShannonsAsCredits(piece.startingPrice)}
                    </span>
                    <span className="piece-row-free">First section free</span>
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : receipts.length === 0 ? (
          <EmptyState
            title="No reading activity yet"
            message="Sections you unlock and chats you finish will show up here."
            action={
              <Link to="/explore" className="btn btn-primary">
                Explore pieces
              </Link>
            }
          />
        ) : (
          <div>
            <div className="receipt-list">
              {receipts.slice(0, 10).map((item) => {
                const isChat = item.kind === 'chat';
                return (
                  <Link
                    key={item.id}
                    to={`/receipts/${encodeURIComponent(item.id)}`}
                    className="receipt-row"
                  >
                    <div className="receipt-row-left">
                      <div className="receipt-kind-icon" aria-hidden="true">
                        {isChat ? <MessageSquare size={15} /> : <BookOpen size={15} />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="receipt-row-title">{item.title}</div>
                        <div className="receipt-row-meta tabular">
                          {isChat ? 'Chat' : 'Unlock'} · {formatShortDate(item.createdAt)} ·{' '}
                          {formatTimeOfDay(item.createdAt)}
                        </div>
                      </div>
                    </div>
                    <span className="price-tag tabular" style={{ fontSize: 14, whiteSpace: 'nowrap' }}>
                      {formatShannonsAsCredits(item.totalShannons)}
                    </span>
                  </Link>
                );
              })}
            </div>
            {receipts.length > 10 && (
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <Link to="/receipts" className="btn btn-ghost btn-sm">
                  View all receipts
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

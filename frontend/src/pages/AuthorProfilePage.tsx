import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil } from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { PieceSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { UserAvatar } from '../components/UserAvatar';
import { formatShannonsAsCredits } from '../utils/credits';
import { getPublicAuthorBio, saveBio } from '../utils/identity';

export function AuthorProfilePage() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const { session, isOnline, showToast } = useApp();

  const decodedName = name ? decodeURIComponent(name).trim() : '';
  const isMe =
    Boolean(session) &&
    session!.displayName.trim().toLowerCase() === decodedName.toLowerCase();

  const [pieces, setPieces] = useState<PieceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState('');
  const [bioTick, setBioTick] = useState(0);

  const loadAuthorWorks = useCallback(
    async (signal?: AbortSignal) => {
      if (!decodedName) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const all = await api.listPieces(undefined, signal);
        const target = decodedName.toLowerCase();
        setPieces(all.filter((p) => p.publisher.trim().toLowerCase() === target));
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(isAppError(err) ? err.userMessage : 'We couldn’t load this author’s pieces.');
      } finally {
        setLoading(false);
      }
    },
    [decodedName],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadAuthorWorks(controller.signal);
    return () => controller.abort();
  }, [loadAuthorWorks]);

  if (!decodedName) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <EmptyState
            title="Author not found"
            message="This profile link doesn’t point to an author."
            action={
              <Link to="/explore" className="btn btn-primary">
                Explore pieces
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  const displayAuthorName = pieces[0]?.publisher ?? decodedName;
  const avatarSeed = isMe && session ? session.email : displayAuthorName;
  const totalSections = pieces.reduce((sum, p) => sum + p.sectionCount, 0);
  const categories = Array.from(new Set(pieces.map((p) => p.category)));
  const bio = getPublicAuthorBio(displayAuthorName, session);
  void bioTick;

  function startEditBio() {
    setBioDraft(bio);
    setEditingBio(true);
  }

  function handleSaveBio(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    saveBio(session.email, bioDraft);
    setEditingBio(false);
    setBioTick((t) => t + 1);
    showToast('Bio updated.', 'success');
  }

  return (
    <section className="page-section">
      <div className="reading-wrap">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ marginLeft: -12, marginBottom: 16 }}
          onClick={() => navigate(-1)}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back
        </button>

        <div className="profile-top" style={{ alignItems: 'flex-start' }}>
          <div className="profile-top-id" style={{ alignItems: 'flex-start' }}>
            <UserAvatar seed={avatarSeed} size={60} label={displayAuthorName} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <h1 className="profile-top-name" style={{ fontSize: 22 }}>
                {displayAuthorName}
              </h1>

              {editingBio && isMe ? (
                <form className="inline-bio-form" onSubmit={handleSaveBio}>
                  <textarea
                    className="textarea inline-bio-input"
                    rows={2}
                    maxLength={240}
                    value={bioDraft}
                    autoFocus
                    placeholder="Write a short bio about what you write or teach..."
                    onChange={(e) => setBioDraft(e.target.value)}
                  />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save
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
                  <p className="profile-bio">{bio}</p>
                  {isMe && (
                    <button
                      type="button"
                      className="profile-edit-btn"
                      onClick={startEditBio}
                      aria-label="Edit bio"
                      title="Edit bio"
                    >
                      <Pencil size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              <p className="profile-stats-inline tabular">
                <b>{pieces.length}</b> {pieces.length === 1 ? 'piece' : 'pieces'}
                <span>·</span>
                <b>{totalSections}</b> {totalSections === 1 ? 'section' : 'sections'}
                {categories.length > 0 && (
                  <>
                    <span>·</span>
                    <span>{categories.join(', ')}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {isMe && (
            <Link to="/publish" className="btn btn-primary btn-sm">
              New piece
            </Link>
          )}
        </div>

        {!isOnline && pieces.length === 0 ? (
          <OfflineState onRetry={() => void loadAuthorWorks()} />
        ) : loading ? (
          <LoadingState lines={2} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadAuthorWorks()} />
        ) : pieces.length === 0 ? (
          <EmptyState
            title="No published pieces yet"
            message={`${displayAuthorName} hasn’t published any pieces yet.`}
            action={
              <Link to="/explore" className="btn btn-secondary">
                Explore other pieces
              </Link>
            }
          />
        ) : (
          <div>
            <div style={{ marginBottom: 12 }}>
              <span className="quiet" style={{ fontSize: 13 }}>
                Published works
              </span>
            </div>
            <div className="piece-feed">
              {pieces.map((piece) => (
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
          </div>
        )}
      </div>
    </section>
  );
}

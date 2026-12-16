import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Lock,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import { unlockSection } from '../services/unlock';
import type { AuthSession, PieceDetail, PieceProof, PieceSection } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { formatLongDate, formatShannonsAsCredits } from '../utils/credits';
import { renderArticleBody } from '../utils/articleFormat';
import { authorPath } from '../utils/identity';
import { UserAvatar } from '../components/UserAvatar';
import '../styles/reading.css';

// Stand-in text for the blurred preview of a locked section. The real text never leaves the server before payment.
const TEASER_TEXT =
  'Keep reading to see what comes next in this section. The rest of the text opens with one tap, and you only pay for the parts you choose to read. Pick up right where you left off and carry on to the end of the piece whenever you are ready.';

export function PiecePage() {
  const { id } = useParams<{ id: string }>();
  const {
    session,
    isOnline,
    requireReadyAccount,
    openChatStart,
    openCredit,
    openSignIn,
    showToast,
  } = useApp();

  const [piece, setPiece] = useState<PieceDetail | null>(null);
  const [proof, setProof] = useState<PieceProof | null>(null);
  const [proofOpen, setProofOpen] = useState(false);
  const proofContainerRef = useRef<HTMLDivElement | null>(null);
  const tocRef = useRef<HTMLDetailsElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [justUnlockedId, setJustUnlockedId] = useState<string | null>(null);
  const [unlockError, setUnlockError] = useState<{ sectionId: string; message: string } | null>(
    null,
  );

  const loadPiece = useCallback(
    async (signal?: AbortSignal) => {
      if (!id) return;
      setLoading(true);
      setError(null);
      setNotFound(false);
      setProofOpen(false);
      try {
        const [data, proofData] = await Promise.all([
          api.getPiece(id, signal),
          api.getPieceProof(id, signal).catch(() => null),
        ]);
        setPiece(data);
        setProof(proofData);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (isAppError(err) && err.code === 'NOT_FOUND') {
          setNotFound(true);
        } else {
          setError(isAppError(err) ? err.userMessage : 'We couldn’t load this piece right now.');
        }
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (!proofOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (proofContainerRef.current && !proofContainerRef.current.contains(e.target as Node)) {
        setProofOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProofOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [proofOpen]);

  useEffect(() => {
    const controller = new AbortController();
    void loadPiece(controller.signal);
    return () => controller.abort();
  }, [loadPiece, session?.email]);

  const executeUnlock = useCallback(
    async (section: PieceSection, activeSession: AuthSession) => {
      setUnlockError(null);
      setUnlockingId(section.id);
      try {
        const result = await unlockSection(section.id, activeSession.email);
        setPiece((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            sections: prev.sections.map((s) =>
              s.id === section.id
                ? { ...s, unlocked: true, body: result.section.body }
                : s,
            ),
          };
        });
        setJustUnlockedId(section.id);
        if (!result.alreadyUnlocked) {
          showToast(`Unlocked · ${formatShannonsAsCredits(section.priceShannons)}`, 'success');
        }
      } catch (err) {
        if (isAppError(err)) {
          if (err.code === 'INSUFFICIENT_BALANCE') {
            openCredit();
            return;
          }
          if (err.code === 'UNAUTHENTICATED') {
            openSignIn((nextSess) => executeUnlock(section, nextSess));
            return;
          }
          setUnlockError({ sectionId: section.id, message: err.userMessage });
        } else {
          setUnlockError({
            sectionId: section.id,
            message: 'We couldn’t complete that. Try again.',
          });
        }
      } finally {
        setUnlockingId(null);
      }
    },
    [openCredit, openSignIn, showToast],
  );

  function handleUnlockTap(section: PieceSection) {
    if (!isOnline) {
      setUnlockError({
        sectionId: section.id,
        message: 'You’re offline. Check your connection and try again.',
      });
      return;
    }
    requireReadyAccount((activeSession) => executeUnlock(section, activeSession));
  }

  function handleChatTap() {
    if (!piece) return;
    if (!isOnline) {
      showToast('You’re offline. Check your connection and try again.', 'warning');
      return;
    }
    requireReadyAccount(() => {
      openChatStart(piece);
    });
  }

  function jumpToSection(sectionId: string) {
    if (tocRef.current) tocRef.current.open = false;
    document.getElementById(`sec-${sectionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (!isOnline && !piece) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <OfflineState onRetry={() => void loadPiece()} />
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

  if (notFound) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <EmptyState
            title="Piece not found"
            message="This piece may have been removed or the link may be incorrect."
            action={
              <Link to="/explore" className="btn btn-primary">
                Browse pieces
              </Link>
            }
          />
        </div>
      </section>
    );
  }

  if (error || !piece) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <ErrorState
            message={error ?? 'We couldn’t load this piece right now.'}
            onRetry={() => void loadPiece()}
          />
        </div>
      </section>
    );
  }

  const firstLockedIdx = piece.sections.findIndex((s) => !s.unlocked);

  return (
    <article className="page-section">
      <div className="reading-wrap">
        <Link
          to="/explore"
          className="btn btn-ghost btn-sm"
          style={{ marginLeft: -12, marginBottom: 14 }}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          Back to Explore
        </Link>

        <header className="piece-header">
          <div className="piece-meta-row">
            <span className="meta-label">{piece.category}</span>
            <span className="quiet" style={{ fontSize: 13 }}>·</span>
            <span className="quiet" style={{ fontSize: 13 }}>
              {piece.sections.length} {piece.sections.length === 1 ? 'section' : 'sections'}
            </span>
            {proof?.anchored && (
              <>
                <span className="quiet" style={{ fontSize: 13 }}>·</span>
                <div className="verified-wrap" ref={proofContainerRef}>
                  <button
                    type="button"
                    className="verified-trigger"
                    aria-expanded={proofOpen}
                    onClick={() => setProofOpen((prev) => !prev)}
                  >
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>Verified original</span>
                  </button>

                  {proofOpen && (
                    <div className="verified-popover" role="dialog" aria-label="Original verification">
                      <p className="verified-popover-text">
                        {proof.anchoredAt
                          ? `This exact text was saved with a public timestamp on ${formatLongDate(proof.anchoredAt)}.`
                          : 'This exact text was saved with a public timestamp.'}
                      </p>
                      {proof.explorerUrl && (
                        <a
                          href={proof.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="verified-proof-link"
                        >
                          <span>View proof</span>
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <h1 className="h1-page">{piece.title}</h1>
          {piece.description && <p className="piece-description">{piece.description}</p>}

          <div className="piece-author-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <Link to={authorPath(piece.publisher)} aria-label={`View ${piece.publisher}'s profile`}>
                <UserAvatar
                  seed={
                    session &&
                    session.displayName.trim().toLowerCase() === piece.publisher.trim().toLowerCase()
                      ? session.email
                      : piece.publisher
                  }
                  size={38}
                  label={piece.publisher}
                />
              </Link>
              <div className="piece-author-info">
                <span className="piece-author-name">
                  <Link to={authorPath(piece.publisher)} className="author-link">
                    {piece.publisher}
                  </Link>
                  <span className="quiet" style={{ fontSize: 13 }}>·</span>
                  {piece.publisherOnline ? (
                    <span className="meta-status-live">
                      <span className="live-dot live-dot-pulse" aria-hidden="true" />
                      Available now
                    </span>
                  ) : (
                    <span className="quiet" style={{ fontSize: 13 }}>Away</span>
                  )}
                </span>
                <span className="piece-author-rate tabular">
                  {formatShannonsAsCredits(piece.chatRateShannons)} per minute · first minute free
                </span>
              </div>
            </div>

            <button type="button" className="btn btn-secondary" onClick={handleChatTap}>
              <MessageSquare size={15} aria-hidden="true" />
              {piece.chatLabel}
            </button>
          </div>
        </header>

        {piece.sections.length > 1 && (
          <details className="toc" ref={tocRef}>
            <summary className="toc-summary">
              <span>Sections</span>
              <span className="toc-summary-right">
                {piece.sections.filter((s) => s.unlocked).length} of {piece.sections.length} open
                <ChevronDown size={16} className="toc-chevron" aria-hidden="true" />
              </span>
            </summary>
            <ol className="toc-list">
              {piece.sections.map((s, i) => (
                <li key={s.id}>
                  <button type="button" className="toc-item" onClick={() => jumpToSection(s.id)}>
                    <span className="toc-num tabular">{i + 1}</span>
                    <span>{s.title}</span>
                    <span className="toc-state tabular">
                      {s.isFree ? 'Free' : s.unlocked ? 'Unlocked' : formatShannonsAsCredits(s.priceShannons)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </details>
        )}

        {piece.sections.length === 0 ? (
          <EmptyState
            title="No sections yet"
            message="This piece doesn’t have any readable sections right now."
          />
        ) : (
          <div>
            {piece.sections.map((section, idx) => {
              if (section.unlocked && section.body !== undefined) {
                const isFresh = justUnlockedId === section.id;
                return (
                  <section
                    key={section.id}
                    id={`sec-${section.id}`}
                    className={`section-block${isFresh ? ' just-unlocked' : ''}`}
                    aria-labelledby={`sec-heading-${section.id}`}
                  >
                    <div className="section-kicker">
                      <span>Section {idx + 1}</span>
                      <span>·</span>
                      {section.isFree ? (
                        <span>Free</span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            color: 'var(--accent)',
                          }}
                        >
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Unlocked
                        </span>
                      )}
                    </div>
                    <h2 id={`sec-heading-${section.id}`} className="section-heading">
                      {section.title}
                    </h2>
                    <div className="prose">{renderArticleBody(section.body)}</div>
                  </section>
                );
              }

              // Locked section: show ONLY title and price, never any content or blur.
              const isNext = idx === firstLockedIdx;
              const isUnlocking = unlockingId === section.id;
              const priceLabel = formatShannonsAsCredits(section.priceShannons);
              const errForSection =
                unlockError && unlockError.sectionId === section.id ? unlockError.message : null;

              if (isNext) {
                return (
                  <div key={section.id} id={`sec-${section.id}`} className="teaser">
                    <div className="section-kicker">
                      <Lock size={12} aria-hidden="true" />
                      <span>Section {idx + 1}</span>
                    </div>
                    <h2 className="section-heading">{section.title}</h2>
                    <div className="teaser-fade" aria-hidden="true">
                      <p className="teaser-text">{TEASER_TEXT}</p>
                    </div>
                    <div className="teaser-cta">
                      <button
                        type="button"
                        className="btn btn-primary btn-lg"
                        disabled={unlockingId !== null}
                        onClick={() => handleUnlockTap(section)}
                      >
                        {isUnlocking ? 'Unlocking…' : `Continue · ${priceLabel}`}
                      </button>
                      <span className="quiet teaser-note">One tap. Pay only for what you read.</span>
                    </div>
                    {errForSection && (
                      <div className="inline-error-bar" role="alert">
                        <span>{errForSection}</span>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => handleUnlockTap(section)}
                        >
                          <RefreshCw size={13} aria-hidden="true" />
                          Try again
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={section.id} id={`sec-${section.id}`}>
                  <div className={`locked-card${isNext ? ' next-up' : ''}`}>
                    <div className="locked-card-info">
                      <div className="section-kicker" style={{ marginBottom: 2 }}>
                        <Lock size={12} aria-hidden="true" />
                        <span>Section {idx + 1}</span>
                      </div>
                      <h2 className="locked-card-title">{section.title}</h2>
                      <div className="locked-card-price tabular">{priceLabel}</div>
                    </div>

                    <button
                      type="button"
                      className={isNext ? 'btn btn-primary btn-lg' : 'btn btn-secondary'}
                      disabled={unlockingId !== null}
                      onClick={() => handleUnlockTap(section)}
                    >
                      {isUnlocking ? 'Unlocking…' : `Read on · ${priceLabel}`}
                    </button>
                  </div>

                  {errForSection && (
                    <div className="inline-error-bar" role="alert">
                      <span>{errForSection}</span>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => handleUnlockTap(section)}
                      >
                        <RefreshCw size={13} aria-hidden="true" />
                        Try again
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </article>
  );
}

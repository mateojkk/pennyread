import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Lock } from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { PieceSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { formatShannonsAsCredits } from '../utils/credits';

export function LandingPage() {
  const { isOnline } = useApp();
  const [pieces, setPieces] = useState<PieceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeatured = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listPieces(undefined, signal);
      setPieces(list);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(isAppError(err) ? err.userMessage : 'We couldn’t load featured pieces right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadFeatured(controller.signal);
    return () => controller.abort();
  }, [loadFeatured]);

  const firstPiece = pieces[0];
  const primaryReadHref = firstPiece ? `/piece/${encodeURIComponent(firstPiece.id)}` : '/explore';

  return (
    <div>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">Pay per section, never per month</p>
            <h1 className="h1-editorial">Read what you want. Talk to the person who wrote it.</h1>
            <p className="lead">
              Every piece starts free with no sign-in. Unlock the next section with a single tap, or
              chat live with the author or tutor by the minute, with a spending limit you choose.
            </p>
            <div className="hero-actions">
              <Link to={primaryReadHref} className="btn btn-primary btn-lg">
                Start reading free
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link to="/publish" className="btn btn-secondary btn-lg">
                Publish a piece
              </Link>
            </div>
            <div className="hero-proof">
              <span>First section always free</span>
              <span>·</span>
              <span>No subscriptions</span>
              <span>·</span>
              <span>Receipts for every tap</span>
            </div>
          </div>

          <div className="hero-preview" aria-label="Reading view overview">
            <div className="hero-preview-meta">
              <span className="badge badge-accent">{firstPiece?.category ?? 'Essays'}</span>
              <span>Section 1 · Free</span>
            </div>
            <h2 className="hero-preview-title">
              {firstPiece?.title ?? 'Clear ideas, sold one section at a time'}
            </h2>
            <p className="hero-preview-prose">
              Open a piece and read the opening straight away, with no account needed. When you want to
              keep going, unlock the next section in one tap and carry on reading without leaving
              the page.
            </p>
            <div className="hero-preview-gate">
              <div>
                <div className="hero-preview-next-label">Up next</div>
                <div className="hero-preview-next-title">Section 2</div>
              </div>
              <Link to={primaryReadHref} className="btn btn-primary">
                <Lock size={14} aria-hidden="true" />
                Read on · {firstPiece ? formatShannonsAsCredits(firstPiece.startingPrice) : '1 credit'}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-band">
        <div className="wrap">
          <div className="band-header">
            <div>
              <p className="eyebrow">How it works</p>
              <h2 className="h2-section">Three quiet steps from opening a piece to asking a question</h2>
            </div>
          </div>
          <div className="steps-grid">
            <article className="card step-card">
              <div className="step-num">01</div>
              <h3>Start reading free</h3>
              <p>
                Every essay and study guide opens immediately. Read Section 1 in full before you
                ever sign in or spend a credit.
              </p>
            </article>
            <article className="card step-card">
              <div className="step-num">02</div>
              <h3>Unlock in one tap</h3>
              <p>
                Tap Read on to open the next section from your credit balance. No checkout forms, no
                popups, and no subscriptions to cancel later.
              </p>
            </article>
            <article className="card step-card">
              <div className="step-num">03</div>
              <h3>Chat when you need more</h3>
              <p>
                Message the author or tutor live. Your first minute is free, you set your own
                spending limit up front, and you can stop at any moment.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="landing-band muted-band">
        <div className="wrap">
          <div className="split-grid">
            <div className="card">
              <p className="eyebrow">For readers &amp; learners</p>
              <h2 className="h2-section">Only pay for what you actually use</h2>
              <ul className="benefit-list">
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Read the opening section of every piece free, with no account required.</span>
                </li>
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>See exact whole-credit prices before every unlock and every live chat.</span>
                </li>
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Set a strict spending limit before chatting, with an always-visible End chat button.</span>
                </li>
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Get a clear, itemised receipt for every section and every conversation.</span>
                </li>
              </ul>
            </div>

            <div className="card">
              <p className="eyebrow">For writers &amp; tutors</p>
              <h2 className="h2-section">Earn directly from your work and time</h2>
              <ul className="benefit-list">
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Paste your writing, split it into sections, and price each part in minutes.</span>
                </li>
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Watch earnings and reader unlocks appear live on your dashboard.</span>
                </li>
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Answer reader questions in live per-minute sessions when you are available.</span>
                </li>
                <li>
                  <Check size={16} className="benefit-check" aria-hidden="true" />
                  <span>Keep readers engaged without asking them for a monthly commitment.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-band" style={{ borderBottom: 'none' }}>
        <div className="wrap">
          <div className="band-header">
            <div>
              <p className="eyebrow">Featured reading</p>
              <h2 className="h2-section">Start a piece right now</h2>
            </div>
            <Link to="/explore" className="btn btn-secondary">
              Browse all pieces
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {!isOnline && pieces.length === 0 ? (
            <OfflineState onRetry={() => void loadFeatured()} />
          ) : loading ? (
            <LoadingState lines={2} />
          ) : error ? (
            <ErrorState message={error} onRetry={() => void loadFeatured()} />
          ) : pieces.length === 0 ? (
            <EmptyState
              title="No pieces published yet"
              message="Publish the first essay or set of study notes and share it with readers."
              action={
                <Link to="/publish" className="btn btn-primary">
                  Publish a piece
                </Link>
              }
            />
          ) : (
            <div className="pieces-grid">
              {pieces.slice(0, 4).map((piece) => (
                <Link
                  key={piece.id}
                  to={`/piece/${encodeURIComponent(piece.id)}`}
                  className="card card-interactive piece-card"
                >
                  <div className="piece-card-top">
                    <span className="badge badge-accent">{piece.category}</span>
                    <span className="quiet" style={{ fontSize: 13 }}>
                      {piece.sectionCount} {piece.sectionCount === 1 ? 'section' : 'sections'}
                    </span>
                  </div>
                  <h3 className="piece-card-title">{piece.title}</h3>
                  <p className="piece-card-by">By {piece.publisher}</p>
                  <div className="piece-card-footer">
                    <span>First section free</span>
                    <span className="price-tag tabular">
                      From {formatShannonsAsCredits(piece.startingPrice)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

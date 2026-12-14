import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Moon, Play, Sun } from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { PieceSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { formatShannonsAsCredits } from '../utils/credits';
import { GrassHillsCanvas } from '../components/landing/GrassHillsCanvas';
import { HeroInteractiveBoard } from '../components/landing/HeroInteractiveBoard';
import { UseCaseCards } from '../components/landing/UseCaseCards';

const MARQUEE_ITEMS = [
  'Academics',
  'Essays',
  'Exam Notes',
  'Independent Writers',
  'Live Tutoring',
  'One-Tap Reading',
  'Spending Limits',
  'Clear Receipts',
];

export function LandingPage() {
  const { isOnline, session, theme, toggleTheme, openAccount } = useApp();

  const [pieces, setPieces] = useState<PieceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pointerNorm = useRef({ x: 0.5, y: 0.5, active: false });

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

  function onHeroPointerMove(e: React.PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    pointerNorm.current = {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
      active: true,
    };
  }

  function onHeroPointerLeave() {
    pointerNorm.current.active = false;
  }

  const firstPiece = pieces[0];
  const primaryReadHref = firstPiece ? `/piece/${encodeURIComponent(firstPiece.id)}` : '/explore';
  const startPrice = firstPiece ? formatShannonsAsCredits(firstPiece.startingPrice) : '1 credit';
  const startReadingLink = session ? primaryReadHref : '/login';
  const startReadingState = session ? undefined : { from: primaryReadHref };
  const publishLink = session ? '/publish' : '/login';
  const publishState = session ? undefined : { from: '/publish' };
  const initials = session?.displayName?.trim().charAt(0) || session?.email?.charAt(0) || 'R';
  const themeLabel = theme === 'dark' ? 'Light mode' : 'Dark mode';

  return (
    <div className="glp-root">
      {/* 1. Royal-Blue Hero with Draggable Board & Cursor-Driven WebGL Grass Hills */}
      <section
        className="glp-hero"
        onPointerMove={onHeroPointerMove}
        onPointerLeave={onHeroPointerLeave}
      >
        <header className="glp-nav">
          <div className="glp-nav-left">
            <Link to="/" className="glp-brand" aria-label="Pennyread home">
              Pennyread
            </Link>
            <nav className="glp-nav-links" aria-label="Landing navigation">
              <a href="#use-cases">Use cases</a>
              <a href="#featured">Featured</a>
            </nav>
          </div>

          <div className="glp-nav-right">
            <button
              type="button"
              className="glp-nav-icon-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${themeLabel.toLowerCase()}`}
              title={themeLabel}
            >
              {theme === 'dark' ? (
                <Sun size={16} aria-hidden="true" />
              ) : (
                <Moon size={16} aria-hidden="true" />
              )}
            </button>

            {session ? (
              <>
                <Link to="/explore" className="glp-nav-btn glp-nav-btn-solid">
                  Open app
                </Link>
                <button
                  type="button"
                  className="glp-nav-avatar-btn"
                  onClick={openAccount}
                  aria-label="Open account menu"
                >
                  {initials}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="glp-nav-btn glp-nav-btn-outline">
                  Log in
                </Link>
                <Link
                  to={startReadingLink}
                  state={startReadingState}
                  className="glp-nav-btn glp-nav-btn-solid"
                >
                  Start reading
                </Link>
              </>
            )}
          </div>
        </header>

        <div className="glp-hero-copy">
          <h1 className="glp-serif-h1 glp-enter glp-enter-1">
            Read what you want,
            <br />
            pay by the section
          </h1>

          <p className="glp-hero-sub glp-enter glp-enter-2">
            Open any essay or study guide and read the first section free. Keep going with one tap,
            or talk live with the person behind the work.
          </p>

          <div className="glp-hero-actions glp-enter glp-enter-3">
            <Link
              to={startReadingLink}
              state={startReadingState}
              className="glp-hero-cta-dark"
            >
              Start reading free
            </Link>
            <Link to={publishLink} state={publishState} className="glp-hero-cta-link">
              <Play size={12} aria-hidden="true" />
              <span>Publish a piece</span>
            </Link>
          </div>
        </div>

        {/* Tilting & Draggable Product Window behind the Grass Hills */}
        <HeroInteractiveBoard
          pointerNorm={pointerNorm}
          pieceTitle={firstPiece?.title ?? 'Intro to Macroeconomics: Exam Notes'}
          startPrice={startPrice}
        />

        {/* Cursor-Driven WebGL Chroma-Keyed Grass Hills */}
        <div className="glp-grass-layer" aria-hidden="true">
          <GrassHillsCanvas pointerNorm={pointerNorm} />
        </div>

        {/* Marquee Strip over the Grass */}
        <div className="glp-marquee-wrap" aria-label="What you can read and do on Pennyread">
          <div className="glp-marquee-track">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <span key={`${item}-${idx}`} className="glp-marquee-item">
                <BookOpen size={15} aria-hidden="true" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 2. White Use Cases Section with 3 Interactive Deep-Navy Grass Cards */}
      <UseCaseCards />

      {/* 3. Live Featured Pieces Section */}
      <section id="featured" className="glp-featured-section">
        <div className="glp-uc-inner">
          <div className="glp-uc-header">
            <h2 className="glp-serif-h2">
              Start reading
              <br />
              right now
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'flex-start' }}>
              <p className="glp-uc-lead" style={{ margin: 0 }}>
                Every piece opens straight into Section 1 with no sign-in. See how pay-per-section
                reading feels.
              </p>
              <Link to="/explore" className="glp-explore-link">
                <span>Browse all pieces</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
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
            <div className="glp-pieces-grid">
              {pieces.slice(0, 4).map((piece) => (
                <Link
                  key={piece.id}
                  to={`/piece/${encodeURIComponent(piece.id)}`}
                  className="glp-piece-card"
                >
                  <div className="piece-card-top">
                    <span className="meta-label">{piece.category}</span>
                    <span className="quiet" style={{ fontSize: 13 }}>
                      {piece.sectionCount} {piece.sectionCount === 1 ? 'section' : 'sections'}
                    </span>
                  </div>
                  <h3 className="glp-piece-title">{piece.title}</h3>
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

      <footer className="glp-footer">
        <div className="glp-footer-dots" aria-hidden="true" />
        <div className="glp-uc-inner glp-footer-inner">
          <div className="glp-footer-cta">
            <h2 className="glp-footer-h2">
              Start reading free,
              <br />
              or publish your next piece
            </h2>
            <div className="glp-footer-cta-actions">
              <Link
                to={startReadingLink}
                state={startReadingState}
                className="glp-nav-btn glp-nav-btn-solid"
              >
                Start reading free
              </Link>
              <Link
                to={publishLink}
                state={publishState}
                className="glp-nav-btn glp-nav-btn-outline"
              >
                Publish a piece
              </Link>
            </div>
          </div>

          <div className="glp-footer-grid">
            <div className="glp-footer-brand-col">
              <Link to="/" className="glp-footer-brand">
                Pennyread
              </Link>
              <p className="glp-footer-desc">
                Read essays and study guides one section at a time, and talk directly with writers
                and tutors without subscriptions.
              </p>
            </div>

            <div className="glp-footer-col">
              <div className="glp-footer-col-title">Reading</div>
              <Link to="/explore">Explore pieces</Link>
              <Link to={primaryReadHref}>Read Section 1 free</Link>
              <Link to="/receipts">Your receipts</Link>
            </div>

            <div className="glp-footer-col">
              <div className="glp-footer-col-title">Publishing</div>
              <Link to="/publish">Publish a piece</Link>
              <Link to="/dashboard">Publisher dashboard</Link>
            </div>

            <div className="glp-footer-col">
              <div className="glp-footer-col-title">Overview</div>
              <a href="#use-cases">Use cases</a>
              <a href="#featured">Featured reading</a>
              <Link to="/login">{session ? 'Open app' : 'Log in'}</Link>
            </div>
          </div>

          <div className="glp-footer-bottom">
            <span>Pennyread</span>
            <span className="glp-footer-status">
              <span className="live-dot live-dot-pulse" aria-hidden="true" />
              <span>Open for reading</span>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

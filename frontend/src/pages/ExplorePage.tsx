import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { Category, PieceSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { formatShannonsAsCredits } from '../utils/credits';

export function ExplorePage() {
  const { isOnline } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [pieces, setPieces] = useState<PieceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (category: string, signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [cats, list] = await Promise.all([
        api.listCategories(signal),
        api.listPieces(category === 'all' ? undefined : category, signal),
      ]);
      setCategories(cats);
      setPieces(list);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(isAppError(err) ? err.userMessage : 'We couldn’t load pieces right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadData(selectedCategory, controller.signal);
    return () => controller.abort();
  }, [loadData, selectedCategory]);

  return (
    <section className="page-section">
      <div className="wrap">
        <p className="eyebrow">Explore</p>
        <h1 className="h1-page">Choose something to read</h1>
        <p className="muted" style={{ margin: '10px 0 0', fontSize: 16 }}>
          Every piece opens with a free first section. Read at your own pace.
        </p>

        <div className="filter-row" role="tablist" aria-label="Filter by category">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            className={`filter-tab${selectedCategory === 'all' ? ' active' : ''}`}
            onClick={() => setSelectedCategory('all')}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              className={`filter-tab${selectedCategory === cat.id ? ' active' : ''}`}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {!isOnline && pieces.length === 0 ? (
          <OfflineState onRetry={() => void loadData(selectedCategory)} />
        ) : loading ? (
          <LoadingState lines={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadData(selectedCategory)} />
        ) : pieces.length === 0 ? (
          <EmptyState
            title="Nothing in this category yet"
            message={
              selectedCategory === 'all'
                ? 'Be the first to publish a piece on Pennyread.'
                : 'Try another category or publish a new piece here.'
            }
            action={
              selectedCategory !== 'all' ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSelectedCategory('all')}
                >
                  Show all pieces
                </button>
              ) : (
                <Link to="/publish" className="btn btn-primary">
                  Publish a piece
                </Link>
              )
            }
          />
        ) : (
          <div className="pieces-grid">
            {pieces.map((piece) => (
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
                <h2 className="piece-card-title">{piece.title}</h2>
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
  );
}

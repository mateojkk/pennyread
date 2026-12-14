import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { Category, PieceSummary } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { formatShannonsAsCredits } from '../utils/credits';
import { authorPath } from '../utils/identity';

export function ExplorePage() {
  const { isOnline } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [query, setQuery] = useState('');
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

  const visiblePieces = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pieces;
    return pieces.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.publisher.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [pieces, query]);

  return (
    <section className="page-section">
      <div className="wrap">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
            marginBottom: 22,
          }}
        >
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Every piece opens with a free first section. Pay only if you read on.
          </p>
          <Link to="/publish" className="btn btn-primary btn-sm">
            <Plus size={14} aria-hidden="true" />
            Publish a piece
          </Link>
        </div>

        <div className="board-toolbar">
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

          <input
            type="search"
            className="board-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pieces…"
            aria-label="Search pieces"
          />
        </div>

        {!isOnline && pieces.length === 0 ? (
          <OfflineState onRetry={() => void loadData(selectedCategory)} />
        ) : loading ? (
          <LoadingState lines={3} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadData(selectedCategory)} />
        ) : visiblePieces.length === 0 ? (
          <EmptyState
            title={query.trim() ? 'No matching pieces' : 'Nothing in this category yet'}
            message={
              query.trim()
                ? 'Try another search term or clear your filter.'
                : selectedCategory === 'all'
                  ? 'Be the first to publish a piece on Pennyread.'
                  : 'Try another category or publish a new piece here.'
            }
            action={
              query.trim() ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setQuery('')}
                >
                  Clear search
                </button>
              ) : selectedCategory !== 'all' ? (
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
          <div className="piece-feed">
            {visiblePieces.map((piece) => (
              <div key={piece.id} className="piece-row">
                <div className="piece-row-body">
                  <Link
                    to={`/piece/${encodeURIComponent(piece.id)}`}
                    className="piece-row-title-link"
                  >
                    <h2 className="piece-row-title">{piece.title}</h2>
                  </Link>
                  <div className="piece-row-meta">
                    <Link to={authorPath(piece.publisher)} className="author-link">
                      {piece.publisher}
                    </Link>
                    <span>·</span>
                    <span>{piece.category}</span>
                    <span>·</span>
                    <span className="tabular">
                      {piece.sectionCount} {piece.sectionCount === 1 ? 'section' : 'sections'}
                    </span>
                  </div>
                </div>
                <Link
                  to={`/piece/${encodeURIComponent(piece.id)}`}
                  className="piece-row-right"
                >
                  <span className="price-tag tabular" style={{ fontSize: 14 }}>
                    From {formatShannonsAsCredits(piece.startingPrice)}
                  </span>
                  <span className="piece-row-free">First section free</span>
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

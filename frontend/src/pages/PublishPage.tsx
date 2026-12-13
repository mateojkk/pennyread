import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Lock,
  Plus,
  Scissors,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { Category } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import {
  creditsToShannons,
  DEFAULT_SECTION_PRICE_CREDITS,
  formatCredits,
} from '../utils/credits';

interface DraftSection {
  uid: string;
  title: string;
  body: string;
  priceCredits: number;
}

function makeUid() {
  return `sec-${Math.random().toString(36).slice(2, 9)}`;
}

function splitFullTextIntoSections(raw: string): DraftSection[] {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // Split by explicit --- divider or markdown headings (# Title) first
  let chunks: string[];
  if (/^#{1,3}\s+/m.test(normalized)) {
    chunks = normalized
      .split(/(?=^#{1,3}\s+)/m)
      .map((c) => c.trim())
      .filter(Boolean);
  } else if (/^-{3,}$/m.test(normalized)) {
    chunks = normalized
      .split(/^-{3,}$/m)
      .map((c) => c.trim())
      .filter(Boolean);
  } else {
    // Group paragraphs into balanced sections (2 paragraphs per section if many, else 1 per section)
    const paras = normalized
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (paras.length <= 5) {
      chunks = paras;
    } else {
      chunks = [];
      for (let i = 0; i < paras.length; i += 2) {
        chunks.push(paras.slice(i, i + 2).join('\n\n'));
      }
    }
  }

  return chunks.map((chunk, idx) => {
    const lines = chunk.split('\n');
    const first = lines[0]?.trim() ?? '';
    if (/^#{1,3}\s+/.test(first) && lines.length > 1) {
      return {
        uid: makeUid(),
        title: first.replace(/^#{1,3}\s+/, '').trim(),
        body: lines.slice(1).join('\n').trim(),
        priceCredits: idx === 0 ? 0 : DEFAULT_SECTION_PRICE_CREDITS,
      };
    }
    return {
      uid: makeUid(),
      title: `Section ${idx + 1}`,
      body: chunk,
      priceCredits: idx === 0 ? 0 : DEFAULT_SECTION_PRICE_CREDITS,
    };
  });
}

export function PublishPage() {
  const { isOnline, requireReadyAccount, showToast } = useApp();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('essays');
  const [description, setDescription] = useState('');

  const [pasteBuffer, setPasteBuffer] = useState('');
  const [sections, setSections] = useState<DraftSection[]>([
    { uid: makeUid(), title: 'Opening', body: '', priceCredits: 0 },
    { uid: makeUid(), title: 'Part 2', body: '', priceCredits: DEFAULT_SECTION_PRICE_CREDITS },
  ]);

  const [formError, setFormError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadCategories = useCallback(async (signal?: AbortSignal) => {
    setLoadingCats(true);
    setCatError(null);
    try {
      const list = await api.listCategories(signal);
      setCategories(list);
      if (list.length > 0) {
        setCategory((cur) => (list.some((c) => c.id === cur) ? cur : list[0].id));
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setCatError(isAppError(err) ? err.userMessage : 'We couldn’t load categories right now.');
    } finally {
      setLoadingCats(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadCategories(controller.signal);
    return () => controller.abort();
  }, [loadCategories]);

  function handleSplitPaste() {
    const split = splitFullTextIntoSections(pasteBuffer);
    if (split.length === 0) {
      setFormError('Paste your text first to split it into sections.');
      return;
    }
    setSections(split);
    setPasteBuffer('');
    setFormError(null);
    showToast(`Split into ${split.length} ${split.length === 1 ? 'section' : 'sections'}.`);
  }

  function updateSection(uid: string, patch: Partial<DraftSection>) {
    setSections((prev) => prev.map((s) => (s.uid === uid ? { ...s, ...patch } : s)));
  }

  function moveSection(index: number, direction: -1 | 1) {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= sections.length) return;
    setSections((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy.map((sec, idx) => ({
        ...sec,
        priceCredits: idx === 0 ? 0 : Math.max(1, sec.priceCredits || DEFAULT_SECTION_PRICE_CREDITS),
      }));
    });
  }

  function addSection() {
    setSections((prev) => [
      ...prev,
      {
        uid: makeUid(),
        title: `Section ${prev.length + 1}`,
        body: '',
        priceCredits: prev.length === 0 ? 0 : DEFAULT_SECTION_PRICE_CREDITS,
      },
    ]);
  }

  function removeSection(uid: string) {
    if (sections.length <= 1) return;
    setSections((prev) =>
      prev
        .filter((s) => s.uid !== uid)
        .map((sec, idx) => ({
          ...sec,
          priceCredits: idx === 0 ? 0 : Math.max(1, sec.priceCredits || DEFAULT_SECTION_PRICE_CREDITS),
        })),
    );
  }

  function goToStep2() {
    if (!title.trim()) {
      setFormError('Give your piece a title.');
      return;
    }
    setFormError(null);
    setStep(2);
  }

  function goToStep3() {
    if (sections.length === 0) {
      setFormError('Add at least one section.');
      return;
    }
    for (let i = 0; i < sections.length; i += 1) {
      if (!sections[i].title.trim() || !sections[i].body.trim()) {
        setFormError(`Section ${i + 1} needs both a title and text.`);
        return;
      }
      if (i > 0 && (!Number.isInteger(sections[i].priceCredits) || sections[i].priceCredits < 1)) {
        setFormError(`Section ${i + 1} needs a whole-credit price of at least 1 credit.`);
        return;
      }
    }
    setFormError(null);
    setStep(3);
  }

  function handlePublishClick() {
    if (!isOnline) {
      setFormError('You’re offline. Check your connection and try again.');
      return;
    }
    setFormError(null);
    requireReadyAccount(async () => {
      setPublishing(true);
      try {
        const res = await api.createPiece({
          title: title.trim(),
          category,
          description: description.trim(),
          sections: sections.map((s, idx) => ({
            title: s.title.trim(),
            body: s.body.trim(),
            isFree: idx === 0,
            priceShannons: idx === 0 ? '0' : creditsToShannons(s.priceCredits),
          })),
        });
        setPublishedId(res.id);
        showToast('Your piece is live.', 'success');
      } catch (err) {
        setFormError(
          isAppError(err) ? err.userMessage : 'We couldn’t publish your piece right now. Try again.',
        );
      } finally {
        setPublishing(false);
      }
    });
  }

  const shareUrl = publishedId
    ? `${window.location.origin}/piece/${encodeURIComponent(publishedId)}`
    : '';

  async function handleCopyShareLink() {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      showToast('Couldn’t copy the link.', 'error');
    }
  }

  function resetForm() {
    setPublishedId(null);
    setStep(1);
    setTitle('');
    setDescription('');
    setPasteBuffer('');
    setSections([
      { uid: makeUid(), title: 'Opening', body: '', priceCredits: 0 },
      { uid: makeUid(), title: 'Part 2', body: '', priceCredits: DEFAULT_SECTION_PRICE_CREDITS },
    ]);
    setFormError(null);
  }

  if (!isOnline && categories.length === 0) {
    return (
      <section className="page-section">
        <div className="wrap">
          <OfflineState onRetry={() => void loadCategories()} />
        </div>
      </section>
    );
  }

  if (loadingCats) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <LoadingState lines={2} />
        </div>
      </section>
    );
  }

  if (catError) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <ErrorState message={catError} onRetry={() => void loadCategories()} />
        </div>
      </section>
    );
  }

  if (categories.length === 0) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <EmptyState
            title="Publishing isn’t available right now"
            message="No categories are available to publish under yet. Try again in a moment."
            action={
              <button type="button" className="btn btn-secondary" onClick={() => void loadCategories()}>
                Try again
              </button>
            }
          />
        </div>
      </section>
    );
  }

  if (publishedId) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
          <div className="card" style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--accent)' }}>
              <CheckCircle2 size={24} aria-hidden="true" />
              <span style={{ fontWeight: 500, fontSize: 14 }}>Published</span>
            </div>
            <h1 className="h1-page" style={{ fontSize: 30 }}>
              {title}
            </h1>
            <p className="muted" style={{ margin: 0 }}>
              Your piece is ready to share. Readers can open the first section immediately for free.
            </p>

            <div className="field">
              <label htmlFor="share-link-input" className="field-label">
                Shareable link
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="share-link-input"
                  type="text"
                  readOnly
                  className="input mono"
                  style={{ fontSize: 13 }}
                  value={shareUrl}
                />
                <button type="button" className="btn btn-secondary" onClick={handleCopyShareLink}>
                  {copiedLink ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                  {copiedLink ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, paddingTop: 6 }}>
              <Link to={`/piece/${encodeURIComponent(publishedId)}`} className="btn btn-primary">
                View piece
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link to="/dashboard" className="btn btn-secondary">
                Open dashboard
              </Link>
              <button type="button" className="btn btn-ghost" onClick={resetForm}>
                Publish another
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const selectedCategoryName =
    categories.find((c) => c.id === category)?.name ?? category;
  const totalPieceCredits = sections.reduce(
    (sum, s, idx) => sum + (idx === 0 ? 0 : Math.max(0, s.priceCredits)),
    0,
  );

  return (
    <section className="page-section">
      <div className="wrap">
        <p className="eyebrow">Publish</p>
        <h1 className="h1-page">Share your writing in sections</h1>
        <p className="muted" style={{ margin: '8px 0 0', fontSize: 15 }}>
          The opening section is always free. Set a whole-credit price for each later section.
        </p>

        <div className="stepper" aria-label="Publishing steps">
          <span className={`stepper-item${step === 1 ? ' active' : step > 1 ? ' done' : ''}`}>
            1. Details
          </span>
          <span className={`stepper-item${step === 2 ? ' active' : step > 2 ? ' done' : ''}`}>
            2. Sections
          </span>
          <span className={`stepper-item${step === 3 ? ' active' : ''}`}>
            3. Review &amp; publish
          </span>
        </div>

        {formError && (
          <div className="inline-error-bar" role="alert" style={{ marginBottom: 18 }}>
            <span>{formError}</span>
          </div>
        )}

        {step === 1 && (
          <div className="card" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="field">
              <label htmlFor="pub-title" className="field-label">
                Title
              </label>
              <input
                id="pub-title"
                type="text"
                className="input"
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Organic Chemistry: Reaction Mechanisms"
              />
            </div>

            <div className="field">
              <label htmlFor="pub-category" className="field-label">
                Category
              </label>
              <select
                id="pub-category"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="pub-desc" className="field-label">
                Short description
              </label>
              <textarea
                id="pub-desc"
                className="textarea"
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Tell readers what this piece covers and who it helps."
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={goToStep2}>
                Next: Sections
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="publish-split-layout">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <label htmlFor="paste-full" className="field-label">
                    Paste full text to split quickly
                  </label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleSplitPaste}
                    disabled={!pasteBuffer.trim()}
                  >
                    <Scissors size={14} aria-hidden="true" />
                    Split into sections
                  </button>
                </div>
                <textarea
                  id="paste-full"
                  className="textarea"
                  value={pasteBuffer}
                  onChange={(e) => setPasteBuffer(e.target.value)}
                  placeholder="Paste your entire essay or notes here. Separate sections with headings (# Heading), a line with ---, or blank lines."
                />
              </div>

              {sections.map((sec, idx) => (
                <div key={sec.uid} className="publish-section-card">
                  <div className="publish-section-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="badge badge-accent">Section {idx + 1}</span>
                      {idx === 0 && <span className="badge">Always free</span>}
                    </div>
                    <div className="publish-section-controls">
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        aria-label={`Move section ${idx + 1} up`}
                      >
                        <ArrowUp size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={idx === sections.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        aria-label={`Move section ${idx + 1} down`}
                      >
                        <ArrowDown size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={sections.length <= 1}
                        onClick={() => removeSection(sec.uid)}
                        aria-label={`Remove section ${idx + 1}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: idx === 0 ? '1fr' : '1fr 140px', gap: 10 }}>
                    <div className="field">
                      <label htmlFor={`sec-title-${sec.uid}`} className="field-label">
                        Section title
                      </label>
                      <input
                        id={`sec-title-${sec.uid}`}
                        type="text"
                        className="input"
                        value={sec.title}
                        onChange={(e) => updateSection(sec.uid, { title: e.target.value })}
                      />
                    </div>
                    {idx > 0 && (
                      <div className="field">
                        <label htmlFor={`sec-price-${sec.uid}`} className="field-label">
                          Price (credits)
                        </label>
                        <input
                          id={`sec-price-${sec.uid}`}
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          className="input tabular"
                          value={sec.priceCredits}
                          onChange={(e) =>
                            updateSection(sec.uid, {
                              priceCredits: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                            })
                          }
                        />
                      </div>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`sec-body-${sec.uid}`} className="field-label">
                      Text
                    </label>
                    <textarea
                      id={`sec-body-${sec.uid}`}
                      className="textarea"
                      value={sec.body}
                      onChange={(e) => updateSection(sec.uid, { body: e.target.value })}
                      placeholder="Write or paste this section’s content…"
                    />
                  </div>
                </div>
              ))}

              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                    <ArrowLeft size={15} aria-hidden="true" />
                    Back
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={addSection}>
                    <Plus size={15} aria-hidden="true" />
                    Add section
                  </button>
                </div>

                <button type="button" className="btn btn-primary" onClick={goToStep3}>
                  Next: Review
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <aside className="card" aria-label="Reader preview">
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12 }}>
                Reader preview
              </div>
              <div style={{ marginBottom: 14 }}>
                <span className="badge badge-accent">{selectedCategoryName}</span>
                <h2 className="h2-section" style={{ fontSize: 22, marginTop: 8 }}>
                  {title || 'Untitled piece'}
                </h2>
                {description && (
                  <p className="muted" style={{ fontSize: 14, margin: '6px 0 0' }}>
                    {description}
                  </p>
                )}
              </div>

              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {sections.map((sec, idx) =>
                  idx === 0 ? (
                    <div key={sec.uid}>
                      <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--accent)', marginBottom: 4 }}>
                        Section 1 · Free
                      </div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontSize: 18, fontWeight: 500, marginBottom: 6 }}>
                        {sec.title || 'Section 1'}
                      </div>
                      <p style={{ fontFamily: 'var(--font-serif)', fontSize: 15, lineHeight: 1.6, color: 'var(--ink-secondary)', margin: 0, whiteSpace: 'pre-wrap' }}>
                        {sec.body.trim()
                          ? sec.body.trim().slice(0, 260) + (sec.body.trim().length > 260 ? '…' : '')
                          : 'Your opening section will be fully readable here with no sign-in.'}
                      </p>
                    </div>
                  ) : (
                    <div
                      key={sec.uid}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border)',
                        background: 'var(--bg)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Lock size={11} aria-hidden="true" />
                          Section {idx + 1}
                        </div>
                        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 16, fontWeight: 500 }}>
                          {sec.title || `Section ${idx + 1}`}
                        </div>
                      </div>
                      <span className="price-tag tabular" style={{ fontSize: 13 }}>
                        {formatCredits(sec.priceCredits)}
                      </span>
                    </div>
                  ),
                )}
              </div>
            </aside>
          </div>
        )}

        {step === 3 && (
          <div className="card" style={{ maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <span className="badge badge-accent">{selectedCategoryName}</span>
              <h2 className="h2-section" style={{ marginTop: 10 }}>
                {title}
              </h2>
              {description && (
                <p className="muted" style={{ margin: '8px 0 0', fontSize: 15 }}>
                  {description}
                </p>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '16px 0' }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                Sections ({sections.length}) · Full piece {formatCredits(totalPieceCredits)}
              </div>
              {sections.map((sec, idx) => (
                <div key={sec.uid} className="list-row">
                  <div>
                    <span className="quiet" style={{ fontSize: 13, marginRight: 8 }}>
                      {idx + 1}.
                    </span>
                    <span style={{ fontWeight: 500 }}>{sec.title}</span>
                  </div>
                  <span className="tabular" style={{ fontSize: 14, fontWeight: 500, color: idx === 0 ? 'var(--accent)' : 'var(--ink)' }}>
                    {idx === 0 ? 'Free' : formatCredits(sec.priceCredits)}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setStep(2)}>
                <ArrowLeft size={15} aria-hidden="true" />
                Edit sections
              </button>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                disabled={publishing}
                onClick={handlePublishClick}
              >
                {publishing ? 'Publishing…' : 'Publish piece'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bold,
  Check,
  CheckCircle2,
  Code,
  Copy,
  Eye,
  FileInput,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Lock,
  Minus,
  PenLine,
  Plus,
  Quote,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../services/api';
import { isAppError } from '../services/errors';
import type { Category } from '../types/models';
import { useApp } from '../context/AppContext';
import { EmptyState, ErrorState, LoadingState, OfflineState } from '../components/StateViews';
import { CustomSelect } from '../components/CustomSelect';
import { UserAvatar } from '../components/UserAvatar';
import {
  creditsToShannons,
  DEFAULT_SECTION_PRICE_CREDITS,
  formatCredits,
} from '../utils/credits';
import { countWords, estimateReadMinutes, renderArticleBody } from '../utils/articleFormat';

interface DraftSection {
  uid: string;
  title: string;
  body: string;
  priceCredits: number;
}

interface SavedDraft {
  title: string;
  category: string;
  description: string;
  sections: DraftSection[];
  updatedAt: number;
}

const DRAFT_STORAGE_KEY = 'pennyread.publishDraft.v1';

function makeUid() {
  return `sec-${Math.random().toString(36).slice(2, 9)}`;
}

function defaultSections(): DraftSection[] {
  return [
    { uid: makeUid(), title: 'Opening', body: '', priceCredits: 0 },
    { uid: makeUid(), title: 'Part 2', body: '', priceCredits: DEFAULT_SECTION_PRICE_CREDITS },
  ];
}

function loadSavedDraft(): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDraft>;
    if (!Array.isArray(parsed.sections) || parsed.sections.length === 0) return null;
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      category: typeof parsed.category === 'string' ? parsed.category : 'essays',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      sections: parsed.sections.map((s, idx) => ({
        uid: typeof s.uid === 'string' ? s.uid : makeUid(),
        title: typeof s.title === 'string' ? s.title : `Section ${idx + 1}`,
        body: typeof s.body === 'string' ? s.body : '',
        priceCredits:
          idx === 0
            ? 0
            : Math.max(1, Math.floor(Number(s.priceCredits) || DEFAULT_SECTION_PRICE_CREDITS)),
      })),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function splitFullTextIntoSections(raw: string): DraftSection[] {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  let chunks: string[];
  if (/^#{1,2}\s+/m.test(normalized)) {
    chunks = normalized
      .split(/(?=^#{1,2}\s+)/m)
      .map((c) => c.trim())
      .filter(Boolean);
  } else if (/^-{3,}$/m.test(normalized)) {
    chunks = normalized
      .split(/^-{3,}$/m)
      .map((c) => c.trim())
      .filter(Boolean);
  } else {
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
    if (/^#{1,2}\s+/.test(first) && lines.length > 1) {
      return {
        uid: makeUid(),
        title: first.replace(/^#{1,2}\s+/, '').trim(),
        body: lines.slice(1).join('\n').trim(),
        priceCredits: idx === 0 ? 0 : DEFAULT_SECTION_PRICE_CREDITS,
      };
    }
    return {
      uid: makeUid(),
      title: idx === 0 ? 'Opening' : `Section ${idx + 1}`,
      body: chunk,
      priceCredits: idx === 0 ? 0 : DEFAULT_SECTION_PRICE_CREDITS,
    };
  });
}

type FormatAction =
  | 'bold'
  | 'italic'
  | 'heading'
  | 'quote'
  | 'ul'
  | 'ol'
  | 'code'
  | 'link'
  | 'divider';

function autoSizeTextarea(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = `${Math.max(180, el.scrollHeight)}px`;
}

export function PublishPage() {
  const { session, isOnline, requireReadyAccount, showToast } = useApp();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  const initialDraft = useRef<SavedDraft | null>(loadSavedDraft()).current;

  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [previewUnlocked, setPreviewUnlocked] = useState(false);

  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [category, setCategory] = useState(initialDraft?.category ?? 'essays');
  const [description, setDescription] = useState(initialDraft?.description ?? '');
  const [sections, setSections] = useState<DraftSection[]>(
    initialDraft?.sections ?? defaultSections(),
  );
  const [activeSectionUid, setActiveSectionUid] = useState<string>(
    initialDraft?.sections?.[0]?.uid ?? '',
  );
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(initialDraft?.updatedAt ?? null);

  const [importOpen, setImportOpen] = useState(false);
  const [pasteBuffer, setPasteBuffer] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const sectionCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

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

  // Auto-save draft locally
  const hasDraftContent =
    title.trim().length > 0 ||
    description.trim().length > 0 ||
    sections.some((s) => s.body.trim().length > 0);

  useEffect(() => {
    if (publishedId) return;
    const timer = window.setTimeout(() => {
      if (!hasDraftContent) {
        try {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // Ignore
        }
        setLastSavedAt(null);
        return;
      }
      const now = Date.now();
      const payload: SavedDraft = {
        title,
        category,
        description,
        sections,
        updatedAt: now,
      };
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
        setLastSavedAt(now);
      } catch {
        // Ignore quota errors
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [category, description, hasDraftContent, publishedId, sections, title]);

  // Keep textarea heights fitted when returning to Write mode
  useEffect(() => {
    if (mode !== 'write') return;
    requestAnimationFrame(() => {
      Object.values(textareaRefs.current).forEach(autoSizeTextarea);
    });
  }, [mode, sections.length]);

  function updateSection(uid: string, patch: Partial<DraftSection>) {
    setSections((prev) => prev.map((s) => (s.uid === uid ? { ...s, ...patch } : s)));
  }

  function applyPriceToAllPaid(priceCredits: number) {
    const safe = Math.max(1, Math.min(100, Math.floor(priceCredits)));
    setSections((prev) =>
      prev.map((sec, idx) => (idx === 0 ? sec : { ...sec, priceCredits: safe })),
    );
    showToast(`Set all paid sections to ${formatCredits(safe)}.`);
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
        priceCredits:
          idx === 0 ? 0 : Math.max(1, sec.priceCredits || DEFAULT_SECTION_PRICE_CREDITS),
      }));
    });
  }

  function addSection(afterIndex?: number) {
    const nextUid = makeUid();
    setSections((prev) => {
      const insertAt = afterIndex !== undefined ? afterIndex + 1 : prev.length;
      const copy = [...prev];
      copy.splice(insertAt, 0, {
        uid: nextUid,
        title: `Section ${insertAt + 1}`,
        body: '',
        priceCredits: insertAt === 0 ? 0 : DEFAULT_SECTION_PRICE_CREDITS,
      });
      return copy.map((sec, idx) => ({
        ...sec,
        priceCredits:
          idx === 0 ? 0 : Math.max(1, sec.priceCredits || DEFAULT_SECTION_PRICE_CREDITS),
      }));
    });
    setActiveSectionUid(nextUid);
    requestAnimationFrame(() => {
      sectionCardRefs.current[nextUid]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      textareaRefs.current[nextUid]?.focus();
    });
  }

  function removeSection(uid: string) {
    if (sections.length <= 1) return;
    setSections((prev) =>
      prev
        .filter((s) => s.uid !== uid)
        .map((sec, idx) => ({
          ...sec,
          priceCredits:
            idx === 0 ? 0 : Math.max(1, sec.priceCredits || DEFAULT_SECTION_PRICE_CREDITS),
        })),
    );
  }

  function jumpToSection(uid: string) {
    setActiveSectionUid(uid);
    if (mode !== 'write') {
      setMode('write');
      requestAnimationFrame(() => {
        sectionCardRefs.current[uid]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else {
      sectionCardRefs.current[uid]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function applyFormat(uid: string, action: FormatAction) {
    const el = textareaRefs.current[uid];
    const sec = sections.find((s) => s.uid === uid);
    if (!sec) return;

    const text = sec.body;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const selected = text.slice(start, end);

    let nextText = text;
    let nextSelStart = start;
    let nextSelEnd = end;

    if (action === 'bold') {
      const inner = selected || 'bold text';
      nextText = `${text.slice(0, start)}**${inner}**${text.slice(end)}`;
      nextSelStart = start + 2;
      nextSelEnd = start + 2 + inner.length;
    } else if (action === 'italic') {
      const inner = selected || 'italic text';
      nextText = `${text.slice(0, start)}*${inner}*${text.slice(end)}`;
      nextSelStart = start + 1;
      nextSelEnd = start + 1 + inner.length;
    } else if (action === 'code') {
      if (selected.includes('\n')) {
        const block = `\n\`\`\`\n${selected}\n\`\`\`\n`;
        nextText = `${text.slice(0, start)}${block}${text.slice(end)}`;
        nextSelStart = start + 5;
        nextSelEnd = start + 5 + selected.length;
      } else {
        const inner = selected || 'code';
        nextText = `${text.slice(0, start)}\`${inner}\`${text.slice(end)}`;
        nextSelStart = start + 1;
        nextSelEnd = start + 1 + inner.length;
      }
    } else if (action === 'link') {
      const label = selected || 'link text';
      const insertion = `[${label}](https://)`;
      nextText = `${text.slice(0, start)}${insertion}${text.slice(end)}`;
      nextSelStart = start + label.length + 3;
      nextSelEnd = start + insertion.length - 1;
    } else if (action === 'divider') {
      const prefix = start > 0 && !text.slice(0, start).endsWith('\n\n') ? '\n\n' : '';
      const insertion = `${prefix}---\n\n`;
      nextText = `${text.slice(0, start)}${insertion}${text.slice(end)}`;
      nextSelStart = start + insertion.length;
      nextSelEnd = nextSelStart;
    } else {
      // Line-prefixed block formats (heading, quote, ul, ol)
      const lineStart = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
      const lineEndIdx = text.indexOf('\n', end);
      const blockEnd = lineEndIdx === -1 ? text.length : lineEndIdx;
      const block = text.slice(lineStart, blockEnd) || (action === 'heading' ? 'Subheading' : 'List item');
      const lines = block.split('\n');

      const transformed = lines
        .map((line, i) => {
          const clean = line.replace(/^(#{1,3}\s+|>\s+|[-*]\s+|\d+\.\s+)/, '');
          if (action === 'heading') return `## ${clean}`;
          if (action === 'quote') return `> ${clean}`;
          if (action === 'ul') return `- ${clean}`;
          return `${i + 1}. ${clean}`;
        })
        .join('\n');

      nextText = `${text.slice(0, lineStart)}${transformed}${text.slice(blockEnd)}`;
      nextSelStart = lineStart;
      nextSelEnd = lineStart + transformed.length;
    }

    updateSection(uid, { body: nextText });
    requestAnimationFrame(() => {
      const target = textareaRefs.current[uid];
      if (!target) return;
      autoSizeTextarea(target);
      target.focus();
      target.setSelectionRange(nextSelStart, nextSelEnd);
    });
  }

  function handleSplitAtCursor(uid: string, idx: number) {
    const el = textareaRefs.current[uid];
    const sec = sections[idx];
    if (!sec) return;

    const pos = el?.selectionStart ?? sec.body.length;
    const before = sec.body.slice(0, pos).trimEnd();
    const after = sec.body.slice(pos).trimStart();

    if (!before || !after) {
      showToast('Place your cursor inside the text where you want the next section to start.');
      return;
    }

    const nextUid = makeUid();
    setSections((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], body: before };
      copy.splice(idx + 1, 0, {
        uid: nextUid,
        title: `Section ${idx + 2}`,
        body: after,
        priceCredits: DEFAULT_SECTION_PRICE_CREDITS,
      });
      return copy;
    });
    setActiveSectionUid(nextUid);
    showToast(`Split into Section ${idx + 2}.`);
    requestAnimationFrame(() => {
      Object.values(textareaRefs.current).forEach(autoSizeTextarea);
      sectionCardRefs.current[nextUid]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>, uid: string) {
    if (e.metaKey || e.ctrlKey) {
      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        applyFormat(uid, 'bold');
      } else if (key === 'i') {
        e.preventDefault();
        applyFormat(uid, 'italic');
      } else if (key === 'k') {
        e.preventDefault();
        applyFormat(uid, 'link');
      }
    }
  }

  function handleImportSplit() {
    const split = splitFullTextIntoSections(pasteBuffer);
    if (split.length === 0) {
      showToast('Paste your article text first to split it into sections.', 'warning');
      return;
    }
    setSections(split);
    setActiveSectionUid(split[0].uid);
    setPasteBuffer('');
    setImportOpen(false);
    setFormError(null);
    showToast(`Imported and split into ${split.length} ${split.length === 1 ? 'section' : 'sections'}.`);
  }

  function validateBeforePublish(): string | null {
    if (!title.trim()) {
      return 'Give your piece a title before publishing.';
    }
    if (sections.length === 0) {
      return 'Add at least one section.';
    }
    for (let i = 0; i < sections.length; i += 1) {
      if (!sections[i].title.trim() || !sections[i].body.trim()) {
        return `Section ${i + 1} needs both a title and text.`;
      }
      if (i > 0 && (!Number.isInteger(sections[i].priceCredits) || sections[i].priceCredits < 1)) {
        return `Section ${i + 1} needs a whole-credit price of at least 1 credit.`;
      }
    }
    return null;
  }

  function handleOpenReview() {
    const problem = validateBeforePublish();
    if (problem) {
      setFormError(problem);
      setMode('write');
      return;
    }
    setFormError(null);
    setReviewOpen(true);
  }

  function handlePublishConfirm() {
    if (!isOnline) {
      setFormError('You’re offline. Check your connection and try again.');
      setReviewOpen(false);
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
        try {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // Ignore
        }
        setReviewOpen(false);
        setPublishedId(res.id);
        showToast('Your piece is live.', 'success');
      } catch (err) {
        setReviewOpen(false);
        setFormError(
          isAppError(err) ? err.userMessage : 'We couldn’t publish your piece right now. Try again.',
        );
      } finally {
        setPublishing(false);
      }
    });
  }

  function handleClearDraft() {
    setTitle('');
    setDescription('');
    const fresh = defaultSections();
    setSections(fresh);
    setActiveSectionUid(fresh[0].uid);
    setFormError(null);
    setLastSavedAt(null);
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
    showToast('Draft cleared.');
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

  function resetAfterPublish() {
    setPublishedId(null);
    setMode('write');
    setTitle('');
    setDescription('');
    const fresh = defaultSections();
    setSections(fresh);
    setActiveSectionUid(fresh[0].uid);
    setFormError(null);
    setLastSavedAt(null);
  }

  if (!isOnline && categories.length === 0) {
    return (
      <section className="page-section">
        <div className="reading-wrap">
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--accent)' }}>
              <CheckCircle2 size={20} aria-hidden="true" />
              <span style={{ fontSize: 13 }}>Published</span>
            </div>
            <h1 className="piece-header-title-preview">{title}</h1>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              Your piece is live. Readers can read the opening section free right away.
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
                  {copiedLink ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copiedLink ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 6 }}>
              <Link to={`/piece/${encodeURIComponent(publishedId)}`} className="btn btn-primary">
                View piece
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/earnings" className="btn btn-secondary">
                View earnings
              </Link>
              <button type="button" className="btn btn-ghost" onClick={resetAfterPublish}>
                Write another
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const selectedCatObj = categories.find((c) => c.id === category);
  const selectedCategoryName = selectedCatObj?.name ?? category;
  const totalWords = sections.reduce((sum, s) => sum + countWords(s.body), 0);
  const totalReadMins = estimateReadMinutes(totalWords);
  const totalPieceCredits = sections.reduce(
    (sum, s, idx) => sum + (idx === 0 ? 0 : Math.max(0, s.priceCredits)),
    0,
  );
  const authorDisplayName = session?.displayName ?? 'You';
  const authorAvatarSeed = session?.email ?? 'writer';

  return (
    <section className="page-section studio-page">
      <div className="reading-wrap">
        {/* Studio Action Bar */}
        <div className="studio-bar">
          <div className="studio-bar-left">
            <div className="settings-chip-row" role="tablist" aria-label="Editor view">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'write'}
                className={`settings-chip${mode === 'write' ? ' active' : ''}`}
                onClick={() => setMode('write')}
              >
                <PenLine size={13} aria-hidden="true" />
                Write
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'preview'}
                className={`settings-chip${mode === 'preview' ? ' active' : ''}`}
                onClick={() => setMode('preview')}
              >
                <Eye size={13} aria-hidden="true" />
                Preview
              </button>
            </div>

            <span className="studio-meta tabular">
              {totalWords > 0
                ? `${totalWords} ${totalWords === 1 ? 'word' : 'words'} · ${totalReadMins} min read`
                : 'Empty draft'}
              {lastSavedAt ? ' · Draft saved' : ''}
            </span>
          </div>

          <div className="studio-bar-right">
            {hasDraftContent && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClearDraft}
                title="Clear draft"
              >
                <RotateCcw size={13} aria-hidden="true" />
                Clear
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setImportOpen(true)}
            >
              <FileInput size={14} aria-hidden="true" />
              Import text
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleOpenReview}
            >
              Publish
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>

        {formError && (
          <div className="inline-error-bar" role="alert" style={{ marginBottom: 18 }}>
            <span>{formError}</span>
          </div>
        )}

        {mode === 'write' ? (
          <div className="studio-canvas">
            {/* Editorial Document Header */}
            <div className="studio-doc-head">
              <div className="studio-doc-top-meta">
                <div style={{ width: 220, maxWidth: '100%' }}>
                  <CustomSelect
                    id="pub-category"
                    value={category}
                    onChange={setCategory}
                    options={categories.map((cat) => ({
                      value: cat.id,
                      label: cat.name,
                      hint: cat.chatLabel,
                    }))}
                  />
                </div>
                <span className="quiet tabular" style={{ fontSize: 13 }}>
                  {sections.length} {sections.length === 1 ? 'section' : 'sections'}
                  {totalPieceCredits > 0 ? ` · Full piece ${formatCredits(totalPieceCredits)}` : ' · Free'}
                </span>
              </div>

              <input
                id="pub-title"
                type="text"
                className="studio-title-input"
                maxLength={140}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Title your piece..."
                aria-label="Piece title"
              />

              <textarea
                id="pub-desc"
                rows={2}
                className="studio-subtitle-input"
                maxLength={1000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a short subtitle or summary for readers..."
                aria-label="Short description"
              />
            </div>

            {/* Section Outline Strip */}
            <div className="studio-outline" aria-label="Section outline">
              {sections.map((sec, idx) => (
                <button
                  key={sec.uid}
                  type="button"
                  className={`studio-outline-chip${activeSectionUid === sec.uid ? ' active' : ''}`}
                  onClick={() => jumpToSection(sec.uid)}
                >
                  <span className="studio-outline-num">{idx + 1}</span>
                  <span className="studio-outline-label">
                    {sec.title.trim() || `Section ${idx + 1}`}
                  </span>
                  <span className="studio-outline-price tabular">
                    {idx === 0 ? 'Free' : `${sec.priceCredits}c`}
                  </span>
                </button>
              ))}
              <button
                type="button"
                className="studio-outline-add"
                onClick={() => addSection()}
              >
                <Plus size={13} aria-hidden="true" />
                Add section
              </button>
            </div>

            {/* Section Editors */}
            <div className="studio-sections">
              {sections.map((sec, idx) => {
                const secWords = countWords(sec.body);
                const secMins = estimateReadMinutes(secWords);
                const isFree = idx === 0;

                return (
                  <div
                    key={sec.uid}
                    ref={(el) => {
                      sectionCardRefs.current[sec.uid] = el;
                    }}
                    className={`studio-section-card${activeSectionUid === sec.uid ? ' active' : ''}`}
                    onFocusCapture={() => setActiveSectionUid(sec.uid)}
                  >
                    <div className="studio-section-head">
                      <div className="studio-section-kicker">
                        <span>Section {idx + 1}</span>
                        <span>·</span>
                        {isFree ? (
                          <span style={{ color: 'var(--accent)' }}>Free opening</span>
                        ) : (
                          <div className="studio-price-stepper">
                            <button
                              type="button"
                              className="studio-step-btn"
                              disabled={sec.priceCredits <= 1}
                              onClick={() =>
                                updateSection(sec.uid, {
                                  priceCredits: Math.max(1, sec.priceCredits - 1),
                                })
                              }
                              aria-label={`Decrease section ${idx + 1} price`}
                            >
                              <Minus size={12} aria-hidden="true" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              className="studio-price-input tabular"
                              aria-label={`Section ${idx + 1} price in credits`}
                              value={sec.priceCredits}
                              onChange={(e) => {
                                const digits = e.target.value.replace(/[^\d]/g, '');
                                const val = Math.min(100, Math.max(1, Number.parseInt(digits || '1', 10)));
                                updateSection(sec.uid, { priceCredits: val });
                              }}
                            />
                            <span className="studio-price-unit">
                              {sec.priceCredits === 1 ? 'credit' : 'credits'}
                            </span>
                            <button
                              type="button"
                              className="studio-step-btn"
                              disabled={sec.priceCredits >= 100}
                              onClick={() =>
                                updateSection(sec.uid, {
                                  priceCredits: Math.min(100, sec.priceCredits + 1),
                                })
                              }
                              aria-label={`Increase section ${idx + 1} price`}
                            >
                              <Plus size={12} aria-hidden="true" />
                            </button>
                            {sections.length > 2 && (
                              <button
                                type="button"
                                className="studio-apply-all-btn"
                                onClick={() => applyPriceToAllPaid(sec.priceCredits)}
                              >
                                Apply to all
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="publish-section-controls">
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          aria-label={`Move section ${idx + 1} up`}
                          title="Move up"
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === sections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          aria-label={`Move section ${idx + 1} down`}
                          title="Move down"
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={sections.length <= 1}
                          onClick={() => removeSection(sec.uid)}
                          aria-label={`Remove section ${idx + 1}`}
                          title="Delete section"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <input
                      id={`sec-title-${sec.uid}`}
                      type="text"
                      className="studio-sec-title-input"
                      maxLength={140}
                      value={sec.title}
                      onChange={(e) => updateSection(sec.uid, { title: e.target.value })}
                      placeholder={isFree ? 'Opening section heading...' : `Section ${idx + 1} heading...`}
                      aria-label={`Section ${idx + 1} title`}
                    />

                    {/* Rich Formatting Toolbar */}
                    <div className="studio-toolbar" role="toolbar" aria-label={`Formatting tools for section ${idx + 1}`}>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'bold')}
                        title="Bold (Ctrl/Cmd + B)"
                        aria-label="Bold"
                      >
                        <Bold size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'italic')}
                        title="Italic (Ctrl/Cmd + I)"
                        aria-label="Italic"
                      >
                        <Italic size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'heading')}
                        title="Subheading"
                        aria-label="Subheading"
                      >
                        <Heading2 size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'quote')}
                        title="Quote"
                        aria-label="Quote"
                      >
                        <Quote size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'ul')}
                        title="Bullet list"
                        aria-label="Bullet list"
                      >
                        <List size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'ol')}
                        title="Numbered list"
                        aria-label="Numbered list"
                      >
                        <ListOrdered size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'code')}
                        title="Code"
                        aria-label="Code"
                      >
                        <Code size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'link')}
                        title="Link (Ctrl/Cmd + K)"
                        aria-label="Link"
                      >
                        <Link2 size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="studio-tool-btn"
                        onClick={() => applyFormat(sec.uid, 'divider')}
                        title="Section break line"
                        aria-label="Insert divider"
                      >
                        <Minus size={14} aria-hidden="true" />
                      </button>

                      <span className="studio-tool-spacer" />

                      <button
                        type="button"
                        className="studio-tool-split"
                        onClick={() => handleSplitAtCursor(sec.uid, idx)}
                        title="Split this section into a new paid section at your cursor"
                      >
                        <Scissors size={13} aria-hidden="true" />
                        <span>Split at cursor</span>
                      </button>
                    </div>

                    <textarea
                      id={`sec-body-${sec.uid}`}
                      ref={(el) => {
                        textareaRefs.current[sec.uid] = el;
                      }}
                      className="studio-body-textarea"
                      value={sec.body}
                      onKeyDown={(e) => handleEditorKeyDown(e, sec.uid)}
                      onChange={(e) => {
                        updateSection(sec.uid, { body: e.target.value });
                        autoSizeTextarea(e.currentTarget);
                      }}
                      placeholder={
                        isFree
                          ? 'Write your free opening section here. Use the toolbar for subheadings, quotes, lists, bold, italic, links, or code...'
                          : 'Write this section here. Readers see only the heading and credit price until they unlock it...'
                      }
                    />

                    <div className="studio-section-foot">
                      <span className="quiet tabular" style={{ fontSize: 12 }}>
                        {secWords > 0
                          ? `${secWords} ${secWords === 1 ? 'word' : 'words'} · ${secMins} min read`
                          : 'Supports **bold**, *italic*, ## headings, > quotes, lists & links'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => addSection(idx)}
                      >
                        <Plus size={13} aria-hidden="true" />
                        Insert section below
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Authentic Reader Preview */
          <div className="studio-preview-wrap">
            <div className="studio-preview-controls">
              <span className="quiet" style={{ fontSize: 13 }}>
                Previewing as {previewUnlocked ? 'unlocked full article' : 'new reader'}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPreviewUnlocked((prev) => !prev)}
              >
                {previewUnlocked ? 'Show locked reader view' : 'Proofread all sections unlocked'}
              </button>
            </div>

            <article className="studio-preview-article">
              <header className="piece-header">
                <div className="piece-meta-row">
                  <span className="meta-label">{selectedCategoryName}</span>
                  <span className="quiet" style={{ fontSize: 13 }}>·</span>
                  <span className="quiet" style={{ fontSize: 13 }}>
                    {sections.length} {sections.length === 1 ? 'section' : 'sections'}
                  </span>
                  {totalReadMins > 0 && (
                    <>
                      <span className="quiet" style={{ fontSize: 13 }}>·</span>
                      <span className="quiet tabular" style={{ fontSize: 13 }}>
                        {totalReadMins} min read
                      </span>
                    </>
                  )}
                </div>

                <h1 className="h1-page">{title.trim() || 'Untitled piece'}</h1>
                {description.trim() && <p className="piece-description">{description.trim()}</p>}

                <div className="piece-author-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <UserAvatar seed={authorAvatarSeed} size={38} label={authorDisplayName} />
                    <div className="piece-author-info">
                      <span className="piece-author-name">{authorDisplayName}</span>
                      <span className="piece-author-rate">
                        {selectedCatObj?.chatLabel ?? 'Chat with the author'}
                      </span>
                    </div>
                  </div>
                </div>
              </header>

              <div>
                {sections.map((sec, idx) => {
                  const showBody = idx === 0 || previewUnlocked;
                  if (showBody) {
                    return (
                      <section key={sec.uid} className="section-block">
                        <div className="section-kicker">
                          <span>Section {idx + 1}</span>
                          <span>·</span>
                          <span>{idx === 0 ? 'Free' : formatCredits(sec.priceCredits)}</span>
                        </div>
                        <h2 className="section-heading">
                          {sec.title.trim() || `Section ${idx + 1}`}
                        </h2>
                        <div className="prose">
                          {sec.body.trim() ? (
                            renderArticleBody(sec.body)
                          ) : (
                            <p className="quiet">No text written in this section yet.</p>
                          )}
                        </div>
                      </section>
                    );
                  }

                  const priceLabel = formatCredits(sec.priceCredits);
                  return (
                    <div
                      key={sec.uid}
                      className={`locked-card${idx === 1 ? ' next-up' : ''}`}
                    >
                      <div className="locked-card-info">
                        <div className="section-kicker" style={{ marginBottom: 2 }}>
                          <Lock size={12} aria-hidden="true" />
                          <span>Section {idx + 1}</span>
                        </div>
                        <h2 className="locked-card-title">
                          {sec.title.trim() || `Section ${idx + 1}`}
                        </h2>
                        <div className="locked-card-price tabular">{priceLabel}</div>
                      </div>
                      <button
                        type="button"
                        className={idx === 1 ? 'btn btn-primary' : 'btn btn-secondary'}
                        disabled
                      >
                        Read on · {priceLabel}
                      </button>
                    </div>
                  );
                })}
              </div>
            </article>
          </div>
        )}
      </div>

      {/* Import / Split Full Text Modal */}
      {importOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportOpen(false);
          }}
        >
          <div className="modal-panel" style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <div>
                <h2 id="import-modal-title" className="modal-title">
                  Import and split text
                </h2>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  Paste a full draft. Sections split automatically on headings (# or ##), dividers (---), or paragraphs.
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setImportOpen(false)}
                aria-label="Close import dialog"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <textarea
              className="textarea"
              rows={9}
              autoFocus
              value={pasteBuffer}
              onChange={(e) => setPasteBuffer(e.target.value)}
              placeholder="# Opening&#10;Your free opening paragraphs...&#10;&#10;# Part 2&#10;Your second section..."
              style={{ marginBottom: 16 }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setImportOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!pasteBuffer.trim()}
                onClick={handleImportSplit}
              >
                <Scissors size={14} aria-hidden="true" />
                Split into sections
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Publish Review Modal */}
      {reviewOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !publishing) setReviewOpen(false);
          }}
        >
          <div className="modal-panel" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div>
                <h2 id="review-modal-title" className="modal-title">
                  Ready to publish
                </h2>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>
                  {selectedCategoryName} · {totalWords} words · {totalReadMins} min read
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                disabled={publishing}
                onClick={() => setReviewOpen(false)}
                aria-label="Close publish review"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div className="piece-row-title" style={{ fontSize: 22 }}>
                {title.trim()}
              </div>
              {description.trim() && (
                <p className="muted" style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5 }}>
                  {description.trim()}
                </p>
              )}
            </div>

            <div className="studio-review-list">
              {sections.map((sec, idx) => (
                <div key={sec.uid} className="studio-review-row">
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span className="quiet" style={{ marginRight: 8 }}>
                      {idx + 1}.
                    </span>
                    {sec.title.trim()}
                  </span>
                  <span
                    className="tabular"
                    style={{
                      fontSize: 13,
                      color: idx === 0 ? 'var(--accent)' : 'var(--ink)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {idx === 0 ? 'Free' : formatCredits(sec.priceCredits)}
                  </span>
                </div>
              ))}
            </div>

            <div className="studio-review-total tabular">
              <span className="quiet">Full piece total</span>
              <span>{totalPieceCredits > 0 ? formatCredits(totalPieceCredits) : 'Free'}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={publishing}
                onClick={() => setReviewOpen(false)}
              >
                Keep editing
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={publishing}
                onClick={handlePublishConfirm}
              >
                {publishing ? 'Publishing…' : 'Publish piece'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

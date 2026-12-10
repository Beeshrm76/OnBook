import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  Download,
  Edit3,
  Eye,
  Highlighter,
  Layers,
  List,
  Plus,
  Quote,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Highlight,
  StickyNote,
  SummaryEntry,
} from '../types/models';
import { renderSafeMarkdown } from '../utils/markdown';

export interface SummaryComposerDraft {
  id?: string;
  scopeType: 'page' | 'range';
  startPage: number;
  endPage: number;
  title: string;
  content: string;
}

interface SummaryPanelProps {
  docTitle: string;
  totalPages: number;
  currentPage: number;
  summaries: SummaryEntry[];
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  pendingComposer: SummaryComposerDraft | null;
  onClearPendingComposer: () => void;
  onSaveSummary: (entry: SummaryEntry) => void;
  onDeleteSummary: (id: string) => void;
  onJumpToPage: (pageNumber: number) => void;
  onDownloadSummariesMarkdown: () => void;
}

export const SummaryPanel: React.FC<SummaryPanelProps> = ({
  totalPages,
  currentPage,
  summaries,
  highlights,
  stickyNotes,
  pendingComposer,
  onClearPendingComposer,
  onSaveSummary,
  onDeleteSummary,
  onJumpToPage,
  onDownloadSummariesMarkdown,
}) => {
  const [filterMode, setFilterMode] = useState<'current' | 'all'>('current');
  const [composer, setComposerState] = useState<SummaryComposerDraft | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [showPullHighlights, setShowPullHighlights] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const composerHistoryRef = useRef<{
    past: { draft: SummaryComposerDraft; ts: number }[];
    future: SummaryComposerDraft[];
  }>({ past: [], future: [] });

  const setComposer = (next: SummaryComposerDraft | null, resetHistory = false) => {
    if (resetHistory || !next) {
      composerHistoryRef.current = { past: [], future: [] };
    } else if (composer) {
      const now = Date.now();
      const past = composerHistoryRef.current.past;
      const top = past[past.length - 1];
      if (!top || now - top.ts > 600) {
        past.push({ draft: { ...composer }, ts: now });
        if (past.length > 50) past.shift();
      }
      composerHistoryRef.current.future = [];
    }
    setComposerState(next);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!composer) return;
    const isMod = (e.ctrlKey || e.metaKey) && !e.altKey;
    const key = e.key.toLowerCase();
    if (!isMod || (key !== 'z' && key !== 'y')) return;

    e.preventDefault();
    e.stopPropagation();
    const hist = composerHistoryRef.current;
    if (key === 'z' && !e.shiftKey) {
      const prev = hist.past.pop();
      if (!prev) return;
      hist.future.push({ ...composer });
      setComposerState(prev.draft);
    } else {
      const next = hist.future.pop();
      if (!next) return;
      hist.past.push({ draft: { ...composer }, ts: Date.now() });
      setComposerState(next);
    }
  };

  useEffect(() => {
    if (pendingComposer) {
      setComposer(pendingComposer, true);
      setPreviewMode(false);
      onClearPendingComposer();
      setTimeout(() => textareaRef.current?.focus(), 40);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingComposer, onClearPendingComposer]);

  const pageCoverage = useMemo(() => {
    const singleSet = new Set<number>();
    const rangeSet = new Set<number>();
    for (const s of summaries) {
      if (s.scopeType === 'page') {
        singleSet.add(s.startPage);
      } else {
        for (let p = s.startPage; p <= s.endPage; p++) {
          rangeSet.add(p);
        }
      }
    }
    return { singleSet, rangeSet };
  }, [summaries]);

  const visibleSummaries = useMemo(() => {
    if (filterMode === 'all') return summaries;
    return summaries.filter(
      (s) => currentPage >= s.startPage && currentPage <= s.endPage
    );
  }, [summaries, filterMode, currentPage]);

  const matchingAnnotationsInScope = useMemo(() => {
    if (!composer) return { highlights: [], notes: [] };
    const start = composer.startPage;
    const end = composer.scopeType === 'page' ? composer.startPage : composer.endPage;
    return {
      highlights: highlights.filter(
        (h) => h.pageNumber >= start && h.pageNumber <= end
      ),
      notes: stickyNotes.filter(
        (n) => n.pageNumber >= start && n.pageNumber <= end
      ),
    };
  }, [composer, highlights, stickyNotes]);

  const startNewComposer = (scopeType: 'page' | 'range') => {
    const start = currentPage;
    const end =
      scopeType === 'page'
        ? currentPage
        : Math.min(currentPage + 2, totalPages);
    setComposer(
      {
        scopeType,
        startPage: start,
        endPage: end,
        title: '',
        content: '',
      },
      true
    );
    setPreviewMode(false);
    setShowPullHighlights(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const openEditSummary = (entry: SummaryEntry) => {
    setComposer(
      {
        id: entry.id,
        scopeType: entry.scopeType,
        startPage: entry.startPage,
        endPage: entry.endPage,
        title: entry.title,
        content: entry.content,
      },
      true
    );
    setPreviewMode(false);
    setShowPullHighlights(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const handleSaveComposer = () => {
    if (!composer) return;
    if (!composer.content.trim() && !composer.title.trim()) return;

    const now = Date.now();
    const startPage = Math.min(Math.max(1, composer.startPage), totalPages);
    const endPage =
      composer.scopeType === 'page'
        ? startPage
        : Math.min(Math.max(startPage, composer.endPage), totalPages);

    const existing = composer.id
      ? summaries.find((s) => s.id === composer.id)
      : undefined;

    onSaveSummary({
      id: composer.id || `sum-${now}-${Math.random().toString(36).slice(2, 7)}`,
      docId: existing?.docId || '',
      scopeType: composer.scopeType,
      startPage,
      endPage,
      title: composer.title.trim(),
      content: composer.content.trim(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });

    setComposer(null);
    setShowPullHighlights(false);
  };

  const insertSnippetIntoComposer = (snippet: string) => {
    if (!composer) return;
    const prefix = composer.content.trim().length > 0 ? '\n' : '';
    setComposer({
      ...composer,
      content: `${composer.content}${prefix}${snippet}`,
    });
    setTimeout(() => textareaRef.current?.focus(), 20);
  };

  const visibleCoveragePages = useMemo(() => {
    const maxPills = 36;
    if (totalPages <= maxPills) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const half = Math.floor(maxPills / 2);
    const start = Math.max(1, Math.min(currentPage - half, totalPages - maxPills + 1));
    return Array.from({ length: maxPills }, (_, i) => start + i);
  }, [totalPages, currentPage]);

  const formatScopeLabel = (s: {
    scopeType: 'page' | 'range';
    startPage: number;
    endPage: number;
  }) => {
    if (s.scopeType === 'page' || s.startPage === s.endPage) {
      return `Page ${s.startPage}`;
    }
    return `Pages ${s.startPage}–${s.endPage}`;
  };

  return (
    <aside className="summary-panel" aria-label="Summary Studio">
      <div className="summary-panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <BookOpenCheck size={17} style={{ color: 'var(--accent)' }} />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Summary Studio</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Write by page or page range
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {summaries.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              title="Download all summaries as Markdown"
              onClick={onDownloadSummariesMarkdown}
            >
              <Download size={15} />
            </button>
          )}
          <button
            type="button"
            className="primary-pill-btn"
            style={{ height: 30, padding: '0 10px', fontSize: 12 }}
            onClick={() => startNewComposer('page')}
          >
            <Plus size={14} />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Coverage Strip */}
      <div className="summary-coverage-bar">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: 11,
            color: 'var(--text-secondary)',
          }}
        >
          <span style={{ fontWeight: 700 }}>Page Coverage</span>
          <span>
            {pageCoverage.singleSet.size + pageCoverage.rangeSet.size > 0
              ? `${summaries.length} summar${summaries.length === 1 ? 'y' : 'ies'}`
              : 'Click a page to jump'}
          </span>
        </div>
        <div className="coverage-pills">
          {visibleCoveragePages.map((p) => {
            const isSingle = pageCoverage.singleSet.has(p);
            const isRange = pageCoverage.rangeSet.has(p);
            const cls = [
              'cov-pill',
              isSingle ? 'covered-single' : isRange ? 'covered-range' : '',
              p === currentPage ? 'current' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={p}
                type="button"
                className={cls}
                title={`Jump to Page ${p}${isSingle ? ' (page summary)' : ''}${
                  isRange ? ' (in range summary)' : ''
                }`}
                onClick={() => onJumpToPage(p)}
              >
                {p}
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Pills */}
      <div className="segmented-tabs" style={{ padding: '7px 14px' }}>
        <button
          type="button"
          className={`seg-tab ${filterMode === 'current' ? 'active' : ''}`}
          onClick={() => setFilterMode('current')}
        >
          Current Page (p. {currentPage})
        </button>
        <button
          type="button"
          className={`seg-tab ${filterMode === 'all' ? 'active' : ''}`}
          onClick={() => setFilterMode('all')}
        >
          All Summaries ({summaries.length})
        </button>
      </div>

      <div className="summary-scroll">
        {/* Composer Card */}
        {composer && (
          <div
            className="summary-composer-card"
            onKeyDown={handleComposerKeyDown}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>
                {composer.id ? 'Edit Summary' : 'Write Your Summary'}
              </span>
              <button
                type="button"
                className="note-mini-btn"
                title="Cancel"
                onClick={() => setComposer(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="scope-toggle-row">
              <button
                type="button"
                className={`scope-chip ${
                  composer.scopeType === 'page' ? 'active' : ''
                }`}
                onClick={() =>
                  setComposer({
                    ...composer,
                    scopeType: 'page',
                    endPage: composer.startPage,
                  })
                }
              >
                Single Page
              </button>
              <button
                type="button"
                className={`scope-chip ${
                  composer.scopeType === 'range' ? 'active' : ''
                }`}
                onClick={() =>
                  setComposer({
                    ...composer,
                    scopeType: 'range',
                    endPage: Math.min(
                      Math.max(composer.startPage + 1, composer.endPage),
                      totalPages
                    ),
                  })
                }
              >
                Range of Pages
              </button>
            </div>

            <div className="range-inputs-row">
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                {composer.scopeType === 'page' ? 'Page' : 'From'}
              </span>
              <div className="num-stepper">
                <button
                  type="button"
                  onClick={() => {
                    const nextStart = Math.max(1, composer.startPage - 1);
                    setComposer({
                      ...composer,
                      startPage: nextStart,
                      endPage:
                        composer.scopeType === 'page'
                          ? nextStart
                          : Math.max(nextStart, composer.endPage),
                    });
                  }}
                >
                  −
                </button>
                <PageNumberField
                  value={composer.startPage}
                  min={1}
                  max={totalPages}
                  onChange={(val) =>
                    setComposer({
                      ...composer,
                      startPage: val,
                      endPage:
                        composer.scopeType === 'page'
                          ? val
                          : Math.max(val, composer.endPage),
                    })
                  }
                />
                <button
                  type="button"
                  onClick={() => {
                    const nextStart = Math.min(totalPages, composer.startPage + 1);
                    setComposer({
                      ...composer,
                      startPage: nextStart,
                      endPage:
                        composer.scopeType === 'page'
                          ? nextStart
                          : Math.max(nextStart, composer.endPage),
                    });
                  }}
                >
                  +
                </button>
              </div>

              {composer.scopeType === 'range' && (
                <>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                    }}
                  >
                    to
                  </span>
                  <div className="num-stepper">
                    <button
                      type="button"
                      onClick={() =>
                        setComposer({
                          ...composer,
                          endPage: Math.max(
                            composer.startPage,
                            composer.endPage - 1
                          ),
                        })
                      }
                    >
                      −
                    </button>
                    <PageNumberField
                      value={composer.endPage}
                      min={composer.startPage}
                      max={totalPages}
                      onChange={(val) =>
                        setComposer({ ...composer, endPage: val })
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setComposer({
                          ...composer,
                          endPage: Math.min(totalPages, composer.endPage + 1),
                        })
                      }
                    >
                      +
                    </button>
                  </div>
                </>
              )}

              <button
                type="button"
                className="mini-tool-btn"
                onClick={() =>
                  setComposer({
                    ...composer,
                    startPage: currentPage,
                    endPage:
                      composer.scopeType === 'page'
                        ? currentPage
                        : Math.max(currentPage, composer.endPage),
                  })
                }
              >
                Use p.{currentPage}
              </button>

              {composer.scopeType === 'range' && totalPages > 1 && (
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() =>
                    setComposer({
                      ...composer,
                      startPage: 1,
                      endPage: totalPages,
                    })
                  }
                >
                  All (1–{totalPages})
                </button>
              )}
            </div>

            <input
              className="summary-title-input"
              placeholder={`Title (e.g. Key takeaways for ${formatScopeLabel(
                composer
              )})`}
              value={composer.title}
              onChange={(e) =>
                setComposer({ ...composer, title: e.target.value })
              }
            />

            <div className="summary-editor-tools">
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => insertSnippetIntoComposer('- ')}
                >
                  <List size={12} /> Bullet
                </button>
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => insertSnippetIntoComposer('> ')}
                >
                  <Quote size={12} /> Quote
                </button>
                <button
                  type="button"
                  className="mini-tool-btn accent"
                  onClick={() => setShowPullHighlights((v) => !v)}
                >
                  <Highlighter size={12} />
                  Pull Notes (
                  {matchingAnnotationsInScope.highlights.length +
                    matchingAnnotationsInScope.notes.length}
                  )
                </button>
              </div>
              <button
                type="button"
                className="mini-tool-btn"
                onClick={() => setPreviewMode((v) => !v)}
              >
                {previewMode ? (
                  <>
                    <Edit3 size={12} /> Edit
                  </>
                ) : (
                  <>
                    <Eye size={12} /> Preview
                  </>
                )}
              </button>
            </div>

            {showPullHighlights && (
              <div className="pull-highlights-box">
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                  }}
                >
                  Highlights & sticky notes in {formatScopeLabel(composer)}:
                </div>
                {matchingAnnotationsInScope.highlights.length === 0 &&
                matchingAnnotationsInScope.notes.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    No highlights or sticky notes found in this page range yet.
                  </div>
                ) : (
                  <>
                    {matchingAnnotationsInScope.highlights.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        className="pull-item-btn"
                        onClick={() =>
                          insertSnippetIntoComposer(
                            `> "${h.text}" *(p. ${h.pageNumber})*`
                          )
                        }
                      >
                        <strong>[p. {h.pageNumber} Highlight]</strong> “
                        {h.text.slice(0, 120)}
                        {h.text.length > 120 ? '…' : ''}”
                      </button>
                    ))}
                    {matchingAnnotationsInScope.notes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className="pull-item-btn"
                        onClick={() =>
                          insertSnippetIntoComposer(
                            `- **${n.title || 'Note'}** *(p. ${n.pageNumber})*: ${n.content}`
                          )
                        }
                      >
                        <strong>[p. {n.pageNumber} Sticky Note]</strong>{' '}
                        {n.title ? `${n.title}: ` : ''}
                        {n.content.slice(0, 100)}
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}

            {previewMode ? (
              <div
                className="summary-preview-body"
                style={{
                  minHeight: 110,
                  padding: '8px 10px',
                  background: 'var(--bg-input)',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                }}
                dangerouslySetInnerHTML={{
                  __html: renderSafeMarkdown(
                    composer.content || '*Nothing written yet.*'
                  ),
                }}
              />
            ) : (
              <textarea
                ref={textareaRef}
                className="summary-textarea"
                placeholder={`Write your own summary for ${formatScopeLabel(
                  composer
                )}...\n\nSupports Markdown bullets (-), **bold**, and > quotes.`}
                value={composer.content}
                onChange={(e) =>
                  setComposer({ ...composer, content: e.target.value })
                }
              />
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {composer.content.trim()
                  ? `${composer.content.trim().split(/\s+/).length} words`
                  : 'Markdown supported'}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="soft-pill-btn"
                  style={{ height: 30, fontSize: 12 }}
                  onClick={() => setComposer(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary-pill-btn"
                  style={{ height: 30, fontSize: 12 }}
                  onClick={handleSaveComposer}
                >
                  <Check size={14} />
                  <span>Save Summary</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Starter Box when current page has no summary and composer isn't open */}
        {!composer && visibleSummaries.length === 0 && (
          <div className="empty-state">
            <Sparkles
              size={22}
              style={{ color: 'var(--accent)', marginBottom: 6 }}
            />
            <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              {filterMode === 'current'
                ? `No summary covering Page ${currentPage} yet`
                : 'No summaries written yet'}
            </div>
            <p style={{ margin: '6px 0 12px' }}>
              Capture key points in your own words for a single page or across a
              multi-page section.
            </p>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <button
                type="button"
                className="primary-pill-btn"
                style={{ justifyContent: 'center' }}
                onClick={() => startNewComposer('page')}
              >
                <Plus size={14} />
                <span>Summarize Page {currentPage}</span>
              </button>
              {totalPages > 1 && (
                <button
                  type="button"
                  className="soft-pill-btn"
                  style={{ justifyContent: 'center' }}
                  onClick={() => startNewComposer('range')}
                >
                  <Layers size={14} />
                  <span>
                    Summarize Page Range (pp. {currentPage}–
                    {Math.min(currentPage + 2, totalPages)})
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quick secondary action strip when summaries exist */}
        {!composer && visibleSummaries.length > 0 && (
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="soft-pill-btn"
              style={{ flex: 1, height: 31, fontSize: 12, justifyContent: 'center' }}
              onClick={() => startNewComposer('page')}
            >
              <Plus size={13} />
              <span>Page {currentPage}</span>
            </button>
            {totalPages > 1 && (
              <button
                type="button"
                className="soft-pill-btn"
                style={{ flex: 1, height: 31, fontSize: 12, justifyContent: 'center' }}
                onClick={() => startNewComposer('range')}
              >
                <Layers size={13} />
                <span>Page Range</span>
              </button>
            )}
          </div>
        )}

        {/* Summary Cards */}
        {visibleSummaries.map((entry) => (
          <article key={entry.id} className="summary-card">
            <div className="summary-card-head">
              <button
                type="button"
                className="scope-badge"
                style={{ border: 'none', cursor: 'pointer' }}
                title={`Jump to Page ${entry.startPage}`}
                onClick={() => onJumpToPage(entry.startPage)}
              >
                {entry.scopeType === 'range' && entry.endPage > entry.startPage ? (
                  <Layers size={12} />
                ) : (
                  <BookOpenCheck size={12} />
                )}
                <span>{formatScopeLabel(entry)}</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button
                  type="button"
                  className="note-mini-btn"
                  title="Edit summary"
                  onClick={() => openEditSummary(entry)}
                >
                  <Edit3 size={14} />
                </button>
                <button
                  type="button"
                  className="note-mini-btn"
                  title="Delete summary"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => onDeleteSummary(entry.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {entry.title && (
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{entry.title}</div>
            )}

            <div
              className="summary-preview-body"
              dangerouslySetInnerHTML={{
                __html: renderSafeMarkdown(entry.content || ''),
              }}
            />

            <div
              style={{
                fontSize: 11,
                color: 'var(--text-muted)',
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span>
                Updated{' '}
                {new Date(entry.updatedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span>
                {entry.content.trim()
                  ? `${entry.content.trim().split(/\s+/).length} words`
                  : ''}
              </span>
            </div>
          </article>
        ))}
      </div>
    </aside>
  );
};

interface PageNumberFieldProps {
  value: number;
  min: number;
  max: number;
  onChange: (nextValue: number) => void;
}

const PageNumberField: React.FC<PageNumberFieldProps> = ({
  value,
  min,
  max,
  onChange,
}) => {
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const commit = () => {
    const parsed = Number(draft);
    if (!Number.isNaN(parsed) && draft.trim() !== '') {
      const clamped = Math.min(Math.max(min, Math.round(parsed)), max);
      onChange(clamped);
      setDraft(String(clamped));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label="Page number"
      value={focused ? draft : String(value)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(String(value));
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^0-9]/g, '');
        setDraft(raw);
        if (raw !== '') {
          const num = Number(raw);
          if (num >= min && num <= max) {
            onChange(num);
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit();
          e.currentTarget.blur();
        }
      }}
    />
  );
};

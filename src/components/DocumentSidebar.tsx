import React, { useMemo, useState } from 'react';
import {
  Bookmark as BookmarkIcon,
  BookmarkCheck,
  Crosshair,
  ExternalLink,
  Highlighter,
  Mic,
  Paperclip,
  StickyNote as StickyNoteIcon,
  Trash2,
} from 'lucide-react';
import type {
  Bookmark,
  DocumentRecord,
  Highlight,
  ReferenceItem,
  StickyNote,
  SummaryEntry,
} from '../types/models';
import { resolveHighlightSwatch } from '../utils/highlightColors';
import { formatVoiceDuration } from '../utils/voiceAudio';
import { VoiceAudioPlayer } from './VoiceAudioPlayer';

interface DocumentSidebarProps {
  doc: DocumentRecord;
  currentPage: number;
  lastReadPage: number;
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  references: ReferenceItem[];
  summaries: SummaryEntry[];
  bookmarks: Bookmark[];
  onJumpToPage: (pageNumber: number) => void;
  onContinueLastRead: () => void;
  onSelectLastRead: (pageNumber: number) => void;
  onFocusNote: (note: StickyNote) => void;
  onFocusReference: (refItem: ReferenceItem) => void;
  onAddReference: () => void;
  onOpenReference: (refId: string) => void;
  onStartPointing: (refId: string) => void;
  onDeleteHighlight: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onDeleteReference: (id: string) => void;
  onToggleBookmark: (pageNumber: number) => void;
}

export const DocumentSidebar: React.FC<DocumentSidebarProps> = ({
  doc,
  currentPage,
  lastReadPage,
  highlights,
  stickyNotes,
  references,
  summaries,
  bookmarks,
  onJumpToPage,
  onContinueLastRead,
  onSelectLastRead,
  onFocusNote,
  onFocusReference,
  onAddReference,
  onOpenReference,
  onStartPointing,
  onDeleteHighlight,
  onDeleteNote,
  onDeleteReference,
  onToggleBookmark,
}) => {
  const [tab, setTab] = useState<'pages' | 'annotations' | 'bookmarks'>('pages');
  const [jumpInput, setJumpInput] = useState('');

  const currentPageMeta = useMemo(() => {
    const pageNum = Math.min(Math.max(1, currentPage), doc.pageCount);
    const raw = doc.pages?.[pageNum - 1] ?? '';
    const snippet = raw
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/[*_`>-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);

    return {
      pageNum,
      snippet: snippet || (doc.type === 'pdf' ? `PDF Page ${pageNum}` : 'Empty page'),
      hlCount: highlights.filter((h) => h.pageNumber === pageNum).length,
      noteCount: stickyNotes.filter((n) => n.pageNumber === pageNum).length,
      refCount: references.filter(
        (r) => r.pageNumber === pageNum || r.anchors.some((a) => a.pageNumber === pageNum)
      ).length,
      hasSummary: summaries.some(
        (s) => pageNum >= s.startPage && pageNum <= s.endPage
      ),
    };
  }, [doc, currentPage, highlights, stickyNotes, references, summaries]);

  const combinedAnnotations = useMemo(() => {
    type Entry =
      | { kind: 'highlight'; pageNumber: number; item: Highlight }
      | { kind: 'note'; pageNumber: number; item: StickyNote }
      | { kind: 'reference'; pageNumber: number; item: ReferenceItem };

    const list: Entry[] = [
      ...highlights.map((item) => ({
        kind: 'highlight' as const,
        pageNumber: item.pageNumber,
        item,
      })),
      ...stickyNotes.map((item) => ({
        kind: 'note' as const,
        pageNumber: item.pageNumber,
        item,
      })),
      ...references.map((item) => ({
        kind: 'reference' as const,
        pageNumber: item.pageNumber,
        item,
      })),
    ];
    return list.sort((a, b) => a.pageNumber - b.pageNumber);
  }, [highlights, stickyNotes, references]);

  return (
    <aside className="left-sidebar" aria-label="Document Navigation">
      <div className="segmented-tabs">
        <button
          type="button"
          className={`seg-tab ${tab === 'pages' ? 'active' : ''}`}
          onClick={() => setTab('pages')}
        >
          Page {currentPage}/{doc.pageCount}
        </button>
        <button
          type="button"
          className={`seg-tab ${tab === 'annotations' ? 'active' : ''}`}
          onClick={() => setTab('annotations')}
        >
          Notes &amp; Refs ({combinedAnnotations.length})
        </button>
        <button
          type="button"
          className={`seg-tab ${tab === 'bookmarks' ? 'active' : ''}`}
          onClick={() => setTab('bookmarks')}
        >
          Saved ({bookmarks.length})
        </button>
      </div>

      <div className="sidebar-scroll">
        {tab === 'pages' && (
          <>
            <form
              className="sidebar-jump-form"
              onSubmit={(e) => {
                e.preventDefault();
                const num = Number(jumpInput);
                if (!Number.isNaN(num) && jumpInput.trim() !== '') {
                  const clamped = Math.min(Math.max(1, Math.round(num)), doc.pageCount);
                  onJumpToPage(clamped);
                  setJumpInput('');
                }
              }}
            >
              <input
                type="text"
                inputMode="numeric"
                className="sidebar-jump-input"
                aria-label="Jump to page in sidebar"
                placeholder={`Jump to page (1–${doc.pageCount}) · Enter`}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={() => {
                  const num = Number(jumpInput);
                  if (!Number.isNaN(num) && jumpInput.trim() !== '') {
                    const clamped = Math.min(Math.max(1, Math.round(num)), doc.pageCount);
                    onJumpToPage(clamped);
                    setJumpInput('');
                  }
                }}
              />
            </form>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                padding: '7px 10px',
                borderRadius: 10,
                background: 'var(--accent-soft)',
                border: '1px solid color-mix(in srgb, var(--accent) 28%, transparent)',
                fontSize: 12,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, color: 'var(--accent)' }}>
                <BookmarkCheck size={14} />
                Last Read: p. {lastReadPage}
              </span>
              <button
                type="button"
                className="page-go-btn"
                onClick={onContinueLastRead}
              >
                Continue
              </button>
            </div>

            <div
              className="page-thumb-item active"
              style={{ cursor: 'default' }}
            >
              <div className="page-thumb-head">
                <span style={{ whiteSpace: 'nowrap' }}>
                  Page {currentPageMeta.pageNum} / {doc.pageCount}
                </span>
                <div className="indicator-dots">
                  {currentPageMeta.pageNum === lastReadPage ? (
                    <span
                      className="tiny-pill"
                      style={{ background: 'var(--accent)', color: 'var(--accent-contrast)' }}
                      title="Current Last Read mark"
                    >
                      Last Read
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="last-read-ribbon"
                      title={`Mark Page ${currentPageMeta.pageNum} as Last Read`}
                      onClick={() => onSelectLastRead(currentPageMeta.pageNum)}
                    >
                      <BookmarkCheck size={11} />
                      <span>Mark Read</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="page-thumb-snippet" style={{ WebkitLineClamp: 3 }}>
                {currentPageMeta.snippet}
              </div>
              <div className="indicator-dots" style={{ marginTop: 4 }}>
                <span className="tiny-pill">
                  {currentPageMeta.hlCount} hl
                </span>
                <span className="tiny-pill">
                  {currentPageMeta.noteCount} note
                </span>
                {currentPageMeta.refCount > 0 && (
                  <span className="tiny-pill">
                    {currentPageMeta.refCount} ref
                  </span>
                )}
                {currentPageMeta.hasSummary && (
                  <span className="tiny-pill">sum</span>
                )}
              </div>
            </div>

            <button
              type="button"
              className="soft-pill-btn sidebar-add-ref-btn"
              onClick={onAddReference}
              title="Attach any non-video file, written text, or video link to this page"
            >
              <Paperclip size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>Add Reference</span>
            </button>
          </>
        )}

        {tab === 'annotations' && (
          <>
            <button
              type="button"
              className="soft-pill-btn sidebar-add-ref-btn"
              onClick={onAddReference}
              title="Attach any non-video file, written text, or video link to this page"
            >
              <Paperclip size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <span>Add Reference</span>
            </button>

            {combinedAnnotations.length === 0 ? (
              <div className="empty-state">
                Select any text on a page to highlight or reference it, or click{' '}
                <strong>Note</strong> / <strong>Reference</strong> in the top bar.
              </div>
            ) : (
              combinedAnnotations.map((entry) =>
                entry.kind === 'highlight' ? (
                  <div
                    key={entry.item.id}
                    className="annotation-index-card"
                    onClick={() => onJumpToPage(entry.pageNumber)}
                  >
                    <div className="annotation-meta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: '50%',
                            background: resolveHighlightSwatch(entry.item.color),
                            border: '1px solid rgba(0,0,0,0.2)',
                            flexShrink: 0,
                          }}
                        />
                        <Highlighter size={12} style={{ color: 'var(--accent)' }} />
                        Highlight · Page {entry.pageNumber}
                      </span>
                      <button
                        type="button"
                        className="note-mini-btn"
                        title="Remove highlight"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteHighlight(entry.item.id);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    <div className="annotation-quote">“{entry.item.text}”</div>
                  </div>
                ) : entry.kind === 'reference' ? (
                  <div
                    key={entry.item.id}
                    className="annotation-index-card"
                    onClick={() => onFocusReference(entry.item)}
                  >
                    <div className="annotation-meta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <Paperclip size={12} style={{ color: 'var(--accent)' }} />
                        Reference · Page {entry.pageNumber}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <button
                          type="button"
                          className="note-mini-btn"
                          title="Open uploaded file, written text, or video link"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenReference(entry.item.id);
                          }}
                        >
                          <ExternalLink size={12} />
                        </button>
                        <button
                          type="button"
                          className="note-mini-btn"
                          title="Point to different text"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartPointing(entry.item.id);
                          }}
                        >
                          <Crosshair size={12} />
                        </button>
                        <button
                          type="button"
                          className="note-mini-btn"
                          title="Delete reference"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteReference(entry.item.id);
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                      {entry.item.title ||
                        entry.item.attachment?.name ||
                        (entry.item.videoUrl ? 'Video Link Reference' : 'Reference')}
                    </div>
                    {entry.item.anchors.length > 0 && (
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        Points to {entry.item.anchors.length} text{' '}
                        {entry.item.anchors.length === 1 ? 'portion' : 'portions'}
                      </div>
                    )}
                    {entry.item.content && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {entry.item.content.slice(0, 120)}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    key={entry.item.id}
                    className="annotation-index-card"
                    onClick={() => onFocusNote(entry.item)}
                  >
                    <div className="annotation-meta">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {entry.item.voiceMemo ? (
                          <Mic size={12} style={{ color: 'var(--accent)' }} />
                        ) : (
                          <StickyNoteIcon size={12} style={{ color: 'var(--accent)' }} />
                        )}
                        {entry.item.voiceMemo
                          ? `Voice Note (${formatVoiceDuration(entry.item.voiceMemo.durationSec)})`
                          : 'Sticky Note'}{' '}
                        · Page {entry.pageNumber}
                      </span>
                      <button
                        type="button"
                        className="note-mini-btn"
                        title="Delete sticky note"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNote(entry.item.id);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                    {entry.item.title && (
                      <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                        {entry.item.title}
                      </div>
                    )}
                    {entry.item.voiceMemo && (
                      <div style={{ marginTop: 4, marginBottom: entry.item.content ? 4 : 0 }}>
                        <VoiceAudioPlayer compact memo={entry.item.voiceMemo} />
                      </div>
                    )}
                    {(entry.item.content || !entry.item.voiceMemo) && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {entry.item.content || <em>Empty sticky note</em>}
                      </div>
                    )}
                  </div>
                )
              )
            )}
          </>
        )}

        {tab === 'bookmarks' && (
          <>
            {bookmarks.length === 0 ? (
              <div className="empty-state">
                Click the bookmark icon on any page corner to save quick reading
                places.
              </div>
            ) : (
              bookmarks.map((b) => (
                <div
                  key={b.id}
                  className="annotation-index-card"
                  onClick={() => onJumpToPage(b.pageNumber)}
                >
                  <div className="annotation-meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <BookmarkIcon
                        size={12}
                        fill="currentColor"
                        style={{ color: 'var(--accent)' }}
                      />
                      Page {b.pageNumber}
                    </span>
                    <button
                      type="button"
                      className="note-mini-btn"
                      title="Remove bookmark"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleBookmark(b.pageNumber);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {b.label || `Bookmarked Page ${b.pageNumber}`}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
};

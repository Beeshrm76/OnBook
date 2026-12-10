import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { Bookmark as BookmarkIcon, BookmarkCheck } from 'lucide-react';
import type {
  DocType,
  Highlight,
  ReferenceItem,
  SelectionDraft,
  StickyNote,
  VoiceRecordingControls,
} from '../types/models';
import {
  applyDomHighlights,
  getDomSelectionOffsets,
  type PageReferenceAnchor,
} from '../utils/domHighlights';
import { renderSafeMarkdown, renderSafePlainText } from '../utils/markdown';
import { ReferenceNoteLayer } from './ReferenceNoteLayer';
import { StickyNoteLayer } from './StickyNoteLayer';

interface TextPageViewProps {
  pageNumber: number;
  totalPages: number;
  content: string;
  docType: Extract<DocType, 'markdown' | 'text'>;
  fontSize: number;
  lineHeight: number;
  fontFamilyCss: string;
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  pageReferences?: ReferenceItem[];
  referenceAnchors?: PageReferenceAnchor[];
  isBookmarked: boolean;
  isLastRead: boolean;
  placeNoteMode: boolean;
  quickHighlightMode: boolean;
  activeNoteId?: string | null;
  activeRefId?: string | null;
  pointingRefId?: string | null;
  voiceRecording?: VoiceRecordingControls;
  onTextSelected: (draft: SelectionDraft, isQuickHighlight: boolean) => void;
  onHighlightClick: (highlight: Highlight, rect: DOMRect) => void;
  onPlaceNoteAt: (pageNumber: number, x: number, y: number) => void;
  onUpdateNote: (note: StickyNote) => void;
  onDeleteNote: (noteId: string) => void;
  onUpdateReference?: (ref: ReferenceItem) => void;
  onDeleteReference?: (refId: string) => void;
  onOpenReference?: (refId: string, anchorId?: string, rect?: DOMRect) => void;
  onStartPointing?: (refId: string, replaceAnchorId?: string) => void;
  onJumpToPage?: (pageNumber: number) => void;
  onToggleBookmark: (pageNumber: number) => void;
  onSelectLastRead: (pageNumber: number) => void;
  onSendToSummary: (text: string, pageNumber: number) => void;
  registerPageRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}

export const TextPageView: React.FC<TextPageViewProps> = ({
  pageNumber,
  totalPages,
  content,
  docType,
  fontSize,
  lineHeight,
  fontFamilyCss,
  highlights,
  stickyNotes,
  pageReferences = [],
  referenceAnchors = [],
  isBookmarked,
  isLastRead,
  placeNoteMode,
  quickHighlightMode,
  activeNoteId,
  activeRefId,
  pointingRefId,
  voiceRecording,
  onTextSelected,
  onHighlightClick,
  onPlaceNoteAt,
  onUpdateNote,
  onDeleteNote,
  onUpdateReference,
  onDeleteReference,
  onOpenReference,
  onStartPointing,
  onJumpToPage,
  onToggleBookmark,
  onSelectLastRead,
  onSendToSummary,
  registerPageRef,
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const proseRef = useRef<HTMLDivElement | null>(null);

  const safeHtml = useMemo(() => {
    return docType === 'markdown'
      ? renderSafeMarkdown(content)
      : renderSafePlainText(content);
  }, [content, docType]);

  useLayoutEffect(() => {
    const el = proseRef.current;
    if (!el) return;
    applyDomHighlights(
      el,
      safeHtml,
      highlights,
      onHighlightClick,
      referenceAnchors,
      (refId, anchorId, rect) => onOpenReference?.(refId, anchorId, rect)
    );
  }, [safeHtml, highlights, onHighlightClick, referenceAnchors, onOpenReference]);

  const handleMouseUp = () => {
    if (placeNoteMode) return;
    const proseEl = proseRef.current;
    if (!proseEl) return;

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    const resolved = getDomSelectionOffsets(proseEl, range);
    if (!resolved) return;

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    onTextSelected(
      {
        pageNumber,
        text: resolved.text,
        startOffset: resolved.startOffset,
        endOffset: resolved.endOffset,
        anchorX: rect.left + rect.width / 2,
        anchorY: Math.max(rect.top - 10, 68),
      },
      quickHighlightMode
    );
  };

  const handleSheetClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!placeNoteMode || !sheetRef.current) return;
    const target = e.target as HTMLElement;
    if (
      target.closest('.sticky-note-card') ||
      target.closest('.sticky-pin-pill') ||
      target.closest('.reference-note-card') ||
      target.closest('.reference-pin')
    ) {
      return;
    }
    const rect = sheetRef.current.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0.04), 0.72);
    const y = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0.04), 0.78);
    onPlaceNoteAt(pageNumber, x, y);
  };

  return (
    <article
      ref={(el: HTMLDivElement | null) => {
        sheetRef.current = el;
        registerPageRef(pageNumber, el);
      }}
      data-page-number={pageNumber}
      className={`page-sheet ${placeNoteMode ? 'place-note-cursor' : ''}`}
      onClick={handleSheetClick}
    >
      <div className="page-corner-badge">
        <button
          type="button"
          className={`last-read-ribbon ${isLastRead ? 'active' : ''}`}
          title={
            isLastRead
              ? `Last Read mark is on Page ${pageNumber}`
              : `Mark Page ${pageNumber} as Last Read`
          }
          onClick={(e) => {
            e.stopPropagation();
            onSelectLastRead(pageNumber);
          }}
        >
          <BookmarkCheck size={11} />
          <span>{isLastRead ? 'Last Read' : 'Mark Read'}</span>
        </button>
        <span>
          Page {pageNumber} / {totalPages}
        </span>
        <button
          type="button"
          className="note-mini-btn"
          title={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBookmark(pageNumber);
          }}
          style={{
            color: isBookmarked ? 'var(--accent)' : 'inherit',
            opacity: isBookmarked ? 1 : 0.65,
          }}
        >
          <BookmarkIcon
            size={14}
            fill={isBookmarked ? 'currentColor' : 'none'}
          />
        </button>
      </div>

      <div
        ref={proseRef}
        className="prose-body"
        style={{
          fontSize: `${fontSize}px`,
          lineHeight,
          ...(fontFamilyCss ? { fontFamily: fontFamilyCss } : {}),
        }}
        onMouseUp={handleMouseUp}
      />

      <div className="page-footer-bar">
        <span>{highlights.length} highlight{highlights.length === 1 ? '' : 's'} · {stickyNotes.length} note{stickyNotes.length === 1 ? '' : 's'}</span>
        <span>— {pageNumber} —</span>
      </div>

      <StickyNoteLayer
        notes={stickyNotes}
        containerRef={sheetRef}
        activeNoteId={activeNoteId}
        voiceRecording={voiceRecording}
        onUpdateNote={onUpdateNote}
        onDeleteNote={onDeleteNote}
        onSendToSummary={onSendToSummary}
      />

      {onUpdateReference && onDeleteReference && onOpenReference && onStartPointing && onJumpToPage && (
        <ReferenceNoteLayer
          references={pageReferences}
          containerRef={sheetRef}
          activeRefId={activeRefId}
          pointingRefId={pointingRefId}
          onUpdateReference={onUpdateReference}
          onDeleteReference={onDeleteReference}
          onOpenReference={(refId) => onOpenReference(refId)}
          onStartPointing={onStartPointing}
          onJumpToPage={onJumpToPage}
        />
      )}
    </article>
  );
};

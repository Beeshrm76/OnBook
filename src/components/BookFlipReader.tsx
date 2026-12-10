import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, Hand } from 'lucide-react';
import type {
  DocumentRecord,
  Highlight,
  ReaderSettings,
  ReferenceItem,
  SelectionDraft,
  StickyNote,
  VoiceRecordingControls,
} from '../types/models';
import type { PageReferenceAnchor } from '../utils/domHighlights';
import { PdfPageView } from './PdfPageView';
import { TextPageView } from './TextPageView';

interface FlipAnimationState {
  direction: 'next' | 'prev';
  fromPage: number;
  toPage: number;
  progress: number;
}

interface BookFlipReaderProps {
  doc: DocumentRecord;
  pdfDoc: PDFDocumentProxy | null;
  currentPage: number;
  lastReadPage: number;
  settings: ReaderSettings;
  fontFamilyCss: string;
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  references: ReferenceItem[];
  bookmarkedPages: Set<number>;
  placeNoteMode: boolean;
  focusedNoteId: string | null;
  focusedRefId: string | null;
  pointingRefId: string | null;
  voiceRecording?: VoiceRecordingControls;
  externalFlipRequest: { toPage: number; seq: number } | null;
  onCommitPage: (pageNumber: number) => void;
  onTextSelected: (draft: SelectionDraft, isQuickHighlight: boolean) => void;
  onHighlightClick: (highlight: Highlight, rect: DOMRect) => void;
  onPlaceNoteAt: (pageNumber: number, x: number, y: number) => void;
  onUpdateNote: (note: StickyNote) => void;
  onDeleteNote: (noteId: string) => void;
  onUpdateReference: (ref: ReferenceItem) => void;
  onDeleteReference: (refId: string) => void;
  onOpenReference: (refId: string, anchorId?: string, rect?: DOMRect) => void;
  onStartPointing: (refId: string, replaceAnchorId?: string) => void;
  onJumpToPage: (pageNumber: number) => void;
  onToggleBookmark: (pageNumber: number) => void;
  onSelectLastRead: (pageNumber: number) => void;
  onSendToSummary: (text: string, pageNumber: number) => void;
  registerPageRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}

export const BookFlipReader: React.FC<BookFlipReaderProps> = ({
  doc,
  pdfDoc,
  currentPage,
  lastReadPage,
  settings,
  fontFamilyCss,
  highlights,
  stickyNotes,
  references,
  bookmarkedPages,
  placeNoteMode,
  focusedNoteId,
  focusedRefId,
  pointingRefId,
  voiceRecording,
  externalFlipRequest,
  onCommitPage,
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
  const [flipState, setFlipState] = useState<FlipAnimationState | null>(null);
  const [swipeHandMode, setSwipeHandMode] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const flipStateRef = useRef<FlipAnimationState | null>(null);
  flipStateRef.current = flipState;

  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startTime: number;
    lastX: number;
    lastTime: number;
    direction: 'next' | 'prev' | null;
    forcedStart: boolean;
    hasMoved: boolean;
  } | null>(null);

  const cancelAnimation = useCallback(() => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  useEffect(() => cancelAnimation, [cancelAnimation]);

  const animateFlipTo = useCallback(
    (
      state: FlipAnimationState,
      targetProgress: 0 | 1,
      durationMs = 420
    ) => {
      cancelAnimation();
      const startProgress = state.progress;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Smooth ease-out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        const nextProgress =
          startProgress + (targetProgress - startProgress) * eased;

        if (t < 1) {
          setFlipState({ ...state, progress: nextProgress });
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
          setFlipState(null);
          if (targetProgress === 1) {
            onCommitPage(state.toPage);
          }
        }
      };

      animFrameRef.current = requestAnimationFrame(step);
    },
    [cancelAnimation, onCommitPage]
  );

  const triggerFlip = useCallback(
    (direction: 'next' | 'prev') => {
      if (flipStateRef.current) return;
      const toPage =
        direction === 'next' ? currentPage + 1 : currentPage - 1;
      if (toPage < 1 || toPage > doc.pageCount) return;

      const initial: FlipAnimationState = {
        direction,
        fromPage: currentPage,
        toPage,
        progress: 0,
      };
      setFlipState(initial);
      animateFlipTo(initial, 1, 440);
    },
    [currentPage, doc.pageCount, animateFlipTo]
  );

  // Trigger 3D flip when Header Prev/Next or Arrow keys step 1 page
  useEffect(() => {
    if (!externalFlipRequest) return;
    if (externalFlipRequest.toPage === currentPage + 1) {
      triggerFlip('next');
    } else if (externalFlipRequest.toPage === currentPage - 1) {
      triggerFlip('prev');
    } else if (
      externalFlipRequest.toPage >= 1 &&
      externalFlipRequest.toPage <= doc.pageCount
    ) {
      onCommitPage(externalFlipRequest.toPage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalFlipRequest?.seq]);

  const startDrag = (
    e: React.PointerEvent<HTMLElement>,
    forcedDirection?: 'next' | 'prev'
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (flipStateRef.current) return;

    const target = e.target as HTMLElement;
    if (!forcedDirection && !swipeHandMode) {
      const isTouch = e.pointerType === 'touch';
      const blockedByText =
        !isTouch &&
        Boolean(
          target.closest(
            '.prose-body, .textLayer, .sticky-note-card, .sticky-pin-pill, .reference-note-card, .reference-pin, .onbook-ref-btn, .pdf-ref-portion-btn, button, input, textarea, a'
          )
        );
      if (blockedByText) return;
    } else if (
      !forcedDirection &&
      Boolean(
        target.closest(
          '.sticky-note-card, .sticky-pin-pill, button, input, textarea'
        )
      )
    ) {
      return;
    }

    if (forcedDirection === 'next' && currentPage >= doc.pageCount) return;
    if (forcedDirection === 'prev' && currentPage <= 1) return;

    try {
      stageRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture unavailable
    }

    if (forcedDirection || swipeHandMode) {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
    }

    dragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startTime: performance.now(),
      lastX: e.clientX,
      lastTime: performance.now(),
      direction: forcedDirection ?? null,
      forcedStart: Boolean(forcedDirection),
      hasMoved: false,
    };
  };

  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;

    const dx = e.clientX - sess.startX;
    if (!sess.hasMoved && Math.abs(dx) < 6) return;
    if (!sess.hasMoved) {
      window.getSelection()?.removeAllRanges();
    }
    sess.hasMoved = true;

    const stageW = Math.max(stageRef.current?.clientWidth || 640, 320);

    if (!sess.direction) {
      if (dx < 0 && currentPage < doc.pageCount) {
        sess.direction = 'next';
      } else if (dx > 0 && currentPage > 1) {
        sess.direction = 'prev';
      } else {
        return;
      }
    }

    const rawProgress =
      sess.direction === 'next'
        ? Math.min(Math.max(-dx / (stageW * 0.72), 0), 0.98)
        : Math.min(Math.max(dx / (stageW * 0.72), 0), 0.98);

    sess.lastX = e.clientX;
    sess.lastTime = performance.now();

    const toPage =
      sess.direction === 'next' ? currentPage + 1 : currentPage - 1;

    setFlipState({
      direction: sess.direction,
      fromPage: currentPage,
      toPage,
      progress: rawProgress,
    });
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    dragSessionRef.current = null;

    try {
      stageRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    if (!sess.hasMoved && sess.forcedStart && sess.direction) {
      triggerFlip(sess.direction);
      return;
    }

    const activeFlip = flipStateRef.current;
    if (!activeFlip) return;

    const dt = Math.max(performance.now() - sess.startTime, 16);
    const totalDx = e.clientX - sess.startX;
    const velocity = Math.abs(totalDx) / dt; // px/ms

    const shouldCommit = activeFlip.progress >= 0.18 || velocity > 0.45;
    animateFlipTo(activeFlip, shouldCommit ? 1 : 0, shouldCommit ? 340 : 260);
  };

  // Keep prev, current, and next pages mounted so 3D flip is flicker-free even for PDFs
  const mountedPages = useMemo(() => {
    const set = new Set<number>();
    if (currentPage > 1) set.add(currentPage - 1);
    set.add(currentPage);
    if (currentPage < doc.pageCount) set.add(currentPage + 1);
    if (flipState) {
      set.add(flipState.fromPage);
      set.add(flipState.toPage);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [currentPage, doc.pageCount, flipState]);

  const darkAdapt =
    (settings.theme === 'midnight-slate' || settings.theme === 'deep-night') &&
    settings.pdfDarkAdapt;

  const getPageLayerStyle = (pageNum: number): React.CSSProperties => {
    if (!flipState) {
      if (pageNum === currentPage) {
        return {
          position: 'relative',
          zIndex: 3,
          pointerEvents: 'auto',
          opacity: 1,
          transform: 'rotateY(0deg)',
        };
      }
      return {
        position: 'absolute',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        opacity: 0,
        visibility: 'hidden',
      };
    }

    const p = flipState.progress;

    if (flipState.direction === 'next') {
      if (pageNum === flipState.fromPage) {
        const angle = -p * 145;
        const lift = Math.sin(p * Math.PI) * 16;
        const opacity = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1;
        return {
          position: 'relative',
          zIndex: 5,
          pointerEvents: 'none',
          transformOrigin: 'left center',
          transform: `translateZ(${lift}px) rotateY(${angle}deg)`,
          opacity,
          boxShadow: `14px 12px 34px rgba(0, 0, 0, ${0.18 * (1 - p * 0.5)})`,
        };
      }
      if (pageNum === flipState.toPage) {
        return {
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 2,
          pointerEvents: 'none',
          opacity: 1,
          transform: 'rotateY(0deg)',
        };
      }
    } else {
      // direction === 'prev': incoming previous page sweeps from -145deg down to 0deg
      if (pageNum === flipState.toPage) {
        const angle = -(1 - p) * 145;
        const lift = Math.sin(p * Math.PI) * 16;
        const opacity = Math.min(1, 0.15 + p * 1.45);
        return {
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          zIndex: 5,
          pointerEvents: 'none',
          transformOrigin: 'left center',
          transform: `translateZ(${lift}px) rotateY(${angle}deg)`,
          opacity,
          boxShadow: `14px 12px 34px rgba(0, 0, 0, ${0.2 * p})`,
        };
      }
      if (pageNum === flipState.fromPage) {
        return {
          position: 'relative',
          zIndex: 2,
          pointerEvents: 'none',
          opacity: 1,
          transform: 'rotateY(0deg)',
        };
      }
    }

    return {
      position: 'absolute',
      inset: 0,
      zIndex: 0,
      pointerEvents: 'none',
      opacity: 0,
      visibility: 'hidden',
    };
  };

  return (
    <div className="book-flip-wrapper">
      <div
        ref={stageRef}
        className={`book-flip-stage ${swipeHandMode ? 'swipe-hand-cursor' : ''} ${
          flipState ? 'is-flipping' : ''
        }`}
        onPointerDown={(e) => startDrag(e)}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div
          className={`book-leaf-container ${
            doc.type === 'pdf' ? 'pdf-book' : ''
          }`}
        >
          {mountedPages.map((pageNum) => {
            const style = getPageLayerStyle(pageNum);
            const isTurningTop =
              flipState &&
              ((flipState.direction === 'next' && pageNum === flipState.fromPage) ||
                (flipState.direction === 'prev' && pageNum === flipState.toPage));
            const isUnderlying =
              flipState &&
              ((flipState.direction === 'next' && pageNum === flipState.toPage) ||
                (flipState.direction === 'prev' && pageNum === flipState.fromPage));

            const pageAnchors: PageReferenceAnchor[] = references.flatMap((refItem) =>
              refItem.anchors
                .filter((target) => target.pageNumber === pageNum)
                .map((target) => ({ refItem, target }))
            );
            const pageRefs = references.filter((r) => r.pageNumber === pageNum);

            return (
              <div
                key={`${doc.id}-flip-${pageNum}`}
                className="book-leaf-slot"
                style={style}
              >
                {doc.type === 'pdf' && pdfDoc ? (
                  <PdfPageView
                    pdfDoc={pdfDoc}
                    pageNumber={pageNum}
                    totalPages={doc.pageCount}
                    zoom={settings.pdfZoom}
                    darkAdapt={darkAdapt}
                    fontFamilyCss={fontFamilyCss}
                    eager={true}
                    highlights={highlights.filter((h) => h.pageNumber === pageNum)}
                    stickyNotes={stickyNotes.filter((n) => n.pageNumber === pageNum)}
                    pageReferences={pageRefs}
                    referenceAnchors={pageAnchors}
                    isBookmarked={bookmarkedPages.has(pageNum)}
                    isLastRead={pageNum === lastReadPage}
                    placeNoteMode={placeNoteMode && pageNum === currentPage}
                    quickHighlightMode={settings.quickHighlightMode}
                    activeNoteId={focusedNoteId}
                    activeRefId={focusedRefId}
                    pointingRefId={pointingRefId}
                    voiceRecording={voiceRecording}
                    onTextSelected={onTextSelected}
                    onHighlightClick={onHighlightClick}
                    onPlaceNoteAt={onPlaceNoteAt}
                    onUpdateNote={onUpdateNote}
                    onDeleteNote={onDeleteNote}
                    onUpdateReference={onUpdateReference}
                    onDeleteReference={onDeleteReference}
                    onOpenReference={onOpenReference}
                    onStartPointing={onStartPointing}
                    onJumpToPage={onJumpToPage}
                    onToggleBookmark={onToggleBookmark}
                    onSelectLastRead={onSelectLastRead}
                    onSendToSummary={onSendToSummary}
                    registerPageRef={registerPageRef}
                  />
                ) : (
                  <TextPageView
                    pageNumber={pageNum}
                    totalPages={doc.pageCount}
                    content={doc.pages?.[pageNum - 1] ?? ''}
                    docType={doc.type === 'markdown' ? 'markdown' : 'text'}
                    fontSize={settings.fontSize}
                    lineHeight={settings.lineHeight || 1.78}
                    fontFamilyCss={fontFamilyCss}
                    highlights={highlights.filter((h) => h.pageNumber === pageNum)}
                    stickyNotes={stickyNotes.filter((n) => n.pageNumber === pageNum)}
                    pageReferences={pageRefs}
                    referenceAnchors={pageAnchors}
                    isBookmarked={bookmarkedPages.has(pageNum)}
                    isLastRead={pageNum === lastReadPage}
                    placeNoteMode={placeNoteMode && pageNum === currentPage}
                    quickHighlightMode={settings.quickHighlightMode}
                    activeNoteId={focusedNoteId}
                    activeRefId={focusedRefId}
                    pointingRefId={pointingRefId}
                    voiceRecording={voiceRecording}
                    onTextSelected={onTextSelected}
                    onHighlightClick={onHighlightClick}
                    onPlaceNoteAt={onPlaceNoteAt}
                    onUpdateNote={onUpdateNote}
                    onDeleteNote={onDeleteNote}
                    onUpdateReference={onUpdateReference}
                    onDeleteReference={onDeleteReference}
                    onOpenReference={onOpenReference}
                    onStartPointing={onStartPointing}
                    onJumpToPage={onJumpToPage}
                    onToggleBookmark={onToggleBookmark}
                    onSelectLastRead={onSelectLastRead}
                    onSendToSummary={onSendToSummary}
                    registerPageRef={registerPageRef}
                  />
                )}

                {/* Bound left book spine shading */}
                <div className="book-spine-shadow" aria-hidden="true" />

                {/* Dynamic paper crease sheen during active 3D flip */}
                {isTurningTop && flipState && (
                  <div
                    className="book-turn-sheen"
                    style={{
                      opacity:
                        0.3 + Math.sin(flipState.progress * Math.PI) * 0.65,
                    }}
                  />
                )}

                {/* Cast shadow onto the underlying revealed page */}
                {isUnderlying && flipState && (
                  <div
                    className="book-under-shadow"
                    style={{
                      opacity:
                        flipState.direction === 'next'
                          ? (1 - flipState.progress) * 0.28
                          : flipState.progress * 0.25,
                    }}
                  />
                )}
              </div>
            );
          })}

          {/* Interactive Left Turn Spine/Edge */}
          {currentPage > 1 && (
            <div
              className="book-edge-turn-zone left"
              style={{
                opacity: flipState ? 0 : undefined,
                pointerEvents: flipState ? 'none' : 'auto',
              }}
              title="Swipe right or click to flip to previous page"
              onPointerDown={(e) => {
                e.stopPropagation();
                startDrag(e, 'prev');
              }}
            />
          )}

          {/* Interactive Right Edge & Curled Dog-Ear Corner */}
          {currentPage < doc.pageCount && (
            <>
              <div
                className="book-edge-turn-zone right"
                style={{
                  opacity: flipState ? 0 : undefined,
                  pointerEvents: flipState ? 'none' : 'auto',
                }}
                title="Swipe left or click to flip to next page"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startDrag(e, 'next');
                }}
              />
              <button
                type="button"
                className="book-curl-corner"
                style={{
                  opacity: flipState ? 0 : undefined,
                  pointerEvents: flipState ? 'none' : 'auto',
                }}
                aria-label="Flip to next page"
                title="Drag or click curled corner to flip page"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  startDrag(e, 'next');
                }}
              />
            </>
          )}
        </div>
      </div>

      {/* Tactile Swipe Track & Quick Flip Controls */}
      <div
        className="book-swipe-bar"
        onPointerDown={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest('button')) return;
          startDrag(e);
        }}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <button
          type="button"
          className="soft-pill-btn"
          style={{ height: 30, fontSize: 12 }}
          disabled={currentPage <= 1 || Boolean(flipState)}
          onClick={() => triggerFlip('prev')}
        >
          <ChevronLeft size={14} />
          <span>Flip Back</span>
        </button>

        <div className="book-swipe-hint">
          <span>
            Swipe margins or drag corner · Page {currentPage} of {doc.pageCount}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`icon-btn ${swipeHandMode ? 'active' : ''}`}
            style={{ height: 30, padding: '0 8px', fontSize: 12 }}
            title={
              swipeHandMode
                ? 'Hand Swipe ON: drag anywhere on page to flip (click to return to text selection)'
                : 'Enable Hand Swipe anywhere on page'
            }
            onClick={() => setSwipeHandMode((v) => !v)}
          >
            <Hand size={14} />
            <span className="hide-sm">Swipe</span>
          </button>
          <button
            type="button"
            className="primary-pill-btn"
            style={{ height: 30, fontSize: 12 }}
            disabled={currentPage >= doc.pageCount || Boolean(flipState)}
            onClick={() => triggerFlip('next')}
          >
            <span>Flip Page</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

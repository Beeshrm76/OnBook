import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Bookmark as BookmarkIcon, BookmarkCheck } from 'lucide-react';
import type {
  Highlight,
  NormalizedRect,
  ReferenceItem,
  SelectionDraft,
  StickyNote,
  VoiceRecordingControls,
} from '../types/models';
import type { PageReferenceAnchor } from '../utils/domHighlights';
import {
  isPresetHighlightColor,
  resolveHighlightBackground,
} from '../utils/highlightColors';
import { getPdfJs } from '../utils/pdfWorker';
import { ReferenceNoteLayer } from './ReferenceNoteLayer';
import { StickyNoteLayer } from './StickyNoteLayer';

interface PdfPageViewProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  totalPages: number;
  zoom: number;
  darkAdapt: boolean;
  fontFamilyCss?: string;
  eager?: boolean;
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

export const PdfPageView: React.FC<PdfPageViewProps> = ({
  pdfDoc,
  pageNumber,
  totalPages,
  zoom,
  darkAdapt,
  fontFamilyCss = '',
  eager = false,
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
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);

  const [inView, setInView] = useState(eager);
  const [dimensions, setDimensions] = useState({
    width: Math.round(612 * zoom),
    height: Math.round(792 * zoom),
  });

  useEffect(() => {
    if (eager) {
      setInView(true);
      return;
    }
    const el = sheetRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
          }
        }
      },
      { rootMargin: '500px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eager]);

  const suppressCanvasText = Boolean(fontFamilyCss);
  const fontFamilyCssRef = useRef(fontFamilyCss);
  fontFamilyCssRef.current = fontFamilyCss;

  // Instantly swap font family in TextLayer without re-rendering PDF canvas
  useEffect(() => {
    const textLayerEl = textLayerRef.current;
    if (!textLayerEl) return;
    if (fontFamilyCss) {
      textLayerEl.style.setProperty('--pdf-custom-font', fontFamilyCss);
    } else {
      textLayerEl.style.removeProperty('--pdf-custom-font');
    }
  }, [fontFamilyCss]);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    let textLayerInstance: { cancel: () => void; render: () => Promise<void> } | null = null;

    async function renderPdfPage() {
      const pdfjs = getPdfJs();
      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;

      const viewport = page.getViewport({ scale: zoom });
      setDimensions({
        width: Math.floor(viewport.width),
        height: Math.floor(viewport.height),
      });

      const canvas = canvasRef.current;
      const textLayerEl = textLayerRef.current;
      if (!canvas || !textLayerEl) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
      canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
      canvas.style.width = '';
      canvas.style.height = '';

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(1, 0, 0, 1, 0, 0);

      const capturedTextSamples: CapturedTextSample[] = [];
      const activeContext = suppressCanvasText
        ? createTextSuppressedContext(ctx, capturedTextSamples, dpr)
        : ctx;

      renderTask = page.render({
        canvasContext: activeContext,
        canvas: suppressCanvasText ? null : canvas,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });

      try {
        await renderTask.promise;
      } catch (err) {
        if ((err as { name?: string })?.name === 'RenderingCancelledException') return;
        throw err;
      }
      if (cancelled) return;

      textLayerEl.innerHTML = '';
      textLayerEl.classList.remove('pdf-custom-font-active');
      pdfjs.setLayerDimensions(textLayerEl, viewport);

      const textContentSource = page.streamTextContent();
      textLayerInstance = new pdfjs.TextLayer({
        textContentSource,
        container: textLayerEl,
        viewport,
      });

      try {
        await textLayerInstance.render();
      } catch {
        // Ignore cancellation
      }
      if (cancelled) return;

      if (suppressCanvasText && capturedTextSamples.length > 0) {
        const activeFont = fontFamilyCssRef.current;
        if (activeFont) {
          textLayerEl.style.setProperty('--pdf-custom-font', activeFont);
        }
        applyCapturedTextStyles(textLayerEl, capturedTextSamples, viewport.width, viewport.height);
        textLayerEl.classList.add('pdf-custom-font-active');
      }
    }

    renderPdfPage().catch(() => {
      // Ignore render errors during rapid page switch/unmount
    });

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore
      }
      try {
        textLayerInstance?.cancel();
      } catch {
        // Ignore
      }
    };
  }, [pdfDoc, pageNumber, zoom, inView, suppressCanvasText]);

  const handleMouseUp = () => {
    if (placeNoteMode) return;
    const textLayerEl = textLayerRef.current;
    const stageEl = stageRef.current;
    if (!textLayerEl || !stageEl) return;

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;

    const range = sel.getRangeAt(0);
    if (!textLayerEl.contains(range.commonAncestorContainer)) return;

    const selectedText = sel.toString().replace(/\s+/g, ' ').trim();
    if (!selectedText) return;

    const stageRect = stageEl.getBoundingClientRect();
    if (stageRect.width === 0 || stageRect.height === 0) return;

    const clientRects = Array.from(range.getClientRects());
    const normalizedRects = normalizeAndMergeRects(clientRects, stageRect);
    if (normalizedRects.length === 0) return;

    const bounding = range.getBoundingClientRect();
    onTextSelected(
      {
        pageNumber,
        text: selectedText,
        rects: normalizedRects,
        anchorX: bounding.left + bounding.width / 2,
        anchorY: Math.max(bounding.top - 10, 68),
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
      className={`page-sheet pdf-sheet ${placeNoteMode ? 'place-note-cursor' : ''}`}
      onClick={handleSheetClick}
    >
      <div
        className="page-corner-badge"
        style={{
          top: 8,
          right: 10,
          background: 'var(--bg-surface)',
          padding: '3px 8px',
          borderRadius: 99,
          border: '1px solid var(--border-subtle)',
        }}
      >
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
            opacity: isBookmarked ? 1 : 0.7,
          }}
        >
          <BookmarkIcon
            size={13}
            fill={isBookmarked ? 'currentColor' : 'none'}
          />
        </button>
      </div>

      <div
        ref={stageRef}
        className={`pdf-stage ${darkAdapt ? 'pdf-dark-adapt' : ''}`}
        style={{ width: dimensions.width, height: dimensions.height }}
        onMouseUp={handleMouseUp}
      >
        <canvas ref={canvasRef} style={{ display: 'block' }} />

        <div className="pdf-highlight-overlay">
          {highlights.map((hl) =>
            (hl.rects || []).map((r, idx) => (
              <div
                key={`${hl.id}-${idx}`}
                className="pdf-hl-rect"
                data-color={
                  isPresetHighlightColor(hl.color) ? hl.color : undefined
                }
                style={{
                  left: `${r.x * 100}%`,
                  top: `${r.y * 100}%`,
                  width: `${r.w * 100}%`,
                  height: `${r.h * 100}%`,
                  background: isPresetHighlightColor(hl.color)
                    ? undefined
                    : resolveHighlightBackground(hl.color),
                }}
                title="Click to edit or remove highlight"
                onClick={(e) => {
                  e.stopPropagation();
                  const sel = window.getSelection();
                  if (sel && !sel.isCollapsed) return;
                  onHighlightClick(hl, e.currentTarget.getBoundingClientRect());
                }}
              />
            ))
          )}

          {referenceAnchors.map(({ refItem, target }) =>
            (target.rects || []).map((r, idx) => (
              <div
                key={`ref-${refItem.id}-${target.id}-${idx}`}
                className="pdf-ref-rect"
                style={{
                  left: `${r.x * 100}%`,
                  top: `${r.y * 100}%`,
                  width: `${r.w * 100}%`,
                  height: `${r.h * 100}%`,
                }}
              />
            ))
          )}
        </div>

        <div ref={textLayerRef} className="textLayer" />

        {referenceAnchors.length > 0 && onOpenReference && (
          <div className="pdf-ref-buttons-overlay">
            {referenceAnchors.map(({ refItem, target }) => {
              const firstRect = target.rects?.[0];
              if (!firstRect) return null;
              const leftPct = Math.min(84, (firstRect.x + firstRect.w) * 100 + 0.5);
              const topPct = Math.max(0.5, firstRect.y * 100 - 0.6);
              return (
                <button
                  key={`refbtn-${refItem.id}-${target.id}`}
                  type="button"
                  className="pdf-ref-portion-btn"
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  title={`Open reference "${refItem.title || 'Reference'}" or point different text`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenReference(
                      refItem.id,
                      target.id,
                      e.currentTarget.getBoundingClientRect()
                    );
                  }}
                >
                  ↗ {(refItem.title || 'Ref').slice(0, 18)}
                </button>
              );
            })}
          </div>
        )}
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

function normalizeAndMergeRects(
  clientRects: DOMRect[],
  stageRect: DOMRect
): NormalizedRect[] {
  const raw: NormalizedRect[] = [];
  for (const r of clientRects) {
    const x = (r.left - stageRect.left) / stageRect.width;
    const y = (r.top - stageRect.top) / stageRect.height;
    const w = r.width / stageRect.width;
    const h = r.height / stageRect.height;
    if (w < 0.002 || h < 0.004 || h > 0.25) continue;
    raw.push({
      x: Math.max(0, Math.min(1, x)),
      y: Math.max(0, Math.min(1, y)),
      w: Math.max(0, Math.min(1, w)),
      h: Math.max(0, Math.min(1, h)),
    });
  }

  raw.sort((a, b) => a.y - b.y || a.x - b.x);
  const merged: NormalizedRect[] = [];
  for (const rect of raw) {
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Math.abs(prev.y - rect.y) < 0.008 &&
      rect.x <= prev.x + prev.w + 0.015
    ) {
      const right = Math.max(prev.x + prev.w, rect.x + rect.w);
      const bottom = Math.max(prev.y + prev.h, rect.y + rect.h);
      prev.x = Math.min(prev.x, rect.x);
      prev.y = Math.min(prev.y, rect.y);
      prev.w = right - prev.x;
      prev.h = bottom - prev.y;
    } else {
      merged.push({ ...rect });
    }
  }
  return merged;
}

interface CapturedTextSample {
  x: number;
  y: number;
  color: string;
  bold: boolean;
  italic: boolean;
}

function createTextSuppressedContext(
  ctx: CanvasRenderingContext2D,
  samples: CapturedTextSample[],
  dpr: number
): CanvasRenderingContext2D {
  const captureTextCall = (text: string, x: number, y: number, isStroke: boolean) => {
    if (!text || !text.trim()) return;
    const m = ctx.getTransform();
    const cssX = (m.a * x + m.c * y + m.e) / dpr;
    const cssY = (m.b * x + m.d * y + m.f) / dpr;
    const rawPaint = isStroke ? ctx.strokeStyle : ctx.fillStyle;
    const color = typeof rawPaint === 'string' ? rawPaint : '#1c1814';
    const fontStr = ctx.font.toLowerCase();
    samples.push({
      x: cssX,
      y: cssY,
      color,
      bold: /\b(bold|[6-9]00)\b/.test(fontStr),
      italic: /\b(italic|oblique)\b/.test(fontStr),
    });
  };

  return new Proxy(ctx, {
    get(target, prop) {
      if (prop === 'fillText') {
        return (text: string, x: number, y: number) => captureTextCall(text, x, y, false);
      }
      if (prop === 'strokeText') {
        return (text: string, x: number, y: number) => captureTextCall(text, x, y, true);
      }
      const val = Reflect.get(target, prop);
      return typeof val === 'function' ? val.bind(target) : val;
    },
    set(target, prop, value) {
      return Reflect.set(target, prop, value);
    },
  });
}

function applyCapturedTextStyles(
  textLayerEl: HTMLDivElement,
  samples: CapturedTextSample[],
  pageWidth: number,
  pageHeight: number
): void {
  const spans = textLayerEl.querySelectorAll('span');
  for (const span of spans) {
    const leftPct = parseFloat(span.style.left);
    const topPct = parseFloat(span.style.top);
    if (Number.isNaN(leftPct) || Number.isNaN(topPct)) continue;

    const spanX = (leftPct / 100) * pageWidth;
    const spanTop = (topPct / 100) * pageHeight;
    const heightPx = parseFloat(span.style.getPropertyValue('--font-height')) || 12;
    const targetY = spanTop + heightPx * 0.8;

    let best: CapturedTextSample | null = null;
    let bestDist = Infinity;

    for (const s of samples) {
      const dy = Math.abs(s.y - targetY);
      if (dy > heightPx * 1.1) continue;
      const dx = s.x - spanX;
      // Bias slightly toward glyph starts at or slightly to the right of span left edge
      const dist = dx * dx + dy * dy * 4;
      if (dist < bestDist) {
        bestDist = dist;
        best = s;
      }
    }

    if (best) {
      span.style.color = best.color;
      if (best.bold) span.style.fontWeight = '700';
      if (best.italic) span.style.fontStyle = 'italic';
    }
  }
}

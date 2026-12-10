import type { Highlight, ReferenceItem, ReferenceTarget } from '../types/models';
import {
  isPresetHighlightColor,
  resolveHighlightBackground,
} from './highlightColors';

export interface PageReferenceAnchor {
  refItem: ReferenceItem;
  target: ReferenceTarget;
}

interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

function collectTextSegments(root: HTMLElement): {
  segments: TextSegment[];
  fullText: string;
} {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (parent && parent.closest('.onbook-ref-btn')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const segments: TextSegment[] = [];
  let cursor = 0;
  let fullText = '';

  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const len = textNode.nodeValue?.length ?? 0;
    if (len > 0) {
      segments.push({ node: textNode, start: cursor, end: cursor + len });
      fullText += textNode.nodeValue;
      cursor += len;
    }
    current = walker.nextNode();
  }

  return { segments, fullText };
}

function resolveBoundaryOffset(
  root: HTMLElement,
  container: Node,
  offset: number,
  segments: TextSegment[],
  fullTextLength: number
): number {
  if (container.nodeType === Node.TEXT_NODE) {
    const match = segments.find((s) => s.node === container);
    if (match) {
      return Math.min(match.start + offset, match.end);
    }
  }

  // Element container: find first text node at or after child index `offset`
  const probe = document.createRange();
  try {
    probe.selectNodeContents(root);
    probe.setEnd(container, offset);
    return Math.min(probe.toString().length, fullTextLength);
  } catch {
    return 0;
  }
}

export function getDomSelectionOffsets(
  root: HTMLElement,
  range: Range
): { startOffset: number; endOffset: number; text: string } | null {
  if (!root.contains(range.commonAncestorContainer)) {
    return null;
  }
  const text = range.toString().trim();
  if (!text) return null;

  const { segments, fullText } = collectTextSegments(root);
  const startOffset = resolveBoundaryOffset(
    root,
    range.startContainer,
    range.startOffset,
    segments,
    fullText.length
  );
  const endOffset = resolveBoundaryOffset(
    root,
    range.endContainer,
    range.endOffset,
    segments,
    fullText.length
  );

  if (endOffset <= startOffset) return null;

  return {
    startOffset,
    endOffset,
    text: fullText.slice(startOffset, endOffset).trim() || text,
  };
}

export function applyDomHighlights(
  root: HTMLElement,
  baseHtml: string,
  highlights: Highlight[],
  onHighlightClick: (highlight: Highlight, rect: DOMRect) => void,
  refAnchors: PageReferenceAnchor[] = [],
  onReferencePortionClick?: (refId: string, anchorId: string, rect: DOMRect) => void
): void {
  root.innerHTML = baseHtml;
  if (highlights.length === 0 && refAnchors.length === 0) return;

  const resolveRangeInText = (
    fullText: string,
    text: string,
    prefStart?: number,
    prefEnd?: number
  ): { start: number; end: number } | null => {
    let start = prefStart ?? -1;
    let end = prefEnd ?? -1;

    if (start < 0 || end <= start || end > fullText.length) {
      const idx = fullText.indexOf(text);
      if (idx >= 0) {
        start = idx;
        end = idx + text.length;
      } else {
        const lowerFull = fullText.toLowerCase();
        const idxLower = lowerFull.indexOf(text.toLowerCase());
        if (idxLower >= 0) {
          start = idxLower;
          end = idxLower + text.length;
        }
      }
    }
    return start >= 0 && end > start ? { start, end } : null;
  };

  if (highlights.length > 0) {
    const { fullText } = collectTextSegments(root);

    const resolved = highlights
      .map((hl) => {
        const bounds = resolveRangeInText(fullText, hl.text, hl.startOffset, hl.endOffset);
        return bounds ? { hl, start: bounds.start, end: bounds.end } : null;
      })
      .filter((item): item is { hl: Highlight; start: number; end: number } => item !== null)
      .sort((a, b) => a.start - b.start || a.end - b.end);

    let wrappedUpTo = 0;

    for (const item of resolved) {
      const targetStart = Math.max(item.start, wrappedUpTo);
      const targetEnd = item.end;
      if (targetEnd <= targetStart) continue;

      const { segments } = collectTextSegments(root);

      for (const seg of segments) {
        if (seg.end <= targetStart || seg.start >= targetEnd) continue;

        const localStart = Math.max(0, targetStart - seg.start);
        const localEnd = Math.min(seg.end - seg.start, targetEnd - seg.start);
        if (localEnd <= localStart) continue;

        let targetNode = seg.node;
        if (localEnd < targetNode.length) {
          targetNode.splitText(localEnd);
        }
        if (localStart > 0) {
          targetNode = targetNode.splitText(localStart);
        }

        const mark = document.createElement('mark');
        mark.className = 'onbook-hl';
        if (isPresetHighlightColor(item.hl.color)) {
          mark.dataset.color = item.hl.color;
        } else {
          mark.style.backgroundColor = resolveHighlightBackground(item.hl.color);
        }
        mark.dataset.hlId = item.hl.id;
        mark.title = 'Click to edit or remove highlight';

        mark.addEventListener('click', (e) => {
          e.stopPropagation();
          const selection = window.getSelection();
          if (selection && !selection.isCollapsed) return;
          onHighlightClick(item.hl, mark.getBoundingClientRect());
        });

        targetNode.parentNode?.insertBefore(mark, targetNode);
        mark.appendChild(targetNode);
      }

      wrappedUpTo = Math.max(wrappedUpTo, targetEnd);
    }
  }

  if (refAnchors.length > 0 && onReferencePortionClick) {
    const { fullText } = collectTextSegments(root);
    const resolvedRefs = refAnchors
      .map((entry) => {
        const bounds = resolveRangeInText(
          fullText,
          entry.target.text,
          entry.target.startOffset,
          entry.target.endOffset
        );
        return bounds ? { ...entry, start: bounds.start, end: bounds.end } : null;
      })
      .filter(
        (
          item
        ): item is PageReferenceAnchor & { start: number; end: number } => item !== null
      )
      .sort((a, b) => a.start - b.start || a.end - b.end);

    for (const item of resolvedRefs) {
      const { segments } = collectTextSegments(root);
      let lastRefSpan: HTMLSpanElement | null = null;

      for (const seg of segments) {
        if (seg.end <= item.start || seg.start >= item.end) continue;

        const localStart = Math.max(0, item.start - seg.start);
        const localEnd = Math.min(seg.end - seg.start, item.end - seg.start);
        if (localEnd <= localStart) continue;

        let targetNode = seg.node;
        if (localEnd < targetNode.length) {
          targetNode.splitText(localEnd);
        }
        if (localStart > 0) {
          targetNode = targetNode.splitText(localStart);
        }

        const span = document.createElement('span');
        span.className = 'onbook-ref-portion';
        span.dataset.refId = item.refItem.id;
        span.dataset.anchorId = item.target.id;
        span.title = `Reference: ${item.refItem.title || 'Open reference'} — click to open or re-point`;
        span.addEventListener('click', (e) => {
          e.stopPropagation();
          const selection = window.getSelection();
          if (selection && !selection.isCollapsed) return;
          onReferencePortionClick(
            item.refItem.id,
            item.target.id,
            span.getBoundingClientRect()
          );
        });

        targetNode.parentNode?.insertBefore(span, targetNode);
        span.appendChild(targetNode);
        lastRefSpan = span;
      }

      if (lastRefSpan) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'onbook-ref-btn';
        btn.dataset.refId = item.refItem.id;
        btn.dataset.anchorId = item.target.id;
        const shortTitle = (item.refItem.title || 'Ref').slice(0, 18);
        btn.dataset.label = `↗ ${shortTitle}`;
        btn.setAttribute('aria-label', `Open reference ${item.refItem.title || 'item'}`);
        btn.title = 'Open reference media/text/link or point different text';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          onReferencePortionClick(
            item.refItem.id,
            item.target.id,
            btn.getBoundingClientRect()
          );
        });
        lastRefSpan.insertAdjacentElement('afterend', btn);
      }
    }
  }
}

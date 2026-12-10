import type {
  Bookmark,
  DocumentRecord,
  Highlight,
  ReferenceItem,
  StickyNote,
  SummaryEntry,
  ThemeId,
} from '../types/models';
import { resolveHighlightLabel } from './highlightColors';
import { renderSafeMarkdown, renderSafePlainText } from './markdown';
import { formatVoiceDuration } from './voiceAudio';

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 72)
      .replace(/^-|-$/g, '') || 'onbook-document'
  );
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 300);
}

export async function downloadStandaloneWebsite(): Promise<void> {
  if (window.location.protocol === 'file:') {
    const clone = document.documentElement.cloneNode(true) as HTMLElement;
    const rootEl = clone.querySelector('#root');
    if (rootEl) rootEl.innerHTML = '';
    clone
      .querySelectorAll('link[data-onbook-font], .toast-banner')
      .forEach((el) => el.remove());
    const html = `<!doctype html>\n${clone.outerHTML}`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    triggerBrowserDownload(blob, 'OnBook-Offline-App.html');
    return;
  }

  const res = await fetch('./onbook-offline.html');
  if (!res.ok) {
    throw new Error('Offline app bundle is not available yet.');
  }
  const html = await res.text();
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBrowserDownload(blob, 'OnBook-Offline-App.html');
}

export function downloadOriginalDocument(
  doc: DocumentRecord,
  pdfBuffer: ArrayBuffer | null
): boolean {
  const base = sanitizeFilename(doc.title);

  if (doc.type === 'pdf') {
    if (!pdfBuffer) return false;
    const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
    triggerBrowserDownload(blob, `${base}.pdf`);
    return true;
  }

  const ext = doc.type === 'markdown' ? 'md' : 'txt';
  const separator = '\n\n---page---\n\n';
  const content = (doc.pages || []).join(separator);
  const mime =
    doc.type === 'markdown'
      ? 'text/markdown;charset=utf-8'
      : 'text/plain;charset=utf-8';
  const blob = new Blob([content], { type: mime });
  triggerBrowserDownload(blob, `${base}.${ext}`);
  return true;
}

export function buildNotesMarkdown(
  doc: DocumentRecord,
  summaries: SummaryEntry[],
  highlights: Highlight[],
  stickyNotes: StickyNote[],
  references: ReferenceItem[] = []
): string {
  const lines: string[] = [];
  lines.push(`# ${doc.title} — Reading Notes & Summaries`);
  lines.push(`*Exported from OnBook · ${new Date().toLocaleDateString()}*`);
  lines.push('');

  lines.push('## Page & Range Summaries');
  if (summaries.length === 0) {
    lines.push('_No summaries recorded yet._');
  } else {
    for (const s of summaries) {
      const scope =
        s.scopeType === 'page' || s.startPage === s.endPage
          ? `Page ${s.startPage}`
          : `Pages ${s.startPage}–${s.endPage}`;
      lines.push(`### ${scope}${s.title ? ` — ${s.title}` : ''}`);
      lines.push(s.content || '_Empty summary_');
      lines.push('');
    }
  }

  lines.push('## Sticky Notes');
  if (stickyNotes.length === 0) {
    lines.push('_No sticky notes recorded yet._');
  } else {
    for (const n of stickyNotes) {
      const voiceLabel = n.voiceMemo
        ? ` *(Voice memo ${formatVoiceDuration(n.voiceMemo.durationSec)})*`
        : '';
      const body = n.content?.trim() || (n.voiceMemo ? 'Audio note attached' : '');
      lines.push(
        `- **Page ${n.pageNumber}${n.title ? ` · ${n.title}` : ''}**: ${body}${voiceLabel}`
      );
      if (n.linkedQuote) {
        lines.push(`  > "${n.linkedQuote}"`);
      }
    }
    lines.push('');
  }

  lines.push('## Highlights');
  if (highlights.length === 0) {
    lines.push('_No highlights recorded yet._');
  } else {
    for (const h of highlights) {
      lines.push(
        `- **[Page ${h.pageNumber} · ${resolveHighlightLabel(h.color)}]** "${h.text}"`
      );
    }
    lines.push('');
  }

  if (references.length > 0) {
    lines.push('## References');
    for (const r of references) {
      lines.push(
        `- **Page ${r.pageNumber}${r.title ? ` · ${r.title}` : ''}**: ${r.content || r.attachment?.name || r.videoUrl || 'Reference'}`
      );
      if (r.videoUrl) {
        lines.push(`  - Video Link: ${r.videoUrl}`);
      }
      if (r.attachment) {
        lines.push(`  - Attachment: ${r.attachment.name}`);
      }
      for (const a of r.anchors) {
        lines.push(`  - Pointed text (p.${a.pageNumber}): "${a.text}"`);
      }
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function downloadNotesMarkdown(
  doc: DocumentRecord,
  summaries: SummaryEntry[],
  highlights: Highlight[],
  stickyNotes: StickyNote[],
  references: ReferenceItem[] = []
): void {
  const md = buildNotesMarkdown(doc, summaries, highlights, stickyNotes, references);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerBrowserDownload(blob, `${sanitizeFilename(doc.title)}-study-notes.md`);
}

export function downloadStudyHtmlReport(
  doc: DocumentRecord,
  summaries: SummaryEntry[],
  highlights: Highlight[],
  stickyNotes: StickyNote[],
  theme: ThemeId
): void {
  const palette: Record<
    ThemeId,
    { bg: string; card: string; text: string; muted: string; accent: string; border: string }
  > = {
    'warm-paper': {
      bg: '#EFEAE1',
      card: '#FCF9F3',
      text: '#2D2722',
      muted: '#685E54',
      accent: '#A65D3B',
      border: '#DFD5C5',
    },
    'soft-sage': {
      bg: '#DCE5DC',
      card: '#F3F7F2',
      text: '#1F2D23',
      muted: '#4E6354',
      accent: '#3A7656',
      border: '#C8D7C8',
    },
    'amber-dusk': {
      bg: '#E2D3B8',
      card: '#F5EBD7',
      text: '#392A1C',
      muted: '#6F5A44',
      accent: '#A65E1C',
      border: '#D3C09F',
    },
    'midnight-slate': {
      bg: '#15171B',
      card: '#22262E',
      text: '#E4DDD0',
      muted: '#A59F93',
      accent: '#D49063',
      border: '#333944',
    },
    'deep-night': {
      bg: '#0D0F12',
      card: '#181C22',
      text: '#DED7CA',
      muted: '#9C968A',
      accent: '#D89668',
      border: '#282E38',
    },
  };

  const p = palette[theme];
  const esc = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const summaryHtml =
    summaries.length === 0
      ? '<p class="muted">No summaries written yet.</p>'
      : summaries
          .map((s) => {
            const scope =
              s.scopeType === 'page' || s.startPage === s.endPage
                ? `Page ${s.startPage}`
                : `Pages ${s.startPage}–${s.endPage}`;
            return `
              <div class="card">
                <span class="pill">${esc(scope)}</span>
                ${s.title ? `<h3>${esc(s.title)}</h3>` : ''}
                <div>${renderSafeMarkdown(s.content || '')}</div>
              </div>
            `;
          })
          .join('');

  const notesHtml =
    stickyNotes.length === 0
      ? '<p class="muted">No sticky notes added yet.</p>'
      : stickyNotes
          .map(
            (n) => `
          <div class="card">
            <span class="pill">Page ${n.pageNumber} · ${esc(n.color)}${n.voiceMemo ? ` · Voice ${esc(formatVoiceDuration(n.voiceMemo.durationSec))}` : ''}</span>
            ${n.title ? `<h3>${esc(n.title)}</h3>` : ''}
            ${n.linkedQuote ? `<blockquote>“${esc(n.linkedQuote)}”</blockquote>` : ''}
            ${n.voiceMemo ? `<div style="margin:8px 0;"><audio controls preload="metadata" src="${esc(n.voiceMemo.dataUrl)}" style="width:100%;height:36px;"></audio></div>` : ''}
            ${n.content ? `<p>${esc(n.content)}</p>` : ''}
          </div>`
          )
          .join('');

  const highlightsHtml =
    highlights.length === 0
      ? '<p class="muted">No highlights saved yet.</p>'
      : highlights
          .map(
            (h) => `
          <div class="card">
            <span class="pill">Page ${h.pageNumber} · ${esc(resolveHighlightLabel(h.color))}</span>
            <blockquote>“${esc(h.text)}”</blockquote>
          </div>`
          )
          .join('');

  const pagesHtml =
    doc.pages && doc.pages.length > 0
      ? `<h2>Document Pages</h2>` +
        doc.pages
          .map((pg, idx) => {
            const body =
              doc.type === 'markdown'
                ? renderSafeMarkdown(pg)
                : renderSafePlainText(pg);
            return `<section class="card page"><div class="pill">Page ${
              idx + 1
            } of ${doc.pageCount}</div>${body}</section>`;
          })
          .join('')
      : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(doc.title)} — OnBook Study Pack</title>
  <style>
    body {
      margin: 0; padding: 36px 20px;
      background: ${p.bg}; color: ${p.text};
      font-family: Georgia, Cambria, serif; line-height: 1.7;
    }
    .wrap { max-width: 780px; margin: 0 auto; }
    h1 { font-size: 2rem; margin: 0 0 6px; }
    h2 { font-size: 1.35rem; margin: 32px 0 14px; color: ${p.accent}; font-family: system-ui, sans-serif; }
    h3 { margin: 8px 0 6px; font-size: 1.05rem; }
    .muted { color: ${p.muted}; font-family: system-ui, sans-serif; font-size: 0.9rem; }
    .card {
      background: ${p.card}; border: 1px solid ${p.border};
      border-radius: 12px; padding: 18px 22px; margin-bottom: 14px;
    }
    .pill {
      display: inline-block; padding: 2px 10px; border-radius: 99px;
      background: ${p.accent}22; color: ${p.accent};
      font-family: system-ui, sans-serif; font-size: 12px; font-weight: 700;
      margin-bottom: 8px;
    }
    blockquote {
      margin: 8px 0; padding: 6px 12px; border-left: 3px solid ${p.accent};
      color: ${p.muted}; font-style: italic;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>${esc(doc.title)}</h1>
    <p class="muted">Exported from OnBook · ${doc.pageCount} pages · ${new Date().toLocaleString()}</p>
    <h2>Page & Range Summaries (${summaries.length})</h2>
    ${summaryHtml}
    <h2>Sticky Notes (${stickyNotes.length})</h2>
    ${notesHtml}
    <h2>Highlights (${highlights.length})</h2>
    ${highlightsHtml}
    ${pagesHtml}
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBrowserDownload(blob, `${sanitizeFilename(doc.title)}-study-pack.html`);
}

export function downloadJsonBackup(
  doc: DocumentRecord,
  highlights: Highlight[],
  stickyNotes: StickyNote[],
  summaries: SummaryEntry[],
  bookmarks: Bookmark[],
  references: ReferenceItem[] = []
): void {
  const payload = {
    schema: 'onbook-backup-v1',
    exportedAt: new Date().toISOString(),
    document: doc,
    highlights,
    stickyNotes,
    summaries,
    bookmarks,
    references,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBrowserDownload(blob, `${sanitizeFilename(doc.title)}.onbook.json`);
}

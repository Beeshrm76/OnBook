import type {
  Bookmark,
  DocumentRecord,
  Highlight,
  ReferenceItem,
  StickyNote,
  SummaryEntry,
} from '../types/models';
import { paginateTextContent } from './pagination';
import { getPdfJs } from './pdfWorker';

export type ParsedImportResult =
  | {
      kind: 'document';
      document: DocumentRecord;
      pdfBuffer?: ArrayBuffer;
    }
  | {
      kind: 'backup';
      payload: {
        document: DocumentRecord;
        highlights: Highlight[];
        stickyNotes: StickyNote[];
        summaries: SummaryEntry[];
        bookmarks: Bookmark[];
        references?: ReferenceItem[];
      };
    };

export async function parseImportedFile(
  file: File
): Promise<ParsedImportResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (parsed?.schema !== 'onbook-backup-v1' || !parsed?.document) {
      throw new Error('Unrecognized OnBook JSON backup file.');
    }
    if (parsed.document.type === 'pdf') {
      throw new Error(
        'JSON backups of PDFs restore annotations best when the PDF was opened first; try importing a Markdown/Text backup or opening the PDF directly.'
      );
    }
    return { kind: 'backup', payload: parsed };
  }

  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const pdfjs = getPdfJs();
    const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;
    await loadingTask.destroy();

    const now = Date.now();
    return {
      kind: 'document',
      document: {
        id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        title: file.name.replace(/\.pdf$/i, ''),
        subtitle: `PDF Document · ${pageCount} pages`,
        type: 'pdf',
        pageCount,
        fileSize: buffer.byteLength,
        lastPage: 1,
        createdAt: now,
        updatedAt: now,
      },
      pdfBuffer: buffer,
    };
  }

  const rawText = await file.text();
  const isMd = lower.endsWith('.md') || lower.endsWith('.markdown');
  const pages = paginateTextContent(rawText);
  const now = Date.now();
  return {
    kind: 'document',
    document: {
      id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: file.name.replace(/\.(md|markdown|txt)$/i, ''),
      subtitle: `${isMd ? 'Markdown' : 'Plain Text'} · ${pages.length} pages`,
      type: isMd ? 'markdown' : 'text',
      pageCount: pages.length,
      pages,
      fileSize: file.size,
      lastPage: 1,
      createdAt: now,
      updatedAt: now,
    },
  };
}

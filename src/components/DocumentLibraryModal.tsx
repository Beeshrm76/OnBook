import React, { useRef, useState } from 'react';
import {
  BookOpen,
  FileText,
  FileUp,
  Globe,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  Bookmark,
  DocumentRecord,
  Highlight,
  StickyNote,
  SummaryEntry,
} from '../types/models';
import { parseImportedFile } from '../utils/importFile';
import { paginateTextContent } from '../utils/pagination';
import { getPdfJs } from '../utils/pdfWorker';

interface DocumentLibraryModalProps {
  documents: DocumentRecord[];
  activeDocId: string;
  initialTab?: 'library' | 'upload' | 'paste' | 'url';
  onClose: () => void;
  onSelectDoc: (docId: string) => void;
  onDeleteDoc: (docId: string) => void;
  onClearAllDocs: () => Promise<void>;
  onImportDocument: (doc: DocumentRecord, pdfBuffer?: ArrayBuffer) => Promise<void>;
  onImportJsonBackup: (payload: {
    document: DocumentRecord;
    highlights: Highlight[];
    stickyNotes: StickyNote[];
    summaries: SummaryEntry[];
    bookmarks: Bookmark[];
  }) => Promise<void>;
}

export const DocumentLibraryModal: React.FC<DocumentLibraryModalProps> = ({
  documents,
  activeDocId,
  initialTab = 'library',
  onClose,
  onSelectDoc,
  onDeleteDoc,
  onClearAllDocs,
  onImportDocument,
  onImportJsonBackup,
}) => {
  const [tab, setTab] = useState<'library' | 'upload' | 'paste' | 'url'>(initialTab);
  const [dragActive, setDragActive] = useState(false);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Paste tab state
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteType, setPasteType] = useState<'markdown' | 'text'>('markdown');
  const [pasteBody, setPasteBody] = useState('');

  // URL tab state
  const [urlInput, setUrlInput] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setErrorMsg(null);
    setBusyMessage(`Opening "${file.name}"...`);

    try {
      const result = await parseImportedFile(file);
      if (result.kind === 'backup') {
        await onImportJsonBackup(result.payload);
      } else {
        await onImportDocument(result.document, result.pdfBuffer);
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not read the selected file.'
      );
    } finally {
      setBusyMessage(null);
    }
  };

  const handlePasteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteBody.trim()) {
      setErrorMsg('Please paste or type some document text first.');
      return;
    }
    setErrorMsg(null);
    const pages = paginateTextContent(pasteBody);
    const now = Date.now();
    const doc: DocumentRecord = {
      id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
      title: pasteTitle.trim() || 'Untitled Reading Document',
      subtitle: `${pasteType === 'markdown' ? 'Markdown' : 'Plain Text'} · ${pages.length} pages`,
      type: pasteType,
      pageCount: pages.length,
      pages,
      lastPage: 1,
      createdAt: now,
      updatedAt: now,
    };
    await onImportDocument(doc);
    onClose();
  };

  const handleUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setBusyMessage('Fetching document in browser...');
    try {
      const res = await fetch(trimmed);
      if (!res.ok) {
        throw new Error(`Server responded with ${res.status} ${res.statusText}`);
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      const urlName =
        trimmed.split('/').pop()?.split('?')[0] || 'Downloaded Document';

      if (contentType.includes('pdf') || urlName.toLowerCase().endsWith('.pdf')) {
        const buffer = await res.arrayBuffer();
        const pdfjs = getPdfJs();
        const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
        const pdf = await loadingTask.promise;
        const pageCount = pdf.numPages;
        await loadingTask.destroy();
        const now = Date.now();
        const doc: DocumentRecord = {
          id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
          title: decodeURIComponent(urlName).replace(/\.pdf$/i, ''),
          subtitle: `Fetched PDF · ${pageCount} pages`,
          type: 'pdf',
          pageCount,
          fileSize: buffer.byteLength,
          lastPage: 1,
          createdAt: now,
          updatedAt: now,
        };
        await onImportDocument(doc, buffer);
        onClose();
        return;
      }

      const rawText = await res.text();
      const isMd =
        urlName.toLowerCase().endsWith('.md') ||
        contentType.includes('markdown');
      const pages = paginateTextContent(rawText);
      const now = Date.now();
      const doc: DocumentRecord = {
        id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        title: decodeURIComponent(urlName).replace(/\.(md|txt)$/i, ''),
        subtitle: `Fetched ${isMd ? 'Markdown' : 'Text'} · ${pages.length} pages`,
        type: isMd ? 'markdown' : 'text',
        pageCount: pages.length,
        pages,
        lastPage: 1,
        createdAt: now,
        updatedAt: now,
      };
      await onImportDocument(doc);
      onClose();
    } catch (err) {
      setErrorMsg(
        `Could not download from URL (${
          err instanceof Error ? err.message : 'Network or CORS restriction'
        }). If the site blocks browser CORS, save the file locally and drop it in the Open File tab.`
      );
    } finally {
      setBusyMessage(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} style={{ color: 'var(--accent)' }} />
            <strong style={{ fontSize: 15 }}>Document Library & Import</strong>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="segmented-tabs" style={{ padding: '8px 18px' }}>
          <button
            type="button"
            className={`seg-tab ${tab === 'library' ? 'active' : ''}`}
            onClick={() => setTab('library')}
          >
            Library ({documents.length})
          </button>
          <button
            type="button"
            className={`seg-tab ${tab === 'upload' ? 'active' : ''}`}
            onClick={() => setTab('upload')}
          >
            Open PDF / MD / TXT
          </button>
          <button
            type="button"
            className={`seg-tab ${tab === 'paste' ? 'active' : ''}`}
            onClick={() => setTab('paste')}
          >
            Paste Text
          </button>
          <button
            type="button"
            className={`seg-tab ${tab === 'url' ? 'active' : ''}`}
            onClick={() => setTab('url')}
          >
            From URL
          </button>
        </div>

        <div className="modal-body">
          {errorMsg && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 9,
                background: 'var(--danger-soft)',
                color: 'var(--danger)',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {errorMsg}
            </div>
          )}

          {busyMessage && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 9,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {busyMessage}
            </div>
          )}

          {tab === 'library' && (
            <>
              {documents.length === 0 ? (
                <div className="empty-state">
                  Your library is clean and empty. Open a PDF, Markdown, or Text
                  file, paste text, or load from a URL to start reading.
                </div>
              ) : (
                documents.map((doc) => (
                  <div
                    key={doc.id}
                    className={`doc-list-item ${
                      doc.id === activeDocId ? 'active' : ''
                    }`}
                    onClick={() => {
                      onSelectDoc(doc.id);
                      onClose();
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <FileText size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 13.5,
                            fontWeight: 700,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {doc.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {doc.type.toUpperCase()} · {doc.pageCount} pages · Last read p.{' '}
                          {doc.lastReadPage ?? doc.lastPage}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {doc.id === activeDocId && (
                        <span className="tiny-pill">Reading</span>
                      )}
                      <button
                        type="button"
                        className="icon-btn"
                        title="Delete document"
                        style={{ color: 'var(--danger)' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteDoc(doc.id);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 4 }}>
                <button
                  type="button"
                  className="soft-pill-btn"
                  onClick={() => setTab('upload')}
                >
                  <FileUp size={14} />
                  <span>Open Document</span>
                </button>
                {documents.length > 0 && (
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ color: 'var(--danger)' }}
                    onClick={async () => {
                      await onClearAllDocs();
                      onClose();
                    }}
                    title="Remove all uploaded documents and start clean"
                  >
                    <Trash2 size={14} />
                    <span>Clear All Docs</span>
                  </button>
                )}
              </div>
            </>
          )}

          {tab === 'upload' && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.md,.markdown,.txt,.json,application/pdf,text/plain,text/markdown"
                style={{ display: 'none' }}
                onChange={(e) => handleFiles(e.target.files)}
              />
              <div
                className={`drop-zone ${dragActive ? 'drag-active' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  handleFiles(e.dataTransfer.files);
                }}
              >
                <FileUp size={30} style={{ color: 'var(--accent)', marginBottom: 8 }} />
                <div style={{ fontSize: 14.5, fontWeight: 700 }}>
                  Drop a PDF, Markdown, or Text file here
                </div>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '6px 0 12px' }}>
                  Or click to choose a local file (.pdf, .md, .txt, or .onbook.json backup).
                  Everything stays locally in your browser.
                </p>
                <span className="primary-pill-btn">Choose File</span>
              </div>
            </div>
          )}

          {tab === 'paste' && (
            <form
              onSubmit={handlePasteSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="summary-title-input"
                  placeholder="Document title (e.g. Distributed Systems Notes)"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                />
                <select
                  value={pasteType}
                  onChange={(e) =>
                    setPasteType(e.target.value as 'markdown' | 'text')
                  }
                  style={{
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    padding: '0 10px',
                    fontSize: 12.5,
                    fontWeight: 600,
                  }}
                >
                  <option value="markdown">Markdown</option>
                  <option value="text">Plain Text</option>
                </select>
              </div>
              <textarea
                className="summary-textarea"
                style={{ minHeight: 190 }}
                placeholder="Paste or write document content here. It will be automatically split into crisp reading pages (or separate pages manually with ---page---)."
                value={pasteBody}
                onChange={(e) => setPasteBody(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="primary-pill-btn">
                  <Type size={14} />
                  <span>Create & Start Reading</span>
                </button>
              </div>
            </form>
          )}

          {tab === 'url' && (
            <form
              onSubmit={handleUrlImport}
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Paste a direct CORS-enabled URL to a <code>.md</code>,{' '}
                <code>.txt</code>, or <code>.pdf</code> file to open it directly in
                OnBook.
              </div>
              <input
                type="url"
                required
                className="summary-title-input"
                placeholder="https://raw.githubusercontent.com/.../README.md"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="primary-pill-btn">
                  <Globe size={14} />
                  <span>Fetch & Open Document</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

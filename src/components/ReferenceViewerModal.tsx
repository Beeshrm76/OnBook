import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  ExternalLink,
  File as FileIcon,
  FileText,
  Paperclip,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { ReferenceItem } from '../types/models';
import {
  dataUrlToBlob,
  decodeTextDataUrl,
  fileToDataUrl,
  formatFileSize,
  getAttachmentPreviewKind,
  getVideoEmbedUrl,
  normalizeExternalUrl,
  validateReferenceUploadFile,
} from '../utils/references';

interface ReferenceViewerModalProps {
  reference: ReferenceItem;
  onClose: () => void;
  onUpdateReference: (ref: ReferenceItem) => void;
  onDeleteReference: (refId: string) => void;
  onStartPointing: (refId: string, replaceAnchorId?: string) => void;
  onJumpToPage: (pageNumber: number) => void;
}

export const ReferenceViewerModal: React.FC<ReferenceViewerModalProps> = ({
  reference,
  onClose,
  onUpdateReference,
  onDeleteReference,
  onStartPointing,
  onJumpToPage,
}) => {
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const previewKind = useMemo(() => {
    if (!reference.attachment) return null;
    return getAttachmentPreviewKind(
      reference.attachment.mimeType,
      reference.attachment.name
    );
  }, [reference.attachment]);

  const textPreview = useMemo(() => {
    if (!reference.attachment || previewKind !== 'text') return '';
    return decodeTextDataUrl(reference.attachment.dataUrl).slice(0, 24000);
  }, [reference.attachment, previewKind]);

  useEffect(() => {
    if (!reference.attachment) {
      setBlobUrl(null);
      return;
    }
    const blob = dataUrlToBlob(reference.attachment.dataUrl);
    if (!blob) {
      setBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [reference.attachment]);

  const normalizedVideoUrl = useMemo(
    () => normalizeExternalUrl(reference.videoUrl),
    [reference.videoUrl]
  );
  const videoEmbedUrl = useMemo(
    () => getVideoEmbedUrl(reference.videoUrl),
    [reference.videoUrl]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      validateReferenceUploadFile(file);
      setUploadError(null);
      const dataUrl = await fileToDataUrl(file);
      onUpdateReference({
        ...reference,
        title: reference.title || file.name,
        attachment: {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          dataUrl,
        },
        updatedAt: Date.now(),
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not read selected file.'
      );
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card ref-viewer-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
            <Paperclip size={18} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <input
              className="summary-title-input"
              style={{ flex: 1, fontSize: 15, fontWeight: 700 }}
              value={reference.title}
              placeholder="Reference title..."
              onChange={(e) =>
                onUpdateReference({
                  ...reference,
                  title: e.target.value,
                  updatedAt: Date.now(),
                })
              }
            />
            <span className="tiny-pill" style={{ flexShrink: 0 }}>
              Page {reference.pageNumber}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="soft-pill-btn"
              style={{ height: 32, fontSize: 12.5 }}
              title="Select any text in the document to point this reference there"
              onClick={() => {
                onClose();
                onStartPointing(reference.id);
              }}
            >
              <Crosshair size={14} style={{ color: 'var(--accent)' }} />
              <span>Point Different Text</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              style={{ color: 'var(--danger)' }}
              title="Delete reference"
              onClick={() => {
                onDeleteReference(reference.id);
                onClose();
              }}
            >
              <Trash2 size={16} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          {/* Linked Text Portions */}
          <div className="ref-viewer-section">
            <div className="ref-viewer-section-head">
              <span className="dropdown-section-label" style={{ margin: 0 }}>
                Pointed Text Portions ({reference.anchors.length})
              </span>
              <button
                type="button"
                className="mini-tool-btn accent"
                onClick={() => {
                  onClose();
                  onStartPointing(reference.id);
                }}
              >
                <Crosshair size={12} />
                <span>+ Point Another Text</span>
              </button>
            </div>
            {reference.anchors.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Not attached to specific text yet. Click{' '}
                <strong>Point Different Text</strong> and highlight any text in your document.
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {reference.anchors.map((a) => (
                  <div key={a.id} className="ref-viewer-anchor-chip">
                    <button
                      type="button"
                      className="ref-anchor-jump"
                      onClick={() => {
                        onJumpToPage(a.pageNumber);
                        onClose();
                      }}
                    >
                      Page {a.pageNumber}: “{a.text.slice(0, 64)}
                      {a.text.length > 64 ? '…' : ''}”
                    </button>
                    <button
                      type="button"
                      className="note-mini-btn"
                      title="Re-point this anchor to different text"
                      onClick={() => {
                        onClose();
                        onStartPointing(reference.id, a.id);
                      }}
                    >
                      <Crosshair size={12} />
                    </button>
                    <button
                      type="button"
                      className="note-mini-btn"
                      title="Remove text link"
                      onClick={() =>
                        onUpdateReference({
                          ...reference,
                          anchors: reference.anchors.filter((x) => x.id !== a.id),
                          updatedAt: Date.now(),
                        })
                      }
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Uploaded Non-Video File Section */}
          <div className="ref-viewer-section">
            <div className="ref-viewer-section-head">
              <span className="dropdown-section-label" style={{ margin: 0 }}>
                Reference Media / Document (Any File Except Videos)
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,audio/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.epub,application/pdf,text/*"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                <button
                  type="button"
                  className="mini-tool-btn"
                  onClick={() => {
                    setUploadError(null);
                    fileInputRef.current?.click();
                  }}
                >
                  <Upload size={12} />
                  <span>{reference.attachment ? 'Replace File' : 'Upload File'}</span>
                </button>
                {reference.attachment && blobUrl && (
                  <a
                    href={blobUrl}
                    download={reference.attachment.name}
                    className="mini-tool-btn accent"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={12} />
                    <span>Download</span>
                  </a>
                )}
              </div>
            </div>

            {uploadError && <div className="ref-error-banner">{uploadError}</div>}

            {!reference.attachment ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                No file uploaded yet. Images, audio, PDFs, notes, spreadsheets, slides, or archives can be attached (video uploads are blocked).
              </div>
            ) : (
              <div className="ref-preview-container">
                <div className="ref-attachment-meta-bar">
                  <FileIcon size={14} style={{ color: 'var(--accent)' }} />
                  <strong>{reference.attachment.name}</strong>
                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                    {formatFileSize(reference.attachment.size)} ·{' '}
                    {reference.attachment.mimeType || 'File'}
                  </span>
                  {blobUrl && (
                    <a
                      href={blobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mini-tool-btn"
                      style={{ marginLeft: 'auto', textDecoration: 'none' }}
                    >
                      <ExternalLink size={12} />
                      <span>Open File</span>
                    </a>
                  )}
                </div>

                {previewKind === 'image' && (
                  <img
                    src={reference.attachment.dataUrl}
                    alt={reference.attachment.name}
                    className="ref-image-preview"
                  />
                )}

                {previewKind === 'audio' && (
                  <audio
                    controls
                    preload="metadata"
                    src={reference.attachment.dataUrl}
                    style={{ width: '100%' }}
                  />
                )}

                {previewKind === 'pdf' && blobUrl && (
                  <iframe
                    src={blobUrl}
                    title={reference.attachment.name}
                    className="ref-iframe-preview"
                  />
                )}

                {previewKind === 'text' && (
                  <pre className="ref-text-preview">{textPreview || '(Empty text file)'}</pre>
                )}
              </div>
            )}
          </div>

          {/* Video Link Section */}
          <div className="ref-viewer-section">
            <div className="ref-viewer-section-head">
              <span className="dropdown-section-label" style={{ margin: 0 }}>
                Video Reference Link
              </span>
              {normalizedVideoUrl && (
                <a
                  href={normalizedVideoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mini-tool-btn accent"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={12} />
                  <span>Open Video Link</span>
                </a>
              )}
            </div>

            <div className="ref-video-link-row" style={{ padding: '6px 9px' }}>
              <Video size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <input
                type="url"
                className="ref-video-input"
                style={{ fontSize: 13 }}
                placeholder="Paste video link here (e.g. https://www.youtube.com/watch?v=...)"
                value={reference.videoUrl}
                onChange={(e) =>
                  onUpdateReference({
                    ...reference,
                    videoUrl: e.target.value,
                    updatedAt: Date.now(),
                  })
                }
              />
            </div>

            {videoEmbedUrl && (
              <iframe
                src={videoEmbedUrl}
                title={reference.title || 'Referenced Video'}
                className="ref-iframe-preview"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            )}
          </div>

          {/* Written Reference Text Section */}
          <div className="ref-viewer-section">
            <div className="ref-viewer-section-head">
              <span className="dropdown-section-label" style={{ margin: 0 }}>
                Written Reference Text
              </span>
              <FileText size={14} style={{ color: 'var(--accent)' }} />
            </div>
            <textarea
              className="summary-textarea"
              style={{ minHeight: 110 }}
              placeholder="Write detailed explanation, citations, or reference text..."
              value={reference.content}
              onChange={(e) =>
                onUpdateReference({
                  ...reference,
                  content: e.target.value,
                  updatedAt: Date.now(),
                })
              }
            />
          </div>
        </div>
      </div>
    </div>
  );
};

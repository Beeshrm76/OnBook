import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  ExternalLink,
  File as FileIcon,
  GripHorizontal,
  Paperclip,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type { ReferenceItem } from '../types/models';
import {
  fileToDataUrl,
  formatFileSize,
  normalizeExternalUrl,
  validateReferenceUploadFile,
} from '../utils/references';

interface ReferenceNoteLayerProps {
  references: ReferenceItem[];
  containerRef: React.RefObject<HTMLDivElement | null>;
  activeRefId?: string | null;
  pointingRefId?: string | null;
  onUpdateReference: (ref: ReferenceItem) => void;
  onDeleteReference: (refId: string) => void;
  onOpenReference: (refId: string) => void;
  onStartPointing: (refId: string, replaceAnchorId?: string) => void;
  onJumpToPage: (pageNumber: number) => void;
}

export const ReferenceNoteLayer: React.FC<ReferenceNoteLayerProps> = ({
  references,
  containerRef,
  activeRefId,
  pointingRefId,
  onUpdateReference,
  onDeleteReference,
  onOpenReference,
  onStartPointing,
  onJumpToPage,
}) => {
  if (references.length === 0) return null;

  return (
    <div className="reference-notes-layer">
      {references.map((item) => (
        <ReferenceCardItem
          key={item.id}
          item={item}
          containerRef={containerRef}
          isHighlighted={activeRefId === item.id}
          isPointing={pointingRefId === item.id}
          onUpdateReference={onUpdateReference}
          onDeleteReference={onDeleteReference}
          onOpenReference={onOpenReference}
          onStartPointing={onStartPointing}
          onJumpToPage={onJumpToPage}
        />
      ))}
    </div>
  );
};

interface ReferenceCardItemProps {
  item: ReferenceItem;
  containerRef: React.RefObject<HTMLDivElement | null>;
  isHighlighted: boolean;
  isPointing: boolean;
  onUpdateReference: (ref: ReferenceItem) => void;
  onDeleteReference: (refId: string) => void;
  onOpenReference: (refId: string) => void;
  onStartPointing: (refId: string, replaceAnchorId?: string) => void;
  onJumpToPage: (pageNumber: number) => void;
}

const ReferenceCardItem: React.FC<ReferenceCardItemProps> = ({
  item,
  containerRef,
  isHighlighted,
  isPointing,
  onUpdateReference,
  onDeleteReference,
  onOpenReference,
  onStartPointing,
  onJumpToPage,
}) => {
  const [dragging, setDragging] = useState(false);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const dragOrigin = useRef<{
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    if (isHighlighted && !item.collapsed && !item.title && !item.content) {
      titleInputRef.current?.focus();
    }
  }, [isHighlighted, item.collapsed, item.title, item.content]);

  const posX = dragPos ? dragPos.x : item.x;
  const posY = dragPos ? dragPos.y : item.y;

  const clampPosition = (nextX: number, nextY: number, isCollapsed: boolean) => {
    const el = containerRef.current;
    const width = el?.clientWidth || 720;
    const height = el?.clientHeight || 900;
    const cardW = isCollapsed ? 185 : 272;
    const cardH = isCollapsed ? 38 : 275;
    const maxX = Math.max(0.05, 1 - cardW / width);
    const maxY = Math.max(0.05, 1 - cardH / height);
    return {
      x: Math.min(Math.max(0.015, nextX), maxX),
      y: Math.min(Math.max(0.015, nextY), maxY),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('textarea')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const el = containerRef.current;
    if (!el) return;

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    dragOrigin.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: item.x,
      startY: item.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragging || !dragOrigin.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragOrigin.current.startClientX) / Math.max(rect.width, 1);
    const dy = (e.clientY - dragOrigin.current.startClientY) / Math.max(rect.height, 1);
    setDragPos(
      clampPosition(
        dragOrigin.current.startX + dx,
        dragOrigin.current.startY + dy,
        item.collapsed
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragging) return;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setDragging(false);
    if (dragPos) {
      onUpdateReference({
        ...item,
        x: dragPos.x,
        y: dragPos.y,
        updatedAt: Date.now(),
      });
    }
    setDragPos(null);
    dragOrigin.current = null;
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;

    try {
      validateReferenceUploadFile(file);
      setUploadError(null);
      const dataUrl = await fileToDataUrl(file);
      onUpdateReference({
        ...item,
        title: item.title || file.name,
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
        err instanceof Error ? err.message : 'Could not attach selected file.'
      );
    }
  };

  const hasContent =
    Boolean(item.attachment) || Boolean(item.videoUrl.trim()) || Boolean(item.content.trim());

  if (item.collapsed) {
    const pinLabel =
      item.title ||
      item.attachment?.name ||
      (item.videoUrl ? 'Video Reference' : item.content || 'Reference');

    return (
      <div
        className={`sticky-pin-pill reference-pin ${isPointing ? 'pointing' : ''}`}
        data-ref-id={item.id}
        style={{
          left: `${posX * 100}%`,
          top: `${posY * 100}%`,
          outline: isHighlighted ? '2px solid var(--accent)' : undefined,
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={(e) => {
          e.stopPropagation();
          if (!dragging) {
            onUpdateReference({ ...item, collapsed: false, updatedAt: Date.now() });
          }
        }}
        title={`${pinLabel} — click to expand or drag to move`}
      >
        <Paperclip size={13} />
        <span className="sticky-pin-text">{pinLabel}</span>
        {hasContent && (
          <button
            type="button"
            className="note-mini-btn"
            title="Open uploaded reference file, text, or video link"
            onClick={(e) => {
              e.stopPropagation();
              onOpenReference(item.id);
            }}
          >
            <ExternalLink size={12} />
          </button>
        )}
        <ChevronDown size={13} />
      </div>
    );
  }

  return (
    <div
      className={`sticky-note-card reference-note-card ${dragging ? 'dragging' : ''}`}
      data-ref-id={item.id}
      style={{
        left: `${posX * 100}%`,
        top: `${posY * 100}%`,
        outline: isHighlighted ? '2px solid var(--accent)' : undefined,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="sticky-note-header"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        title="Drag to move reference card"
      >
        <GripHorizontal size={14} style={{ opacity: 0.65, flexShrink: 0 }} />
        <Paperclip size={12} style={{ opacity: 0.8, flexShrink: 0 }} />
        <input
          ref={titleInputRef}
          className="sticky-note-title-input"
          value={item.title}
          placeholder="Reference title..."
          onChange={(e) =>
            onUpdateReference({ ...item, title: e.target.value, updatedAt: Date.now() })
          }
        />
        <button
          type="button"
          className="note-mini-btn"
          title="Collapse reference card"
          onClick={() =>
            onUpdateReference({ ...item, collapsed: true, updatedAt: Date.now() })
          }
        >
          <ChevronUp size={14} />
        </button>
      </div>

      {/* Linked / Pointed Text Portions */}
      <div className="ref-anchors-row">
        {item.anchors.length === 0 ? (
          <span className="ref-anchor-empty">No text pointed yet</span>
        ) : (
          item.anchors.map((a) => (
            <div key={a.id} className="ref-anchor-chip">
              <button
                type="button"
                className="ref-anchor-jump"
                title={`Jump to text on Page ${a.pageNumber}: "${a.text}"`}
                onClick={() => onJumpToPage(a.pageNumber)}
              >
                p.{a.pageNumber}: “{a.text.slice(0, 28)}
                {a.text.length > 28 ? '…' : ''}”
              </button>
              <button
                type="button"
                className="note-mini-btn"
                title="Remove this pointed text link"
                onClick={() =>
                  onUpdateReference({
                    ...item,
                    anchors: item.anchors.filter((x) => x.id !== a.id),
                    updatedAt: Date.now(),
                  })
                }
              >
                <X size={11} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Non-video file attachment */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,audio/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.epub,application/pdf,text/*"
        style={{ display: 'none' }}
        onChange={handleFilePicked}
      />

      {item.attachment && (
        <div className="ref-attachment-pill">
          <FileIcon size={13} style={{ flexShrink: 0 }} />
          <span className="ref-attachment-name" title={item.attachment.name}>
            {item.attachment.name}
          </span>
          <span className="ref-attachment-size">
            {formatFileSize(item.attachment.size)}
          </span>
          <button
            type="button"
            className="note-mini-btn"
            title="Remove uploaded file"
            onClick={() =>
              onUpdateReference({
                ...item,
                attachment: undefined,
                updatedAt: Date.now(),
              })
            }
          >
            <X size={12} />
          </button>
        </div>
      )}

      {uploadError && <div className="ref-error-banner">{uploadError}</div>}

      {/* Video Link field (links only, no video file upload) */}
      <div className="ref-video-link-row">
        <Video size={13} style={{ opacity: 0.75, flexShrink: 0 }} />
        <input
          type="url"
          className="ref-video-input"
          aria-label="Video reference link"
          placeholder="Video link (YouTube, Vimeo, URL — no video upload)"
          value={item.videoUrl}
          onChange={(e) =>
            onUpdateReference({ ...item, videoUrl: e.target.value, updatedAt: Date.now() })
          }
        />
        {item.videoUrl.trim() && normalizeExternalUrl(item.videoUrl) && (
          <a
            href={normalizeExternalUrl(item.videoUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="note-mini-btn"
            title="Open video link in new tab"
            onClick={(e) => e.stopPropagation()}
          >
            <ExternalLink size={12} />
          </a>
        )}
      </div>

      {/* Written Reference Text */}
      <textarea
        className="sticky-note-textarea ref-card-textarea"
        placeholder="Write reference text or notes..."
        value={item.content}
        onChange={(e) =>
          onUpdateReference({ ...item, content: e.target.value, updatedAt: Date.now() })
        }
      />

      <div className="sticky-note-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="ref-mini-action"
            title="Upload any non-video media or document file"
            onClick={() => {
              setUploadError(null);
              fileInputRef.current?.click();
            }}
          >
            <Upload size={12} />
            <span>{item.attachment ? 'Replace File' : 'Upload File'}</span>
          </button>

          <button
            type="button"
            className={`ref-mini-action ${isPointing ? 'active' : ''}`}
            title="Point this reference to a different text portion"
            onClick={() => onStartPointing(item.id)}
          >
            <Crosshair size={12} />
            <span>{isPointing ? 'Selecting...' : 'Point Text'}</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
          <button
            type="button"
            className="ref-open-btn"
            title="Open uploaded file, written text, or video link"
            onClick={() => onOpenReference(item.id)}
          >
            <ExternalLink size={12} />
            <span>Open</span>
          </button>

          <button
            type="button"
            className="note-mini-btn"
            title="Delete reference"
            onClick={() => onDeleteReference(item.id)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

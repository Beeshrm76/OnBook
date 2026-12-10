import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Crosshair,
  FileText,
  Paperclip,
  StickyNote,
  Trash2,
} from 'lucide-react';
import type {
  Highlight,
  HighlightColor,
  ReferenceItem,
  SelectionDraft,
} from '../types/models';
import {
  isPresetHighlightColor,
  PRESET_HIGHLIGHT_COLORS,
  resolveHighlightSwatch,
} from '../utils/highlightColors';
import { HighlightPalettePopover } from './HighlightPalettePopover';

interface SelectionToolbarProps {
  draft: SelectionDraft | null;
  activeHighlight: { highlight: Highlight; rect: DOMRect } | null;
  activeBrushColor: HighlightColor;
  customColors: string[];
  references: ReferenceItem[];
  onSaveCustomColor: (hex: string) => void;
  onCreateHighlight: (color: HighlightColor, withNote?: boolean) => void;
  onCreateReferenceForSelection: (draft: SelectionDraft) => void;
  onLinkSelectionToReference: (draft: SelectionDraft, refId: string) => void;
  onSendQuoteToSummary: (text: string, pageNumber: number) => void;
  onCopyText: (text: string) => void;
  onUpdateHighlightColor: (highlight: Highlight, color: HighlightColor) => void;
  onAttachNoteToHighlight: (highlight: Highlight) => void;
  onDeleteHighlight: (highlightId: string) => void;
}

export const SelectionToolbar: React.FC<SelectionToolbarProps> = ({
  draft,
  activeHighlight,
  activeBrushColor,
  customColors,
  references,
  onSaveCustomColor,
  onCreateHighlight,
  onCreateReferenceForSelection,
  onLinkSelectionToReference,
  onSendQuoteToSummary,
  onCopyText,
  onUpdateHighlightColor,
  onAttachNoteToHighlight,
  onDeleteHighlight,
}) => {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [refPickerOpen, setRefPickerOpen] = useState(false);

  useEffect(() => {
    setPaletteOpen(false);
    setRefPickerOpen(false);
  }, [draft?.text, draft?.pageNumber, activeHighlight?.highlight.id]);

  if (draft) {
    const clampedX = Math.min(
      Math.max(draft.anchorX, 200),
      window.innerWidth - 200
    );
    const clampedY = Math.max(draft.anchorY, 72);
    const openAbove = clampedY > 380;

    return (
      <div
        className="floating-toolbar"
        style={{ left: clampedX, top: clampedY }}
        onMouseDown={(e) => {
          if (!(e.target as HTMLElement).closest('input')) {
            e.preventDefault();
          }
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 2px' }}>
          {PRESET_HIGHLIGHT_COLORS.slice(0, 6).map((c) => (
            <button
              key={c.id}
              type="button"
              className="color-dot"
              style={{ background: c.swatch }}
              title={`Highlight (${c.label})`}
              onClick={() => onCreateHighlight(c.id, false)}
            />
          ))}
          {!isPresetHighlightColor(activeBrushColor) && (
            <button
              type="button"
              className="color-dot"
              style={{ background: resolveHighlightSwatch(activeBrushColor) }}
              title={`Highlight (${activeBrushColor})`}
              onClick={() => onCreateHighlight(activeBrushColor, false)}
            />
          )}
          <button
            type="button"
            className={`palette-trigger-btn ${paletteOpen ? 'active' : ''}`}
            title="Choose any custom color from palette"
            onClick={() => setPaletteOpen((v) => !v)}
          >
            <span className="palette-rainbow-dot" />
            <span>More</span>
          </button>
        </div>

        <span className="floating-divider" />

        <button
          type="button"
          className="floating-action-btn"
          title="Highlight & attach a sticky note"
          onClick={() => onCreateHighlight(activeBrushColor, true)}
        >
          <StickyNote size={14} />
          <span>Note</span>
        </button>

        <button
          type="button"
          className="floating-action-btn"
          title="Attach a media/text/video-link Reference to this text"
          onClick={() => {
            if (references.length === 0) {
              onCreateReferenceForSelection(draft);
            } else {
              setPaletteOpen(false);
              setRefPickerOpen((v) => !v);
            }
          }}
        >
          <Paperclip size={14} />
          <span>Reference</span>
          {references.length > 0 && <ChevronDown size={11} />}
        </button>

        <button
          type="button"
          className="floating-action-btn"
          title="Send quote into Summary Studio"
          onClick={() => onSendQuoteToSummary(draft.text, draft.pageNumber)}
        >
          <FileText size={14} />
          <span>Quote</span>
        </button>

        <button
          type="button"
          className="floating-action-btn"
          title="Copy selected text"
          onClick={() => onCopyText(draft.text)}
        >
          <Copy size={14} />
        </button>

        {refPickerOpen && (
          <div
            className="dropdown-panel narrow"
            style={{
              position: 'absolute',
              right: 0,
              ...(openAbove
                ? { bottom: 'calc(100% + 8px)' }
                : { top: 'calc(100% + 8px)' }),
              zIndex: 92,
            }}
          >
            <button
              type="button"
              className="menu-action-item"
              onClick={() => {
                setRefPickerOpen(false);
                onCreateReferenceForSelection(draft);
              }}
            >
              <Paperclip size={14} style={{ color: 'var(--accent)', marginTop: 2 }} />
              <div>
                <div className="menu-action-title">+ New Reference Here</div>
                <div className="menu-action-desc">
                  Upload a non-video file, write text, or add a video link
                </div>
              </div>
            </button>
            <div className="dropdown-section-label" style={{ padding: '4px 8px 0', margin: 0 }}>
              Or Point Existing Reference
            </div>
            <div style={{ maxHeight: 165, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {references.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="menu-action-item"
                  onClick={() => {
                    setRefPickerOpen(false);
                    onLinkSelectionToReference(draft, r.id);
                  }}
                >
                  <Crosshair size={13} style={{ color: 'var(--accent)', marginTop: 2 }} />
                  <div style={{ minWidth: 0 }}>
                    <div className="menu-action-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.title || r.attachment?.name || 'Untitled Reference'}
                    </div>
                    <div className="menu-action-desc">
                      Page {r.pageNumber} · {r.anchors.length} linked text
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {paletteOpen && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              ...(openAbove
                ? { bottom: 'calc(100% + 8px)' }
                : { top: 'calc(100% + 8px)' }),
              zIndex: 90,
            }}
          >
            <HighlightPalettePopover
              activeColor={activeBrushColor}
              customColors={customColors}
              title="Pick Any Highlight Color"
              onSelectColor={(color, saveCustomHex) => {
                if (saveCustomHex) onSaveCustomColor(saveCustomHex);
                setPaletteOpen(false);
                onCreateHighlight(color, false);
              }}
            />
          </div>
        )}
      </div>
    );
  }

  if (activeHighlight) {
    const { highlight, rect } = activeHighlight;
    const clampedX = Math.min(
      Math.max(rect.left + rect.width / 2, 200),
      window.innerWidth - 200
    );
    const clampedY = Math.max(rect.top - 10, 72);
    const openAbove = clampedY > 380;

    return (
      <div
        className="floating-toolbar"
        style={{ left: clampedX, top: clampedY }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 2px' }}>
          {PRESET_HIGHLIGHT_COLORS.slice(0, 6).map((c) => (
            <button
              key={c.id}
              type="button"
              className={`color-dot ${highlight.color === c.id ? 'selected' : ''}`}
              style={{ background: c.swatch }}
              title={`Change to ${c.label}`}
              onClick={() => onUpdateHighlightColor(highlight, c.id)}
            />
          ))}
          {!isPresetHighlightColor(highlight.color) && (
            <button
              type="button"
              className="color-dot selected"
              style={{ background: resolveHighlightSwatch(highlight.color) }}
              title={`Current custom color (${highlight.color})`}
              onClick={() => setPaletteOpen((v) => !v)}
            />
          )}
          <button
            type="button"
            className={`palette-trigger-btn ${paletteOpen ? 'active' : ''}`}
            title="Pick any color from palette"
            onClick={() => setPaletteOpen((v) => !v)}
          >
            <span className="palette-rainbow-dot" />
            <span>More</span>
          </button>
        </div>

        <span className="floating-divider" />

        <button
          type="button"
          className="floating-action-btn"
          onClick={() => onAttachNoteToHighlight(highlight)}
        >
          <StickyNote size={14} />
          <span>{highlight.noteId ? 'View Note' : '+ Note'}</span>
        </button>

        <button
          type="button"
          className="floating-action-btn"
          onClick={() => onSendQuoteToSummary(highlight.text, highlight.pageNumber)}
        >
          <FileText size={14} />
          <span>Quote</span>
        </button>

        <button
          type="button"
          className="floating-action-btn"
          style={{ color: 'var(--danger)' }}
          title="Remove highlight"
          onClick={() => onDeleteHighlight(highlight.id)}
        >
          <Trash2 size={14} />
        </button>

        {paletteOpen && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              ...(openAbove
                ? { bottom: 'calc(100% + 8px)' }
                : { top: 'calc(100% + 8px)' }),
              zIndex: 90,
            }}
          >
            <HighlightPalettePopover
              activeColor={highlight.color}
              customColors={customColors}
              title="Recolor Highlight"
              onSelectColor={(color, saveCustomHex) => {
                if (saveCustomHex) onSaveCustomColor(saveCustomHex);
                setPaletteOpen(false);
                onUpdateHighlightColor(highlight, color);
              }}
            />
          </div>
        )}
      </div>
    );
  }

  return null;
};

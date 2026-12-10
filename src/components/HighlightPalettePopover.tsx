import React, { useEffect, useState } from 'react';
import { Check, Pipette } from 'lucide-react';
import type { HighlightColor } from '../types/models';
import {
  EXTENDED_PALETTE_SWATCHES,
  normalizeHexColor,
  PRESET_HIGHLIGHT_COLORS,
  resolveHighlightBackground,
  resolveHighlightSwatch,
} from '../utils/highlightColors';

interface HighlightPalettePopoverProps {
  activeColor: HighlightColor;
  customColors: string[];
  title?: string;
  onSelectColor: (color: HighlightColor, saveCustomHex?: string) => void;
}

export const HighlightPalettePopover: React.FC<HighlightPalettePopoverProps> = ({
  activeColor,
  customColors,
  title = 'Choose Any Highlight Color',
  onSelectColor,
}) => {
  const initialHex = resolveHighlightSwatch(activeColor);
  const [hexDraft, setHexDraft] = useState(initialHex);

  useEffect(() => {
    setHexDraft(resolveHighlightSwatch(activeColor));
  }, [activeColor]);

  const validCustomHex = normalizeHexColor(hexDraft) || initialHex;

  const handleApplyCustom = () => {
    const normalized = normalizeHexColor(hexDraft);
    if (!normalized) return;
    onSelectColor(normalized, normalized);
  };

  return (
    <div
      className="highlight-palette-popover"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="dropdown-section-label" style={{ marginBottom: 2 }}>
        {title}
      </div>

      {/* 8 Eye-Comfort Presets */}
      <div className="palette-swatch-row">
        {PRESET_HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`palette-swatch-btn ${
              activeColor === c.id ? 'selected' : ''
            }`}
            style={{ background: c.swatch }}
            title={c.label}
            onClick={() => onSelectColor(c.id)}
          />
        ))}
      </div>

      {/* 24-Color Spectrum Grid */}
      <div>
        <div className="dropdown-section-label" style={{ marginBottom: 5 }}>
          Spectrum Swatches
        </div>
        <div className="palette-grid-24">
          {EXTENDED_PALETTE_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`palette-swatch-btn ${
                validCustomHex === hex && activeColor === hex ? 'selected' : ''
              }`}
              style={{ background: hex }}
              title={`Highlight ${hex}`}
              onClick={() => {
                setHexDraft(hex);
                onSelectColor(hex, hex);
              }}
            />
          ))}
        </div>
      </div>

      {/* Recent Custom Colors */}
      {customColors.length > 0 && (
        <div>
          <div className="dropdown-section-label" style={{ marginBottom: 5 }}>
            Recent Custom
          </div>
          <div className="palette-swatch-row">
            {customColors.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`palette-swatch-btn ${
                  activeColor.toUpperCase() === hex.toUpperCase()
                    ? 'selected'
                    : ''
                }`}
                style={{ background: hex }}
                title={`Use ${hex}`}
                onClick={() => {
                  setHexDraft(hex);
                  onSelectColor(hex);
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Any Color Picker + Hex Input + Live Paper Preview */}
      <div className="palette-custom-box">
        <div className="dropdown-section-label" style={{ marginBottom: 5 }}>
          Custom Color Wheel & Hex
        </div>
        <div className="palette-custom-row">
          <label
            className="palette-wheel-label"
            title="Open full spectrum color picker"
          >
            <input
              type="color"
              aria-label="Pick any custom highlight color"
              value={validCustomHex}
              onChange={(e) => {
                const upper = e.target.value.toUpperCase();
                setHexDraft(upper);
              }}
              className="palette-color-input"
            />
            <span
              className="palette-wheel-swatch"
              style={{ background: validCustomHex }}
            >
              <Pipette size={13} />
            </span>
          </label>

          <input
            type="text"
            aria-label="Hex color code"
            className="palette-hex-input"
            value={hexDraft}
            maxLength={7}
            placeholder="#F0D060"
            onChange={(e) => setHexDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyCustom();
              }
            }}
          />

          <button
            type="button"
            className="primary-pill-btn"
            style={{ height: 30, padding: '0 10px', fontSize: 12 }}
            onClick={handleApplyCustom}
          >
            <Check size={13} />
            <span>Apply</span>
          </button>
        </div>

        <div className="palette-live-preview">
          Preview:{' '}
          <span
            style={{
              background: resolveHighlightBackground(validCustomHex),
              padding: '1px 5px',
              borderRadius: 4,
            }}
          >
            highlighted reading text
          </span>
        </div>
      </div>
    </div>
  );
};

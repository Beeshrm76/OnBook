import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  FileDown,
  Loader2,
  RotateCcw,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type { CustomFontRecord, DocType, ReaderSettings } from '../types/models';
import {
  BUILTIN_FONTS,
  DOWNLOADABLE_FONT_CATALOG,
  downloadCatalogWebFont,
  importLocalFontFile,
  triggerFontFileDownload,
} from '../utils/fonts';

interface FontPopoverProps {
  docType: DocType;
  settings: ReaderSettings;
  customFonts: CustomFontRecord[];
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onAddCustomFont: (font: CustomFontRecord) => Promise<void>;
  onDeleteCustomFont: (fontId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export const FontPopover: React.FC<FontPopoverProps> = ({
  docType,
  settings,
  customFonts,
  onUpdateSettings,
  onAddCustomFont,
  onDeleteCustomFont,
  onNotify,
}) => {
  const [tab, setTab] = useState<'fonts' | 'download'>('fonts');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [fontError, setFontError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadCatalogFont = async (
    entry: (typeof DOWNLOADABLE_FONT_CATALOG)[number]
  ) => {
    setFontError(null);
    setDownloadingId(entry.id);
    try {
      const record = await downloadCatalogWebFont(entry);
      await onAddCustomFont(record);
      onUpdateSettings({ fontFamily: record.id });
      onNotify(`Downloaded & applied "${entry.name}"`);
    } catch (err) {
      setFontError(
        err instanceof Error
          ? err.message
          : 'Could not fetch font online. You can upload a .ttf or .woff2 file below.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleLocalFontUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFontError(null);
    try {
      const record = await importLocalFontFile(files[0]);
      await onAddCustomFont(record);
      onUpdateSettings({ fontFamily: record.id });
      onNotify(`Loaded font "${record.name}"`);
    } catch (err) {
      setFontError(
        err instanceof Error ? err.message : 'Could not load font file.'
      );
    }
  };

  return (
    <div
      className="dropdown-panel font-popover"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Type size={15} style={{ color: 'var(--accent)' }} />
          <strong style={{ fontSize: 13.5 }}>Font</strong>
        </div>
        <div className="segmented-tabs" style={{ padding: 2, border: 'none', gap: 3 }}>
          <button
            type="button"
            className={`seg-tab ${tab === 'fonts' ? 'active' : ''}`}
            style={{ padding: '4px 8px', fontSize: 11.5, whiteSpace: 'nowrap' }}
            onClick={() => setTab('fonts')}
          >
            Fonts
          </button>
          <button
            type="button"
            className={`seg-tab ${tab === 'download' ? 'active' : ''}`}
            style={{ padding: '4px 8px', fontSize: 11.5, whiteSpace: 'nowrap' }}
            onClick={() => setTab('download')}
          >
            Download
          </button>
        </div>
      </div>

      {/* Font Size & Spacing Controls */}
      <div className="font-size-box">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
          }}
        >
          <span className="dropdown-section-label" style={{ margin: 0 }}>
            Font Size
          </span>
          <div className="num-stepper">
            <button
              type="button"
              aria-label="Decrease font size"
              onClick={() =>
                onUpdateSettings({
                  fontSize: Math.max(12, settings.fontSize - 1),
                })
              }
            >
              A−
            </button>
            <span style={{ padding: '0 8px', fontSize: 12, fontWeight: 700 }}>
              {settings.fontSize}px
            </span>
            <button
              type="button"
              aria-label="Increase font size"
              onClick={() =>
                onUpdateSettings({
                  fontSize: Math.min(26, settings.fontSize + 1),
                })
              }
            >
              A+
            </button>
          </div>
        </div>

        <input
          type="range"
          aria-label="Font size slider"
          min={12}
          max={26}
          value={settings.fontSize}
          onChange={(e) =>
            onUpdateSettings({ fontSize: Number(e.target.value) })
          }
          style={{ width: '100%', accentColor: 'var(--accent)' }}
        />

        <div className="font-preset-row">
          {[
            { label: 'Compact', size: 15 },
            { label: 'Default', size: 17 },
            { label: 'Large', size: 20 },
            { label: 'XL', size: 23 },
          ].map((preset) => (
            <button
              key={preset.size}
              type="button"
              className={`mini-tool-btn ${
                settings.fontSize === preset.size ? 'accent' : ''
              }`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => onUpdateSettings({ fontSize: preset.size })}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            paddingTop: 4,
          }}
        >
          <span className="dropdown-section-label" style={{ margin: 0 }}>
            Line Spacing
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            {[
              { label: 'Snug', val: 1.55 },
              { label: 'Calm', val: 1.78 },
              { label: 'Airy', val: 2.0 },
            ].map((sp) => (
              <button
                key={sp.label}
                type="button"
                className={`mini-tool-btn ${
                  Math.abs((settings.lineHeight || 1.78) - sp.val) < 0.05
                    ? 'accent'
                    : ''
                }`}
                onClick={() => onUpdateSettings({ lineHeight: sp.val })}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>

        {docType === 'pdf' && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.35 }}>
            Applies font style &amp; size directly inside the uploaded PDF ({Math.round(settings.pdfZoom * (settings.fontSize / 17) * 100)}% scale). Click Original Font below to restore native PDF typography.
          </div>
        )}
      </div>

      <button
        type="button"
        className={`soft-pill-btn ${
          settings.fontFamily === 'original' ? '' : 'active'
        }`}
        style={{
          width: '100%',
          height: 31,
          fontSize: 12,
          justifyContent: 'center',
          background:
            settings.fontFamily === 'original'
              ? 'var(--bg-surface)'
              : 'var(--accent-soft)',
          color:
            settings.fontFamily === 'original'
              ? 'var(--text-secondary)'
              : 'var(--accent)',
          borderColor:
            settings.fontFamily === 'original'
              ? 'var(--border-subtle)'
              : 'color-mix(in srgb, var(--accent) 40%, transparent)',
        }}
        disabled={settings.fontFamily === 'original'}
        title="Revert applied font back to the original document font"
        onClick={() => {
          onUpdateSettings({ fontFamily: 'original' });
          onNotify('Reverted to original document font');
        }}
      >
        <RotateCcw size={13} />
        <span>
          {settings.fontFamily === 'original'
            ? 'Using Original Font'
            : 'Original Font'}
        </span>
      </button>

      {fontError && (
        <div
          style={{
            padding: '7px 9px',
            borderRadius: 8,
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            fontSize: 11.5,
            fontWeight: 600,
          }}
        >
          {fontError}
        </div>
      )}

      {tab === 'fonts' && (
        <div className="font-list-scroll">
          <div className="dropdown-section-label" style={{ marginBottom: 4 }}>
            Default Reading Fonts
          </div>
          <div className="font-option-grid">
            {BUILTIN_FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`font-option-card ${
                  settings.fontFamily === f.id ? 'active' : ''
                }`}
                onClick={() => onUpdateSettings({ fontFamily: f.id })}
              >
                <div
                  style={{
                    fontFamily: f.cssFamily,
                    fontSize: 14,
                    fontWeight: 600,
                  }}
                >
                  {f.name}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  {f.subtitle}
                </div>
              </button>
            ))}
          </div>

          {customFonts.length > 0 && (
            <>
              <div
                className="dropdown-section-label"
                style={{ margin: '8px 0 4px' }}
              >
                Downloaded & Custom Fonts ({customFonts.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {customFonts.map((f) => (
                  <div
                    key={f.id}
                    className={`font-custom-row ${
                      settings.fontFamily === f.id ? 'active' : ''
                    }`}
                    onClick={() => onUpdateSettings({ fontFamily: f.id })}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontFamily: f.cssFamily,
                          fontSize: 13.5,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {f.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {f.source === 'web' ? 'Downloaded web font' : 'Local font file'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      {f.fontFaces && f.fontFaces.length > 0 && (
                        <button
                          type="button"
                          className="note-mini-btn"
                          title={`Download ${f.name} font file`}
                          onClick={(e) => {
                            e.stopPropagation();
                            const ok = triggerFontFileDownload(f);
                            if (ok) onNotify(`Saved "${f.name}" font file`);
                          }}
                        >
                          <FileDown size={13} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="note-mini-btn"
                        title="Remove custom font"
                        style={{ color: 'var(--danger)' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomFont(f.id);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <button
            type="button"
            className="soft-pill-btn"
            style={{ width: '100%', justifyContent: 'center', height: 31, fontSize: 12, marginTop: 4 }}
            onClick={() => setTab('download')}
          >
            <Download size={13} style={{ color: 'var(--accent)' }} />
            <span>Download or Upload More Fonts</span>
          </button>
        </div>
      )}

      {tab === 'download' && (
        <div className="font-list-scroll">
          <div className="dropdown-section-label" style={{ marginBottom: 4 }}>
            Download Reading Fonts (Cached Offline)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {DOWNLOADABLE_FONT_CATALOG.map((entry) => {
              const installed = customFonts.find((cf) => cf.id === entry.id);
              const isBusy = downloadingId === entry.id;

              return (
                <div key={entry.id} className="font-download-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        fontFamily: installed ? installed.cssFamily : undefined,
                      }}
                    >
                      {entry.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {entry.subtitle}
                    </div>
                  </div>

                  {installed ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <button
                        type="button"
                        className={`mini-tool-btn ${
                          settings.fontFamily === installed.id ? 'accent' : ''
                        }`}
                        onClick={() =>
                          onUpdateSettings({ fontFamily: installed.id })
                        }
                      >
                        <Check size={12} />
                        <span>
                          {settings.fontFamily === installed.id
                            ? 'Active'
                            : 'Use'}
                        </span>
                      </button>
                      {installed.fontFaces && installed.fontFaces.length > 0 && (
                        <button
                          type="button"
                          className="note-mini-btn"
                          title={`Save ${entry.name} file to Downloads`}
                          onClick={() => {
                            if (triggerFontFileDownload(installed)) {
                              onNotify(`Downloaded "${entry.name}" font file`);
                            }
                          }}
                        >
                          <FileDown size={14} />
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="primary-pill-btn"
                      style={{ height: 28, padding: '0 9px', fontSize: 11.5 }}
                      disabled={isBusy}
                      onClick={() => handleDownloadCatalogFont(entry)}
                    >
                      {isBusy ? (
                        <Loader2 size={12} />
                      ) : (
                        <Download size={12} />
                      )}
                      <span>{isBusy ? 'Saving...' : 'Download'}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div
            style={{
              paddingTop: 8,
              borderTop: '1px solid var(--border-subtle)',
              marginTop: 4,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              style={{ display: 'none' }}
              onChange={(e) => handleLocalFontUpload(e.target.files)}
            />
            <button
              type="button"
              className="soft-pill-btn"
              style={{ width: '100%', justifyContent: 'center', height: 32, fontSize: 12 }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} style={{ color: 'var(--accent)' }} />
              <span>Import Font File (.ttf, .otf, .woff2)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

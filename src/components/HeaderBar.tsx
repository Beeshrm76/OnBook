import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileCode2,
  FileDown,
  FileJson,
  FileText,
  FolderOpen,
  Highlighter,
  Laptop,
  Maximize2,
  Mic,
  Minimize2,
  MonitorDown,
  Moon,
  PanelLeft,
  PanelRight,
  Paperclip,
  Printer,
  Redo2,
  ScrollText,
  Square,
  StickyNote,
  Sun,
  Type,
  Undo2,
} from 'lucide-react';
import type {
  CustomFontRecord,
  DocType,
  HighlightColor,
  ReaderSettings,
  ThemeId,
} from '../types/models';
import {
  isPresetHighlightColor,
  PRESET_HIGHLIGHT_COLORS,
  resolveHighlightLabel,
  resolveHighlightSwatch,
} from '../utils/highlightColors';
import { formatVoiceDuration } from '../utils/voiceAudio';
import { FontPopover } from './FontPopover';
import { HighlightPalettePopover } from './HighlightPalettePopover';

const THEMES: {
  id: ThemeId;
  label: string;
  bg: string;
  page: string;
  accent: string;
}[] = [
  {
    id: 'warm-paper',
    label: 'Warm Paper',
    bg: '#EDE7DC',
    page: '#FCF9F3',
    accent: '#A65D3B',
  },
  {
    id: 'soft-sage',
    label: 'Soft Sage',
    bg: '#DCE5DC',
    page: '#F3F7F2',
    accent: '#3A7656',
  },
  {
    id: 'amber-dusk',
    label: 'Amber Dusk',
    bg: '#E2D3B8',
    page: '#F5EBD7',
    accent: '#A65E1C',
  },
  {
    id: 'midnight-slate',
    label: 'Midnight',
    bg: '#15171B',
    page: '#22262E',
    accent: '#D49063',
  },
  {
    id: 'deep-night',
    label: 'Deep Night',
    bg: '#0D0F12',
    page: '#181C22',
    accent: '#D89668',
  },
];

interface HeaderBarProps {
  hasDoc: boolean;
  docTitle: string;
  docType: DocType;
  currentPage: number;
  totalPages: number;
  lastReadPage: number;
  summaryCount: number;
  leftOpen: boolean;
  rightOpen: boolean;
  canUndo: boolean;
  canRedo: boolean;
  canInstallApp: boolean;
  isAppInstalled: boolean;
  isFullscreen: boolean;
  isRecordingVoice: boolean;
  recordingSeconds: number;
  settings: ReaderSettings;
  customFonts: CustomFontRecord[];
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onOpenLibrary: () => void;
  onJumpToPage: (page: number, fromTurn?: boolean) => void;
  onContinueLastRead: () => void;
  onAddStickyNote: () => void;
  onAddReference: () => void;
  onToggleVoiceNote: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
  onAddCustomFont: (font: CustomFontRecord) => Promise<void>;
  onDeleteCustomFont: (fontId: string) => Promise<void>;
  onNotify: (msg: string) => void;
  onDownloadOriginal: () => void;
  onDownloadNotesMd: () => void;
  onDownloadStudyHtml: () => void;
  onDownloadBackupJson: () => void;
  onInstallApp: () => void;
  onToggleFullscreen: () => void;
  onPopoverOpenChange?: (open: boolean) => void;
  onHeaderHoverChange?: (hovered: boolean) => void;
  onPrintPdf: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  hasDoc,
  docTitle,
  docType,
  currentPage,
  totalPages,
  lastReadPage,
  summaryCount,
  leftOpen,
  rightOpen,
  canUndo,
  canRedo,
  canInstallApp,
  isAppInstalled,
  isFullscreen,
  isRecordingVoice,
  recordingSeconds,
  settings,
  customFonts,
  onToggleLeft,
  onToggleRight,
  onOpenLibrary,
  onJumpToPage,
  onContinueLastRead,
  onAddStickyNote,
  onAddReference,
  onToggleVoiceNote,
  onUndo,
  onRedo,
  onUpdateSettings,
  onAddCustomFont,
  onDeleteCustomFont,
  onNotify,
  onDownloadOriginal,
  onDownloadNotesMd,
  onDownloadStudyHtml,
  onDownloadBackupJson,
  onInstallApp,
  onToggleFullscreen,
  onPopoverOpenChange,
  onHeaderHoverChange,
  onPrintPdf,
}) => {
  const [pageDraft, setPageDraft] = useState(String(currentPage));
  const [openMenu, setOpenMenu] = useState<
    'display' | 'download' | 'palette' | 'font' | null
  >(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const lastLightThemeRef = useRef<ThemeId>('warm-paper');
  const lastDarkThemeRef = useRef<ThemeId>('midnight-slate');

  const isDarkTheme =
    settings.theme === 'midnight-slate' || settings.theme === 'deep-night';

  useEffect(() => {
    if (isDarkTheme) {
      lastDarkThemeRef.current = settings.theme;
    } else {
      lastLightThemeRef.current = settings.theme;
    }
  }, [settings.theme, isDarkTheme]);

  useEffect(() => {
    setPageDraft(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    onPopoverOpenChange?.(openMenu !== null);
  }, [openMenu, onPopoverOpenChange]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        menuWrapRef.current &&
        !menuWrapRef.current.contains(e.target as Node)
      ) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const commitPageDraft = () => {
    const num = Number(pageDraft);
    if (!Number.isNaN(num)) {
      const clamped = Math.min(Math.max(1, Math.round(num)), totalPages);
      onJumpToPage(clamped);
      setPageDraft(String(clamped));
    } else {
      setPageDraft(String(currentPage));
    }
  };

  return (
    <header
      className="top-header"
      onMouseEnter={() => onHeaderHoverChange?.(true)}
      onMouseLeave={() => onHeaderHoverChange?.(false)}
    >
      {/* Left: Brand & Library */}
      <div className="header-group">
        <button
          type="button"
          className={`icon-btn ${leftOpen && hasDoc ? 'active' : ''}`}
          disabled={!hasDoc}
          title="Toggle Pages & Notes Sidebar"
          onClick={onToggleLeft}
        >
          <PanelLeft size={17} />
        </button>

        <div className="brand-mark">
          <span className="brand-icon">
            <BookMarked size={15} />
          </span>
          <span className="hide-sm">OnBook</span>
        </div>

        <button
          type="button"
          className="doc-title-btn"
          title={hasDoc ? `Switch or open document (${docTitle})` : 'Open a document'}
          onClick={onOpenLibrary}
        >
          <FolderOpen size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span className="doc-title-text">
            {hasDoc ? docTitle : 'Documents'}
          </span>
        </button>
      </div>

      {/* Center: Page Controls */}
      {hasDoc && (
        <div className="header-center">
          <div className="page-nav-pill">
            <button
              type="button"
              className="icon-btn"
              style={{ height: 28, minWidth: 28, padding: 0 }}
              disabled={currentPage <= 1}
              title="Previous page"
              onClick={() => onJumpToPage(currentPage - 1, true)}
            >
              <ChevronLeft size={16} />
            </button>

            <input
              type="text"
              inputMode="numeric"
              className="page-input"
              aria-label="Jump to page number"
              placeholder="Pg"
              title={`Enter page number (1–${totalPages}) and press Enter`}
              value={pageDraft}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setPageDraft(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => {
                if (pageDraft.trim() === '') {
                  setPageDraft(String(currentPage));
                } else {
                  commitPageDraft();
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitPageDraft();
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                  setPageDraft(String(currentPage));
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            <span className="page-total-label" style={{ paddingRight: 4 }}>
              / {totalPages}
            </span>

            <button
              type="button"
              className="icon-btn"
              style={{ height: 28, minWidth: 28, padding: 0 }}
              disabled={currentPage >= totalPages}
              title="Next page"
              onClick={() => onJumpToPage(currentPage + 1, true)}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            className={`continue-read-btn ${
              currentPage !== lastReadPage ? 'away' : ''
            }`}
            title={
              currentPage === lastReadPage
                ? `Last read mark is on Page ${lastReadPage}`
                : `Continue reading from last read page (Page ${lastReadPage})`
            }
            onClick={onContinueLastRead}
          >
            <BookmarkCheck size={14} style={{ flexShrink: 0 }} />
            <span>
              <span className="hide-lg">Continue · </span>p.{lastReadPage}
            </span>
          </button>

          <div className="mode-pill-switch hide-sm" title="Switch reading view mode">
            <button
              type="button"
              className={`mode-pill-btn ${
                settings.viewMode === 'scroll' ? 'active' : ''
              }`}
              title="Continuous scroll mode"
              onClick={() => onUpdateSettings({ viewMode: 'scroll' })}
            >
              <ScrollText size={13} />
              <span>Scroll</span>
            </button>
            <button
              type="button"
              className={`mode-pill-btn ${
                settings.viewMode === 'flip' ? 'active' : ''
              }`}
              title="Book Flip mode — swipe or drag corners like a real book"
              onClick={() => onUpdateSettings({ viewMode: 'flip' })}
            >
              <BookOpen size={13} />
              <span>Flip</span>
            </button>
          </div>
        </div>
      )}

      {/* Right: Highlight, Sticky Note, Eye-Comfort, Browser Download, Summary Toggle */}
      <div className="header-group" ref={menuWrapRef}>
        <div className="hl-color-dots hide-sm" title="Undo & Redo (Ctrl+Z / Ctrl+Y)">
          <button
            type="button"
            className="icon-btn"
            style={{ height: 26, minWidth: 26, padding: 0 }}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            onClick={onUndo}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ height: 26, minWidth: 26, padding: 0 }}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            onClick={onRedo}
          >
            <Redo2 size={14} />
          </button>
        </div>

        <div className="popover-anchor hide-sm">
          <div className="hl-color-dots" title="Highlight Colors & Palette">
            <button
              type="button"
              className={`icon-btn ${settings.quickHighlightMode ? 'active' : ''}`}
              style={{ height: 26, minWidth: 26, padding: '0 6px', fontSize: 12 }}
              title={
                settings.quickHighlightMode
                  ? 'Quick Highlight ON: drag over text to highlight immediately'
                  : 'Enable Quick Highlight Brush (auto-highlight on selection)'
              }
              onClick={() =>
                onUpdateSettings({
                  quickHighlightMode: !settings.quickHighlightMode,
                })
              }
            >
              <Highlighter size={14} />
            </button>
            {PRESET_HIGHLIGHT_COLORS.slice(0, 3).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`color-dot ${
                  settings.activeHighlightColor === c.id ? 'selected' : ''
                }`}
                style={{ background: c.swatch }}
                title={`Highlight shade: ${c.label}`}
                onClick={() =>
                  onUpdateSettings({
                    activeHighlightColor: c.id as HighlightColor,
                  })
                }
              />
            ))}
            {!isPresetHighlightColor(settings.activeHighlightColor) && (
              <button
                type="button"
                className="color-dot selected"
                style={{
                  background: resolveHighlightSwatch(settings.activeHighlightColor),
                }}
                title={`Active custom color: ${resolveHighlightLabel(
                  settings.activeHighlightColor
                )}`}
                onClick={() =>
                  setOpenMenu((m) => (m === 'palette' ? null : 'palette'))
                }
              />
            )}
            <button
              type="button"
              className={`palette-trigger-btn ${
                openMenu === 'palette' ? 'active' : ''
              }`}
              title="Open full color palette to choose any highlight color"
              onClick={() =>
                setOpenMenu((m) => (m === 'palette' ? null : 'palette'))
              }
            >
              <span className="palette-rainbow-dot" />
              <span className="hide-lg">Palette</span>
            </button>
          </div>

          {openMenu === 'palette' && (
            <div style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 60 }}>
              <HighlightPalettePopover
                activeColor={settings.activeHighlightColor}
                customColors={settings.customHighlightColors || []}
                onSelectColor={(color, saveCustomHex) => {
                  const nextCustom = saveCustomHex
                    ? [
                        saveCustomHex,
                        ...(settings.customHighlightColors || []).filter(
                          (h) => h.toUpperCase() !== saveCustomHex.toUpperCase()
                        ),
                      ].slice(0, 8)
                    : settings.customHighlightColors || [];
                  onUpdateSettings({
                    activeHighlightColor: color,
                    customHighlightColors: nextCustom,
                  });
                  setOpenMenu(null);
                }}
              />
            </div>
          )}
        </div>

        <div className="hl-color-dots" style={{ gap: 2, padding: 2, flexShrink: 0 }}>
          <button
            type="button"
            className="soft-pill-btn"
            style={{ border: 'none', height: 28, padding: '0 8px' }}
            disabled={!hasDoc}
            title="Add text sticky note on current page"
            onClick={onAddStickyNote}
          >
            <StickyNote size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span className="hide-sm" style={{ whiteSpace: 'nowrap' }}>
              Note
            </span>
          </button>

          <button
            type="button"
            className={`soft-pill-btn ${isRecordingVoice ? 'voice-recording-pill' : ''}`}
            style={{ border: 'none', height: 28, padding: '0 8px' }}
            disabled={!hasDoc}
            title={
              isRecordingVoice
                ? 'Stop recording and save voice sticky note'
                : 'Add a voice sticky note card on current page'
            }
            onClick={onToggleVoiceNote}
          >
            {isRecordingVoice ? (
              <Square size={12} fill="currentColor" style={{ flexShrink: 0 }} />
            ) : (
              <Mic size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            )}
            <span className="hide-sm" style={{ whiteSpace: 'nowrap' }}>
              {isRecordingVoice
                ? `Stop ${formatVoiceDuration(recordingSeconds)}`
                : 'Voice'}
            </span>
          </button>
        </div>

        <button
          type="button"
          className="soft-pill-btn header-reference-btn"
          style={{ padding: '0 10px', flexShrink: 0 }}
          disabled={!hasDoc}
          title="Add Reference (attach any non-video file, text note, or video link)"
          onClick={onAddReference}
        >
          <Paperclip size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span style={{ whiteSpace: 'nowrap' }}>Reference</span>
        </button>

        {/* Font Edit Button (replaces duplicate sticky button) */}
        <div className="popover-anchor">
          <button
            type="button"
            className={`soft-pill-btn ${openMenu === 'font' ? 'active' : ''}`}
            style={{ padding: '0 9px' }}
            title="Edit font family, font size & download fonts"
            onClick={() =>
              setOpenMenu((m) => (m === 'font' ? null : 'font'))
            }
          >
            <Type size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span className="hide-sm" style={{ whiteSpace: 'nowrap' }}>
              Font
            </span>
          </button>

          {openMenu === 'font' && (
            <FontPopover
              docType={docType}
              settings={settings}
              customFonts={customFonts}
              onUpdateSettings={onUpdateSettings}
              onAddCustomFont={onAddCustomFont}
              onDeleteCustomFont={onDeleteCustomFont}
              onNotify={onNotify}
            />
          )}
        </div>

        {/* One-Click Dark / Light Mode Toggle */}
        <button
          type="button"
          className={`icon-btn ${isDarkTheme ? 'active' : ''}`}
          title={
            isDarkTheme
              ? 'Switch to Light Eye-Comfort Theme'
              : 'Switch to Dark Theme'
          }
          onClick={() =>
            onUpdateSettings({
              theme: isDarkTheme
                ? lastLightThemeRef.current
                : lastDarkThemeRef.current,
            })
          }
        >
          {isDarkTheme ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {/* Eye-Comfort & Display Settings */}
        <div className="popover-anchor">
          <button
            type="button"
            className={`icon-btn ${openMenu === 'display' ? 'active' : ''}`}
            title="Eye-comfort colors & reading layout"
            onClick={() =>
              setOpenMenu((m) => (m === 'display' ? null : 'display'))
            }
          >
            <Eye size={16} />
          </button>

          {openMenu === 'display' && (
            <div className="dropdown-panel" onClick={(e) => e.stopPropagation()}>
              <div>
                <div className="dropdown-section-label">Eye-Comfort Themes</div>
                <div className="theme-grid">
                  {THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`theme-card ${
                        settings.theme === t.id ? 'active' : ''
                      }`}
                      onClick={() => onUpdateSettings({ theme: t.id })}
                    >
                      <span
                        className="theme-swatch"
                        style={{
                          background: `linear-gradient(135deg, ${t.page} 55%, ${t.accent} 55%)`,
                        }}
                      />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="dropdown-section-label">Reading Mode</div>
                <div className="scope-toggle-row">
                  <button
                    type="button"
                    className={`scope-chip ${
                      settings.viewMode === 'scroll' ? 'active' : ''
                    }`}
                    onClick={() => onUpdateSettings({ viewMode: 'scroll' })}
                  >
                    Scroll
                  </button>
                  <button
                    type="button"
                    className={`scope-chip ${
                      settings.viewMode === 'flip' ? 'active' : ''
                    }`}
                    onClick={() => onUpdateSettings({ viewMode: 'flip' })}
                  >
                    Book Flip
                  </button>
                  <button
                    type="button"
                    className={`scope-chip ${
                      settings.viewMode === 'single' ? 'active' : ''
                    }`}
                    onClick={() => onUpdateSettings({ viewMode: 'single' })}
                  >
                    Single
                  </button>
                </div>
              </div>

              <div>
                <div className="dropdown-section-label">Typography</div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div className="scope-toggle-row" style={{ flex: 1 }}>
                    <button
                      type="button"
                      className={`scope-chip ${
                        settings.fontFamily === 'original' ? 'active' : ''
                      }`}
                      onClick={() => onUpdateSettings({ fontFamily: 'original' })}
                    >
                      Orig
                    </button>
                    <button
                      type="button"
                      className={`scope-chip ${
                        settings.fontFamily === 'serif' ? 'active' : ''
                      }`}
                      onClick={() => onUpdateSettings({ fontFamily: 'serif' })}
                    >
                      Serif
                    </button>
                    <button
                      type="button"
                      className={`scope-chip ${
                        settings.fontFamily === 'sans' ? 'active' : ''
                      }`}
                      onClick={() => onUpdateSettings({ fontFamily: 'sans' })}
                    >
                      Sans
                    </button>
                  </div>
                  <div className="num-stepper">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          fontSize: Math.max(12, settings.fontSize - 1),
                        })
                      }
                    >
                      A−
                    </button>
                    <span style={{ padding: '0 6px', fontSize: 12, fontWeight: 700 }}>
                      {settings.fontSize}
                    </span>
                    <button
                      type="button"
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
              </div>

              {docType === 'pdf' && (
                <div>
                  <div className="dropdown-section-label">PDF Zoom & Night Comfort</div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div className="num-stepper">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            pdfZoom: Math.max(
                              0.75,
                              Number((settings.pdfZoom - 0.1).toFixed(2))
                            ),
                          })
                        }
                      >
                        −
                      </button>
                      <span style={{ padding: '0 8px', fontSize: 12, fontWeight: 700 }}>
                        {Math.round(settings.pdfZoom * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            pdfZoom: Math.min(
                              1.9,
                              Number((settings.pdfZoom + 0.1).toFixed(2))
                            ),
                          })
                        }
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className={`mini-tool-btn ${
                        settings.pdfDarkAdapt ? 'accent' : ''
                      }`}
                      onClick={() =>
                        onUpdateSettings({ pdfDarkAdapt: !settings.pdfDarkAdapt })
                      }
                    >
                      Night Page {settings.pdfDarkAdapt ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div
                  className="dropdown-section-label"
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Sun size={12} /> Warmth Softener
                  </span>
                  <span>{settings.warmthOverlay}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={35}
                  value={settings.warmthOverlay}
                  onChange={(e) =>
                    onUpdateSettings({ warmthOverlay: Number(e.target.value) })
                  }
                  style={{ width: '100%', accentColor: 'var(--accent)' }}
                />
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className={`icon-btn ${isFullscreen ? 'active' : ''}`}
          title={
            isFullscreen
              ? 'Exit Full Screen Reading (Esc or F)'
              : 'Full Screen Reading — auto-hides toolbars until mouse moves (F)'
          }
          onClick={onToggleFullscreen}
        >
          {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>

        {!hasDoc && canInstallApp && !isAppInstalled && (
          <button
            type="button"
            className="soft-pill-btn"
            style={{ padding: '0 10px' }}
            title="Install OnBook app & create a desktop shortcut"
            onClick={onInstallApp}
          >
            <MonitorDown size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span className="hide-sm" style={{ whiteSpace: 'nowrap' }}>
              Install App
            </span>
          </button>
        )}

        {/* Browser Download & Install App Options */}
        <div className="popover-anchor">
          <button
            type="button"
            className={`soft-pill-btn ${openMenu === 'download' ? 'active' : ''}`}
            title="Install app shortcut & download document exports"
            onClick={() =>
              setOpenMenu((m) => (m === 'download' ? null : 'download'))
            }
          >
            <Download size={15} style={{ color: 'var(--accent)' }} />
            <span className="hide-sm">Download</span>
          </button>

          {openMenu === 'download' && (
            <div
              className="dropdown-panel narrow"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="dropdown-section-label"
                style={{ padding: '4px 8px 2px', margin: 0 }}
              >
                Browser App Shortcut
              </div>

              <button
                type="button"
                className="menu-action-item"
                style={{
                  background: 'var(--accent-soft)',
                  marginBottom: 4,
                }}
                onClick={() => {
                  onInstallApp();
                  setOpenMenu(null);
                }}
              >
                <Laptop size={16} style={{ color: 'var(--accent)', marginTop: 2 }} />
                <div>
                  <div className="menu-action-title" style={{ color: 'var(--accent)' }}>
                    {isAppInstalled ? 'OnBook App Installed' : 'Install OnBook App'}
                  </div>
                  <div className="menu-action-desc">
                    {isAppInstalled
                      ? 'Already installed — launch anytime from your app shortcut'
                      : canInstallApp
                        ? 'Create a browser & desktop app shortcut (works offline)'
                        : 'Use the Install icon in the address bar or browser menu to create an app shortcut'}
                  </div>
                </div>
              </button>

              {hasDoc && (
                <>
                  <div
                    className="dropdown-section-label"
                    style={{ padding: '4px 8px 2px', margin: 0 }}
                  >
                    Document Exports
                  </div>

                  <button
                    type="button"
                    className="menu-action-item"
                    onClick={() => {
                      onDownloadOriginal();
                      setOpenMenu(null);
                    }}
                  >
                    <FileDown size={16} style={{ color: 'var(--accent)', marginTop: 2 }} />
                    <div>
                      <div className="menu-action-title">
                        Download Document ({docType === 'pdf' ? '.pdf' : docType === 'markdown' ? '.md' : '.txt'})
                      </div>
                      <div className="menu-action-desc">
                        Save the source document file to your computer
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="menu-action-item"
                    onClick={() => {
                      onDownloadStudyHtml();
                      setOpenMenu(null);
                    }}
                  >
                    <FileCode2 size={16} style={{ color: 'var(--accent)', marginTop: 2 }} />
                    <div>
                      <div className="menu-action-title">
                        Download Study Pack (.html)
                      </div>
                      <div className="menu-action-desc">
                        Eye-comfort offline webpage with pages, notes & summaries
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="menu-action-item"
                    onClick={() => {
                      onDownloadNotesMd();
                      setOpenMenu(null);
                    }}
                  >
                    <FileText size={16} style={{ color: 'var(--accent)', marginTop: 2 }} />
                    <div>
                      <div className="menu-action-title">
                        Download Notes & Summaries (.md)
                      </div>
                      <div className="menu-action-desc">
                        Page & range summaries, sticky notes & highlights
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="menu-action-item"
                    onClick={() => {
                      onDownloadBackupJson();
                      setOpenMenu(null);
                    }}
                  >
                    <FileJson size={16} style={{ color: 'var(--accent)', marginTop: 2 }} />
                    <div>
                      <div className="menu-action-title">
                        Download Full Backup (.json)
                      </div>
                      <div className="menu-action-desc">
                        Portable backup file you can re-import later
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="menu-action-item"
                    onClick={() => {
                      setOpenMenu(null);
                      onPrintPdf();
                    }}
                  >
                    <Printer size={16} style={{ color: 'var(--accent)', marginTop: 2 }} />
                    <div>
                      <div className="menu-action-title">Print / Save as PDF</div>
                      <div className="menu-action-desc">
                        Use browser print dialog to export PDF pages
                      </div>
                    </div>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Toggle Summary Studio */}
        <button
          type="button"
          className={`icon-btn ${rightOpen && hasDoc ? 'active' : ''}`}
          disabled={!hasDoc}
          title="Toggle Summary Studio panel"
          onClick={onToggleRight}
        >
          <PanelRight size={17} />
          {hasDoc && summaryCount > 0 && (
            <span className="badge-count">{summaryCount}</span>
          )}
        </button>
      </div>
    </header>
  );
};

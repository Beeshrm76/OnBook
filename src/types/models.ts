export type ThemeId =
  | 'warm-paper'
  | 'soft-sage'
  | 'amber-dusk'
  | 'midnight-slate'
  | 'deep-night';

export type ReaderViewMode = 'scroll' | 'single' | 'flip';

export type DocType = 'markdown' | 'text' | 'pdf';

export type PresetHighlightColor =
  | 'butter'
  | 'mint'
  | 'sky'
  | 'coral'
  | 'lavender'
  | 'peach'
  | 'rose'
  | 'sage';

export type HighlightColor = PresetHighlightColor | (string & {});

export type StickyNoteColor = 'butter' | 'sage' | 'peach' | 'sky' | 'lilac';

export interface VoiceMemoData {
  dataUrl: string;
  mimeType: string;
  durationSec: number;
  recordedAt: number;
}

export interface VoiceRecordingControls {
  activeNoteId: string | null;
  elapsedSec: number;
  level: number;
  errorMsg: string | null;
  errorNoteId: string | null;
  speechSupported: boolean;
  transcribeEnabled: boolean;
  onToggleTranscribe: () => void;
  onStartRecording: (noteId: string) => Promise<void>;
  onStopRecording: () => void;
  onCancelRecording: () => void;
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DocumentRecord {
  id: string;
  title: string;
  subtitle?: string;
  type: DocType;
  pageCount: number;
  pages?: string[];
  fileSize?: number;
  lastPage: number;
  lastReadPage?: number;
  isSample?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Highlight {
  id: string;
  docId: string;
  pageNumber: number;
  color: HighlightColor;
  text: string;
  startOffset?: number;
  endOffset?: number;
  rects?: NormalizedRect[];
  noteId?: string;
  createdAt: number;
}

export interface StickyNote {
  id: string;
  docId: string;
  pageNumber: number;
  title: string;
  content: string;
  color: StickyNoteColor;
  x: number;
  y: number;
  collapsed: boolean;
  linkedHighlightId?: string;
  linkedQuote?: string;
  voiceMemo?: VoiceMemoData;
  createdAt: number;
  updatedAt: number;
}

export interface ReferenceTarget {
  id: string;
  pageNumber: number;
  text: string;
  startOffset?: number;
  endOffset?: number;
  rects?: NormalizedRect[];
}

export interface ReferenceAttachment {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface ReferenceItem {
  id: string;
  docId: string;
  pageNumber: number;
  title: string;
  content: string;
  videoUrl: string;
  attachment?: ReferenceAttachment;
  anchors: ReferenceTarget[];
  x: number;
  y: number;
  collapsed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SummaryEntry {
  id: string;
  docId: string;
  scopeType: 'page' | 'range';
  startPage: number;
  endPage: number;
  title: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  docId: string;
  pageNumber: number;
  label: string;
  createdAt: number;
}

export interface CustomFontFacePayload {
  family: string;
  weight: string;
  style: string;
  data: ArrayBuffer;
}

export interface CustomFontRecord {
  id: string;
  name: string;
  cssFamily: string;
  category: 'serif' | 'sans' | 'mono';
  source: 'web' | 'file';
  stylesheetUrl?: string;
  fileExtension?: string;
  fontFaces?: CustomFontFacePayload[];
  createdAt: number;
}

export interface ReaderSettings {
  theme: ThemeId;
  viewMode: ReaderViewMode;
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
  pdfZoom: number;
  warmthOverlay: number;
  pdfDarkAdapt: boolean;
  activeHighlightColor: HighlightColor;
  customHighlightColors: string[];
  quickHighlightMode: boolean;
}

export interface SelectionDraft {
  pageNumber: number;
  text: string;
  startOffset?: number;
  endOffset?: number;
  rects?: NormalizedRect[];
  anchorX: number;
  anchorY: number;
}

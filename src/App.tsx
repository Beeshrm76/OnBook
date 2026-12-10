import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ClipboardPaste,
  Crosshair,
  Globe,
  Minimize2,
  MonitorDown,
  Upload,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { BookFlipReader } from './components/BookFlipReader';
import { DocumentLibraryModal } from './components/DocumentLibraryModal';
import { DocumentSidebar } from './components/DocumentSidebar';
import { HeaderBar } from './components/HeaderBar';
import { PdfPageView } from './components/PdfPageView';
import { ReferenceViewerModal } from './components/ReferenceViewerModal';
import { SelectionToolbar } from './components/SelectionToolbar';
import {
  SummaryComposerDraft,
  SummaryPanel,
} from './components/SummaryPanel';
import { TextPageView } from './components/TextPageView';
import {
  clearAllDocuments,
  deleteCustomFont,
  deleteDocument,
  deleteRecord,
  getAllCustomFonts,
  getAllDocuments,
  getPdfBuffer,
  initDatabaseAndSeed,
  loadDocAnnotations,
  loadSettings,
  putRecord,
  replaceDocAnnotations,
  saveCustomFont,
  saveDocument,
  saveSettings,
} from './storage/db';
import type {
  Bookmark,
  CustomFontRecord,
  DocumentRecord,
  Highlight,
  HighlightColor,
  ReaderSettings,
  ReferenceItem,
  ReferenceTarget,
  SelectionDraft,
  StickyNote,
  StickyNoteColor,
  SummaryEntry,
  VoiceMemoData,
} from './types/models';
import { useVoiceRecorder } from './hooks/useVoiceRecorder';
import { formatVoiceDuration } from './utils/voiceAudio';
import {
  downloadJsonBackup,
  downloadNotesMarkdown,
  downloadOriginalDocument,
  downloadStudyHtmlReport,
} from './utils/exportDownloads';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  activateCustomFontInBrowser,
  resolveFontFamilyCss,
} from './utils/fonts';
import { mapHighlightToStickyColor } from './utils/highlightColors';
import { parseImportedFile } from './utils/importFile';
import { getPdfJs } from './utils/pdfWorker';

const LAST_DOC_KEY = 'onbook_last_doc_id_v1';

interface AnnotationSnapshot {
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  summaries: SummaryEntry[];
  bookmarks: Bookmark[];
  references: ReferenceItem[];
}

interface HistoryEntry {
  label: string;
  snapshot: AnnotationSnapshot;
  groupKey?: string;
  timestamp: number;
}

export const App: React.FC = () => {
  const [settings, setSettings] = useState<ReaderSettings>(() => loadSettings());
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [customFonts, setCustomFonts] = useState<CustomFontRecord[]>([]);
  const [activeDocId, setActiveDocId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [stickyNotes, setStickyNotes] = useState<StickyNote[]>([]);
  const [summaries, setSummaries] = useState<SummaryEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [references, setReferences] = useState<ReferenceItem[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsControlsVisible, setFsControlsVisible] = useState(true);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState<
    'library' | 'upload' | 'paste' | 'url'
  >('library');
  const [placeNoteMode, setPlaceNoteMode] = useState(false);
  const welcomeFileInputRef = useRef<HTMLInputElement | null>(null);
  const fsHideTimerRef = useRef<number | null>(null);
  const headerHoveredRef = useRef(false);
  const wasBrowserFsRef = useRef(false);
  const preFsPanelsRef = useRef<{ left: boolean; right: boolean } | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);

  const [selectionDraft, setSelectionDraft] = useState<SelectionDraft | null>(null);
  const [activeHighlightPopover, setActiveHighlightPopover] = useState<{
    highlight: Highlight;
    rect: DOMRect;
  } | null>(null);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [focusedRefId, setFocusedRefId] = useState<string | null>(null);
  const [viewerRefId, setViewerRefId] = useState<string | null>(null);
  const [pointingMode, setPointingMode] = useState<{
    refId: string;
    replaceAnchorId?: string;
  } | null>(null);
  const [pendingSummaryComposer, setPendingSummaryComposer] =
    useState<SummaryComposerDraft | null>(null);
  const [externalFlipRequest, setExternalFlipRequest] = useState<{
    toPage: number;
    seq: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [historyState, setHistoryState] = useState({
    canUndo: false,
    canRedo: false,
  });

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const readyDocIdRef = useRef<string>('');
  const suppressAutoMarkUntilRef = useRef<number>(0);
  const liveSnapshotRef = useRef<AnnotationSnapshot>({
    highlights: [],
    stickyNotes: [],
    summaries: [],
    bookmarks: [],
    references: [],
  });
  liveSnapshotRef.current = {
    highlights,
    stickyNotes,
    summaries,
    bookmarks,
    references,
  };
  const historyRef = useRef<{ past: HistoryEntry[]; future: HistoryEntry[] }>({
    past: [],
    future: [],
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Sync theme attribute on <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    saveSettings(settings);
  }, [settings]);

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === activeDocId) || documents[0] || null,
    [documents, activeDocId]
  );

  const lastReadPage = useMemo(() => {
    if (!activeDoc) return 1;
    const raw = activeDoc.lastReadPage ?? activeDoc.lastPage ?? 1;
    return Math.min(Math.max(1, raw), activeDoc.pageCount);
  }, [activeDoc]);

  const markLastReadPage = useCallback(
    (pageNumber: number, announce = false) => {
      if (!activeDoc) return;
      const clamped = Math.min(Math.max(1, pageNumber), activeDoc.pageCount);
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === activeDoc.id ? { ...d, lastReadPage: clamped } : d
        )
      );
      saveDocument({
        ...activeDoc,
        lastPage: currentPage,
        lastReadPage: clamped,
      }).catch(() => {});
      if (announce) {
        showToast(`Marked Page ${clamped} as Last Read`);
      }
    },
    [activeDoc, currentPage, showToast]
  );

  const fontFamilyCss = useMemo(
    () => resolveFontFamilyCss(settings.fontFamily, customFonts),
    [settings.fontFamily, customFonts]
  );

  const handleAddCustomFont = useCallback(async (font: CustomFontRecord) => {
    await saveCustomFont(font);
    setCustomFonts((prev) => {
      const filtered = prev.filter((f) => f.id !== font.id);
      return [...filtered, font];
    });
  }, []);

  const handleDeleteCustomFont = useCallback(
    async (fontId: string) => {
      await deleteCustomFont(fontId);
      setCustomFonts((prev) => prev.filter((f) => f.id !== fontId));
      if (settings.fontFamily === fontId) {
        setSettings((prev) => ({ ...prev, fontFamily: 'original' }));
      }
      showToast('Removed custom font');
    },
    [settings.fontFamily, showToast]
  );

  const loadDocumentWorkspace = useCallback(async (doc: DocumentRecord) => {
    readyDocIdRef.current = '';
    suppressAutoMarkUntilRef.current = Date.now() + 900;
    localStorage.setItem(LAST_DOC_KEY, doc.id);
    setCurrentPage(Math.min(Math.max(1, doc.lastPage || 1), doc.pageCount));
    setSelectionDraft(null);
    setActiveHighlightPopover(null);
    setFocusedNoteId(null);
    setFocusedRefId(null);
    setViewerRefId(null);
    setPointingMode(null);

    const annotations = await loadDocAnnotations(doc.id);
    setHighlights(annotations.highlights);
    setStickyNotes(annotations.stickyNotes);
    setSummaries(annotations.summaries);
    setBookmarks(annotations.bookmarks);
    setReferences(annotations.references || []);
    historyRef.current = { past: [], future: [] };
    setHistoryState({ canUndo: false, canRedo: false });

    setPdfDoc((prev) => {
      prev?.loadingTask.destroy().catch(() => {});
      return null;
    });
    setPdfBuffer(null);

    if (doc.type === 'pdf') {
      const buf = await getPdfBuffer(doc.id);
      if (buf) {
        setPdfBuffer(buf);
        const pdfjs = getPdfJs();
        const loaded = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
        setPdfDoc(loaded);
      }
    }
    readyDocIdRef.current = doc.id;
  }, []);

  // Boot app & seed sample guides if empty
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawDocs, storedFonts] = await Promise.all([
          initDatabaseAndSeed(),
          getAllCustomFonts().catch(() => [] as CustomFontRecord[]),
        ]);
        if (!alive) return;

        // Restore any previously script-converted documents back to their original form
        const docs: DocumentRecord[] = [];
        for (const rawDoc of rawDocs) {
          const legacy = rawDoc as DocumentRecord & {
            scriptBackup?: {
              originalType: 'markdown' | 'text' | 'pdf';
              originalPages?: string[];
              originalSubtitle?: string;
            };
          };
          if (legacy.scriptBackup) {
            const { scriptBackup, ...rest } = legacy;
            const restored: DocumentRecord = {
              ...rest,
              type: scriptBackup.originalType,
              pages:
                scriptBackup.originalType === 'pdf'
                  ? undefined
                  : scriptBackup.originalPages,
              pageCount:
                scriptBackup.originalType === 'pdf'
                  ? rest.pageCount
                  : scriptBackup.originalPages?.length || rest.pageCount,
              subtitle: scriptBackup.originalSubtitle,
              updatedAt: Date.now(),
            };
            await saveDocument(restored).catch(() => {});
            docs.push(restored);
          } else {
            docs.push(rawDoc);
          }
        }

        for (const f of storedFonts) {
          activateCustomFontInBrowser(f).catch(() => {});
        }
        setCustomFonts(storedFonts);
        setDocuments(docs);
        if (docs.length > 0) {
          const savedId = localStorage.getItem(LAST_DOC_KEY);
          const initial = docs.find((d) => d.id === savedId) || docs[0];
          setActiveDocId(initial.id);
          await loadDocumentWorkspace(initial);
        }
      } catch (err) {
        if (alive) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to initialize storage.'
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [loadDocumentWorkspace]);

  // Persist last visited page per document
  useEffect(() => {
    if (!activeDoc || loading) return;
    if (readyDocIdRef.current !== activeDoc.id) return;
    if (activeDoc.lastPage === currentPage) return;
    const updated: DocumentRecord = {
      ...activeDoc,
      lastPage: currentPage,
    };
    setDocuments((prev) =>
      prev.map((d) => (d.id === updated.id ? updated : d))
    );
    saveDocument(updated).catch(() => {});
  }, [currentPage, activeDoc, loading]);

  // Scroll mode active page tracking
  useEffect(() => {
    if (settings.viewMode !== 'scroll' || !activeDoc) return;
    const rootEl = canvasRef.current;
    if (!rootEl) return;

    const ratios = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const num = Number(
            (entry.target as HTMLElement).dataset.pageNumber || 0
          );
          if (num > 0) {
            ratios.set(num, entry.intersectionRatio);
          }
        }
        let bestPage = 0;
        let bestRatio = 0;
        ratios.forEach((ratio, num) => {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestPage = num;
          }
        });
        if (bestPage > 0 && bestRatio > 0.12) {
          setCurrentPage(bestPage);
          if (
            readyDocIdRef.current === activeDoc.id &&
            Date.now() > suppressAutoMarkUntilRef.current &&
            bestPage > lastReadPage
          ) {
            markLastReadPage(bestPage, false);
          }
        }
      },
      { root: rootEl, threshold: [0.15, 0.35, 0.6, 0.85] }
    );

    pageRefs.current.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [settings.viewMode, activeDoc, pdfDoc, lastReadPage, markLastReadPage]);

  const registerPageRef = useCallback(
    (pageNumber: number, el: HTMLDivElement | null) => {
      if (el) {
        pageRefs.current.set(pageNumber, el);
      } else {
        pageRefs.current.delete(pageNumber);
      }
    },
    []
  );

  const jumpToPage = useCallback(
    (pageNumber: number, fromTurn = false) => {
      if (!activeDoc) return;
      const target = Math.min(Math.max(1, pageNumber), activeDoc.pageCount);
      if (!fromTurn) {
        suppressAutoMarkUntilRef.current = Date.now() + 900;
      }
      if (settings.viewMode === 'flip') {
        if (Math.abs(target - currentPage) === 1) {
          setExternalFlipRequest({ toPage: target, seq: Date.now() + Math.random() });
          return;
        }
        setCurrentPage(target);
        if (fromTurn && target > lastReadPage) {
          markLastReadPage(target, false);
        }
        if (canvasRef.current) canvasRef.current.scrollTop = 0;
        return;
      }
      setCurrentPage(target);
      if (fromTurn && target > lastReadPage) {
        markLastReadPage(target, false);
      }
      if (settings.viewMode === 'scroll') {
        const el = pageRefs.current.get(target);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else if (canvasRef.current) {
        canvasRef.current.scrollTop = 0;
      }
    },
    [activeDoc, settings.viewMode, currentPage, lastReadPage, markLastReadPage]
  );

  const handleContinueLastRead = useCallback(() => {
    if (!activeDoc) return;
    if (currentPage === lastReadPage) {
      showToast(`Already at Last Read page (Page ${lastReadPage})`);
      return;
    }
    jumpToPage(lastReadPage, false);
    showToast(`Continued from Last Read (Page ${lastReadPage})`);
  }, [activeDoc, currentPage, lastReadPage, jumpToPage, showToast]);

  const pushHistory = useCallback((label: string, groupKey?: string) => {
    const now = Date.now();
    const past = historyRef.current.past;
    const top = past[past.length - 1];
    if (groupKey && top?.groupKey === groupKey && now - top.timestamp < 1200) {
      top.timestamp = now;
      historyRef.current.future = [];
      setHistoryState({ canUndo: past.length > 0, canRedo: false });
      return;
    }
    const cloned = structuredClone(liveSnapshotRef.current);
    const nextPast = [
      ...past.slice(-49),
      { label, snapshot: cloned, groupKey, timestamp: now },
    ];
    historyRef.current = { past: nextPast, future: [] };
    setHistoryState({ canUndo: true, canRedo: false });
  }, []);

  const applySnapshot = useCallback(
    (snapshot: AnnotationSnapshot) => {
      setHighlights(snapshot.highlights);
      setStickyNotes(snapshot.stickyNotes);
      setSummaries(snapshot.summaries);
      setBookmarks(snapshot.bookmarks);
      setReferences(snapshot.references || []);
      setSelectionDraft(null);
      setActiveHighlightPopover(null);
      if (activeDoc) {
        replaceDocAnnotations(activeDoc.id, snapshot).catch(() => {});
      }
    },
    [activeDoc]
  );

  const handleUndo = useCallback(() => {
    const past = historyRef.current.past;
    if (past.length === 0) return;
    const entry = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    const nextFuture = [
      ...historyRef.current.future,
      {
        label: entry.label,
        snapshot: structuredClone(liveSnapshotRef.current),
        timestamp: Date.now(),
      },
    ];
    historyRef.current = { past: nextPast, future: nextFuture };
    setHistoryState({
      canUndo: nextPast.length > 0,
      canRedo: nextFuture.length > 0,
    });
    applySnapshot(entry.snapshot);
    showToast(`Undid: ${entry.label}`);
  }, [applySnapshot, showToast]);

  const handleRedo = useCallback(() => {
    const future = historyRef.current.future;
    if (future.length === 0) return;
    const entry = future[future.length - 1];
    const nextFuture = future.slice(0, -1);
    const nextPast = [
      ...historyRef.current.past,
      {
        label: entry.label,
        snapshot: structuredClone(liveSnapshotRef.current),
        timestamp: Date.now(),
      },
    ];
    historyRef.current = { past: nextPast, future: nextFuture };
    setHistoryState({
      canUndo: nextPast.length > 0,
      canRedo: nextFuture.length > 0,
    });
    applySnapshot(entry.snapshot);
    showToast(`Redid: ${entry.label}`);
  }, [applySnapshot, showToast]);

  const handleUpdateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const createStickyNote = useCallback(
    async (opts: {
      id?: string;
      pageNumber: number;
      x?: number;
      y?: number;
      title?: string;
      content?: string;
      color?: StickyNoteColor;
      linkedHighlightId?: string;
      linkedQuote?: string;
      skipHistory?: boolean;
    }) => {
      if (!activeDoc) return null;
      if (!opts.skipHistory) {
        pushHistory('Add sticky note');
      }
      const samePageCount = stickyNotes.filter(
        (n) => n.pageNumber === opts.pageNumber
      ).length;
      const colOffset = (samePageCount % 2) * 0.03;
      const rowOffset = (samePageCount % 3) * 0.22;
      const sheetW = pageRefs.current.get(opts.pageNumber)?.clientWidth || 720;
      const maxSafeX = Math.max(0.04, 1 - 246 / sheetW);
      const now = Date.now();
      const note: StickyNote = {
        id: opts.id || `note-${now}-${Math.random().toString(36).slice(2, 7)}`,
        docId: activeDoc.id,
        pageNumber: opts.pageNumber,
        title: opts.title ?? '',
        content: opts.content ?? '',
        color: opts.color ?? 'butter',
        x: opts.x ?? Math.min(maxSafeX, 0.64 + colOffset),
        y: opts.y ?? Math.min(0.72, 0.08 + rowOffset),
        collapsed: false,
        linkedHighlightId: opts.linkedHighlightId,
        linkedQuote: opts.linkedQuote,
        createdAt: now,
        updatedAt: now,
      };
      setStickyNotes((prev) => [...prev, note]);
      setFocusedNoteId(note.id);
      await putRecord('stickyNotes', note);
      return note;
    },
    [activeDoc, stickyNotes, pushHistory]
  );

  const handleCreateHighlight = useCallback(
    async (
      draft: SelectionDraft,
      color: HighlightColor,
      withNote = false
    ) => {
      if (!activeDoc) return;
      pushHistory(withNote ? 'Highlight + note' : 'Add highlight');
      const now = Date.now();
      const hlId = `hl-${now}-${Math.random().toString(36).slice(2, 7)}`;
      let noteId: string | undefined;

      if (withNote) {
        const note = await createStickyNote({
          pageNumber: draft.pageNumber,
          title: 'Passage note',
          linkedHighlightId: hlId,
          linkedQuote: draft.text,
          color: mapHighlightToStickyColor(color),
          skipHistory: true,
        });
        noteId = note?.id;
      }

      const highlight: Highlight = {
        id: hlId,
        docId: activeDoc.id,
        pageNumber: draft.pageNumber,
        color,
        text: draft.text,
        startOffset: draft.startOffset,
        endOffset: draft.endOffset,
        rects: draft.rects,
        noteId,
        createdAt: now,
      };

      setHighlights((prev) => [...prev, highlight]);
      setSelectionDraft(null);
      window.getSelection()?.removeAllRanges();
      await putRecord('highlights', highlight);
    },
    [activeDoc, createStickyNote, pushHistory]
  );

  const createReference = useCallback(
    async (opts: {
      pageNumber: number;
      title?: string;
      anchorDraft?: SelectionDraft;
      skipHistory?: boolean;
    }) => {
      if (!activeDoc) return null;
      if (!opts.skipHistory) {
        pushHistory('Add reference');
      }
      const samePageCount = references.filter(
        (r) => r.pageNumber === opts.pageNumber
      ).length;
      const colOffset = (samePageCount % 2) * 0.03;
      const rowOffset = (samePageCount % 3) * 0.2;
      const sheetW = pageRefs.current.get(opts.pageNumber)?.clientWidth || 720;
      const maxSafeX = Math.max(0.04, 1 - 274 / sheetW);
      const now = Date.now();
      const anchors: ReferenceTarget[] = opts.anchorDraft
        ? [
            {
              id: `anc-${now}-${Math.random().toString(36).slice(2, 6)}`,
              pageNumber: opts.anchorDraft.pageNumber,
              text: opts.anchorDraft.text,
              startOffset: opts.anchorDraft.startOffset,
              endOffset: opts.anchorDraft.endOffset,
              rects: opts.anchorDraft.rects,
            },
          ]
        : [];
      const refItem: ReferenceItem = {
        id: `ref-${now}-${Math.random().toString(36).slice(2, 7)}`,
        docId: activeDoc.id,
        pageNumber: opts.pageNumber,
        title:
          opts.title ??
          (opts.anchorDraft
            ? opts.anchorDraft.text.slice(0, 28)
            : ''),
        content: '',
        videoUrl: '',
        anchors,
        x: Math.min(maxSafeX, 0.62 + colOffset),
        y: Math.min(0.68, 0.1 + rowOffset),
        collapsed: false,
        createdAt: now,
        updatedAt: now,
      };
      setReferences((prev) => [...prev, refItem]);
      setFocusedRefId(refItem.id);
      await putRecord('references', refItem);
      return refItem;
    },
    [activeDoc, references, pushHistory]
  );

  const handleUpdateReference = useCallback(
    async (updated: ReferenceItem) => {
      pushHistory('Edit reference', `ref-${updated.id}`);
      setReferences((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      await putRecord('references', updated);
    },
    [pushHistory]
  );

  const handleDeleteReference = useCallback(
    async (refId: string) => {
      pushHistory('Delete reference');
      setReferences((prev) => prev.filter((r) => r.id !== refId));
      setViewerRefId((curr) => (curr === refId ? null : curr));
      setPointingMode((curr) => (curr?.refId === refId ? null : curr));
      await deleteRecord('references', refId);
      showToast('Reference deleted');
    },
    [pushHistory, showToast]
  );

  const handleLinkSelectionToReference = useCallback(
    async (draft: SelectionDraft, refId: string, replaceAnchorId?: string) => {
      const targetRef = references.find((r) => r.id === refId);
      if (!targetRef) return;
      pushHistory('Point reference to text');
      const now = Date.now();
      const newAnchor: ReferenceTarget = {
        id: replaceAnchorId || `anc-${now}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: draft.pageNumber,
        text: draft.text,
        startOffset: draft.startOffset,
        endOffset: draft.endOffset,
        rects: draft.rects,
      };
      const nextAnchors = replaceAnchorId
        ? targetRef.anchors.some((a) => a.id === replaceAnchorId)
          ? targetRef.anchors.map((a) => (a.id === replaceAnchorId ? newAnchor : a))
          : [...targetRef.anchors, newAnchor]
        : [
            ...targetRef.anchors.filter(
              (a) =>
                !(
                  a.pageNumber === draft.pageNumber &&
                  a.text === draft.text &&
                  a.startOffset === draft.startOffset
                )
            ),
            newAnchor,
          ];
      const updated: ReferenceItem = {
        ...targetRef,
        anchors: nextAnchors,
        updatedAt: now,
      };
      setReferences((prev) =>
        prev.map((r) => (r.id === updated.id ? updated : r))
      );
      setSelectionDraft(null);
      window.getSelection()?.removeAllRanges();
      await putRecord('references', updated);
      showToast(
        `Pointed "${updated.title || 'Reference'}" to Page ${draft.pageNumber}`
      );
    },
    [references, pushHistory, showToast]
  );

  const handleStartPointing = useCallback(
    (refId: string, replaceAnchorId?: string) => {
      const item = references.find((r) => r.id === refId);
      setPointingMode({ refId, replaceAnchorId });
      setSelectionDraft(null);
      showToast(
        `Select text anywhere to point "${item?.title || 'Reference'}"`
      );
    },
    [references, showToast]
  );

  const handleTextSelected = useCallback(
    (draft: SelectionDraft, isQuickHighlight: boolean) => {
      setActiveHighlightPopover(null);
      if (pointingMode) {
        void handleLinkSelectionToReference(
          draft,
          pointingMode.refId,
          pointingMode.replaceAnchorId
        );
        setPointingMode(null);
        return;
      }
      if (isQuickHighlight) {
        handleCreateHighlight(draft, settings.activeHighlightColor, false);
        showToast('Highlighted');
      } else {
        setSelectionDraft(draft);
      }
    },
    [
      pointingMode,
      handleLinkSelectionToReference,
      handleCreateHighlight,
      settings.activeHighlightColor,
      showToast,
    ]
  );

  const handleHighlightClick = useCallback(
    (highlight: Highlight, rect: DOMRect) => {
      setSelectionDraft(null);
      setActiveHighlightPopover({ highlight, rect });
    },
    []
  );

  const handleUpdateHighlightColor = useCallback(
    async (highlight: Highlight, color: HighlightColor) => {
      pushHistory('Change highlight color');
      const updated = { ...highlight, color };
      setHighlights((prev) =>
        prev.map((h) => (h.id === updated.id ? updated : h))
      );
      setActiveHighlightPopover((prev) =>
        prev ? { ...prev, highlight: updated } : null
      );
      await putRecord('highlights', updated);
    },
    [pushHistory]
  );

  const handleDeleteHighlight = useCallback(
    async (id: string) => {
      pushHistory('Remove highlight');
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      setActiveHighlightPopover(null);
      await deleteRecord('highlights', id);
    },
    [pushHistory]
  );

  const handleAttachNoteToHighlight = useCallback(
    async (highlight: Highlight) => {
      if (highlight.noteId) {
        const existing = stickyNotes.find((n) => n.id === highlight.noteId);
        if (existing) {
          pushHistory('Expand note');
          const expanded = { ...existing, collapsed: false };
          setStickyNotes((prev) =>
            prev.map((n) => (n.id === expanded.id ? expanded : n))
          );
          setFocusedNoteId(existing.id);
          await putRecord('stickyNotes', expanded);
          setActiveHighlightPopover(null);
          return;
        }
      }

      pushHistory('Attach sticky note');
      const note = await createStickyNote({
        pageNumber: highlight.pageNumber,
        title: 'Highlight note',
        linkedHighlightId: highlight.id,
        linkedQuote: highlight.text,
        color: mapHighlightToStickyColor(highlight.color),
        skipHistory: true,
      });
      if (note) {
        const updatedHl = { ...highlight, noteId: note.id };
        setHighlights((prev) =>
          prev.map((h) => (h.id === updatedHl.id ? updatedHl : h))
        );
        await putRecord('highlights', updatedHl);
      }
      setActiveHighlightPopover(null);
    },
    [stickyNotes, createStickyNote, pushHistory]
  );

  const handleUpdateNote = useCallback(
    async (note: StickyNote) => {
      const prevNote = liveSnapshotRef.current.stickyNotes.find(
        (n) => n.id === note.id
      );
      const textOnlyChange =
        prevNote &&
        prevNote.x === note.x &&
        prevNote.y === note.y &&
        prevNote.color === note.color &&
        prevNote.collapsed === note.collapsed &&
        prevNote.voiceMemo === note.voiceMemo;
      pushHistory(
        textOnlyChange ? 'Edit sticky note' : 'Update sticky note',
        textOnlyChange ? `note-text-${note.id}` : undefined
      );
      setStickyNotes((prev) => prev.map((n) => (n.id === note.id ? note : n)));
      await putRecord('stickyNotes', note);
    },
    [pushHistory]
  );

  const handleSaveVoiceMemo = useCallback(
    async (noteId: string, memo: VoiceMemoData) => {
      const existing = liveSnapshotRef.current.stickyNotes.find(
        (n) => n.id === noteId
      );
      if (!existing) return;
      pushHistory('Record voice sticky note');
      const updated: StickyNote = {
        ...existing,
        voiceMemo: memo,
        collapsed: false,
        title: existing.title || 'Voice Note',
        updatedAt: Date.now(),
      };
      setStickyNotes((prev) =>
        prev.map((n) => (n.id === noteId ? updated : n))
      );
      setFocusedNoteId(noteId);
      await putRecord('stickyNotes', updated);
      showToast(
        `Saved voice sticky note (${formatVoiceDuration(memo.durationSec)})`
      );
    },
    [pushHistory, showToast]
  );

  const handleAppendVoiceTranscript = useCallback(
    async (noteId: string, segment: string) => {
      const existing = liveSnapshotRef.current.stickyNotes.find(
        (n) => n.id === noteId
      );
      if (!existing) return;
      const nextContent = existing.content
        ? `${existing.content.trimEnd()} ${segment}`
        : segment;
      pushHistory('Transcribe voice note', `note-text-${noteId}`);
      const updated: StickyNote = {
        ...existing,
        content: nextContent,
        updatedAt: Date.now(),
      };
      setStickyNotes((prev) =>
        prev.map((n) => (n.id === noteId ? updated : n))
      );
      await putRecord('stickyNotes', updated);
    },
    [pushHistory]
  );

  const voiceRecording = useVoiceRecorder({
    onSaveVoiceMemo: handleSaveVoiceMemo,
    onAppendTranscript: handleAppendVoiceTranscript,
    onNotify: showToast,
  });

  const shouldHoldControls =
    headerMenuOpen ||
    libraryOpen ||
    Boolean(voiceRecording.activeNoteId) ||
    Boolean(selectionDraft) ||
    Boolean(activeHighlightPopover) ||
    leftOpen ||
    rightOpen;

  const shouldHoldControlsRef = useRef(shouldHoldControls);
  shouldHoldControlsRef.current = shouldHoldControls;

  const clearFsHideTimer = useCallback(() => {
    if (fsHideTimerRef.current !== null) {
      window.clearTimeout(fsHideTimerRef.current);
      fsHideTimerRef.current = null;
    }
  }, []);

  const scheduleFsHide = useCallback(() => {
    clearFsHideTimer();
    if (!isFullscreen) return;
    fsHideTimerRef.current = window.setTimeout(() => {
      if (!headerHoveredRef.current && !shouldHoldControlsRef.current) {
        setFsControlsVisible(false);
      }
    }, 2100);
  }, [clearFsHideTimer, isFullscreen]);

  const revealFsControls = useCallback(() => {
    if (!isFullscreen) return;
    setFsControlsVisible(true);
    scheduleFsHide();
  }, [isFullscreen, scheduleFsHide]);

  const handleHeaderHoverChange = useCallback(
    (hovered: boolean) => {
      headerHoveredRef.current = hovered;
      if (!isFullscreen) return;
      if (hovered) {
        clearFsHideTimer();
        setFsControlsVisible(true);
      } else {
        scheduleFsHide();
      }
    },
    [clearFsHideTimer, isFullscreen, scheduleFsHide]
  );

  const exitFullscreen = useCallback(() => {
    clearFsHideTimer();
    wasBrowserFsRef.current = false;
    setIsFullscreen(false);
    setFsControlsVisible(true);
    if (preFsPanelsRef.current) {
      setLeftOpen(preFsPanelsRef.current.left);
      setRightOpen(preFsPanelsRef.current.right);
      preFsPanelsRef.current = null;
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [clearFsHideTimer]);

  const enterFullscreen = useCallback(() => {
    preFsPanelsRef.current = { left: leftOpen, right: rightOpen };
    setLeftOpen(false);
    setRightOpen(false);
    setIsFullscreen(true);
    setFsControlsVisible(true);
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      void document.documentElement
        .requestFullscreen()
        .then(() => {
          wasBrowserFsRef.current = true;
        })
        .catch(() => {
          wasBrowserFsRef.current = false;
        });
    }
    showToast('Full Screen Reading — move mouse for options & settings');
  }, [leftOpen, rightOpen, showToast]);

  const toggleFullscreen = useCallback(() => {
    if (isFullscreen) {
      exitFullscreen();
    } else {
      enterFullscreen();
    }
  }, [enterFullscreen, exitFullscreen, isFullscreen]);

  useEffect(() => {
    if (!isFullscreen) {
      clearFsHideTimer();
      setFsControlsVisible(true);
      return;
    }
    if (shouldHoldControls || headerHoveredRef.current) {
      clearFsHideTimer();
      setFsControlsVisible(true);
    } else {
      scheduleFsHide();
    }
    return () => clearFsHideTimer();
  }, [clearFsHideTimer, isFullscreen, scheduleFsHide, shouldHoldControls]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        wasBrowserFsRef.current = true;
      } else if (wasBrowserFsRef.current) {
        wasBrowserFsRef.current = false;
        setIsFullscreen(false);
        setFsControlsVisible(true);
        if (preFsPanelsRef.current) {
          setLeftOpen(preFsPanelsRef.current.left);
          setRightOpen(preFsPanelsRef.current.right);
          preFsPanelsRef.current = null;
        }
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () =>
      document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, F, Esc, Page Arrows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      const isMod = (e.ctrlKey || e.metaKey) && !e.altKey;
      const keyLower = e.key.toLowerCase();

      if (isMod && (keyLower === 'z' || keyLower === 'y')) {
        if (targetEl?.closest('.summary-composer-card, .modal-card, .page-input')) {
          return;
        }
        e.preventDefault();
        if (keyLower === 'z' && !e.shiftKey) {
          handleUndo();
        } else {
          handleRedo();
        }
        return;
      }

      const tag = targetEl?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (
          isFullscreen &&
          !selectionDraft &&
          !activeHighlightPopover &&
          !placeNoteMode &&
          !libraryOpen
        ) {
          exitFullscreen();
          return;
        }
        setSelectionDraft(null);
        setActiveHighlightPopover(null);
        setPlaceNoteMode(false);
        setLibraryOpen(false);
      } else if (!isMod && !e.shiftKey && !e.altKey && keyLower === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (
        (settings.viewMode === 'single' || settings.viewMode === 'flip') &&
        e.key === 'ArrowRight'
      ) {
        revealFsControls();
        jumpToPage(currentPage + 1, true);
      } else if (
        (settings.viewMode === 'single' || settings.viewMode === 'flip') &&
        e.key === 'ArrowLeft'
      ) {
        revealFsControls();
        jumpToPage(currentPage - 1, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    settings.viewMode,
    currentPage,
    jumpToPage,
    handleUndo,
    handleRedo,
    isFullscreen,
    selectionDraft,
    activeHighlightPopover,
    placeNoteMode,
    libraryOpen,
    exitFullscreen,
    toggleFullscreen,
    revealFsControls,
  ]);

  const handleToggleVoiceNote = useCallback(() => {
    if (!activeDoc) return;
    if (voiceRecording.activeNoteId) {
      voiceRecording.onStopRecording();
      return;
    }
    setPlaceNoteMode(false);
    const noteId = `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    void createStickyNote({
      id: noteId,
      pageNumber: currentPage,
      title: 'Voice Note',
      color: 'peach',
    });
    showToast(`Voice note added on Page ${currentPage} — click Start Recording when ready`);
  }, [activeDoc, currentPage, createStickyNote, voiceRecording, showToast]);

  const handleDeleteNote = useCallback(
    async (noteId: string) => {
      if (voiceRecording.activeNoteId === noteId) {
        voiceRecording.onCancelRecording();
      }
      pushHistory('Delete sticky note');
      setStickyNotes((prev) => prev.filter((n) => n.id !== noteId));
      await deleteRecord('stickyNotes', noteId);
    },
    [pushHistory, voiceRecording]
  );

  const handleToggleBookmark = useCallback(
    async (pageNumber: number) => {
      if (!activeDoc) return;
      pushHistory(`Toggle bookmark (p. ${pageNumber})`);
      const existing = bookmarks.find((b) => b.pageNumber === pageNumber);
      if (existing) {
        setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
        await deleteRecord('bookmarks', existing.id);
        showToast(`Removed bookmark for Page ${pageNumber}`);
      } else {
        const bm: Bookmark = {
          id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          docId: activeDoc.id,
          pageNumber,
          label: `Page ${pageNumber}`,
          createdAt: Date.now(),
        };
        setBookmarks((prev) =>
          [...prev, bm].sort((a, b) => a.pageNumber - b.pageNumber)
        );
        await putRecord('bookmarks', bm);
        showToast(`Bookmarked Page ${pageNumber}`);
      }
    },
    [activeDoc, bookmarks, showToast, pushHistory]
  );

  const handleSendToSummary = useCallback(
    (text: string, pageNumber: number) => {
      setRightOpen(true);
      setSelectionDraft(null);
      setActiveHighlightPopover(null);
      window.getSelection()?.removeAllRanges();

      // Prefer matching an existing summary covering this page, or start a new draft
      const matching = summaries.find(
        (s) => pageNumber >= s.startPage && pageNumber <= s.endPage
      );
      const quoteLine = `> ${text} *(p. ${pageNumber})*`;

      if (matching) {
        setPendingSummaryComposer({
          id: matching.id,
          scopeType: matching.scopeType,
          startPage: matching.startPage,
          endPage: matching.endPage,
          title: matching.title,
          content: matching.content
            ? `${matching.content}\n\n${quoteLine}`
            : quoteLine,
        });
      } else {
        setPendingSummaryComposer({
          scopeType: 'page',
          startPage: pageNumber,
          endPage: pageNumber,
          title: '',
          content: quoteLine,
        });
      }
      showToast(`Quoted into Summary Studio (p. ${pageNumber})`);
    },
    [summaries, showToast]
  );

  const handleSaveSummary = useCallback(
    async (entry: SummaryEntry) => {
      if (!activeDoc) return;
      pushHistory('Save summary');
      const fullEntry: SummaryEntry = { ...entry, docId: activeDoc.id };
      setSummaries((prev) => {
        const exists = prev.some((s) => s.id === fullEntry.id);
        const next = exists
          ? prev.map((s) => (s.id === fullEntry.id ? fullEntry : s))
          : [...prev, fullEntry];
        return next.sort(
          (a, b) =>
            a.startPage - b.startPage ||
            a.endPage - b.endPage ||
            b.updatedAt - a.updatedAt
        );
      });
      await putRecord('summaries', fullEntry);
      showToast('Summary saved');
    },
    [activeDoc, showToast, pushHistory]
  );

  const handleDeleteSummary = useCallback(
    async (id: string) => {
      pushHistory('Delete summary');
      setSummaries((prev) => prev.filter((s) => s.id !== id));
      await deleteRecord('summaries', id);
      showToast('Summary deleted');
    },
    [showToast, pushHistory]
  );

  const handleSelectDoc = useCallback(
    async (docId: string) => {
      const found = documents.find((d) => d.id === docId);
      if (!found) return;
      setActiveDocId(found.id);
      await loadDocumentWorkspace(found);
    },
    [documents, loadDocumentWorkspace]
  );

  const handleImportDocument = useCallback(
    async (doc: DocumentRecord, buf?: ArrayBuffer) => {
      await saveDocument(doc, buf);
      const updated = await getAllDocuments();
      setDocuments(updated);
      setActiveDocId(doc.id);
      await loadDocumentWorkspace(doc);
      showToast(`Opened "${doc.title}"`);
    },
    [loadDocumentWorkspace, showToast]
  );

  const handleImportJsonBackup = useCallback(
    async (payload: {
      document: DocumentRecord;
      highlights: Highlight[];
      stickyNotes: StickyNote[];
      summaries: SummaryEntry[];
      bookmarks: Bookmark[];
      references?: ReferenceItem[];
    }) => {
      const now = Date.now();
      const newDoc: DocumentRecord = {
        ...payload.document,
        id: `doc-${now}-${Math.random().toString(36).slice(2, 7)}`,
        updatedAt: now,
      };
      await saveDocument(newDoc);
      for (const h of payload.highlights || []) {
        await putRecord('highlights', { ...h, docId: newDoc.id });
      }
      for (const n of payload.stickyNotes || []) {
        await putRecord('stickyNotes', { ...n, docId: newDoc.id });
      }
      for (const s of payload.summaries || []) {
        await putRecord('summaries', { ...s, docId: newDoc.id });
      }
      for (const b of payload.bookmarks || []) {
        await putRecord('bookmarks', { ...b, docId: newDoc.id });
      }
      for (const r of payload.references || []) {
        await putRecord('references', { ...r, docId: newDoc.id });
      }
      const updated = await getAllDocuments();
      setDocuments(updated);
      setActiveDocId(newDoc.id);
      await loadDocumentWorkspace(newDoc);
      showToast(`Restored "${newDoc.title}" from backup`);
    },
    [loadDocumentWorkspace, showToast]
  );

  const clearActiveWorkspace = useCallback(() => {
    readyDocIdRef.current = '';
    localStorage.removeItem(LAST_DOC_KEY);
    setActiveDocId('');
    setCurrentPage(1);
    setSelectionDraft(null);
    setActiveHighlightPopover(null);
    setFocusedNoteId(null);
    setFocusedRefId(null);
    setViewerRefId(null);
    setPointingMode(null);
    setPendingSummaryComposer(null);
    setPlaceNoteMode(false);
    setHighlights([]);
    setStickyNotes([]);
    setSummaries([]);
    setBookmarks([]);
    setReferences([]);
    historyRef.current = { past: [], future: [] };
    setHistoryState({ canUndo: false, canRedo: false });
    setPdfDoc((prev) => {
      prev?.loadingTask.destroy().catch(() => {});
      return null;
    });
    setPdfBuffer(null);
  }, []);

  const openLibraryTab = useCallback(
    (tab: 'library' | 'upload' | 'paste' | 'url' = 'library') => {
      setLibraryTab(tab);
      setLibraryOpen(true);
    },
    []
  );

  const handleDeleteDoc = useCallback(
    async (docId: string) => {
      await deleteDocument(docId);
      const updated = await getAllDocuments();
      setDocuments(updated);
      if (updated.length === 0) {
        clearActiveWorkspace();
      } else if (docId === activeDocId) {
        setActiveDocId(updated[0].id);
        await loadDocumentWorkspace(updated[0]);
      }
      showToast('Document deleted');
    },
    [activeDocId, clearActiveWorkspace, loadDocumentWorkspace, showToast]
  );

  const handleClearAllDocs = useCallback(async () => {
    await clearAllDocuments();
    setDocuments([]);
    clearActiveWorkspace();
    showToast('All documents cleared — clean slate ready');
  }, [clearActiveWorkspace, showToast]);

  const pwaInstall = usePwaInstall();

  const handleInstallApp = useCallback(async () => {
    const outcome = await pwaInstall.triggerInstall();
    if (outcome === 'accepted') {
      showToast('Creating OnBook app shortcut...');
    } else if (outcome === 'installed') {
      showToast('OnBook is already installed as an app');
    } else if (outcome === 'dismissed') {
      showToast('Install cancelled — click the Install icon in the address bar anytime');
    } else {
      showToast(
        'Click the Install icon in your browser address bar (or Menu → Install OnBook) to create an app shortcut'
      );
    }
  }, [pwaInstall, showToast]);

  const handleFileOpen = useCallback(
    async (file: File) => {
      try {
        const result = await parseImportedFile(file);
        if (result.kind === 'backup') {
          await handleImportJsonBackup(result.payload);
        } else {
          await handleImportDocument(result.document, result.pdfBuffer);
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not open selected file'
        );
      }
    },
    [handleImportDocument, handleImportJsonBackup, showToast]
  );

  const bookmarkedPages = useMemo(
    () => new Set(bookmarks.map((b) => b.pageNumber)),
    [bookmarks]
  );

  const basePdfZoom = isFullscreen
    ? Math.min(1.65, Number((settings.pdfZoom * 1.22).toFixed(2)))
    : settings.pdfZoom;
  const effectivePdfZoom = Math.min(
    2.4,
    Math.max(0.55, Number((basePdfZoom * ((settings.fontSize || 17) / 17)).toFixed(2)))
  );

  const fullscreenSettings = useMemo(
    () => ({ ...settings, pdfZoom: effectivePdfZoom }),
    [settings, effectivePdfZoom]
  );

  if (loading) {
    return (
      <div
        className="app-shell"
        style={{ display: 'grid', placeItems: 'center', fontSize: 15 }}
      >
        Opening your OnBook reading desk...
      </div>
    );
  }

  if (loadError) {
    return (
      <div
        className="app-shell"
        style={{
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          textAlign: 'center',
        }}
      >
        <div className="summary-card" style={{ maxWidth: 420 }}>
          <strong>Could not initialize local storage</strong>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
            {loadError}
          </p>
        </div>
      </div>
    );
  }

  const pagesToRender = !activeDoc
    ? []
    : settings.viewMode === 'single'
      ? [currentPage]
      : Array.from({ length: activeDoc.pageCount }, (_, i) => i + 1);

  return (
    <div
      className={`app-shell ${isFullscreen ? 'fullscreen-active' : ''} ${
        isFullscreen && !fsControlsVisible ? 'fs-controls-hidden' : ''
      }`}
      onMouseMove={revealFsControls}
      onTouchStart={revealFsControls}
      onClick={() => {
        setActiveHighlightPopover(null);
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
        }
      }}
      onDrop={async (e) => {
        const file = e.dataTransfer?.files?.[0];
        if (!file) return;
        e.preventDefault();
        await handleFileOpen(file);
      }}
    >
      {settings.warmthOverlay > 0 && (
        <div
          className="warmth-overlay"
          style={{ opacity: settings.warmthOverlay / 100 }}
        />
      )}

      <HeaderBar
        hasDoc={Boolean(activeDoc)}
        docTitle={activeDoc?.title || ''}
        docType={activeDoc?.type || 'markdown'}
        currentPage={currentPage}
        totalPages={activeDoc?.pageCount || 1}
        lastReadPage={lastReadPage}
        summaryCount={summaries.length}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        canUndo={historyState.canUndo}
        canRedo={historyState.canRedo}
        canInstallApp={pwaInstall.canPromptInstall}
        isAppInstalled={pwaInstall.isInstalled}
        isFullscreen={isFullscreen}
        isRecordingVoice={Boolean(voiceRecording.activeNoteId)}
        recordingSeconds={voiceRecording.elapsedSec}
        settings={settings}
        customFonts={customFonts}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
        onOpenLibrary={() => openLibraryTab('library')}
        onJumpToPage={jumpToPage}
        onContinueLastRead={handleContinueLastRead}
        onAddStickyNote={() => {
          if (!activeDoc) return;
          setPlaceNoteMode(false);
          createStickyNote({ pageNumber: currentPage });
          showToast(`Sticky note added on Page ${currentPage}`);
        }}
        onAddReference={() => {
          if (!activeDoc) return;
          setPlaceNoteMode(false);
          createReference({ pageNumber: currentPage });
          showToast(`Reference added on Page ${currentPage}`);
        }}
        onToggleVoiceNote={handleToggleVoiceNote}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onUpdateSettings={handleUpdateSettings}
        onAddCustomFont={handleAddCustomFont}
        onDeleteCustomFont={handleDeleteCustomFont}
        onNotify={showToast}
        onDownloadOriginal={() => {
          if (!activeDoc) return;
          const ok = downloadOriginalDocument(activeDoc, pdfBuffer);
          showToast(
            ok
              ? `Downloaded "${activeDoc.title}"`
              : 'PDF buffer unavailable for download'
          );
        }}
        onDownloadNotesMd={() => {
          if (!activeDoc) return;
          downloadNotesMarkdown(activeDoc, summaries, highlights, stickyNotes, references);
          showToast('Downloaded study notes (.md)');
        }}
        onDownloadStudyHtml={() => {
          if (!activeDoc) return;
          downloadStudyHtmlReport(
            activeDoc,
            summaries,
            highlights,
            stickyNotes,
            settings.theme
          );
          showToast('Downloaded interactive Study Pack (.html)');
        }}
        onDownloadBackupJson={() => {
          if (!activeDoc) return;
          downloadJsonBackup(
            activeDoc,
            highlights,
            stickyNotes,
            summaries,
            bookmarks,
            references
          );
          showToast('Downloaded full backup (.onbook.json)');
        }}
        onInstallApp={handleInstallApp}
        onToggleFullscreen={toggleFullscreen}
        onPopoverOpenChange={setHeaderMenuOpen}
        onHeaderHoverChange={handleHeaderHoverChange}
        onPrintPdf={() => window.print()}
      />

      {!activeDoc ? (
        <main className="workspace clean-slate-workspace">
          <div className="clean-slate-card">
            <div className="clean-slate-icon">
              <BookOpen size={28} />
            </div>
            <h1>Your OnBook reading desk is clear</h1>
            <p className="clean-slate-lead">
              Start fresh with your own document — drop a file anywhere here or
              choose how you want to load a book, PDF, or study notes.
            </p>

            <input
              ref={welcomeFileInputRef}
              type="file"
              accept=".pdf,.md,.markdown,.txt,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleFileOpen(file);
                }
                e.currentTarget.value = '';
              }}
            />

            <div className="clean-slate-actions">
              <button
                type="button"
                className="primary-pill-btn clean-slate-btn"
                onClick={() => welcomeFileInputRef.current?.click()}
              >
                <Upload size={16} />
                Open File (PDF / MD / TXT)
              </button>
              <button
                type="button"
                className="soft-pill-btn clean-slate-btn"
                onClick={() => openLibraryTab('paste')}
              >
                <ClipboardPaste size={16} />
                Paste Text
              </button>
              <button
                type="button"
                className="soft-pill-btn clean-slate-btn"
                onClick={() => openLibraryTab('url')}
              >
                <Globe size={16} />
                From URL
              </button>
            </div>

            <div className="clean-slate-drop-hint">
              Drag &amp; drop a <strong>.pdf</strong>, <strong>.md</strong>,{' '}
              <strong>.txt</strong>, or <strong>.onbook.json</strong> backup
              into this window to open immediately.
            </div>

            <div className="clean-slate-shortcut-box">
              <div className="clean-slate-shortcut-info">
                <div className="clean-slate-shortcut-title">
                  <MonitorDown size={16} />
                  <span>
                    {pwaInstall.isInstalled
                      ? 'Installed as a standalone OnBook app'
                      : 'Install OnBook as a desktop app shortcut'}
                  </span>
                </div>
                <p>
                  {pwaInstall.isInstalled
                    ? 'OnBook opens in its own app window and continues working offline from your shortcut.'
                    : pwaInstall.canPromptInstall
                      ? 'Click Install App (or use the Install icon in the address bar) to create an app shortcut that runs offline.'
                      : 'Click the Install icon in your browser address bar (or browser menu → Install OnBook) to create an app shortcut.'}
                </p>
              </div>
              <button
                type="button"
                className="soft-pill-btn clean-slate-shortcut-btn"
                onClick={() => void handleInstallApp()}
              >
                {pwaInstall.isInstalled ? (
                  <Check size={15} style={{ color: 'var(--accent)' }} />
                ) : (
                  <MonitorDown size={15} style={{ color: 'var(--accent)' }} />
                )}
                {pwaInstall.isInstalled ? 'Installed' : 'Install OnBook App'}
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main className="workspace">
        {leftOpen && (
          <DocumentSidebar
            doc={activeDoc}
            currentPage={currentPage}
            lastReadPage={lastReadPage}
            highlights={highlights}
            stickyNotes={stickyNotes}
            references={references}
            summaries={summaries}
            bookmarks={bookmarks}
            onJumpToPage={jumpToPage}
            onContinueLastRead={handleContinueLastRead}
            onSelectLastRead={(p) => markLastReadPage(p, true)}
            onFocusNote={(note) => {
              jumpToPage(note.pageNumber);
              if (note.collapsed) {
                handleUpdateNote({ ...note, collapsed: false });
              }
              setFocusedNoteId(note.id);
            }}
            onFocusReference={(refItem) => {
              jumpToPage(refItem.pageNumber);
              if (refItem.collapsed) {
                void handleUpdateReference({ ...refItem, collapsed: false });
              }
              setFocusedRefId(refItem.id);
            }}
            onAddReference={() => {
              setPlaceNoteMode(false);
              void createReference({ pageNumber: currentPage });
              showToast(`Reference card added on Page ${currentPage}`);
            }}
            onOpenReference={(refId) => setViewerRefId(refId)}
            onStartPointing={(refId) => handleStartPointing(refId)}
            onDeleteHighlight={handleDeleteHighlight}
            onDeleteNote={handleDeleteNote}
            onDeleteReference={handleDeleteReference}
            onToggleBookmark={handleToggleBookmark}
          />
        )}

        <section
          ref={canvasRef}
          className="reader-canvas"
          onMouseDown={() => {
            if (selectionDraft) setSelectionDraft(null);
            if (activeHighlightPopover) setActiveHighlightPopover(null);
          }}
          onScroll={() => {
            if (selectionDraft) setSelectionDraft(null);
            if (activeHighlightPopover) setActiveHighlightPopover(null);
          }}
        >
          {activeDoc.type === 'pdf' && !pdfDoc && (
            <div className="empty-state">Loading PDF pages...</div>
          )}

          {settings.viewMode === 'flip' &&
            (activeDoc.type !== 'pdf' || Boolean(pdfDoc)) && (
              <BookFlipReader
                doc={activeDoc}
                pdfDoc={pdfDoc}
                currentPage={currentPage}
                lastReadPage={lastReadPage}
                settings={fullscreenSettings}
                fontFamilyCss={fontFamilyCss}
                highlights={highlights}
                stickyNotes={stickyNotes}
                references={references}
                bookmarkedPages={bookmarkedPages}
                placeNoteMode={placeNoteMode}
                focusedNoteId={focusedNoteId}
                focusedRefId={focusedRefId}
                pointingRefId={pointingMode?.refId || null}
                voiceRecording={voiceRecording}
                externalFlipRequest={externalFlipRequest}
                onCommitPage={(pageNum) => {
                  setCurrentPage(pageNum);
                  if (pageNum > lastReadPage) {
                    markLastReadPage(pageNum, false);
                  }
                  if (canvasRef.current) canvasRef.current.scrollTop = 0;
                }}
                onTextSelected={handleTextSelected}
                onHighlightClick={handleHighlightClick}
                onPlaceNoteAt={(p, x, y) => {
                  setPlaceNoteMode(false);
                  createStickyNote({ pageNumber: p, x, y });
                }}
                onUpdateNote={handleUpdateNote}
                onDeleteNote={handleDeleteNote}
                onUpdateReference={handleUpdateReference}
                onDeleteReference={handleDeleteReference}
                onOpenReference={(refId) => setViewerRefId(refId)}
                onStartPointing={handleStartPointing}
                onJumpToPage={jumpToPage}
                onToggleBookmark={handleToggleBookmark}
                onSelectLastRead={(p) => markLastReadPage(p, true)}
                onSendToSummary={handleSendToSummary}
                registerPageRef={registerPageRef}
              />
            )}

          {settings.viewMode !== 'flip' &&
            activeDoc.type === 'pdf' &&
            pdfDoc &&
            pagesToRender.map((pageNum) => {
              const pageAnchors = references.flatMap((refItem) =>
                refItem.anchors
                  .filter((target) => target.pageNumber === pageNum)
                  .map((target) => ({ refItem, target }))
              );
              const pageRefs = references.filter((r) => r.pageNumber === pageNum);
              return (
                <PdfPageView
                  key={`${activeDoc.id}-pdf-${pageNum}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pageNum}
                  totalPages={activeDoc.pageCount}
                  zoom={effectivePdfZoom}
                  darkAdapt={
                    (settings.theme === 'midnight-slate' ||
                      settings.theme === 'deep-night') &&
                    settings.pdfDarkAdapt
                  }
                  fontFamilyCss={fontFamilyCss}
                  eager={settings.viewMode === 'single'}
                  highlights={highlights.filter((h) => h.pageNumber === pageNum)}
                  stickyNotes={stickyNotes.filter((n) => n.pageNumber === pageNum)}
                  pageReferences={pageRefs}
                  referenceAnchors={pageAnchors}
                  isBookmarked={bookmarkedPages.has(pageNum)}
                  isLastRead={pageNum === lastReadPage}
                  placeNoteMode={placeNoteMode}
                  quickHighlightMode={settings.quickHighlightMode}
                  activeNoteId={focusedNoteId}
                  activeRefId={focusedRefId}
                  pointingRefId={pointingMode?.refId || null}
                  voiceRecording={voiceRecording}
                  onTextSelected={handleTextSelected}
                  onHighlightClick={handleHighlightClick}
                  onPlaceNoteAt={(p, x, y) => {
                    setPlaceNoteMode(false);
                    createStickyNote({ pageNumber: p, x, y });
                  }}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                  onUpdateReference={handleUpdateReference}
                  onDeleteReference={handleDeleteReference}
                  onOpenReference={(refId) => setViewerRefId(refId)}
                  onStartPointing={handleStartPointing}
                  onJumpToPage={jumpToPage}
                  onToggleBookmark={handleToggleBookmark}
                  onSelectLastRead={(p) => markLastReadPage(p, true)}
                  onSendToSummary={handleSendToSummary}
                  registerPageRef={registerPageRef}
                />
              );
            })}

          {settings.viewMode !== 'flip' &&
            activeDoc.type !== 'pdf' &&
            pagesToRender.map((pageNum) => {
              const pageAnchors = references.flatMap((refItem) =>
                refItem.anchors
                  .filter((target) => target.pageNumber === pageNum)
                  .map((target) => ({ refItem, target }))
              );
              const pageRefs = references.filter((r) => r.pageNumber === pageNum);
              return (
                <TextPageView
                  key={`${activeDoc.id}-txt-${pageNum}`}
                  pageNumber={pageNum}
                  totalPages={activeDoc.pageCount}
                  content={activeDoc.pages?.[pageNum - 1] ?? ''}
                  docType={activeDoc.type === 'markdown' ? 'markdown' : 'text'}
                  fontSize={settings.fontSize}
                  lineHeight={settings.lineHeight || 1.78}
                  fontFamilyCss={fontFamilyCss}
                  highlights={highlights.filter((h) => h.pageNumber === pageNum)}
                  stickyNotes={stickyNotes.filter((n) => n.pageNumber === pageNum)}
                  pageReferences={pageRefs}
                  referenceAnchors={pageAnchors}
                  isBookmarked={bookmarkedPages.has(pageNum)}
                  isLastRead={pageNum === lastReadPage}
                  placeNoteMode={placeNoteMode}
                  quickHighlightMode={settings.quickHighlightMode}
                  activeNoteId={focusedNoteId}
                  activeRefId={focusedRefId}
                  pointingRefId={pointingMode?.refId || null}
                  voiceRecording={voiceRecording}
                  onTextSelected={handleTextSelected}
                  onHighlightClick={handleHighlightClick}
                  onPlaceNoteAt={(p, x, y) => {
                    setPlaceNoteMode(false);
                    createStickyNote({ pageNumber: p, x, y });
                  }}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                  onUpdateReference={handleUpdateReference}
                  onDeleteReference={handleDeleteReference}
                  onOpenReference={(refId) => setViewerRefId(refId)}
                  onStartPointing={handleStartPointing}
                  onJumpToPage={jumpToPage}
                  onToggleBookmark={handleToggleBookmark}
                  onSelectLastRead={(p) => markLastReadPage(p, true)}
                  onSendToSummary={handleSendToSummary}
                  registerPageRef={registerPageRef}
                />
              );
            })}
        </section>

        {rightOpen && (
          <SummaryPanel
            docTitle={activeDoc.title}
            totalPages={activeDoc.pageCount}
            currentPage={currentPage}
            summaries={summaries}
            highlights={highlights}
            stickyNotes={stickyNotes}
            pendingComposer={pendingSummaryComposer}
            onClearPendingComposer={() => setPendingSummaryComposer(null)}
            onSaveSummary={handleSaveSummary}
            onDeleteSummary={handleDeleteSummary}
            onJumpToPage={jumpToPage}
            onDownloadSummariesMarkdown={() => {
              downloadNotesMarkdown(activeDoc, summaries, highlights, stickyNotes, references);
              showToast('Downloaded summaries & notes (.md)');
            }}
          />
        )}
      </main>
      )}

      {activeDoc && (
        <SelectionToolbar
          draft={selectionDraft}
          activeHighlight={activeHighlightPopover}
          activeBrushColor={settings.activeHighlightColor}
          customColors={settings.customHighlightColors || []}
          references={references}
          onSaveCustomColor={(hex) => {
            const nextCustom = [
              hex,
              ...(settings.customHighlightColors || []).filter(
                (h) => h.toUpperCase() !== hex.toUpperCase()
              ),
            ].slice(0, 8);
            handleUpdateSettings({
              activeHighlightColor: hex,
              customHighlightColors: nextCustom,
            });
          }}
          onCreateHighlight={(color, withNote) => {
            if (selectionDraft) {
              handleCreateHighlight(selectionDraft, color, withNote);
            }
          }}
          onCreateReferenceForSelection={(draft) => {
            setSelectionDraft(null);
            window.getSelection()?.removeAllRanges();
            void createReference({
              pageNumber: draft.pageNumber,
              anchorDraft: draft,
            });
            showToast(`Created Reference on Page ${draft.pageNumber}`);
          }}
          onLinkSelectionToReference={(draft, refId) => {
            void handleLinkSelectionToReference(draft, refId);
          }}
          onSendQuoteToSummary={handleSendToSummary}
          onCopyText={(text) => {
            navigator.clipboard?.writeText(text);
            setSelectionDraft(null);
            window.getSelection()?.removeAllRanges();
            showToast('Copied selection');
          }}
          onUpdateHighlightColor={handleUpdateHighlightColor}
          onAttachNoteToHighlight={handleAttachNoteToHighlight}
          onDeleteHighlight={handleDeleteHighlight}
        />
      )}

      {libraryOpen && (
        <DocumentLibraryModal
          key={libraryTab}
          initialTab={libraryTab}
          documents={documents}
          activeDocId={activeDoc?.id || ''}
          onClose={() => setLibraryOpen(false)}
          onSelectDoc={handleSelectDoc}
          onDeleteDoc={handleDeleteDoc}
          onClearAllDocs={handleClearAllDocs}
          onImportDocument={handleImportDocument}
          onImportJsonBackup={handleImportJsonBackup}
        />
      )}

      {isFullscreen && (
        <button
          type="button"
          className="fullscreen-exit-pill"
          title="Exit Full Screen Reading (Esc or F)"
          onClick={exitFullscreen}
        >
          <Minimize2 size={14} />
          <span>Exit Full Screen</span>
        </button>
      )}

      {viewerRefId &&
        references.find((r) => r.id === viewerRefId) && (
          <ReferenceViewerModal
            reference={references.find((r) => r.id === viewerRefId)!}
            onClose={() => setViewerRefId(null)}
            onUpdateReference={handleUpdateReference}
            onDeleteReference={handleDeleteReference}
            onStartPointing={handleStartPointing}
            onJumpToPage={jumpToPage}
          />
        )}

      {pointingMode && (
        <div className="ref-pointing-banner">
          <Crosshair size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
          <span>
            Select any text on any page to point{' '}
            <strong>
              {references.find((r) => r.id === pointingMode.refId)?.title ||
                'this reference'}
            </strong>
          </span>
          <button
            type="button"
            className="page-go-btn"
            onClick={() => setPointingMode(null)}
          >
            Cancel
          </button>
        </div>
      )}

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};

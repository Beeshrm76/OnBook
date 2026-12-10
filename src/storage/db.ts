import { createSampleSeedData } from '../data/sampleDocs';
import type {
  Bookmark,
  CustomFontRecord,
  DocumentRecord,
  Highlight,
  ReaderSettings,
  ReferenceItem,
  StickyNote,
  SummaryEntry,
} from '../types/models';

const DB_NAME = 'onbook_reader_db';
const DB_VERSION = 4;
const SETTINGS_KEY = 'onbook_reader_settings_v1';
const SEEDED_KEY = 'onbook_seeded_v1';
const LAST_DOC_KEY = 'onbook_last_doc_id_v1';

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: 'warm-paper',
  viewMode: 'scroll',
  fontSize: 17,
  lineHeight: 1.78,
  fontFamily: 'original',
  pdfZoom: 1.15,
  warmthOverlay: 0,
  pdfDarkAdapt: true,
  activeHighlightColor: 'butter',
  customHighlightColors: ['#7FE0CB', '#F7A8C8', '#98C1FA'],
  quickHighlightMode: false,
};

export function loadSettings(): ReaderSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ReaderSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion || 0;
      const tx = request.transaction;

      if (!db.objectStoreNames.contains('documents')) {
        db.createObjectStore('documents', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('pdfBlobs')) {
        db.createObjectStore('pdfBlobs', { keyPath: 'docId' });
      }
      if (!db.objectStoreNames.contains('highlights')) {
        const store = db.createObjectStore('highlights', { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains('stickyNotes')) {
        const store = db.createObjectStore('stickyNotes', { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains('summaries')) {
        const store = db.createObjectStore('summaries', { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains('bookmarks')) {
        const store = db.createObjectStore('bookmarks', { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }
      if (!db.objectStoreNames.contains('customFonts')) {
        db.createObjectStore('customFonts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('references')) {
        const store = db.createObjectStore('references', { keyPath: 'id' });
        store.createIndex('byDocId', 'docId', { unique: false });
      }

      // Clean slate migration: remove prior uploaded/sample documents & annotations
      if (oldVersion > 0 && oldVersion < 3 && tx) {
        const docStores = [
          'documents',
          'pdfBlobs',
          'highlights',
          'stickyNotes',
          'summaries',
          'bookmarks',
        ];
        for (const name of docStores) {
          if (db.objectStoreNames.contains(name)) {
            tx.objectStore(name).clear();
          }
        }
        try {
          localStorage.removeItem(LAST_DOC_KEY);
          localStorage.removeItem(SEEDED_KEY);
        } catch {
          // Ignore storage access errors
        }
      }
    };
  });
}

function reqPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function initDatabaseAndSeed(): Promise<DocumentRecord[]> {
  const db = await openDB();
  try {
    const tx = db.transaction('documents', 'readonly');
    const docs = await reqPromise(
      tx.objectStore('documents').getAll() as IDBRequest<DocumentRecord[]>
    );
    return sortDocs(docs);
  } finally {
    db.close();
  }
}

export async function clearAllDocuments(): Promise<void> {
  const db = await openDB();
  try {
    const stores = [
      'documents',
      'pdfBlobs',
      'highlights',
      'stickyNotes',
      'summaries',
      'bookmarks',
      'references',
    ] as const;
    const tx = db.transaction([...stores], 'readwrite');
    for (const storeName of stores) {
      tx.objectStore(storeName).clear();
    }
    await txDone(tx);
    try {
      localStorage.removeItem(LAST_DOC_KEY);
      localStorage.removeItem(SEEDED_KEY);
    } catch {
      // Ignore
    }
  } finally {
    db.close();
  }
}

export async function restoreSampleDocuments(): Promise<DocumentRecord[]> {
  const db = await openDB();
  try {
    await seedSampleBundle(db);
    localStorage.setItem(SEEDED_KEY, '1');
    const tx = db.transaction('documents', 'readonly');
    const docs = await reqPromise(tx.objectStore('documents').getAll() as IDBRequest<DocumentRecord[]>);
    return sortDocs(docs);
  } finally {
    db.close();
  }
}

async function seedSampleBundle(db: IDBDatabase): Promise<void> {
  const seed = createSampleSeedData();
  const tx = db.transaction(
    ['documents', 'highlights', 'stickyNotes', 'summaries', 'bookmarks'],
    'readwrite'
  );
  for (const doc of seed.documents) {
    tx.objectStore('documents').put(doc);
  }
  for (const h of seed.highlights) {
    tx.objectStore('highlights').put(h);
  }
  for (const n of seed.stickyNotes) {
    tx.objectStore('stickyNotes').put(n);
  }
  for (const s of seed.summaries) {
    tx.objectStore('summaries').put(s);
  }
  for (const b of seed.bookmarks) {
    tx.objectStore('bookmarks').put(b);
  }
  await txDone(tx);
}

function sortDocs(docs: DocumentRecord[]): DocumentRecord[] {
  return [...docs].sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getAllDocuments(): Promise<DocumentRecord[]> {
  const db = await openDB();
  try {
    const tx = db.transaction('documents', 'readonly');
    const docs = await reqPromise(tx.objectStore('documents').getAll() as IDBRequest<DocumentRecord[]>);
    return sortDocs(docs);
  } finally {
    db.close();
  }
}

export async function saveDocument(
  doc: DocumentRecord,
  pdfBuffer?: ArrayBuffer
): Promise<void> {
  const db = await openDB();
  try {
    const stores = pdfBuffer ? ['documents', 'pdfBlobs'] : ['documents'];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore('documents').put(doc);
    if (pdfBuffer) {
      tx.objectStore('pdfBlobs').put({ docId: doc.id, data: pdfBuffer });
    }
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function getPdfBuffer(docId: string): Promise<ArrayBuffer | null> {
  const db = await openDB();
  try {
    const tx = db.transaction('pdfBlobs', 'readonly');
    const row = await reqPromise(
      tx.objectStore('pdfBlobs').get(docId) as IDBRequest<{ docId: string; data: ArrayBuffer } | undefined>
    );
    return row ? row.data : null;
  } finally {
    db.close();
  }
}

export async function deleteDocument(docId: string): Promise<void> {
  const db = await openDB();
  try {
    const tx = db.transaction(
      ['documents', 'pdfBlobs', 'highlights', 'stickyNotes', 'summaries', 'bookmarks', 'references'],
      'readwrite'
    );
    tx.objectStore('documents').delete(docId);
    tx.objectStore('pdfBlobs').delete(docId);

    const indexedStores = ['highlights', 'stickyNotes', 'summaries', 'bookmarks', 'references'] as const;
    for (const storeName of indexedStores) {
      const store = tx.objectStore(storeName);
      const index = store.index('byDocId');
      const keys = await reqPromise(index.getAllKeys(docId));
      for (const key of keys) {
        store.delete(key);
      }
    }
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function loadDocAnnotations(docId: string): Promise<{
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  summaries: SummaryEntry[];
  bookmarks: Bookmark[];
  references: ReferenceItem[];
}> {
  const db = await openDB();
  try {
    const tx = db.transaction(
      ['highlights', 'stickyNotes', 'summaries', 'bookmarks', 'references'],
      'readonly'
    );
    const [highlights, stickyNotes, summaries, bookmarks, references] = await Promise.all([
      reqPromise(
        tx.objectStore('highlights').index('byDocId').getAll(docId) as IDBRequest<Highlight[]>
      ),
      reqPromise(
        tx.objectStore('stickyNotes').index('byDocId').getAll(docId) as IDBRequest<StickyNote[]>
      ),
      reqPromise(
        tx.objectStore('summaries').index('byDocId').getAll(docId) as IDBRequest<SummaryEntry[]>
      ),
      reqPromise(
        tx.objectStore('bookmarks').index('byDocId').getAll(docId) as IDBRequest<Bookmark[]>
      ),
      reqPromise(
        tx.objectStore('references').index('byDocId').getAll(docId) as IDBRequest<ReferenceItem[]>
      ),
    ]);

    return {
      highlights: highlights.sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt),
      stickyNotes: stickyNotes.sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt),
      summaries: summaries.sort(
        (a, b) => a.startPage - b.startPage || a.endPage - b.endPage || b.updatedAt - a.updatedAt
      ),
      bookmarks: bookmarks.sort((a, b) => a.pageNumber - b.pageNumber),
      references: references.sort((a, b) => a.pageNumber - b.pageNumber || a.createdAt - b.createdAt),
    };
  } finally {
    db.close();
  }
}

export async function putRecord<T>(storeName: string, record: T): Promise<void> {
  const db = await openDB();
  try {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteRecord(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  try {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function replaceDocAnnotations(
  docId: string,
  bundle: {
    highlights: Highlight[];
    stickyNotes: StickyNote[];
    summaries: SummaryEntry[];
    bookmarks: Bookmark[];
    references?: ReferenceItem[];
  }
): Promise<void> {
  const db = await openDB();
  try {
    const storeNames = ['highlights', 'stickyNotes', 'summaries', 'bookmarks', 'references'] as const;
    const tx = db.transaction([...storeNames], 'readwrite');

    for (const storeName of storeNames) {
      const store = tx.objectStore(storeName);
      const index = store.index('byDocId');
      const keys = await reqPromise(index.getAllKeys(docId));
      for (const key of keys) {
        store.delete(key);
      }
    }

    for (const h of bundle.highlights) {
      tx.objectStore('highlights').put({ ...h, docId });
    }
    for (const n of bundle.stickyNotes) {
      tx.objectStore('stickyNotes').put({ ...n, docId });
    }
    for (const s of bundle.summaries) {
      tx.objectStore('summaries').put({ ...s, docId });
    }
    for (const b of bundle.bookmarks) {
      tx.objectStore('bookmarks').put({ ...b, docId });
    }
    for (const r of bundle.references || []) {
      tx.objectStore('references').put({ ...r, docId });
    }

    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function getAllCustomFonts(): Promise<CustomFontRecord[]> {
  const db = await openDB();
  try {
    const tx = db.transaction('customFonts', 'readonly');
    const fonts = await reqPromise(
      tx.objectStore('customFonts').getAll() as IDBRequest<CustomFontRecord[]>
    );
    return fonts.sort((a, b) => a.createdAt - b.createdAt);
  } finally {
    db.close();
  }
}

export async function saveCustomFont(font: CustomFontRecord): Promise<void> {
  await putRecord('customFonts', font);
}

export async function deleteCustomFont(id: string): Promise<void> {
  await deleteRecord('customFonts', id);
}

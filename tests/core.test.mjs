import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';

let vite;
let paginationMod;
let sampleMod;
let exportMod;
let voiceMod;
let referencesMod;

test.before(async () => {
  vite = await createServer({
    cacheDir: path.join(os.tmpdir(), 'onbook-vite-test-cache'),
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  paginationMod = await vite.ssrLoadModule('/src/utils/pagination.ts');
  sampleMod = await vite.ssrLoadModule('/src/data/sampleDocs.ts');
  exportMod = await vite.ssrLoadModule('/src/utils/exportDownloads.ts');
  voiceMod = await vite.ssrLoadModule('/src/utils/voiceAudio.ts');
  referencesMod = await vite.ssrLoadModule('/src/utils/references.ts');
});

test.after(async () => {
  await vite?.close();
});

test('paginateTextContent respects explicit breaks and keeps code blocks intact', () => {
  const { paginateTextContent } = paginationMod;

  assert.deepEqual(paginateTextContent('   '), ['']);

  const explicit = paginateTextContent('First page\n---page---\nSecond page\fThird page');
  assert.deepEqual(explicit, ['First page', 'Second page', 'Third page']);

  const codeBlock =
    'Intro paragraph.\n\n```ts\nconst a = 1;\n\nconst b = 2;\n```\n\nOutro paragraph.';
  const codePages = paginateTextContent(codeBlock, 200);
  assert.equal(codePages.length, 1);
  assert.match(codePages[0], /const a = 1;\n\nconst b = 2;/);
});

test('paginateTextContent chunks long text into multiple balanced pages', () => {
  const { paginateTextContent } = paginationMod;
  const paragraphs = Array.from({ length: 12 }, (_, idx) =>
    `Paragraph ${idx + 1}: ` + 'word '.repeat(60).trim()
  ).join('\n\n');

  const pages = paginateTextContent(paragraphs, 180);
  assert.ok(pages.length >= 3, `Expected >= 3 pages, got ${pages.length}`);
  for (const page of pages) {
    assert.ok(page.trim().length > 0);
  }
});

test('sample seed bundle includes valid page and range summaries and matching highlights', () => {
  const { createSampleSeedData } = sampleMod;
  const seed = createSampleSeedData();

  assert.equal(seed.documents.length, 2);
  assert.equal(seed.documents[0].pageCount, seed.documents[0].pages.length);

  const singleSummary = seed.summaries.find((s) => s.scopeType === 'page');
  const rangeSummary = seed.summaries.find((s) => s.scopeType === 'range');
  assert.ok(singleSummary);
  assert.ok(rangeSummary);
  assert.equal(rangeSummary.startPage, 2);
  assert.equal(rangeSummary.endPage, 4);

  // Verify each sample highlight text exists inside the stripped page prose
  for (const hl of seed.highlights) {
    const doc = seed.documents.find((d) => d.id === hl.docId);
    assert.ok(doc);
    const pageRaw = doc.pages[hl.pageNumber - 1];
    const plainApprox = pageRaw.replace(/[*_`>#]/g, '');
    assert.ok(
      plainApprox.includes(hl.text),
      `Highlight "${hl.text}" not found on page ${hl.pageNumber}`
    );
  }
});

test('buildNotesMarkdown exports page summaries, range summaries, sticky notes, and highlights', () => {
  const { createSampleSeedData } = sampleMod;
  const { buildNotesMarkdown } = exportMod;
  const seed = createSampleSeedData();
  const doc = seed.documents[0];

  const md = buildNotesMarkdown(
    doc,
    seed.summaries.filter((s) => s.docId === doc.id),
    seed.highlights.filter((h) => h.docId === doc.id),
    seed.stickyNotes.filter((n) => n.docId === doc.id)
  );

  assert.match(md, /# The Craft of Active, Unhurried Reading — Reading Notes & Summaries/);
  assert.match(md, /### Page 1 — Why spatial reading anchors recall/);
  assert.match(md, /### Pages 2–4 — Three-pass reading & annotation workflow/);
  assert.match(md, /## Sticky Notes/);
  assert.match(md, /## Highlights/);
});

test('voiceAudio formats durations and buildNotesMarkdown includes voice memo metadata', () => {
  const { formatVoiceDuration } = voiceMod;
  const { buildNotesMarkdown } = exportMod;

  assert.equal(formatVoiceDuration(0), '0:00');
  assert.equal(formatVoiceDuration(9), '0:09');
  assert.equal(formatVoiceDuration(75), '1:15');
  assert.equal(formatVoiceDuration(-4), '0:00');

  const md = buildNotesMarkdown(
    {
      id: 'd1',
      title: 'Voice Note Doc',
      type: 'markdown',
      pageCount: 1,
      pages: ['Body'],
      lastPage: 1,
      createdAt: 1,
      updatedAt: 1,
    },
    [],
    [],
    [
      {
        id: 'n1',
        docId: 'd1',
        pageNumber: 1,
        title: 'Lecture thought',
        content: '',
        color: 'peach',
        x: 0.5,
        y: 0.2,
        collapsed: false,
        voiceMemo: {
          dataUrl: 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibQ==',
          mimeType: 'audio/webm',
          durationSec: 42,
          recordedAt: 1000,
        },
        createdAt: 1,
        updatedAt: 1,
      },
    ]
  );

  assert.match(md, /\*\*Page 1 · Lecture thought\*\*: Audio note attached \*\(Voice memo 0:42\)\*/);
});

test('references validation rejects video uploads and allows all other media/docs plus video links', () => {
  assert.equal(referencesMod.isVideoFile({ name: 'clip.mp4', type: 'video/mp4' }), true);
  assert.equal(referencesMod.isVideoFile({ name: 'movie.MKV', type: '' }), true);
  assert.equal(referencesMod.isVideoFile({ name: 'lecture.webm', type: 'video/webm' }), true);
  assert.equal(referencesMod.isVideoFile({ name: 'diagram.png', type: 'image/png' }), false);
  assert.equal(referencesMod.isVideoFile({ name: 'slides.pdf', type: 'application/pdf' }), false);
  assert.equal(referencesMod.isVideoFile({ name: 'audio.mp3', type: 'audio/mpeg' }), false);

  assert.throws(
    () =>
      referencesMod.validateReferenceUploadFile({
        name: 'recording.mov',
        type: 'video/quicktime',
        size: 1024,
      }),
    /Video file uploads are disabled/
  );

  assert.doesNotThrow(() =>
    referencesMod.validateReferenceUploadFile({
      name: 'notes.docx',
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: 2048,
    })
  );

  assert.equal(referencesMod.normalizeExternalUrl('youtu.be/dQw4w9WgXcQ'), 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(referencesMod.normalizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(
    referencesMod.getVideoEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'https://www.youtube.com/embed/dQw4w9WgXcQ'
  );
  assert.equal(
    referencesMod.getVideoEmbedUrl('https://vimeo.com/123456789'),
    'https://player.vimeo.com/video/123456789'
  );
  assert.equal(referencesMod.getAttachmentPreviewKind('image/webp', 'a.webp'), 'image');
  assert.equal(referencesMod.getAttachmentPreviewKind('audio/ogg', 'a.ogg'), 'audio');
  assert.equal(referencesMod.getAttachmentPreviewKind('application/pdf', 'a.pdf'), 'pdf');
  assert.equal(referencesMod.getAttachmentPreviewKind('text/csv', 'data.csv'), 'text');
  assert.equal(referencesMod.getAttachmentPreviewKind('application/zip', 'archive.zip'), 'file');

  const mdWithRefs = exportMod.buildNotesMarkdown(
    {
      id: 'd1',
      title: 'Ref Doc',
      type: 'markdown',
      pageCount: 1,
      pages: ['Body'],
      lastPage: 1,
      createdAt: 1,
      updatedAt: 1,
    },
    [],
    [],
    [],
    [
      {
        id: 'r1',
        docId: 'd1',
        pageNumber: 1,
        title: 'Diagram A',
        content: 'See circuit',
        videoUrl: 'https://youtu.be/abc123',
        attachment: { name: 'circuit.png', mimeType: 'image/png', size: 1200, dataUrl: 'data:image/png;base64,AA==' },
        anchors: [{ id: 'a1', pageNumber: 1, text: 'Body' }],
        x: 0.1,
        y: 0.1,
        collapsed: false,
        createdAt: 1,
        updatedAt: 1,
      },
    ]
  );
  assert.match(mdWithRefs, /## References/);
  assert.match(mdWithRefs, /Video Link: https:\/\/youtu\.be\/abc123/);
  assert.match(mdWithRefs, /Attachment: circuit\.png/);
});

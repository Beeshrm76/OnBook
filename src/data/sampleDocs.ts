import type {
  Bookmark,
  DocumentRecord,
  Highlight,
  StickyNote,
  SummaryEntry,
} from '../types/models';

export interface SampleSeedBundle {
  documents: DocumentRecord[];
  highlights: Highlight[];
  stickyNotes: StickyNote[];
  summaries: SummaryEntry[];
  bookmarks: Bookmark[];
}

export function createSampleSeedData(): SampleSeedBundle {
  const now = Date.now();
  const doc1Id = 'sample-deep-reading';
  const doc2Id = 'sample-calm-interfaces';

  const doc1Pages: string[] = [
    `# The Craft of Active, Unhurried Reading

Reading well is rarely about speed. When we read technical specs, research papers, or enduring essays, understanding settles in layers—first the broad terrain, then the sharp structural claims, and finally the quiet connections to problems we already carry.

Most digital reading tools treat pages like endless conveyor belts. Text slides upward and vanishes, leaving no spatial landmarks. Yet human memory is deeply spatial: we remember *where* on a page an insight lived—near the top-left opening, tucked below a diagram, or beside a penciled star in the margin.

## Why Spatial Anchors Matter

Physical books endure because they give thoughts a physical neighborhood. You can flip back three leaves, see a yellow underline, read a short sticky note in your own handwriting, and instantly reconstruct the mental thread you had two days ago.

- **Highlights** act as visual beacons when scanning back across dense prose.
- **Sticky notes** capture live reactions, counterarguments, and questions without altering the author's words.
- **Page & range summaries** force synthesis—turning passive recognition into durable recall.`,

    `## Progressive Summarization in Practice

Rather than trying to memorize every paragraph on a first pass, work in gentle passes across pages:

1. **First pass — Read for shape.** Notice headings, core definitions, and the direction of the argument. Highlight only phrases that carry genuine weight.
2. **Second pass — Leave margin sticky notes.** Whenever a paragraph triggers a question ("Does this hold under load?") or connects to another section, drop a sticky note right next to it.
3. **Third pass — Summarize a page or page range.** After finishing a coherent stretch—say Pages 2 through 4—write a concise 3-to-5 line synthesis in your own words.

> "To read without reflecting is like eating without digesting." — Attributed to Edmund Burke

Notice how powerful **range summaries** are compared to isolated single-line notes. Real arguments rarely fit neatly inside one page boundary; an idea introduced on page 2 might receive its crucial example on page 3 and its caveat on page 4. Summarizing the *range* preserves the arc.`,

    `## Designing Your Highlighting Palette

Color works best when each shade carries quiet meaning rather than visual noise. Instead of highlighting entire blocks of text in neon markers, try assigning calm, distinct roles to a small four-color palette:

- **Sunbeam Butter**: Core definitions, thesis statements, and primary claims you want to revisit quickly.
- **Mint Dew**: Concrete examples, empirical evidence, formulas, or code patterns worth reusing.
- **Blush Coral**: Open questions, subtle caveats, edge cases, or assumptions you want to challenge.
- **Lavender Mist**: Cross-references, metaphors, and unexpected connections to other books or projects.

### Avoiding the "Everything Is Yellow" Trap

When more than fifteen percent of a page is highlighted, nothing stands out anymore. A helpful rule of thumb is to highlight *triggers*, not whole paragraphs—just enough words that your eye immediately reconstructs the surrounding point.`,

    `## Sticky Notes as Conversations With the Text

A highlight says *"this matters."* A sticky note says *"here is why it matters to me."*

Marginalia turns reading from a one-way broadcast into a quiet dialogue. Good sticky notes tend to be short and specific:

- **Translation notes**: Rewriting a dense paragraph into plain everyday language.
- **Boundary checks**: Asking when a rule breaks down or what precondition the author left implicit.
- **Action hooks**: Jotting down a test to run, a design pattern to try, or a colleague to share the section with.

Because sticky notes sit on the page canvas itself, keeping them collapsible ensures you never permanently obscure the text underneath while preserving the spatial cue of where the thought occurred.`,

    `## Synthesizing Across Pages

At the end of a chapter or conceptual block, pause for sixty seconds and write in the **Summary Studio** panel. You don't need polished prose—clarity beats elegance.

Try answering three compact prompts for a page or range of pages:

1. **What changed in my understanding?** What is the central mechanism or takeaway across these pages?
2. **What evidence or example anchored it?** Pull one or two highlighted quotes directly into your summary for grounding.
3. **What remains unresolved?** Note any follow-up reading or experiments needed next.

Over a week of reading, these short page and range summaries form a searchable, exportable map of everything you studied—written entirely in your own voice.`,
  ];

  const doc2Pages: string[] = [
    `# Designing Interfaces for Eye Comfort

Software we read for hours at a time deserves a fundamentally different palette from software we glance at for ten seconds. Harsh pure white backgrounds (\`#FFFFFF\`) paired with pure black ink (\`#000000\`) maximize contrast on a showroom display, yet often create visual fatigue and subtle glare over long afternoon or evening sessions.

## Gentle Paper Contrast

Comfortable reading surfaces take inspiration from natural paper, botanical sage, warm parchment, and low-glare twilight slate:

- **Warm Paper**: Softens blue light emission while keeping crisp serif and sans-serif letterforms clear.
- **Botanical Sage**: Subtle muted green tones reduce perceived brightness without dulling typographic hierarchy.
- **Amber Dusk**: Emulates late-afternoon study light, easing transition into evening reading.
- **Midnight Slate**: Uses deep charcoal-slate and warm oatmeal ink rather than pure black and stark white, preventing bright text halation.`,

    `## Quiet Chrome, Tactile Content

In a reading workspace, the interface should feel like a well-arranged desk: tools within easy reach, yet never shouting for attention.

### Principles of a Calm Reading Desk

1. **Clear focal hierarchy**: The document sheet sits gently elevated on a warm mat backdrop, giving the eye a defined resting boundary.
2. **Low-saturation accent markers**: Highlighter tints and sticky notes use softened pastel pigments so annotations stand out cleanly without vibrating against the page.
3. **Collapsible peripheral panels**: Outlines, highlight indexes, and summary editors glide neatly beside the page—ready when you synthesize, tucked away when you want pure immersion.

## Portable Knowledge

Everything you annotate—highlights, marginalia, and page-range summaries—belongs to you. Exporting clean Markdown or standalone HTML lets your reading notes travel effortlessly into wikis, personal notebooks, or team docs.`,
  ];

  const documents: DocumentRecord[] = [
    {
      id: doc1Id,
      title: 'The Craft of Active, Unhurried Reading',
      subtitle: 'Sample Guide · Marginalia, Highlights & Range Summaries',
      type: 'markdown',
      pageCount: doc1Pages.length,
      pages: doc1Pages,
      lastPage: 1,
      lastReadPage: 1,
      isSample: true,
      createdAt: now - 1000 * 60 * 60,
      updatedAt: now - 1000 * 60 * 2,
    },
    {
      id: doc2Id,
      title: 'Designing Interfaces for Eye Comfort',
      subtitle: 'Sample Essay · Paper Palettes & Calm Reading Tools',
      type: 'markdown',
      pageCount: doc2Pages.length,
      pages: doc2Pages,
      lastPage: 1,
      lastReadPage: 1,
      isSample: true,
      createdAt: now - 1000 * 60 * 30,
      updatedAt: now - 1000 * 60 * 5,
    },
  ];

  const highlights: Highlight[] = [
    {
      id: 'sample-hl-1',
      docId: doc1Id,
      pageNumber: 1,
      color: 'butter',
      text: 'human memory is deeply spatial: we remember where on a page an insight lived',
      startOffset: -1,
      endOffset: -1,
      createdAt: now - 1000 * 60 * 9,
    },
    {
      id: 'sample-hl-2',
      docId: doc1Id,
      pageNumber: 2,
      color: 'mint',
      text: 'Summarizing the range preserves the arc.',
      startOffset: -1,
      endOffset: -1,
      createdAt: now - 1000 * 60 * 8,
    },
  ];

  const stickyNotes: StickyNote[] = [
    {
      id: 'sample-note-1',
      docId: doc1Id,
      pageNumber: 1,
      title: 'Spatial memory tip',
      content:
        'Keep page pagination fixed so highlights & sticky notes never drift when resizing the window.',
      color: 'butter',
      x: 0.66,
      y: 0.68,
      collapsed: false,
      createdAt: now - 1000 * 60 * 7,
      updatedAt: now - 1000 * 60 * 7,
    },
    {
      id: 'sample-note-2',
      docId: doc1Id,
      pageNumber: 3,
      title: '15% highlight rule',
      content:
        'Aim to highlight trigger phrases rather than whole paragraphs so scanning later stays effortless.',
      color: 'sage',
      x: 0.67,
      y: 0.56,
      collapsed: true,
      createdAt: now - 1000 * 60 * 6,
      updatedAt: now - 1000 * 60 * 6,
    },
  ];

  const summaries: SummaryEntry[] = [
    {
      id: 'sample-sum-1',
      docId: doc1Id,
      scopeType: 'page',
      startPage: 1,
      endPage: 1,
      title: 'Why spatial reading anchors recall',
      content:
        '- Speed matters less than layered understanding and **spatial memory**.\n- Highlights act as scan beacons, sticky notes capture live dialogue, and summaries cement recall.',
      createdAt: now - 1000 * 60 * 5,
      updatedAt: now - 1000 * 60 * 5,
    },
    {
      id: 'sample-sum-2',
      docId: doc1Id,
      scopeType: 'range',
      startPage: 2,
      endPage: 4,
      title: 'Three-pass reading & annotation workflow',
      content:
        '1. **First pass**: skim for structure and highlight only high-signal phrases using a purposeful 4-color code.\n2. **Second pass**: place short sticky notes for translations, edge cases, and questions.\n3. **Range synthesis**: capture multi-page arguments together so the narrative arc isn’t fragmented.',
      createdAt: now - 1000 * 60 * 4,
      updatedAt: now - 1000 * 60 * 4,
    },
  ];

  const bookmarks: Bookmark[] = [
    {
      id: 'sample-bm-1',
      docId: doc1Id,
      pageNumber: 3,
      label: 'Highlight palette guide',
      createdAt: now - 1000 * 60 * 3,
    },
  ];

  return { documents, highlights, stickyNotes, summaries, bookmarks };
}

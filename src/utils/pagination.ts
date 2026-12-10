/**
 * Deterministically splits Markdown or plain text content into book-like pages.
 * Respects explicit form feeds (\f) or `---page---` markers, avoids breaking fenced
 * code blocks, and avoids stranding headings at the bottom of a page.
 */
export function paginateTextContent(
  rawText: string,
  targetWordsPerPage = 320
): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [''];
  }

  // Respect explicit page breaks if provided
  const explicitSections = normalized
    .split(/\n(?:---page---|===page===)\n|\f/gi)
    .map((s) => s.trim())
    .filter(Boolean);

  const pages: string[] = [];

  for (const section of explicitSections) {
    const blocks = splitIntoAtomicBlocks(section);
    let currentBlocks: string[] = [];
    let currentWords = 0;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      const words = countWords(block);
      const isHeading = /^#{1,4}\s+/.test(block.trim());

      // Avoid stranding a heading at the tail end of a nearly-full page
      if (
        isHeading &&
        currentBlocks.length > 0 &&
        currentWords >= targetWordsPerPage * 0.68
      ) {
        pages.push(currentBlocks.join('\n\n').trim());
        currentBlocks = [block];
        currentWords = words;
        continue;
      }

      if (
        currentBlocks.length > 0 &&
        currentWords + words > targetWordsPerPage &&
        currentWords >= targetWordsPerPage * 0.5
      ) {
        pages.push(currentBlocks.join('\n\n').trim());
        currentBlocks = [block];
        currentWords = words;
      } else {
        currentBlocks.push(block);
        currentWords += words;
      }
    }

    if (currentBlocks.length > 0) {
      pages.push(currentBlocks.join('\n\n').trim());
    }
  }

  return pages.length > 0 ? pages : [''];
}

function splitIntoAtomicBlocks(text: string): string[] {
  const lines = text.split('\n');
  const blocks: string[] = [];
  let buffer: string[] = [];
  let inCodeFence = false;

  const flush = () => {
    if (buffer.length > 0) {
      const joined = buffer.join('\n').trim();
      if (joined) blocks.push(joined);
      buffer = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      buffer.push(line);
      if (!inCodeFence) {
        flush();
      }
      continue;
    }

    if (inCodeFence) {
      buffer.push(line);
      continue;
    }

    if (trimmed === '') {
      flush();
    } else {
      buffer.push(line);
    }
  }
  flush();
  return blocks;
}

function countWords(text: string): number {
  const matches = text.trim().match(/\S+/g);
  return matches ? matches.length : 0;
}

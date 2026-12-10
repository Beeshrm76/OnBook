import DOMPurify from 'dompurify';
import { marked } from 'marked';

export function renderSafeMarkdown(markdownText: string): string {
  const rawHtml = marked.parse(markdownText, {
    async: false,
    gfm: true,
    breaks: false,
  }) as string;
  return DOMPurify.sanitize(rawHtml);
}

export function renderSafePlainText(text: string): string {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) {
    return '<p></p>';
  }

  const html = paragraphs
    .map((p) => {
      const escaped = p
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
      return `<p>${escaped}</p>`;
    })
    .join('');

  return DOMPurify.sanitize(html);
}

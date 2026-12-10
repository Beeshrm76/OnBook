export const MAX_REFERENCE_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

const VIDEO_FILE_EXTENSIONS = new Set([
  'mp4',
  'mov',
  'avi',
  'mkv',
  'webm',
  'wmv',
  'flv',
  'm4v',
  '3gp',
  '3g2',
  'mpeg',
  'mpg',
  'ogv',
  'mts',
  'm2ts',
  'ts',
  'vob',
]);

export function getFileExtension(filename: string): string {
  const base = filename.trim().split('?')[0].split('#')[0];
  const dot = base.lastIndexOf('.');
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function isVideoFile(file: { name: string; type?: string }): boolean {
  const mime = (file.type || '').trim().toLowerCase();
  if (mime.startsWith('video/')) return true;
  const ext = getFileExtension(file.name);
  return VIDEO_FILE_EXTENSIONS.has(ext);
}

export function validateReferenceUploadFile(file: {
  name: string;
  type?: string;
  size: number;
}): void {
  if (isVideoFile(file)) {
    throw new Error(
      'Video file uploads are disabled. Please write or paste the video URL in the Video Link field instead.'
    );
  }
  if (file.size > MAX_REFERENCE_FILE_BYTES) {
    throw new Error(
      `File exceeds ${Math.round(MAX_REFERENCE_FILE_BYTES / (1024 * 1024))} MB limit for local storage.`
    );
  }
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected file.'));
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const isBase64 = /;base64/i.test(header);
    if (!isBase64) {
      return new Blob([decodeURIComponent(body)], { type: mime });
    }
    const bin = atob(body);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

export function normalizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getVideoEmbedUrl(raw: string): string | null {
  const safe = normalizeExternalUrl(raw);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return id ? `https://www.youtube.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${encodeURIComponent(v)}`;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return `https://www.youtube.com/embed/${encodeURIComponent(parts[1])}`;
      }
    }
    if (host === 'vimeo.com') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      if (id && /^\d+$/.test(id)) {
        return `https://player.vimeo.com/video/${id}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export type AttachmentPreviewKind = 'image' | 'audio' | 'pdf' | 'text' | 'file';

export function getAttachmentPreviewKind(
  mimeType: string,
  filename: string
): AttachmentPreviewKind {
  const mime = (mimeType || '').toLowerCase();
  const ext = getFileExtension(filename);

  if (
    mime.startsWith('image/') ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(ext)
  ) {
    return 'image';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'm4a', 'ogg', 'aac', 'flac'].includes(ext)
  ) {
    return 'audio';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    ['txt', 'md', 'markdown', 'csv', 'json', 'xml', 'log', 'yaml', 'yml'].includes(ext)
  ) {
    return 'text';
  }
  return 'file';
}

export function decodeTextDataUrl(dataUrl: string): string {
  try {
    const blob = dataUrlToBlob(dataUrl);
    if (!blob) return '';
    // Synchronous base64 UTF-8 decode for immediate inline preview
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return '';
    const header = dataUrl.slice(0, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    if (!/;base64/i.test(header)) {
      return decodeURIComponent(body);
    }
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
}

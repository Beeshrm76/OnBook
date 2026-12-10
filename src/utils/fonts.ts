import type { CustomFontFacePayload, CustomFontRecord } from '../types/models';

export interface FontOption {
  id: string;
  name: string;
  cssFamily: string;
  category: 'serif' | 'sans' | 'mono';
  subtitle: string;
  isBuiltin: boolean;
}

export interface DownloadableFontEntry {
  id: string;
  name: string;
  category: 'serif' | 'sans' | 'mono';
  subtitle: string;
  stylesheetUrl: string;
}

export const BUILTIN_FONTS: FontOption[] = [
  {
    id: 'serif',
    name: 'Georgia Serif',
    cssFamily: "Georgia, 'Cambria', 'Times New Roman', serif",
    category: 'serif',
    subtitle: 'Classic warm book serif',
    isBuiltin: true,
  },
  {
    id: 'sans',
    name: 'Clean Sans',
    cssFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif",
    category: 'sans',
    subtitle: 'Crisp modern sans-serif',
    isBuiltin: true,
  },
  {
    id: 'palatino',
    name: 'Palatino Book',
    cssFamily: "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif",
    category: 'serif',
    subtitle: 'Editorial print cadence',
    isBuiltin: true,
  },
  {
    id: 'garamond',
    name: 'Garamond Literary',
    cssFamily: "'Garamond', 'Baskerville', Georgia, serif",
    category: 'serif',
    subtitle: 'Graceful literary proportion',
    isBuiltin: true,
  },
  {
    id: 'cambria',
    name: 'Cambria Study',
    cssFamily: "Cambria, Georgia, serif",
    category: 'serif',
    subtitle: 'High-clarity screen serif',
    isBuiltin: true,
  },
  {
    id: 'mono',
    name: 'Spec Mono',
    cssFamily: "'Cascadia Code', Consolas, 'Courier New', monospace",
    category: 'mono',
    subtitle: 'Technical specs & code docs',
    isBuiltin: true,
  },
];

export const DOWNLOADABLE_FONT_CATALOG: DownloadableFontEntry[] = [
  {
    id: 'web-literata',
    name: 'Literata',
    category: 'serif',
    subtitle: 'Crafted specifically for long-form e-reading',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=Literata:ital,wght@0,400;0,700;1,400&display=swap',
  },
  {
    id: 'web-lora',
    name: 'Lora',
    category: 'serif',
    subtitle: 'Contemporary balanced book serif',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,700;1,400&display=swap',
  },
  {
    id: 'web-merriweather',
    name: 'Merriweather',
    category: 'serif',
    subtitle: 'Sturdy, highly readable screen serif',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=Merriweather:ital,wght@0,400;0,700;1,400&display=swap',
  },
  {
    id: 'web-source-serif',
    name: 'Source Serif 4',
    category: 'serif',
    subtitle: 'Clear academic & editorial typography',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@0,400;0,700;1,400&display=swap',
  },
  {
    id: 'web-atkinson',
    name: 'Atkinson Hyperlegible',
    category: 'sans',
    subtitle: 'Maximum letterform clarity & eye comfort',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap',
  },
  {
    id: 'web-nunito',
    name: 'Nunito Sans',
    category: 'sans',
    subtitle: 'Soft, friendly rounded sans-serif',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=Nunito+Sans:ital,wght@0,400;0,700;1,400&display=swap',
  },
  {
    id: 'web-jetbrains-mono',
    name: 'JetBrains Mono',
    category: 'mono',
    subtitle: 'Readable developer documentation mono',
    stylesheetUrl:
      'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&display=swap',
  },
];

export function resolveFontFamilyCss(
  fontId: string,
  customFonts: CustomFontRecord[]
): string {
  if (!fontId || fontId === 'original') return '';
  const builtin = BUILTIN_FONTS.find((f) => f.id === fontId);
  if (builtin) return builtin.cssFamily;
  const custom = customFonts.find((f) => f.id === fontId);
  if (custom) return custom.cssFamily;
  return '';
}

export async function activateCustomFontInBrowser(
  font: CustomFontRecord
): Promise<void> {
  if (font.fontFaces && font.fontFaces.length > 0) {
    for (const faceData of font.fontFaces) {
      try {
        const ff = new FontFace(faceData.family, faceData.data.slice(0), {
          weight: faceData.weight,
          style: faceData.style,
        });
        const loaded = await ff.load();
        document.fonts.add(loaded);
      } catch {
        // Ignore duplicate or unsupported face slice
      }
    }
    return;
  }

  if (font.stylesheetUrl) {
    const existing = document.querySelector(
      `link[data-onbook-font="${font.id}"]`
    );
    if (!existing) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = font.stylesheetUrl;
      link.dataset.onbookFont = font.id;
      document.head.appendChild(link);
    }
  }
}

function parseGoogleCssFontFaces(cssText: string): {
  weight: string;
  style: string;
  url: string;
}[] {
  const blocks = cssText.match(/@font-face\s*\{[^}]+\}/g) || [];
  const results: { weight: string; style: string; url: string }[] = [];

  for (const block of blocks) {
    // Prefer latin block if unicode-range is specified, or take any block without non-latin subset comments
    const styleMatch = block.match(/font-style:\s*([^;]+)/i);
    const weightMatch = block.match(/font-weight:\s*([^;]+)/i);
    const urlMatch = block.match(/url\((https?:[^)]+)\)/i);
    if (!urlMatch) continue;

    const style = (styleMatch?.[1] || 'normal').trim();
    const weight = (weightMatch?.[1] || '400').trim();
    const url = urlMatch[1].replace(/['"]/g, '').trim();

    // Keep one face per (weight, style) preferring later/latin blocks
    const existingIdx = results.findIndex(
      (r) => r.weight === weight && r.style === style
    );
    if (existingIdx >= 0) {
      results[existingIdx] = { weight, style, url };
    } else {
      results.push({ weight, style, url });
    }
  }
  return results.slice(0, 6);
}

export async function downloadCatalogWebFont(
  entry: DownloadableFontEntry
): Promise<CustomFontRecord> {
  const fallback = entry.category === 'mono' ? 'monospace' : entry.category;
  const cssFamily = `'${entry.name}', ${fallback}`;
  const fontFaces: CustomFontFacePayload[] = [];

  try {
    const cssRes = await fetch(entry.stylesheetUrl);
    if (!cssRes.ok) {
      throw new Error(`HTTP ${cssRes.status}`);
    }
    const cssText = await cssRes.text();
    const parsedFaces = parseGoogleCssFontFaces(cssText);

    for (const f of parsedFaces) {
      try {
        const binRes = await fetch(f.url);
        if (!binRes.ok) continue;
        const data = await binRes.arrayBuffer();
        fontFaces.push({
          family: entry.name,
          weight: f.weight,
          style: f.style,
          data,
        });
      } catch {
        // Ignore single weight fetch failure
      }
    }
  } catch {
    // Fall back to stylesheet link if offline/blocked
    await activateCustomFontInBrowser({
      id: entry.id,
      name: entry.name,
      cssFamily,
      category: entry.category,
      source: 'web',
      stylesheetUrl: entry.stylesheetUrl,
      createdAt: Date.now(),
    });
    return {
      id: entry.id,
      name: entry.name,
      cssFamily,
      category: entry.category,
      source: 'web',
      stylesheetUrl: entry.stylesheetUrl,
      createdAt: Date.now(),
    };
  }

  const record: CustomFontRecord = {
    id: entry.id,
    name: entry.name,
    cssFamily,
    category: entry.category,
    source: 'web',
    stylesheetUrl: entry.stylesheetUrl,
    fileExtension: fontFaces.length > 0 ? 'woff2' : undefined,
    fontFaces: fontFaces.length > 0 ? fontFaces : undefined,
    createdAt: Date.now(),
  };

  await activateCustomFontInBrowser(record);
  return record;
}

export async function importLocalFontFile(
  file: File
): Promise<CustomFontRecord> {
  const lower = file.name.toLowerCase();
  const extMatch = lower.match(/\.(ttf|otf|woff2|woff)$/);
  if (!extMatch) {
    throw new Error('Please choose a .ttf, .otf, .woff, or .woff2 font file.');
  }

  const baseName = file.name
    .replace(/\.(ttf|otf|woff2|woff)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  const familyName = baseName || `Custom Font ${Date.now()}`;
  const buffer = await file.arrayBuffer();
  const id = `local-font-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const record: CustomFontRecord = {
    id,
    name: familyName,
    cssFamily: `'${familyName}', serif`,
    category: 'serif',
    source: 'file',
    fileExtension: extMatch[1],
    fontFaces: [
      {
        family: familyName,
        weight: '400',
        style: 'normal',
        data: buffer,
      },
    ],
    createdAt: Date.now(),
  };

  await activateCustomFontInBrowser(record);
  return record;
}

export function triggerFontFileDownload(font: CustomFontRecord): boolean {
  const primary = font.fontFaces?.[0];
  if (!primary) return false;
  const ext = font.fileExtension || 'woff2';
  const safeName =
    font.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'font';
  const blob = new Blob([primary.data], { type: `font/${ext}` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.${ext}`;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 300);
  return true;
}

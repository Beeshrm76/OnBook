import type {
  HighlightColor,
  PresetHighlightColor,
  StickyNoteColor,
} from '../types/models';

export const PRESET_HIGHLIGHT_COLORS: {
  id: PresetHighlightColor;
  label: string;
  swatch: string;
}[] = [
  { id: 'butter', label: 'Sunbeam Butter', swatch: '#F0D060' },
  { id: 'mint', label: 'Mint Dew', swatch: '#7AD198' },
  { id: 'sky', label: 'Sky Mist', swatch: '#74BDE8' },
  { id: 'coral', label: 'Blush Coral', swatch: '#EC9387' },
  { id: 'lavender', label: 'Lavender Mist', swatch: '#B39EEB' },
  { id: 'peach', label: 'Warm Apricot', swatch: '#EFA96E' },
  { id: 'rose', label: 'Petal Rose', swatch: '#E691BE' },
  { id: 'sage', label: 'Soft Olive', swatch: '#A6C26B' },
];

export const EXTENDED_PALETTE_SWATCHES: string[] = [
  '#F9E076', '#F4C44E', '#F7B267', '#F28B82',
  '#F49AC2', '#D7AEFB', '#B39DDB', '#90CAF9',
  '#80DEEA', '#7AD198', '#A5D6A7', '#C5E1A5',
  '#E6EE9C', '#FFE082', '#FFCCBC', '#D7CCC8',
  '#EF5350', '#EC407A', '#AB47BC', '#5C6BC0',
  '#29B6F6', '#26A69A', '#66BB6A', '#FFA726',
];

const PRESET_SET = new Set<string>(
  PRESET_HIGHLIGHT_COLORS.map((p) => p.id)
);

export function isPresetHighlightColor(
  color: string
): color is PresetHighlightColor {
  return PRESET_SET.has(color);
}

export function normalizeHexColor(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const norm = normalizeHexColor(hex);
  if (!norm) return null;
  const num = parseInt(norm.slice(1), 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function resolveHighlightSwatch(color: HighlightColor): string {
  const preset = PRESET_HIGHLIGHT_COLORS.find((p) => p.id === color);
  if (preset) return preset.swatch;
  return normalizeHexColor(color) || '#F0D060';
}

export function resolveHighlightBackground(
  color: HighlightColor,
  alpha = 0.44
): string {
  if (isPresetHighlightColor(color)) {
    return `var(--hl-${color})`;
  }
  const rgb = hexToRgb(color);
  if (!rgb) return 'var(--hl-butter)';
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function resolveHighlightLabel(color: HighlightColor): string {
  const preset = PRESET_HIGHLIGHT_COLORS.find((p) => p.id === color);
  if (preset) return preset.label;
  return normalizeHexColor(color) || color;
}

export function mapHighlightToStickyColor(
  color: HighlightColor
): StickyNoteColor {
  switch (color) {
    case 'mint':
    case 'sage':
      return 'sage';
    case 'sky':
      return 'sky';
    case 'coral':
    case 'peach':
      return 'peach';
    case 'lavender':
    case 'rose':
      return 'lilac';
    case 'butter':
      return 'butter';
    default: {
      const rgb = hexToRgb(color);
      if (!rgb) return 'butter';
      const max = Math.max(rgb.r, rgb.g, rgb.b);
      const min = Math.min(rgb.r, rgb.g, rgb.b);
      if (max - min < 20) return 'sky';
      if (rgb.g >= rgb.r && rgb.g >= rgb.b) return 'sage';
      if (rgb.b >= rgb.r && rgb.b >= rgb.g) {
        return rgb.r > rgb.g + 35 ? 'lilac' : 'sky';
      }
      return rgb.g > 180 ? 'butter' : 'peach';
    }
  }
}

/** "#059669" -> "5, 150, 105" for use inside rgba(var(--primary-rgb), ...). */
export function hexToRgbTriplet(hex: string): string | null {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;

  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const int = Number.parseInt(full, 16);
  return `${(int >> 16) & 255}, ${(int >> 8) & 255}, ${int & 255}`;
}

/** Mixes toward black (amount < 0) or white (amount > 0), for hover shades. */
export function shade(hex: string, amount: number): string {
  const triplet = hexToRgbTriplet(hex);
  if (!triplet) return hex;
  const parts = triplet.split(',').map((n) => Number(n.trim()));

  const out = parts.map((c) => {
    const target = amount < 0 ? 0 : 255;
    const t = Math.abs(amount);
    return Math.round(c + (target - c) * t);
  });

  return '#' + out.map((c) => c.toString(16).padStart(2, '0')).join('');
}

const FALLBACK = '#059669';

export function safeBrandColor(value: string): string {
  return hexToRgbTriplet(value) ? value : FALLBACK;
}

/** Readable foreground for a swatch button. */
export function contrastText(hex: string): '#ffffff' | '#0f1117' {
  const triplet = hexToRgbTriplet(hex);
  if (!triplet) return '#ffffff';
  const [r = 0, g = 0, b = 0] = triplet.split(',').map((n) => Number(n.trim()));
  // Relative luminance (sRGB, gamma-corrected)
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.6 ? '#0f1117' : '#ffffff';
}

/** Curated swatches for the settings colour picker. */
export const BRAND_PRESETS: { name: string; hex: string }[] = [
  { name: 'Blue', hex: '#2563eb' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Teal', hex: '#0d9488' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Slate', hex: '#475569' },
];

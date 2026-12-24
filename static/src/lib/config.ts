/** Browser-safe config for the standalone 8Up app (no server-only imports). */

export const LIMITS = {
  maxImageBytes: 12 * 1024 * 1024,
  maxCrossingChars: 150,
  maxImageEdge: 3000,
} as const;

export type GenerateKind = 'docx' | 'pdf' | 'both';
export type ThemeMode = 'light' | 'dark';
export type UserRole = 'admin' | 'staff';

export const CROSSING_PRESET_KEY = '__custom__';
export const CROSSING_PRESET_SENTINEL = CROSSING_PRESET_KEY;

export const CROSSING_PRESETS = [
  'FOR VERIFICATION ONLY',
  'FOR EDUCATIONAL RECORD ONLY',
  'FOR GOVERNMENT RECORD ONLY',
  'FOR SALE/PURCHASE OF ELECTRONICS ONLY',
  'FOR BANKING PURPOSE ONLY',
  'FOR SIM REGISTRATION ONLY',
  'FOR OFFICE RECORD ONLY',
];

export interface PublicSettings {
  site_title: string;
  site_tagline: string;
  brand_color: string;
  footer_text: string;
  crossing_presets: string[];
}

export const DEFAULT_SETTINGS: PublicSettings = {
  site_title: '8Up',
  site_tagline: 'ID Snapshot to 8-Up PDF & Word Print Sheets',
  brand_color: '#059669',
  footer_text: '© 2026 8Up. All rights reserved.',
  crossing_presets: CROSSING_PRESETS,
};

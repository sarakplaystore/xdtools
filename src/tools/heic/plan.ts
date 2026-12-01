/**
 * Planning for the HEIC converter: which files are photos, what the output is called, how big the
 * canvas may be. Pure functions only (no browser APIs), so they can be tested without a browser.
 */

/** The two formats an iPhone photo can be turned into. */
export type OutputFormat = 'jpeg' | 'png';

export const FORMATS: OutputFormat[] = ['jpeg', 'png'];

/** Default JPG quality: high enough to look like the original, small enough to share. */
export const DEFAULT_QUALITY = 0.9;

/**
 * iOS Safari refuses canvases larger than 16,777,216 pixels (4096 × 4096). A 48 MP iPhone photo
 * (8064 × 6048) is well past that, so very large photos are scaled down to fit. 12 MP photos
 * (4032 × 3024) are under the limit and stay at full size.
 */
export const MAX_CANVAS_PIXELS = 16_777_216;

export type HeicErrorCode = 'read' | 'decode' | 'encode' | 'unsupported';

export class HeicError extends Error {
  constructor(
    readonly code: HeicErrorCode,
    readonly detail = '',
  ) {
    super(detail || code);
    this.name = 'HeicError';
  }
}

const HEIC_EXT = /\.(heic|heif|hif)$/i;
const HEIC_MIME = /^image\/(heic|heif|heic-sequence|heif-sequence)$/i;

/**
 * True for a file that looks like a HEIC/HEIF photo. The extension is the reliable signal: iOS
 * sometimes hands over an empty MIME type, and some Android phones use image/heif.
 */
export function isHeicFile(name: string, type?: string): boolean {
  return HEIC_EXT.test(name) || (type ? HEIC_MIME.test(type) : false);
}

/** "IMG_1234.HEIC" → "IMG_1234.jpg" (or .png). A name with no usable stem becomes "photo". */
export function outputName(name: string, format: OutputFormat): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/\.+$/, '') || 'photo';
  return `${base}.${format === 'jpeg' ? 'jpg' : 'png'}`;
}

/** Keeps a JPG quality slider value inside a sane range and rounds to two decimals. */
export function clampQuality(q: number): number {
  if (!Number.isFinite(q)) return DEFAULT_QUALITY;
  return Math.round(Math.min(1, Math.max(0.1, q)) * 100) / 100;
}

/**
 * The output size for a photo: unchanged when it fits the canvas budget, otherwise scaled down
 * proportionally so the pixel count fits. Never upscales, never returns less than 1.
 */
export function fitCanvasBudget(w: number, h: number, maxPixels = MAX_CANVAS_PIXELS): { width: number; height: number } {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return { width: 0, height: 0 };
  const area = w * h;
  if (area <= maxPixels) return { width: w, height: h };
  const scale = Math.sqrt(maxPixels / area);
  return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
}

/**
 * A ZIP cannot hold two files with the same name. Returns `name` if it is free, otherwise
 * "name-2.ext", "name-3.ext", … and records whichever it returns in `used`.
 */
export function uniqueName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let i = 2;
  while (used.has(`${stem}-${i}${ext}`)) i++;
  const out = `${stem}-${i}${ext}`;
  used.add(out);
  return out;
}

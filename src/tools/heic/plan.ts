/**
 * Planning for the HEIC/HEIF converter: which files are photos, what codec they carry, what the
 * output is called, how big the canvas may be. Pure functions only (no browser APIs), so they can
 * be tested without a browser.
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

const HEIF_EXT = /\.(heic|heif|hif|avif)$/i;
const HEIF_MIME = /^image\/(heic|heif|heic-sequence|heif-sequence|avif|avif-sequence)$/i;

/**
 * True for a file that looks like a HEIF-family photo: iPhone HEIC, generic HEIF, or AVIF (HEIF
 * with AV1, used by Android, Windows and the web). The extension is the reliable signal: iOS
 * sometimes hands over an empty MIME type, and some Android phones use image/heif.
 */
export function isHeifFile(name: string, type?: string): boolean {
  return HEIF_EXT.test(name) || (type ? HEIF_MIME.test(type) : false);
}

/** The codec inside a HEIF container. The libheif bundle only decodes HEVC; AV1 uses the browser. */
export type HeifCodec = 'hevc' | 'av1' | 'unknown';

function hasFourcc(region: Uint8Array, tag: string): boolean {
  const a = tag.charCodeAt(0);
  const b = tag.charCodeAt(1);
  const c = tag.charCodeAt(2);
  const d = tag.charCodeAt(3);
  for (let i = 0; i + 4 <= region.length; i++) {
    if (region[i] === a && region[i + 1] === b && region[i + 2] === c && region[i + 3] === d) return true;
  }
  return false;
}

/**
 * Reads just enough of a HEIF file to tell HEVC from AV1, so the converter can pick the right
 * decoder without loading the WebAssembly bundle for AVIF (which the browser decodes natively).
 *
 * The `ftyp` brands `avif`/`avis` mean AV1 outright; otherwise the codec configuration box inside
 * `meta` decides (`av1C` → AV1, `hvcC` → HEVC). Anything unrecognised is 'unknown', which the
 * converter handles by trying libheif and then the browser's own decoder.
 */
export function sniffHeif(bytes: Uint8Array): HeifCodec {
  if (bytes.length < 12) return 'unknown';
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fourcc = (off: number) => String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);

  let avifBrand = false;
  let metaStart = -1;
  let metaEnd = -1;
  let off = 0;
  while (off + 8 <= bytes.length) {
    let size = view.getUint32(off);
    const type = fourcc(off + 4);
    if (size === 1) {
      if (off + 16 > bytes.length) break;
      size = Number(view.getBigUint64(off + 8));
    } else if (size === 0) {
      size = bytes.length - off;
    }
    if (size < 8 || off + size > bytes.length) break;
    if (type === 'ftyp') {
      if (fourcc(off + 8) === 'avif' || fourcc(off + 8) === 'avis') avifBrand = true;
      for (let b = off + 16; b + 4 <= off + size; b += 4) {
        const brand = fourcc(b);
        if (brand === 'avif' || brand === 'avis') avifBrand = true;
      }
    } else if (type === 'meta') {
      metaStart = off + 8;
      metaEnd = off + size;
    }
    off += size;
  }
  if (avifBrand) return 'av1';
  if (metaStart >= 0) {
    const meta = bytes.subarray(metaStart, metaEnd);
    if (hasFourcc(meta, 'av1C')) return 'av1';
    if (hasFourcc(meta, 'hvcC')) return 'hevc';
  }
  return 'unknown';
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

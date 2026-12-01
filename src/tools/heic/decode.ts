/**
 * Decodes a HEIC/HEIF photo to upright RGBA pixels with libheif (WebAssembly).
 *
 * This module touches no canvas or DOM, so it runs in Node too and is covered by real decode tests
 * against the fixtures in tests/fixtures. The browser-only encoding step lives in convert.ts.
 *
 * libheif applies the irot/imir transformations iPhone photos carry, and get_width()/get_height()
 * already report the upright size — so no separate orientation handling is needed here.
 */
import type { HeifDecoder, HeifImage, HeifLib } from 'libheif-js/libheif-wasm/libheif-bundle.mjs';
import { HeicError } from './plan';

export interface DecodedPhoto {
  width: number;
  height: number;
  /** Interleaved RGBA, width × height × 4 bytes, already rotated upright. */
  rgba: Uint8ClampedArray<ArrayBuffer>;
  hasAlpha: boolean;
}

// The module is loaded once; the decoder is reused so each decode() frees the previous file's
// context (the wrapper only frees a context when decode() is called again on the same decoder).
let libPromise: Promise<HeifLib> | null = null;
let decoder: HeifDecoder | null = null;

/** Loads the embedded libheif module. Safe to call early to warm it up before the first convert. */
export function loadHeif(): Promise<HeifLib> {
  if (!libPromise) {
    libPromise = import('libheif-js/libheif-wasm/libheif-bundle.mjs').then((m) => m.default());
  }
  return libPromise;
}

/** True when this browser can run the decoder at all. */
export function canDecode(): boolean {
  return typeof WebAssembly === 'object' && typeof document !== 'undefined';
}

/**
 * Reads the primary photo out of a HEIC file and returns its upright pixels. Throws HeicError with
 * a code the interface can translate. Every image handle is released before returning.
 */
export async function decodeHeic(bytes: Uint8Array): Promise<DecodedPhoto> {
  let lib: HeifLib;
  try {
    lib = await loadHeif();
  } catch (err) {
    throw new HeicError('unsupported', String(err));
  }
  if (!decoder) decoder = new lib.HeifDecoder();

  let images: HeifImage[];
  try {
    images = decoder.decode(bytes);
  } catch (err) {
    throw new HeicError('read', String(err));
  }
  if (!images.length) throw new HeicError('read');

  try {
    // A HEIC can hold several top-level images (bursts, some camera apps). The primary one is the
    // photo the user means; fall back to the first when none is flagged.
    const image = images.find((im) => im.is_primary()) ?? images[0];
    const width = image.get_width();
    const height = image.get_height();
    const hasAlpha = image.has_alpha_channel();
    if (width <= 0 || height <= 0) throw new HeicError('decode');

    const rgba = new Uint8ClampedArray(width * height * 4);
    await new Promise<void>((resolve, reject) => {
      image.display({ data: rgba, width, height }, (result) => {
        if (result) resolve();
        else reject(new HeicError('decode'));
      });
    });
    return { width, height, rgba, hasAlpha };
  } finally {
    for (const im of images) im.free();
  }
}

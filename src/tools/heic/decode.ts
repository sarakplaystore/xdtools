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
let wasmLoader: (() => Promise<Uint8Array>) | null = null;

/** Node tests inject the file reader; browsers fetch /wasm/libheif.wasm. */
export function setHeifWasmLoader(loader: (() => Promise<Uint8Array>) | null): void {
  wasmLoader = loader;
}

async function loadWasmBytes(): Promise<Uint8Array<ArrayBuffer>> {
  if (wasmLoader) return new Uint8Array(await wasmLoader());
  const url = `${import.meta.env.BASE_URL}wasm/libheif.wasm`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Loads libheif with asynchronous WebAssembly compilation.
 *
 * Safari on iOS rejects `new WebAssembly.Module(bytes)` on the main thread for modules larger than
 * 4 KB, which made the embedded base64 bundle fail on every iPhone photo. Compiling with
 * `WebAssembly.compile()` first and only instantiating the compiled module avoids that limit.
 */
export function loadHeif(): Promise<HeifLib> {
  if (!libPromise) {
    libPromise = (async () => {
      const [glue, wasmBytes] = await Promise.all([
        import('libheif-js/libheif-wasm/libheif.js'),
        loadWasmBytes(),
      ]);
      const compiled = await WebAssembly.compile(wasmBytes);
      return await glue.default({
        wasmBinary: wasmBytes,
        instantiateWasm(imports, success) {
          const instance = new WebAssembly.Instance(compiled, imports);
          success(instance, compiled);
          return instance.exports;
        },
      });
    })();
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
    // libheif-js's display() decodes inside a setTimeout and reports failures through console.log
    // rather than its callback, so guard against a callback that never arrives.
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        new Promise<void>((resolve, reject) => {
          image.display({ data: rgba, width, height }, (result) => {
            if (result) resolve();
            else reject(new HeicError('decode'));
          });
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new HeicError('decode', 'display timed out')), 60_000);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
    return { width, height, rgba, hasAlpha };
  } finally {
    for (const im of images) im.free();
  }
}

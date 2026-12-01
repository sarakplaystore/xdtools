/**
 * Encodes decoded pixels into a JPG or PNG on a canvas. Browser-only (the decode step in decode.ts
 * is the part that also runs in Node). Nothing leaves the device.
 */
import type { DecodedPhoto } from './decode';
import { HeicError, OutputFormat, fitCanvasBudget } from './plan';

export interface ConvertOptions {
  format: OutputFormat;
  /** JPG quality 0–1; ignored for PNG (which is lossless). */
  quality: number;
}

export interface ConvertedPhoto {
  blob: Blob;
  width: number;
  height: number;
  /** True when the photo was scaled down to fit the device's canvas budget. */
  scaled: boolean;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

/**
 * Turns upright RGBA into a JPG or PNG blob. JPG is flattened onto white (HEIC photos are normally
 * opaque, but a photo with transparency would otherwise turn black). Photos too large for the
 * device's canvas are scaled down to fit; everything else keeps its full size.
 */
export async function encodePhoto(photo: DecodedPhoto, opts: ConvertOptions): Promise<ConvertedPhoto> {
  const budget = fitCanvasBudget(photo.width, photo.height);
  if (budget.width <= 0 || budget.height <= 0) throw new HeicError('encode');
  const scaled = budget.width !== photo.width || budget.height !== photo.height;

  const src = makeCanvas(photo.width, photo.height);
  const sctx = src.getContext('2d');
  if (!sctx) throw new HeicError('encode');
  sctx.putImageData(new ImageData(photo.rgba, photo.width, photo.height), 0, 0);

  // Re-draw onto a second canvas only when we must scale, or flatten transparency for JPG.
  let out = src;
  if (scaled || (opts.format === 'jpeg' && photo.hasAlpha)) {
    out = makeCanvas(budget.width, budget.height);
    const octx = out.getContext('2d');
    if (!octx) throw new HeicError('encode');
    if (opts.format === 'jpeg') {
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, out.width, out.height);
    }
    octx.drawImage(src, 0, 0, out.width, out.height);
  }

  const mime = opts.format === 'jpeg' ? 'image/jpeg' : 'image/png';
  let blob: Blob | null;
  try {
    blob = await toBlob(out, mime, opts.quality);
  } finally {
    // Release the canvas backing stores promptly; a batch holds many megabytes per photo.
    src.width = src.height = 0;
    if (out !== src) out.width = out.height = 0;
  }
  if (!blob) throw new HeicError('encode');
  return { blob, width: budget.width, height: budget.height, scaled };
}

/** Saves a blob as a download without navigating away. */
export function triggerDownload(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the download before the URL is revoked.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Reads a HEIF-family photo file into upright RGBA pixels, choosing the right decoder for the codec
 * inside. Browser-only: HEVC (iPhone HEIC) uses the libheif WebAssembly bundle, while AVIF (AV1) and
 * other non-HEVC HEIF are decoded with the browser's own image decoder, which the bundle lacks.
 * Nothing leaves the device.
 */
import { decodeHeic, type DecodedPhoto } from './decode';
import { HeicError, sniffHeif } from './plan';

/** Decodes a HEIC/HEIF/AVIF photo file to pixels, routing by the codec it carries. */
export async function decodePhoto(file: File): Promise<DecodedPhoto> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const codec = sniffHeif(bytes);
  // AVIF is AV1-in-HEIF: the libheif bundle has no AV1 decoder, but browsers decode it natively.
  if (codec === 'av1') return decodeNative(file);
  try {
    return await decodeHeic(bytes);
  } catch (err) {
    // Not HEVC after all (AV1 in a .heif, JPEG in HEIF, …): try the browser before giving up.
    try {
      return await decodeNative(file);
    } catch {
      throw err;
    }
  }
}

/** Decodes with the browser's own image decoder (AVIF, JPEG, PNG, WebP, …) into RGBA. */
async function decodeNative(blob: Blob): Promise<DecodedPhoto> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch (err) {
    throw new HeicError('decode', String(err));
  }
  const { width, height } = bitmap;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new HeicError('decode');
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const rgba = ctx.getImageData(0, 0, width, height).data;
  canvas.width = canvas.height = 0;
  // The browser does not say whether the source had transparency; look for any non-opaque pixel so
  // encodePhoto knows to flatten onto white for JPG.
  let hasAlpha = false;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] !== 255) {
      hasAlpha = true;
      break;
    }
  }
  return { width, height, rgba, hasAlpha };
}

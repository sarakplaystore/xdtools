import { correction, generate } from 'lean-qr';
import { toSvgDataURL } from 'lean-qr/extras/svg';
import { RANDOM_MAX_ENTRIES, RANDOM_MIN_ENTRIES, buildRandomLinkUrl } from './random';

// Stay within a single QR code at medium error correction even for UTF-8 input.
export const QR_MAX_BYTES = 2000;
const encoder = new TextEncoder();
const imageOptions = { pad: 4, scale: 8 };

type QRCode = ReturnType<typeof generate>;

export type QrSingleResult =
  | { status: 'empty'; bytes: number }
  | { status: 'too-long'; bytes: number }
  | { status: 'ready'; bytes: number; code: QRCode; svgUrl: string };

export type QrRandomResult =
  | { status: 'empty'; bytes: number }
  | { status: 'need-entries'; bytes: number; count: number }
  | { status: 'too-long'; bytes: number }
  | { status: 'ready'; bytes: number; count: number; url: string; code: QRCode; svgUrl: string };

function makeQr(payload: string, bytes: number) {
  if (bytes > QR_MAX_BYTES) return { status: 'too-long', bytes } as const;
  const code = generate(payload, { minCorrectionLevel: correction.M });
  return { status: 'ready', bytes, code, svgUrl: toSvgDataURL(code, { ...imageOptions, off: 'white' }) } as const;
}

export function encodeQr(text: string): QrSingleResult {
  const bytes = encoder.encode(text).byteLength;
  if (!text.trim()) return { status: 'empty', bytes };
  // Only trim to check for empty input. Spaces and line breaks are part of the payload.
  return makeQr(text, bytes);
}

/** Encodes 2+ links or text entries into one QR that randomly picks one when scanned. */
export function encodeRandomQr(entries: readonly string[], origin: string): QrRandomResult {
  // Blank entries are ignored; every non-blank entry is kept byte for byte, spaces included.
  const filled = entries.filter((entry) => entry.trim().length > 0);
  if (filled.length < RANDOM_MIN_ENTRIES) {
    return { status: 'need-entries', bytes: 0, count: filled.length };
  }
  if (filled.length > RANDOM_MAX_ENTRIES) return { status: 'too-long', bytes: 0 };

  const payload = buildRandomLinkUrl(origin, filled);
  const bytes = encoder.encode(payload).byteLength;
  const qr = makeQr(payload, bytes);
  if (qr.status !== 'ready') return qr;
  return { ...qr, count: filled.length, url: payload };
}

export function qrPngUrl(code: QRCode) {
  return code.toDataURL({ ...imageOptions, type: 'image/png', off: [255, 255, 255, 255] });
}

import { correction, generate } from 'lean-qr';
import { toSvgDataURL } from 'lean-qr/extras/svg';
import {
  RANDOM_MAX_ENTRIES,
  RANDOM_MIN_ENTRIES,
  buildRandomLinkUrl,
  randomIndex,
} from './random';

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
  | {
      status: 'ready';
      bytes: number;
      count: number;
      /** Index in the original `entries` array that was picked, or -1 when the pick happens on scan. */
      index: number;
      /** Exact string stored in the QR code (an entry, or the /r link). */
      payload: string;
      code: QRCode;
      svgUrl: string;
    };

function makeQr(payload: string, bytes: number) {
  if (bytes > QR_MAX_BYTES) return { status: 'too-long', bytes } as const;
  const code = generate(payload, { minCorrectionLevel: correction.M });
  return { status: 'ready', bytes, code, svgUrl: toSvgDataURL(code, { ...imageOptions, off: 'white' }) } as const;
}

function filledEntries(entries: readonly string[]) {
  return entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.trim().length > 0);
}

export function encodeQr(text: string): QrSingleResult {
  const bytes = encoder.encode(text).byteLength;
  if (!text.trim()) return { status: 'empty', bytes };
  // Only trim to check for empty input. Spaces and line breaks are part of the payload.
  return makeQr(text, bytes);
}

/**
 * Picks one of 2+ entries now and puts its exact text (or link) in a single QR code.
 * Scanning reveals that text directly — no redirect page or website URL in the QR.
 */
export function encodeRandomQr(entries: readonly string[], picked?: number): QrRandomResult {
  const filled = filledEntries(entries);
  if (filled.length < RANDOM_MIN_ENTRIES) {
    return { status: 'need-entries', bytes: 0, count: filled.length };
  }
  if (filled.length > RANDOM_MAX_ENTRIES) return { status: 'too-long', bytes: 0 };

  const choice = picked === undefined
    ? filled[randomIndex(filled.length)]
    : (filled.find((item) => item.index === picked) ?? filled[randomIndex(filled.length)]);
  const payload = choice.entry;
  const bytes = encoder.encode(payload).byteLength;
  const qr = makeQr(payload, bytes);
  if (qr.status !== 'ready') return qr;
  return { ...qr, count: filled.length, index: choice.index, payload };
}

/**
 * Packs 2+ entries into a /r#… link on this site so the random choice happens on every scan.
 * Opened by /r: http(s) links redirect, plain text is shown with a Copy button.
 */
export function encodeScanRandomQr(entries: readonly string[], origin: string): QrRandomResult {
  const filled = filledEntries(entries);
  if (filled.length < RANDOM_MIN_ENTRIES) {
    return { status: 'need-entries', bytes: 0, count: filled.length };
  }
  if (filled.length > RANDOM_MAX_ENTRIES) return { status: 'too-long', bytes: 0 };

  const payload = buildRandomLinkUrl(origin, filled.map((item) => item.entry));
  const bytes = encoder.encode(payload).byteLength;
  const qr = makeQr(payload, bytes);
  if (qr.status !== 'ready') return qr;
  return { ...qr, count: filled.length, index: -1, payload };
}

export function qrPngUrl(code: QRCode) {
  return code.toDataURL({ ...imageOptions, type: 'image/png', off: [255, 255, 255, 255] });
}

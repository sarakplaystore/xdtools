import { correction, generate } from 'lean-qr';
import { toSvgDataURL } from 'lean-qr/extras/svg';
import { RANDOM_MAX_LINKS, RANDOM_MIN_LINKS, buildRandomLinkUrl, normalizeLink } from './random';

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
  | { status: 'need-links'; bytes: number; count: number }
  | { status: 'invalid-link'; bytes: number; index: number }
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

/** Encodes 2+ links into one QR that randomly opens one of them when scanned. */
export function encodeRandomQr(links: readonly string[], origin: string): QrRandomResult {
  const normalized: string[] = [];
  for (let i = 0; i < links.length; i++) {
    if (!links[i].trim()) continue;
    const url = normalizeLink(links[i]);
    if (!url) return { status: 'invalid-link', bytes: 0, index: i };
    normalized.push(url);
  }
  if (normalized.length < RANDOM_MIN_LINKS) {
    return { status: 'need-links', bytes: 0, count: normalized.length };
  }
  if (normalized.length > RANDOM_MAX_LINKS) return { status: 'too-long', bytes: 0 };

  const payload = buildRandomLinkUrl(origin, normalized);
  const bytes = encoder.encode(payload).byteLength;
  const qr = makeQr(payload, bytes);
  if (qr.status !== 'ready') return qr;
  return { ...qr, count: normalized.length, url: payload };
}

export function qrPngUrl(code: QRCode) {
  return code.toDataURL({ ...imageOptions, type: 'image/png', off: [255, 255, 255, 255] });
}

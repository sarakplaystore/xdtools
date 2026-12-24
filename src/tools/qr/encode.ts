import { correction, generate } from 'lean-qr';
import { toSvgDataURL } from 'lean-qr/extras/svg';

// Stay within a single QR code at medium error correction even for UTF-8 input.
export const QR_MAX_BYTES = 2000;
const encoder = new TextEncoder();
const imageOptions = { pad: 4, scale: 8 };

export function encodeQr(text: string) {
  const bytes = encoder.encode(text).byteLength;
  if (!text.trim()) return { status: 'empty', bytes } as const;
  if (bytes > QR_MAX_BYTES) return { status: 'too-long', bytes } as const;

  // Only trim to check for empty input. Spaces and line breaks are part of the payload.
  const code = generate(text, { minCorrectionLevel: correction.M });
  return { status: 'ready', bytes, code, svgUrl: toSvgDataURL(code, { ...imageOptions, off: 'white' }) } as const;
}

export function qrPngUrl(code: ReturnType<typeof generate>) {
  return code.toDataURL({ ...imageOptions, type: 'image/png', off: [255, 255, 255, 255] });
}

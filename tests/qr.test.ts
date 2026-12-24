import { describe, expect, it } from 'vitest';
import { encodeQr, QR_MAX_BYTES } from '../src/tools/qr/encode';

function ready(text: string) {
  const result = encodeQr(text);
  if (result.status !== 'ready') throw new Error(`Expected a QR code, got ${result.status}`);
  return result;
}

describe('QR Maker', () => {
  it('ignores blank input instead of generating an empty barcode', () => {
    expect(encodeQr('')).toEqual({ status: 'empty', bytes: 0 });
    expect(encodeQr(' \n\t')).toEqual({ status: 'empty', bytes: 3 });
  });

  it('encodes links and exports an opaque SVG with a four-module quiet zone', () => {
    const { code, svgUrl } = ready('https://example.com/?a=1&b=2');
    expect(svgUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    const svg = Buffer.from(svgUrl.split(',')[1], 'base64').toString('utf8');
    const size = code.size + 8;
    expect(svg).toContain(`viewBox="-4 -4 ${size} ${size}"`);
    expect(svg).toContain(`<rect x="-4" y="-4" width="${size}" height="${size}" fill="white">`);
    expect(svg).toContain('<path d="M');
  });

  it('accepts Khmer and emoji without stripping surrounding whitespace', () => {
    const text = ' សួស្ដី 🌏\n';
    const result = ready(text);
    expect(result.bytes).toBe(Buffer.byteLength(text));
    expect(result.svgUrl).not.toBe(ready(text.trim()).svgUrl);
  });

  it('checks the UTF-8 byte limit rather than JavaScript string length', () => {
    const atLimit = 'ក'.repeat(666) + 'ab';
    expect(ready(atLimit).bytes).toBe(QR_MAX_BYTES);
    expect(encodeQr(atLimit + 'c')).toEqual({ status: 'too-long', bytes: QR_MAX_BYTES + 1 });
  });
});

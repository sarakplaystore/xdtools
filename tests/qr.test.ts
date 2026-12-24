import { describe, expect, it } from 'vitest';
import { encodeQr, encodeRandomQr, encodeScanRandomQr, QR_MAX_BYTES } from '../src/tools/qr/encode';
import {
  RANDOM_LINK_PATH,
  classifyEntry,
  decodeEntryList,
  decodeRandomLinkHash,
  encodeEntryList,
  pickDifferentRandom,
  pickRandom,
  randomIndex,
} from '../src/tools/qr/random';

function ready(text: string) {
  const result = encodeQr(text);
  if (result.status !== 'ready') throw new Error(`Expected a QR code, got ${result.status}`);
  return result;
}

function readyRandom(entries: string[], picked?: number) {
  const result = encodeRandomQr(entries, picked);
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

describe('2+ entries in one QR (random pick)', () => {
  const khqr1 = '00020101021130520009khqr@mscb01211499091997.21143699120210MBCambodia';
  const khqr2 = '00020101021129440014lantonpay@lant01099691137330209LantonPay5204599953';

  it('puts one of the entries directly into the QR — no website URL', () => {
    const entries = [khqr1, khqr2];
    const result = readyRandom(entries);
    expect(entries).toContain(result.payload);
    expect(result.index).toBe(entries.indexOf(result.payload));
    expect(result.bytes).toBe(Buffer.byteLength(result.payload));
    expect(result.svgUrl).toBe(ready(result.payload).svgUrl);
    expect(result.payload).not.toMatch(/^https?:\/\//);
  });

  it('keeps spaces, line breaks, Khmer, emoji and symbols verbatim', () => {
    const entries = [
      '  hello world  ',
      'សួស្ដី ពិភពលោក! @#$%^&*() 🌏',
      'first line\n  second line \t',
      khqr1,
    ];
    for (let i = 0; i < entries.length; i++) {
      const result = readyRandom(entries, i);
      expect(result.payload).toBe(entries[i]);
      expect(result.index).toBe(i);
      expect(result.svgUrl).toBe(ready(entries[i]).svgUrl);
    }
  });

  it('can encode a picked http(s) link directly without a redirect hop', () => {
    const entries = ['https://example.com/a?x=1', khqr1];
    const result = readyRandom(entries, 0);
    expect(result.payload).toBe('https://example.com/a?x=1');
    expect(result.svgUrl).toBe(ready('https://example.com/a?x=1').svgUrl);
  });

  it('defaults to a random entry with a roughly uniform distribution', () => {
    const entries = [khqr1, khqr2, 'third entry'];
    const counts = [0, 0, 0];
    for (let i = 0; i < 600; i++) counts[readyRandom(entries).index]++;
    for (const count of counts) expect(count).toBeGreaterThan(100);
  });

  it('requires at least two non-empty entries and enforces the QR byte limit', () => {
    expect(encodeRandomQr(['', '  '])).toEqual({ status: 'need-entries', bytes: 0, count: 0 });
    expect(encodeRandomQr([khqr1, ''])).toEqual({ status: 'need-entries', bytes: 0, count: 1 });
    expect(encodeRandomQr(['x'.repeat(QR_MAX_BYTES + 1), 'short'], 0).status).toBe('too-long');
  });
});

describe('2+ entries in one QR (random on each scan)', () => {
  const origin = 'https://xdtools-pi.vercel.app';

  it('encodes a /r link that carries every entry in its fragment', () => {
    const entries = ['  hello world  ', 'សួស្ដី 🌏\nsecond line', 'https://example.com/a?x=1'];
    const result = encodeScanRandomQr(entries, origin);
    if (result.status !== 'ready') throw new Error(`Expected a QR code, got ${result.status}`);
    expect(result.index).toBe(-1);
    expect(result.count).toBe(3);
    expect(result.payload.startsWith(`${origin}${RANDOM_LINK_PATH}#`)).toBe(true);
    expect(result.bytes).toBe(Buffer.byteLength(result.payload));
    expect(result.svgUrl).toBe(ready(result.payload).svgUrl);
    const parsed = new URL(result.payload);
    expect(parsed.origin + parsed.pathname).toBe(origin + RANDOM_LINK_PATH);
    expect(parsed.search).toBe('');
    expect(decodeRandomLinkHash(parsed.hash)).toEqual(entries);
  });

  it('requires at least two entries and enforces the QR byte limit', () => {
    expect(encodeScanRandomQr(['', '  '], origin)).toEqual({ status: 'need-entries', bytes: 0, count: 0 });
    expect(encodeScanRandomQr(['https://example.com', ''], origin)).toEqual({ status: 'need-entries', bytes: 0, count: 1 });
    const long = Array.from({ length: 15 }, (_, i) => `https://example.com/very/long/path-${i}?data=${'x'.repeat(80)}`);
    expect(encodeScanRandomQr(long, origin).status).toBe('too-long');
  });
});

describe('legacy /r redirect codes', () => {
  it('classifies explicit http(s) addresses as links and everything else as text', () => {
    expect(classifyEntry('  https://example.com/path?q=សួស្ដី  ')).toEqual({
      kind: 'url', text: 'https://example.com/path?q=សួស្ដី',
      href: 'https://example.com/path?q=%E1%9E%9F%E1%9E%BD%E1%9E%9F%E1%9F%92%E1%9E%8A%E1%9E%B8',
    });
    expect(classifyEntry('http://localhost:3000/a')).toEqual({
      kind: 'url', text: 'http://localhost:3000/a', href: 'http://localhost:3000/a',
    });
    for (const text of ['  hello world  ', 'សួស្ដី', 'javascript:alert(1)', 'example.com', 'mailto:a@b.co']) {
      expect(classifyEntry(text)).toEqual({ kind: 'text', text });
    }
  });

  it('round-trips versioned entries and still decodes old URL-only fragments', () => {
    const entries = ['00020101021130520009khqr@mscb0121', 'សួស្ដី 🌏\nsecond line'];
    expect(decodeRandomLinkHash('#' + encodeEntryList(entries))).toEqual(entries);
    const legacy = Buffer.from('https://example.com\nhttps://t.me/xdtools?start=1').toString('base64url');
    expect(decodeEntryList(legacy)).toEqual(['https://example.com', 'https://t.me/xdtools?start=1']);
    expect(new URL(`https://example.org${RANDOM_LINK_PATH}#${encodeEntryList(entries)}`).search).toBe('');
  });

  it('rejects damaged, short, unsafe legacy or oversized fragments', () => {
    expect(decodeEntryList('')).toEqual([]);
    expect(decodeEntryList('!!!not-base64!!!')).toEqual([]);
    expect(decodeEntryList(encodeEntryList(['https://example.com']))).toEqual([]);
    expect(decodeEntryList(encodeEntryList(['  ', 'https://example.com']))).toEqual([]);
    expect(decodeEntryList(Buffer.from('https://a.co\n'.repeat(1000)).toString('base64url'))).toEqual([]);
    expect(decodeEntryList(Buffer.from('javascript:alert(1)\nhttps://example.com').toString('base64url'))).toEqual([]);
    expect(decodeEntryList(Buffer.concat([Buffer.from([1, 0, 9]), Buffer.from('hello')]).toString('base64url'))).toEqual([]);
  });

  it('picks uniformly at random', () => {
    const entries = ['first', 'second', 'third'];
    const counts = [0, 0, 0];
    for (let i = 0; i < 600; i++) counts[entries.indexOf(pickRandom(entries))]++;
    for (const count of counts) expect(count).toBeGreaterThan(100);
    for (let i = 0; i < 20; i++) expect(pickDifferentRandom(entries, entries[i % 3])).not.toBe(entries[i % 3]);
    expect(randomIndex(1)).toBe(0);
  });
});

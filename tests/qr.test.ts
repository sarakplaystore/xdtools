import { describe, expect, it } from 'vitest';
import { encodeQr, encodeRandomQr, QR_MAX_BYTES } from '../src/tools/qr/encode';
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

function readyRandom(entries: string[], origin = 'https://xdtools-pi.vercel.app') {
  const result = encodeRandomQr(entries, origin);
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

describe('2+ entries in one QR (random)', () => {
  const origin = 'https://xdtools-pi.vercel.app';
  const khqr1 = '00020101021130550009khqr@ppcb010801025544802010400123456780802KH';
  const khqr2 = '502090156183910708000000163042430630123456789';

  it('classifies explicit http(s) addresses as links and everything else as text', () => {
    expect(classifyEntry('  https://example.com/path?q=សួស្ដី  ')).toEqual({
      kind: 'url', text: 'https://example.com/path?q=សួស្ដី',
      href: 'https://example.com/path?q=%E1%9E%9F%E1%9E%BD%E1%9E%9F%E1%9F%92%E1%9E%8A%E1%9E%B8',
    });
    expect(classifyEntry('http://localhost:3000/a')).toEqual({
      kind: 'url', text: 'http://localhost:3000/a', href: 'http://localhost:3000/a',
    });
    for (const text of [khqr1, khqr2, 'សួស្ដី', 'javascript:alert(1)', 'example.com', 'mailto:a@b.co']) {
      expect(classifyEntry(text)).toEqual({ kind: 'text', text });
    }
  });

  it('round-trips KHQR strings, Khmer and links byte for byte in a /r# fragment', () => {
    const entries = [khqr1, 'https://example.com/a?x=1', 'សួស្ដី 🌏\nsecond line'];
    const payload = encodeEntryList(entries);
    expect(payload).not.toContain(khqr1);
    const url = `${origin}${RANDOM_LINK_PATH}#${payload}`;
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(origin + RANDOM_LINK_PATH);
    expect(parsed.search).toBe('');
    expect(decodeRandomLinkHash(parsed.hash)).toEqual(entries);
  });

  it('still decodes QRs made with the older URL-only format', () => {
    const legacy = Buffer.from('https://example.com\nhttps://t.me/xdtools?start=1').toString('base64url');
    expect(decodeEntryList(legacy)).toEqual(['https://example.com', 'https://t.me/xdtools?start=1']);
  });

  it('rejects damaged, short, unsafe legacy or oversized fragments', () => {
    expect(decodeEntryList('')).toEqual([]);
    expect(decodeEntryList('!!!not-base64!!!')).toEqual([]);
    expect(decodeEntryList(encodeEntryList(['https://example.com']))).toEqual([]);
    expect(decodeEntryList(encodeEntryList(['  ', khqr1]))).toEqual([]);
    expect(decodeEntryList(Buffer.from('https://a.co\n'.repeat(1000)).toString('base64url'))).toEqual([]);
    expect(decodeEntryList(Buffer.from('javascript:alert(1)\nhttps://example.com').toString('base64url'))).toEqual([]);
    expect(decodeEntryList(Buffer.concat([Buffer.from([1, 0, 9]), Buffer.from('hello')]).toString('base64url'))).toEqual([]);
  });

  it('requires at least two non-empty entries', () => {
    expect(encodeRandomQr(['', ''], origin)).toEqual({ status: 'need-entries', bytes: 0, count: 0 });
    expect(encodeRandomQr([khqr1, ''], origin)).toEqual({ status: 'need-entries', bytes: 0, count: 1 });
  });

  it('keeps spaces, line breaks and every kind of text unchanged', () => {
    const entries = [
      '  hello world  ',
      'សួស្ដី ពិភពលោក! @#$%^&*() 🌏',
      'first line\n  second line \t',
      '   ', // blank whitespace is ignored
      khqr1,
    ];
    const result = readyRandom(entries, origin);
    expect(result.count).toBe(4);
    expect(decodeRandomLinkHash(new URL(result.url).hash)).toEqual([
      '  hello world  ',
      'សួស្ដី ពិភពលោក! @#$%^&*() 🌏',
      'first line\n  second line \t',
      khqr1,
    ]);
    expect(classifyEntry('  hello world  ')).toEqual({ kind: 'text', text: '  hello world  ' });
  });

  it('produces a single QR for mixed text and links', () => {
    const result = readyRandom([khqr1, 'https://github.com/sarakplaystore/xdtools', khqr2], origin);
    expect(result.count).toBe(3);
    expect(result.url.startsWith(`${origin}${RANDOM_LINK_PATH}#`)).toBe(true);
    expect(result.bytes).toBe(Buffer.byteLength(result.url));
    expect(result.svgUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(decodeRandomLinkHash(new URL(result.url).hash)).toEqual([
      khqr1, 'https://github.com/sarakplaystore/xdtools', khqr2,
    ]);
  });

  it('reports too-long when the encoded list exceeds one QR code', () => {
    const entries = Array.from({ length: 15 }, (_, i) => `https://example.com/very/long/path/with/query-${i}?data=${'x'.repeat(80)}`);
    expect(encodeRandomQr(entries, origin).status).toBe('too-long');
  });

  it('picks uniformly at random and can pick a different entry on request', () => {
    const entries = [khqr1, 'https://a.example', khqr2];
    const counts = [0, 0, 0];
    for (let i = 0; i < 600; i++) counts[entries.indexOf(pickRandom(entries))]++;
    for (const count of counts) expect(count).toBeGreaterThan(100);
    for (let i = 0; i < 20; i++) expect(pickDifferentRandom(entries, entries[i % 3])).not.toBe(entries[i % 3]);
    expect(randomIndex(1)).toBe(0);
  });
});

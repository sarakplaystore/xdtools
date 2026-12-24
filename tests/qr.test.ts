import { describe, expect, it } from 'vitest';
import { encodeQr, encodeRandomQr, QR_MAX_BYTES } from '../src/tools/qr/encode';
import {
  RANDOM_LINK_PATH,
  decodeLinkList,
  decodeRandomLinkHash,
  encodeLinkList,
  normalizeLink,
  pickDifferentRandom,
  pickRandom,
  randomIndex,
} from '../src/tools/qr/random';

function ready(text: string) {
  const result = encodeQr(text);
  if (result.status !== 'ready') throw new Error(`Expected a QR code, got ${result.status}`);
  return result;
}

function readyRandom(links: string[], origin = 'https://xdtools-eight.vercel.app') {
  const result = encodeRandomQr(links, origin);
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

describe('2+ links in one QR (random)', () => {
  const origin = 'https://xdtools-eight.vercel.app';

  it('normalises http(s) links and rejects other schemes', () => {
    expect(normalizeLink('  example.com/path?q=សួស្ដី  ')).toBe('https://example.com/path?q=%E1%9E%9F%E1%9E%BD%E1%9E%9F%E1%9F%92%E1%9E%8A%E1%9E%B8');
    expect(normalizeLink('http://localhost:3000/a')).toBe('http://localhost:3000/a');
    expect(normalizeLink('javascript:alert(1)')).toBeNull();
    expect(normalizeLink('mailto:hi@example.com')).toBeNull();
    expect(normalizeLink('not a url')).toBeNull();
    expect(normalizeLink('')).toBeNull();
  });

  it('round-trips a list of links through a /r# fragment without sending them to the server', () => {
    const links = ['https://example.com', 'https://t.me/xdtools?start=1', 'https://facebook.com/page'];
    const payload = encodeLinkList(links.map((l) => normalizeLink(l)!));
    expect(payload).not.toContain('example.com');
    const url = `${origin}${RANDOM_LINK_PATH}#${payload}`;
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(origin + RANDOM_LINK_PATH);
    expect(parsed.search).toBe('');
    expect(decodeRandomLinkHash(parsed.hash)).toEqual([
      'https://example.com/',
      'https://t.me/xdtools?start=1',
      'https://facebook.com/page',
    ]);
  });

  it('rejects damaged, short, unsafe or oversized fragments', () => {
    expect(decodeLinkList('')).toEqual([]);
    expect(decodeLinkList('!!!not-base64!!!')).toEqual([]);
    expect(decodeLinkList(encodeLinkList(['https://example.com']))).toEqual([]);
    expect(decodeLinkList(encodeLinkList(['javascript:alert(1)', 'https://example.com']))).toEqual([]);
    expect(decodeLinkList(Buffer.from('https://a.co\n'.repeat(1000)).toString('base64url'))).toEqual([]);
  });

  it('requires at least two valid links and flags bad ones', () => {
    expect(encodeRandomQr(['', ''], origin)).toEqual({ status: 'need-links', bytes: 0, count: 0 });
    expect(encodeRandomQr(['https://example.com', ''], origin)).toEqual({ status: 'need-links', bytes: 0, count: 1 });
    expect(encodeRandomQr(['https://example.com', 'javascript:alert(1)'], origin)).toEqual({
      status: 'invalid-link', bytes: 0, index: 1,
    });
  });

  it('produces a single QR whose payload is the random redirect link', () => {
    const result = readyRandom(['example.com', 'https://github.com/sarakplaystore/xdtools'], origin);
    expect(result.count).toBe(2);
    expect(result.url.startsWith(`${origin}${RANDOM_LINK_PATH}#`)).toBe(true);
    expect(result.bytes).toBe(Buffer.byteLength(result.url));
    expect(result.svgUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(decodeRandomLinkHash(new URL(result.url).hash)).toEqual([
      'https://example.com/',
      'https://github.com/sarakplaystore/xdtools',
    ]);
  });

  it('reports too-long when the encoded link list exceeds one QR code', () => {
    const links = Array.from({ length: 15 }, (_, i) => `https://example.com/very/long/path/with/query-${i}?data=${'x'.repeat(80)}`);
    expect(encodeRandomQr(links, origin).status).toBe('too-long');
  });

  it('picks uniformly at random and can pick a different link on request', () => {
    const links = ['https://a.example', 'https://b.example', 'https://c.example'];
    const counts = [0, 0, 0];
    for (let i = 0; i < 600; i++) counts[links.indexOf(pickRandom(links))]++;
    for (const count of counts) expect(count).toBeGreaterThan(100);
    for (let i = 0; i < 20; i++) expect(pickDifferentRandom(links, links[i % 3])).not.toBe(links[i % 3]);
    expect(randomIndex(1)).toBe(0);
  });
});

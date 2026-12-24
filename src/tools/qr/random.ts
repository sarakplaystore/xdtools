/**
 * Links for a "2+ URLs in one QR" code.
 *
 * A QR code can only hold one payload, so several links are packed into the fragment of a
 * `/r#<payload>` URL on this site. The fragment is never sent to the server (so the links stay
 * on the visitor's device), and the `/r` page picks one of them at random and redirects.
 */

export const RANDOM_LINK_PATH = '/r';
export const RANDOM_MIN_LINKS = 2;
export const RANDOM_MAX_LINKS = 50;
const RANDOM_MAX_BYTES = 4000;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

/** Accepts http(s) addresses, adding `https://` when the scheme was left out. */
export function normalizeLink(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname) return null;
    return url.href;
  } catch {
    return null;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export function encodeLinkList(urls: readonly string[]): string {
  return toBase64Url(encoder.encode(urls.join('\n')));
}

/** Returns the link list from a base64url fragment, or [] if it is damaged or unsafe. */
export function decodeLinkList(encoded: string): string[] {
  if (!encoded || encoded.length > 8000) return [];
  const bytes = fromBase64Url(encoded);
  if (!bytes || bytes.byteLength > RANDOM_MAX_BYTES) return [];
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    return [];
  }
  const urls: string[] = [];
  for (const piece of text.split('\n')) {
    if (!piece) continue;
    const url = normalizeLink(piece);
    if (!url) return [];
    urls.push(url);
    if (urls.length > RANDOM_MAX_LINKS) return [];
  }
  return urls.length >= RANDOM_MIN_LINKS ? urls : [];
}

export function buildRandomLinkUrl(origin: string, urls: readonly string[]): string {
  return `${origin.replace(/\/+$/, '')}${RANDOM_LINK_PATH}#${encodeLinkList(urls)}`;
}

export function decodeRandomLinkHash(hash: string): string[] {
  return decodeLinkList(hash.replace(/^#/, ''));
}

/** Uniform index, using Web Crypto's rejection sampling to avoid modulo bias. */
export function randomIndex(count: number): number {
  if (count < 1) throw new Error('Cannot pick from an empty list');
  if (count === 1) return 0;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const limit = Math.floor(0x100000000 / count) * count;
    const buf = new Uint32Array(1);
    let value: number;
    do {
      crypto.getRandomValues(buf);
      value = buf[0];
    } while (value >= limit);
    return value % count;
  }
  return Math.floor(Math.random() * count);
}

export function pickRandom<T>(items: readonly T[]): T {
  return items[randomIndex(items.length)];
}

/** Picks a random item different from `previous` when there is more than one choice. */
export function pickDifferentRandom<T>(items: readonly T[], previous?: T): T {
  if (items.length < 2 || previous === undefined) return pickRandom(items);
  let picked = pickRandom(items);
  for (let i = 0; i < 8 && picked === previous; i++) picked = pickRandom(items);
  if (picked === previous) {
    const current = items.indexOf(previous);
    picked = items[(current + 1 + randomIndex(items.length - 1)) % items.length];
  }
  return picked;
}

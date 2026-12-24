/**
 * Entries for a "2+ in one QR" code.
 *
 * A QR code can only hold one payload, so several entries (links or any plain text, such as
 * KHQR payment strings) are packed into the fragment of a `/r#<payload>` URL on this site.
 * The fragment is never sent to the server, and the `/r` page picks one entry at random:
 * http(s) links are opened, anything else is shown as text to copy.
 */

export const RANDOM_LINK_PATH = '/r';
export const RANDOM_MIN_ENTRIES = 2;
export const RANDOM_MAX_ENTRIES = 50;
const RANDOM_MAX_BYTES = 4000;
const FORMAT_VERSION = 1;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

export type RandomEntry =
  | { kind: 'url'; text: string; href: string }
  | { kind: 'text'; text: string };

/** Explicit http(s) addresses are opened; all other text (KHQR, Khmer, codes) is shown as text. */
export function classifyEntry(raw: string): RandomEntry {
  const value = raw.trim();
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return { kind: 'url', text: value, href: url.href };
      }
    } catch {
      /* fall through: show as plain text */
    }
  }
  return { kind: 'text', text: raw };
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

/** Length-prefixed UTF-8 entries, so arbitrary text round-trips byte for byte. */
export function encodeEntryList(entries: readonly string[]): string {
  const chunks: Uint8Array[] = [new Uint8Array([FORMAT_VERSION])];
  for (const entry of entries) {
    const bytes = encoder.encode(entry);
    if (bytes.length > 0xffff) throw new Error('Entry too long');
    chunks.push(new Uint8Array([bytes.length >> 8, bytes.length & 0xff]), bytes);
  }
  const out = new Uint8Array(chunks.reduce((n, chunk) => n + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return toBase64Url(out);
}

function decodeVersioned(bytes: Uint8Array): string[] | null {
  const entries: string[] = [];
  let p = 1;
  while (p < bytes.length) {
    if (p + 2 > bytes.length) return null;
    const length = (bytes[p] << 8) | bytes[p + 1];
    p += 2;
    if (p + length > bytes.length) return null;
    try {
      entries.push(decoder.decode(bytes.subarray(p, p + length)));
    } catch {
      return null;
    }
    p += length;
    if (entries.length > RANDOM_MAX_ENTRIES) return null;
  }
  return entries;
}

/** QRs made before text was supported stored newline-separated http(s) URLs. */
function decodeLegacy(bytes: Uint8Array): string[] | null {
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    return null;
  }
  const entries = text.split('\n').filter((piece) => piece.length > 0);
  if (entries.length < RANDOM_MIN_ENTRIES || entries.length > RANDOM_MAX_ENTRIES) return null;
  for (const entry of entries) {
    if (!/^https?:\/\//i.test(entry)) return null;
    try {
      const url = new URL(entry);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    } catch {
      return null;
    }
  }
  return entries;
}

/** Returns the entries from a base64url fragment, or [] if it is damaged or oversized. */
export function decodeEntryList(encoded: string): string[] {
  if (!encoded || encoded.length > 8000) return [];
  const bytes = fromBase64Url(encoded);
  if (!bytes || bytes.byteLength > RANDOM_MAX_BYTES) return [];
  const entries = bytes[0] === FORMAT_VERSION ? decodeVersioned(bytes) : decodeLegacy(bytes);
  if (!entries || entries.length < RANDOM_MIN_ENTRIES || entries.length > RANDOM_MAX_ENTRIES) return [];
  if (entries.some((entry) => !entry.trim())) return [];
  return entries;
}

export function buildRandomLinkUrl(origin: string, entries: readonly string[]): string {
  return `${origin.replace(/\/+$/, '')}${RANDOM_LINK_PATH}#${encodeEntryList(entries)}`;
}

export function decodeRandomLinkHash(hash: string): string[] {
  return decodeEntryList(hash.replace(/^#/, ''));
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

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { decodeHeic } from '../src/tools/heic/decode';
import { HeicError, sniffHeif } from '../src/tools/heic/plan';

/**
 * Real decode tests: the fixtures are genuine HEIC/AVIF files (see the note in tests/fixtures) and
 * the decoder is the same libheif WebAssembly bundle the browser tool uses. HEVC is lossy, so pixel
 * comparisons use a tolerance rather than exact equality.
 */

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

async function load(name: string): Promise<Uint8Array> {
  return new Uint8Array(await readFile(fixture(name)));
}

function pixel(data: Uint8ClampedArray, width: number, x: number, y: number): [number, number, number, number] {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
}

function expectNear(actual: [number, number, number, number], expected: [number, number, number, number], tol = 16) {
  for (let c = 0; c < 4; c++) expect(Math.abs(actual[c] - expected[c])).toBeLessThanOrEqual(tol);
}

describe('decodeHeic', () => {
  test('reads a plain landscape photo at its stored size', async () => {
    const photo = await decodeHeic(await load('photo-plain.heic'));
    expect(photo.width).toBe(64);
    expect(photo.height).toBe(48);
    expect(photo.hasAlpha).toBe(false);
    expect(photo.rgba.length).toBe(64 * 48 * 4);
    // The fixture is a gradient: dark top-left, bright red/blue top-right.
    expectNear(pixel(photo.rgba, 64, 0, 0), [0, 0, 0, 255]);
    expectNear(pixel(photo.rgba, 64, 63, 0), [252, 0, 189, 255]);
  });

  test('applies the irot rotation iPhone photos carry, returning upright pixels', async () => {
    // Stored 64×48 with a 90° counter-clockwise irot: the upright photo is 48×64, and what was the
    // top-right corner becomes the top-left.
    const photo = await decodeHeic(await load('photo-irot.heic'));
    expect(photo.width).toBe(48);
    expect(photo.height).toBe(64);
    expectNear(pixel(photo.rgba, 48, 0, 0), [252, 0, 189, 255]);
    expectNear(pixel(photo.rgba, 48, 0, 63), [0, 0, 0, 255]);
  });

  test('keeps the alpha channel of a photo that has one', async () => {
    const photo = await decodeHeic(await load('photo-alpha.heic'));
    expect(photo.width).toBe(32);
    expect(photo.height).toBe(40);
    expect(photo.hasAlpha).toBe(true);
    expectNear(pixel(photo.rgba, 32, 16, 20), [200, 30, 30, 128]);
  });

  test('picks the primary image when a file holds several', async () => {
    // photo-multi.heic holds a 64×48 primary and a 16×12 secondary image.
    const photo = await decodeHeic(await load('photo-multi.heic'));
    expect(photo.width).toBe(64);
    expect(photo.height).toBe(48);
  });

  test('rejects bytes that are not a HEIC file', async () => {
    await expect(decodeHeic(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).rejects.toBeInstanceOf(HeicError);
    await expect(decodeHeic(new Uint8Array(0))).rejects.toMatchObject({ code: 'read' });
  });

  test('decodes several files in a row (the decoder is reused across a batch)', async () => {
    for (const name of ['photo-plain.heic', 'photo-alpha.heic', 'photo-irot.heic', 'photo-plain.heic']) {
      const photo = await decodeHeic(await load(name));
      expect(photo.rgba.length).toBe(photo.width * photo.height * 4);
    }
  });
});

describe('AVIF (HEIF with AV1)', () => {
  test('the sniffer recognises a real AVIF as AV1', async () => {
    expect(sniffHeif(await load('photo-avif.avif'))).toBe('av1');
  });

  test('the sniffer recognises the HEVC fixtures as HEVC', async () => {
    expect(sniffHeif(await load('photo-plain.heic'))).toBe('hevc');
    expect(sniffHeif(await load('photo-irot.heic'))).toBe('hevc');
  });

  test('libheif reads AVIF dimensions but cannot decode its pixels (the browser does that)', async () => {
    // The bundle ships only a HEVC decoder, so decodeHeic fails on AV1. In the browser, decodePhoto
    // routes AVIF to createImageBitmap instead; this test pins down why that fallback is needed.
    await expect(decodeHeic(await load('photo-avif.avif'))).rejects.toMatchObject({ code: 'decode' });
  });
});

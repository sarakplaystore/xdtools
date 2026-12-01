import { describe, expect, test } from 'vitest';
import { DEFAULT_QUALITY, MAX_CANVAS_PIXELS, clampQuality, fitCanvasBudget, isHeifFile, outputName, sniffHeif, uniqueName } from '../src/tools/heic/plan';

describe('isHeifFile', () => {
  test('accepts the extensions iPhone and Android use, in any case', () => {
    expect(isHeifFile('IMG_1234.HEIC')).toBe(true);
    expect(isHeifFile('IMG_1234.heic')).toBe(true);
    expect(isHeifFile('photo.heif')).toBe(true);
    expect(isHeifFile('photo.HIF')).toBe(true);
  });

  test('accepts AVIF, the AV1 flavour of HEIF', () => {
    expect(isHeifFile('photo.avif')).toBe(true);
    expect(isHeifFile('photo.AVIF')).toBe(true);
    expect(isHeifFile('photo', 'image/avif')).toBe(true);
  });

  test('accepts the MIME types when the name has no usable extension', () => {
    expect(isHeifFile('photo', 'image/heic')).toBe(true);
    expect(isHeifFile('photo', 'image/heif')).toBe(true);
    expect(isHeifFile('photo', 'image/heic-sequence')).toBe(true);
  });

  test('rejects other photos and documents', () => {
    expect(isHeifFile('IMG_1234.JPG')).toBe(false);
    expect(isHeifFile('photo.png')).toBe(false);
    expect(isHeifFile('photo.webp')).toBe(false);
    expect(isHeifFile('document.pdf')).toBe(false);
    expect(isHeifFile('photo', 'image/jpeg')).toBe(false);
    expect(isHeifFile('photo')).toBe(false);
    expect(isHeifFile('photo.heic.exe')).toBe(false);
  });
});

// Helpers to craft minimal HEIF headers for the sniffer (no real encoding needed).
const bytes = (...parts: number[][]) => new Uint8Array(parts.flat());
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const tag = (s: string) => [...s].map((c) => c.charCodeAt(0));
const box = (type: string, payload: number[]) => [...u32(8 + payload.length), ...tag(type), ...payload];
const ftyp = (major: string, compatible: string[] = []) => box('ftyp', [...tag(major), ...u32(0), ...compatible.flatMap(tag)]);

describe('sniffHeif', () => {
  test('the avif/avis brands mean AV1 outright', () => {
    expect(sniffHeif(bytes(ftyp('avif')))).toBe('av1');
    expect(sniffHeif(bytes(ftyp('avis')))).toBe('av1');
    expect(sniffHeif(bytes(ftyp('mif1', ['avif'])))).toBe('av1');
  });

  test('a codec config box inside meta decides when the brand is generic', () => {
    expect(sniffHeif(bytes(ftyp('mif1'), box('meta', tag('av1C'))))).toBe('av1');
    expect(sniffHeif(bytes(ftyp('heic'), box('meta', tag('hvcC'))))).toBe('hevc');
    expect(sniffHeif(bytes(ftyp('mif1'), box('meta', tag('hvcC'))))).toBe('hevc');
  });

  test('unrecognised or truncated input is unknown', () => {
    expect(sniffHeif(bytes(ftyp('mif1'), box('meta', tag('xxxx'))))).toBe('unknown');
    expect(sniffHeif(new Uint8Array([1, 2, 3]))).toBe('unknown');
    expect(sniffHeif(new Uint8Array(0))).toBe('unknown');
  });
});

describe('outputName', () => {
  test('swaps the extension for the chosen format', () => {
    expect(outputName('IMG_1234.HEIC', 'jpeg')).toBe('IMG_1234.jpg');
    expect(outputName('IMG_1234.HEIC', 'png')).toBe('IMG_1234.png');
    expect(outputName('holiday.heif', 'jpeg')).toBe('holiday.jpg');
  });

  test('keeps dots inside the stem', () => {
    expect(outputName('photo.backup.heic', 'png')).toBe('photo.backup.png');
  });

  test('a name with no usable stem becomes "photo"', () => {
    expect(outputName('.heic', 'jpeg')).toBe('photo.jpg');
    expect(outputName('', 'png')).toBe('photo.png');
  });

  test('a name with no extension gains one', () => {
    expect(outputName('IMG_1234', 'jpeg')).toBe('IMG_1234.jpg');
  });
});

describe('clampQuality', () => {
  test('keeps values inside 0.1–1 and rounds to two decimals', () => {
    expect(clampQuality(0.9)).toBe(0.9);
    expect(clampQuality(0.925)).toBe(0.93);
    expect(clampQuality(2)).toBe(1);
    expect(clampQuality(-1)).toBe(0.1);
  });

  test('a bad value falls back to the default', () => {
    expect(clampQuality(Number.NaN)).toBe(DEFAULT_QUALITY);
    expect(clampQuality(Number.POSITIVE_INFINITY)).toBe(DEFAULT_QUALITY);
  });
});

describe('fitCanvasBudget', () => {
  test('a 12 MP iPhone photo fits and stays at full size', () => {
    expect(fitCanvasBudget(4032, 3024)).toEqual({ width: 4032, height: 3024 });
  });

  test('a 48 MP photo is scaled down to fit the canvas budget', () => {
    const { width, height } = fitCanvasBudget(8064, 6048);
    expect(width * height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    // Aspect ratio is preserved (4:3).
    expect(Math.abs(width / height - 8064 / 6048)).toBeLessThan(0.01);
    expect(width).toBeLessThan(8064);
  });

  test('never upscales a small photo', () => {
    expect(fitCanvasBudget(64, 48)).toEqual({ width: 64, height: 48 });
  });

  test('invalid dimensions give an empty size', () => {
    expect(fitCanvasBudget(0, 100)).toEqual({ width: 0, height: 0 });
    expect(fitCanvasBudget(-5, 10)).toEqual({ width: 0, height: 0 });
    expect(fitCanvasBudget(Number.NaN, 10)).toEqual({ width: 0, height: 0 });
  });

  test('a custom budget is honoured', () => {
    const { width, height } = fitCanvasBudget(1000, 1000, 10000);
    expect(width * height).toBeLessThanOrEqual(10000);
    expect(width).toBe(height);
  });
});

describe('uniqueName', () => {
  test('a free name is kept as-is', () => {
    const used = new Set<string>();
    expect(uniqueName('a.jpg', used)).toBe('a.jpg');
    expect(used.has('a.jpg')).toBe(true);
  });

  test('collisions get -2, -3, … before the extension', () => {
    const used = new Set<string>();
    expect(uniqueName('a.jpg', used)).toBe('a.jpg');
    expect(uniqueName('a.jpg', used)).toBe('a-2.jpg');
    expect(uniqueName('a.jpg', used)).toBe('a-3.jpg');
    expect(uniqueName('a.png', used)).toBe('a.png');
  });

  test('a name with no extension still gets a suffix', () => {
    const used = new Set<string>(['photo']);
    expect(uniqueName('photo', used)).toBe('photo-2');
  });
});

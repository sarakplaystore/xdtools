import { describe, expect, test } from 'vitest';
import { DEFAULT_QUALITY, MAX_CANVAS_PIXELS, clampQuality, fitCanvasBudget, isHeicFile, outputName } from '../src/tools/heic/plan';

describe('isHeicFile', () => {
  test('accepts the extensions iPhone and Android use, in any case', () => {
    expect(isHeicFile('IMG_1234.HEIC')).toBe(true);
    expect(isHeicFile('IMG_1234.heic')).toBe(true);
    expect(isHeicFile('photo.heif')).toBe(true);
    expect(isHeicFile('photo.HIF')).toBe(true);
  });

  test('accepts the MIME types when the name has no usable extension', () => {
    expect(isHeicFile('photo', 'image/heic')).toBe(true);
    expect(isHeicFile('photo', 'image/heif')).toBe(true);
    expect(isHeicFile('photo', 'image/heic-sequence')).toBe(true);
  });

  test('rejects other photos and documents', () => {
    expect(isHeicFile('IMG_1234.JPG')).toBe(false);
    expect(isHeicFile('photo.png')).toBe(false);
    expect(isHeicFile('document.pdf')).toBe(false);
    expect(isHeicFile('photo', 'image/jpeg')).toBe(false);
    expect(isHeicFile('photo')).toBe(false);
    expect(isHeicFile('photo.heic.exe')).toBe(false);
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

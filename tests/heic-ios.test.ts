import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { decodeHeic, loadHeif } from '../src/tools/heic/decode';

/**
 * Safari on iOS rejects `new WebAssembly.Module(bytes)` on the main thread when the buffer is
 * larger than 4 KB. libheif's WASM is 1.46 MB, so a synchronous compile breaks HEIC conversion on
 * every iPhone. This test simulates that restriction and verifies libheif still loads and decodes.
 */
const realModule = WebAssembly.Module;
let blockedSyncCompiles = 0;

beforeAll(() => {
  (WebAssembly as unknown as { Module: typeof WebAssembly.Module }).Module = ((bytes: BufferSource) => {
    if (bytes.byteLength > 4096) {
      blockedSyncCompiles++;
      throw new RangeError('WebAssembly.Compile is disallowed on the main thread, if the buffer size is larger than 4KB');
    }
    return new realModule(bytes);
  }) as unknown as typeof WebAssembly.Module;
});

afterAll(() => {
  (WebAssembly as unknown as { Module: typeof WebAssembly.Module }).Module = realModule;
});

test('decodes a HEIC photo when synchronous WebAssembly compilation is blocked (iOS Safari)', async () => {
  await expect(loadHeif()).resolves.toBeTruthy();
  const bytes = new Uint8Array(await readFile(fileURLToPath(new URL('./fixtures/photo-plain.heic', import.meta.url))));
  const photo = await decodeHeic(bytes);
  expect(photo.width).toBe(64);
  expect(photo.height).toBe(48);
  expect(photo.rgba.length).toBe(64 * 48 * 4);
  expect(blockedSyncCompiles).toBe(0);
});

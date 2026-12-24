import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, vi } from 'vitest';
import { decodeHeic, setHeifWasmLoader } from '../src/tools/heic/decode';

/** Checks the browser path: fetch `/wasm/libheif.wasm` and compile it asynchronously. */
test('loads libheif.wasm over fetch like a browser does', async () => {
  setHeifWasmLoader(null);
  const wasm = await readFile(fileURLToPath(import.meta.resolve('libheif-js/libheif-wasm/libheif.wasm')));
  const fetchMock = vi.fn(async (url: string) => {
    expect(url).toBe('/wasm/libheif.wasm');
    return { ok: true, status: 200, arrayBuffer: async () => wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) };
  });
  vi.stubGlobal('fetch', fetchMock);
  try {
    const bytes = new Uint8Array(await readFile(fileURLToPath(new URL('./fixtures/photo-plain.heic', import.meta.url))));
    const photo = await decodeHeic(bytes);
    expect(photo.width).toBe(64);
    expect(photo.height).toBe(48);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    setHeifWasmLoader(null);
  }
});

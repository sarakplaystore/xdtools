import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setSubsetWasmLoader } from '../src/engine/font/hb';
import { setHeifWasmLoader } from '../src/tools/heic/decode';

const require = createRequire(import.meta.url);
const hbMain = fileURLToPath(import.meta.resolve('harfbuzzjs'));
setSubsetWasmLoader(async () => readFile(join(dirname(hbMain), 'harfbuzz-subset.wasm')));
const heifMain = fileURLToPath(import.meta.resolve('libheif-js/libheif-wasm/libheif.js'));
setHeifWasmLoader(async () => new Uint8Array(await readFile(join(dirname(heifMain), 'libheif.wasm'))));
void require;

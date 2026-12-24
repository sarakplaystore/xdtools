#!/usr/bin/env node
/**
 * Copies the runtime assets pdf.js and libheif need (character maps, standard fonts,
 * decoders, WebAssembly) from node_modules into public/ so they are served with the
 * site. Runs automatically before `dev` and `build`.
 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'pdfjs-dist');
const dest = join(root, 'public', 'pdfjs');

if (!existsSync(src)) {
  console.error('pdfjs-dist is not installed — run `npm install` first.');
  process.exit(1);
}
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  if (existsSync(join(src, dir))) cpSync(join(src, dir), join(dest, dir), { recursive: true });
}
console.log('pdf.js assets → public/pdfjs');

const heifSrc = join(root, 'node_modules', 'libheif-js', 'libheif-wasm', 'libheif.wasm');
const heifDest = join(root, 'public', 'wasm');
if (!existsSync(heifSrc)) {
  console.error('libheif-js is not installed — run `npm install` first.');
  process.exit(1);
}
rmSync(heifDest, { recursive: true, force: true });
mkdirSync(heifDest, { recursive: true });
cpSync(heifSrc, join(heifDest, 'libheif.wasm'));
console.log('libheif wasm → public/wasm');

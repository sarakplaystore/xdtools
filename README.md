# xdtools

Free tools that run in the browser. The first one is a **PDF editor that handles Khmer properly**:
it changes the text that is already in a PDF, shapes Khmer correctly (subscripts, vowels, signs),
and draws the new text with the same fonts the document already uses.

Nothing is uploaded. Files are read, edited and saved on the visitor's own device.

| Page | Path |
| --- | --- |
| Home | `/` |
| All tools | `/tools` |
| PDF editor | `/tools/pdf-editor` |
| Video shrinker | `/tools/video` |
| HEIC to JPG/PNG | `/tools/heic` |
| QR Maker | `/tools/qr` |

The interface is in English and Khmer (switch in the header).

Photo to PDF, Merge, Split, Font Finder, Compress, and Sign are placeholders marked "Soon".

QR Maker turns links or text (including Khmer) into QR codes with a live preview and PNG and
SVG downloads. It also has a **2+ links or text (random)** mode with a condition toggle:

- **Pick now (raw text)** — one entry is chosen at random and encoded directly in the QR, so scanning
  reveals that exact text or link (KHQR payment strings work with banking apps). Use "Pick another"
  to roll a different entry.
- **Random on each scan** — the QR stores a `/r#…` link to this site; every scan picks a random entry
  (links redirect, text is shown to copy). The entries stay in the URL fragment and are never sent to
  the server. Banking apps see the website link rather than a raw KHQR string.
It runs entirely in the browser using [Lean QR](https://github.com/davidje13/lean-qr)
([MIT licence](public/licenses/lean-qr-MIT.txt)).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # engine tests
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ on http://localhost:4173
```

Needs Node 22.13 or newer. `npm run dev` and `npm run build` first copy the runtime files from
`node_modules`: pdf.js assets (character maps, standard fonts) into `public/pdfjs/` and
`libheif.wasm` into `public/wasm/`. Neither folder is committed.

## Deployment

Live at **https://xdtools-eight.vercel.app**, served by the Vercel project `xdtools`, which is
linked to this repository with `main` as the production branch.

- `vercel.json` holds everything Vercel needs: the build command (`npm run build`), the output
  folder (`dist`), the rule that sends unknown paths to `index.html` (the site is a single-page
  app) and a one-week browser cache for the font and pdf.js files.
- The build runs on the newest Node version Vercel offers that satisfies `engines` in
  `package.json`.
- Vercel builds every push to GitHub. Commits on `main` are published to the address above;
  other branches get a preview address that only members of the Vercel team can open.
- **A tab that was open when a new version was published.** Each deployment gives the page scripts
  and the PDF worker new names and deletes the old ones, so a tab opened earlier asks for names
  that are gone. A page it has not visited yet reloads itself once to pick up the new names (not
  when offline, and not twice in a minute). A PDF already open keeps its own bytes, so it stays
  editable and can still be downloaded; it says the site was updated and asks for a reload before
  the old preview is rebuilt. `tests/chunks.test.ts` and `tests/viewer.test.ts` cover both.

Any other static host works too, as long as unknown paths fall back to `index.html` and requests
under `/assets/` that do not match a file return 404.

## What the PDF editor does

- **Edit existing text** — tap a line, retype it. Only the drawing instructions of that line are
  rewritten; the rest of the page (other text, pictures, layout) is left as it was.
- **Khmer** — existing Khmer is read back into normal Unicode order from the glyphs in the file
  (many PDFs store it scrambled), and new text is shaped with HarfBuzz, the shaping engine used by
  Chrome and Firefox.
- **Font matching** — each font in the PDF is looked up by name and then confirmed by comparing
  glyph outlines, so a match is a proven match. Sources, in order: a font file you upload, fonts
  installed on the device (Chrome/Edge desktop), the fonts shipped with the site, the Khmer OS
  archive and Google Fonts. When the real font cannot be found the editor says so and uses the
  closest look-alike.
- **Add text**, change **size** and **colour**, pick another font, **delete** a line,
  **undo/redo**.
- **Keep in place** — a line that was centred or right-aligned stays centred or right-aligned when
  its length changes. Text that grew too long can be shrunk to fit.
- **Table cells** — text on either side of a table border is treated separately, so editing one
  cell does not move its neighbours.
- **Password-protected PDFs** — asks for the password; the edited copy is saved without one.

### Limits worth knowing

- Text does not re-wrap. A line that becomes longer than its space runs over unless you use
  "Shrink to fit" or shorten it.
- Scanned pages are pictures: there is no text to edit (you can still add text on top).
- Text inside a drawing that the PDF reuses in several places, hidden OCR text and vertical
  writing are left alone.
- A PDF opened before a deployment cannot show its updates until the page is loaded again, because
  the preview needs the PDF worker file of the new version.
- Classic PDF fonts that the file only names (Helvetica, Times, Courier) are drawn with
  metric-compatible stand-ins, exactly as PDF viewers do.
- Looking fonts up online needs a connection; offline, only the shipped fonts are used.
- When the original font cannot be found, the stand-in is used at the same point size, and some
  typefaces are drawn much smaller or larger than others at the same size (TH Sarabun next to
  Sarabun, for example). The new words can then look bigger or smaller than their neighbours;
  change the size in the edit card.
- The edit box shows the characters the PDF says its glyphs stand for. Some files get this wrong
  (a Word-made Thai test file reads า as ำ). Letters you do not touch are still drawn as before.
  Khmer is not affected when the font is matched exactly, because it is read from the glyphs.

## HEIC converter

Turns iPhone `.HEIC`/`.HEIF` photos into JPG or PNG, entirely on the device.

- **Batch** — pick several photos at once; each is converted in turn and can be downloaded on its
  own, or all together as a ZIP.
- **JPG or PNG** — JPG with a quality slider for small, shareable files; PNG for lossless output.
- **Orientation** — iPhone photos store rotation as `irot`/`imir`; libheif applies it, so portraits
  come out upright.
- **Very large photos** — a 48 MP photo is bigger than iOS Safari's canvas limit, so it is scaled
  down to fit (12 MP photos stay at full size). The result is labelled when this happens.
- Decoding uses **libheif** compiled to WebAssembly (LGPL-3.0), served as `/wasm/libheif.wasm` and
  compiled asynchronously so iOS Safari's 4 KB synchronous-compile limit does not break iPhone
  photos; it is cached for offline use. ZIP packaging uses **fflate** (MIT). Licence texts:
  `public/licenses/`.

## Fonts shipped with the site

- **Khmer OS 5.0** (12 fonts) — LGPL 2.1 or later, © Danh Hong and Open Forum of Cambodia.
- **Battambang, Hanuman, Kantumruy Pro, Koulen, Moul, Noto Sans Khmer, Siemreap** — SIL Open Font
  License 1.1.
- **Liberation Sans** 1.07 comes with pdf.js, under the Liberation Fonts licence (GPL v2 with an
  exception that allows embedding the font in documents).

Details and licence texts: [`public/fonts/NOTICE.txt`](public/fonts/NOTICE.txt).

`src/data/font-catalog.json` (shipped fonts plus the Khmer OS archive on GitHub) is produced by
`scripts/build-font-catalog.mjs`; `src/data/google-fonts.json` lists the Google Fonts families
that can be fetched on demand.

## How the code is laid out

```
src/engine/            the PDF editing engine — no UI, runs in Node and the browser
  pdf/                 content-stream lexer and interpreter, font and CMap reading
  font/                HarfBuzz wrapper, font library, matching, glyphs → Unicode recovery
  edit/                layout of new text, content-stream rewriting, font embedding
  model.ts             lines and clusters of a page
  document.ts          EditorDocument: open → fonts → lines → build
src/tools/pdf-editor/  the editor UI (state store, page view, edit card, fonts drawer)
src/tools/video/       the video shrinker (demux, WebCodecs transcode, mux)
src/tools/heic/        the HEIC converter (libheif decode, canvas encode, batch UI)
src/app/, src/pages/   site shell, router, translations, home and tools pages
tests/                 engine tests against PDFs from Chrome, MuPDF, fpdf2, ReportLab, pdf-lib
```

Built with React, Vite, TypeScript, [`@cantoo/pdf-lib`](https://github.com/cantoo-scribe/pdf-lib)
(reading, saving, decryption), [`harfbuzzjs`](https://github.com/harfbuzz/harfbuzzjs) (shaping,
subsetting) and [`pdfjs-dist`](https://github.com/mozilla/pdf.js) (showing pages on screen).

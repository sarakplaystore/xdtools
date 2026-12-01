# HEIC / HEIF fixtures

Small photos used by `tests/heic-decode.test.ts`. The `.heic` files are genuine HEIC (HEVC inside
an HEIF container), generated once with `pillow-heif` and committed so the decode tests run without
any network or encoder. The `.avif` file is a real AVIF (AV1 inside HEIF) used to test codec
sniffing and the browser-decode fallback.

- `photo-plain.heic` — 64×48 RGB gradient, no rotation. Dark top-left, bright red/blue top-right.
- `photo-alpha.heic` — 32×40 RGBA, solid colour with alpha 128.
- `photo-multi.heic` — two top-level images: a 64×48 primary and a 16×12 secondary, to test that
  the decoder picks the primary one.
- `photo-irot.heic` — `photo-plain.heic` with an `irot` property (angle 1 = 90° counter-clockwise)
  injected into `ipco` and associated with the primary item in `ipma`, the way iPhone photos store
  orientation. libheif applies it, so the upright result is 48×64.
- `photo-avif.avif` — an 800×533 AVIF photo (`ftyp` brand `avif`, `av1C` config), from the libheif
  repo's `examples/example.avif`. The libheif-js bundle has no AV1 decoder, so `decodeHeic` reads
  its size but fails to decode it; in the browser `decodePhoto` routes it to `createImageBitmap`.

Regenerating the plain/alpha/multi files (Python, `pip install pillow-heif`):

```python
from PIL import Image
import pillow_heif
pillow_heif.register_heif_opener()
w, h = 64, 48
img = Image.new('RGB', (w, h))
px = img.load()
for y in range(h):
    for x in range(w):
        px[x, y] = (x * 4 % 256, y * 5 % 256, (x + y) * 3 % 256)
img.save('photo-plain.heic', quality=90)
Image.new('RGBA', (32, 40), (200, 30, 30, 128)).save('photo-alpha.heic', quality=90)
hf = pillow_heif.from_pillow(img)
hf.add_from_pillow(img.resize((16, 12)))
hf.save('photo-multi.heic', quality=90, save_all=True, primary_index=0)
```

`photo-irot.heic` was then made by inserting a 9-byte `irot` box at the end of `ipco`, adding an
essential `ipma` association (property index 6) for item 1, growing the `meta`/`iprp`/`ipco` box
sizes accordingly, and shifting the `iloc` base offset by the same number of bytes.

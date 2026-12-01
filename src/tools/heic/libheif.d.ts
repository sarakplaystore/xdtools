/**
 * The parts of libheif-js this tool uses. The package ships a full Emscripten .d.ts, but it is not
 * wired to the browser bundle subpath, so the small surface actually used is declared here.
 *
 * `libheif-wasm/libheif-bundle.mjs` is a single ES module with the WebAssembly binary embedded as
 * base64: no separate .wasm file to fetch, so it bundles cleanly and works offline.
 */
declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  /** One top-level image inside a HEIC file. Dimensions are already upright (irot/imir applied). */
  export interface HeifImage {
    get_width(): number;
    get_height(): number;
    is_primary(): boolean;
    has_alpha_channel(): boolean;
    /** Fills `target.data` with interleaved RGBA, then calls back (null on failure). */
    display(
      target: { data: Uint8ClampedArray; width: number; height: number },
      callback: (result: { data: Uint8ClampedArray; width: number; height: number } | null) => void,
    ): void;
    free(): void;
  }

  export interface HeifDecoder {
    /** Parses a file and returns its top-level images (empty array when it cannot be read). */
    decode(buffer: Uint8Array | ArrayBuffer): HeifImage[];
  }

  export interface HeifLib {
    HeifDecoder: new () => HeifDecoder;
  }

  /** Instantiates the embedded module synchronously and returns the library. */
  const factory: (options?: unknown) => HeifLib;
  export default factory;
}

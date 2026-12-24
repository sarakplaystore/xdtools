/**
 * The parts of libheif-js this tool uses. The package ships a full Emscripten .d.ts, but it is not
 * wired to the browser subpaths, so the small surface actually used is declared here.
 *
 * `libheif-wasm/libheif.js` is the Emscripten glue; its WebAssembly binary is served separately as
 * `/wasm/libheif.wasm` and compiled asynchronously (Safari disallows large synchronous compiles on
 * the main thread).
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
}

declare module 'libheif-js/libheif-wasm/libheif.js' {
  import type { HeifLib } from 'libheif-js/libheif-wasm/libheif-bundle.mjs';
  interface EmscriptenOptions {
    wasmBinary?: Uint8Array;
    instantiateWasm?: (
      imports: WebAssembly.Imports,
      success: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void,
    ) => WebAssembly.Exports;
  }
  const factory: (options?: EmscriptenOptions) => Promise<HeifLib> | HeifLib;
  export default factory;
}

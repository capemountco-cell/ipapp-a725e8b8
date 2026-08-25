/**
 * The three functions prop uses from the TIFF decoder, typed by hand.
 *
 * The package ships no types. Declaring the whole surface would be inventing an
 * API prop does not call; these three are what `patent-drawing.server.ts` uses
 * and their shapes were read off the module's own source.
 */
declare module "utif" {
  interface Ifd {
    width: number;
    height: number;
    data?: Uint8Array;
    [key: string]: unknown;
  }
  const UTIF: {
    decode(buffer: ArrayBuffer | Uint8Array): Ifd[];
    decodeImage(buffer: ArrayBuffer | Uint8Array, ifd: Ifd): void;
    toRGBA8(ifd: Ifd): Uint8Array;
  };
  export default UTIF;
}

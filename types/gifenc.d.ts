declare module "gifenc" {
  type Palette = number[][];
  export function quantize(pixels: Uint8ClampedArray, maxColors: number): Palette;
  export function applyPalette(pixels: Uint8ClampedArray, palette: Palette): Uint8Array;
  export function nearestColorIndex(palette: Palette, rgb: number[]): number;
  export function GIFEncoder(): {
    writeFrame(pixels: Uint8Array, width: number, height: number, options: {
      palette?: Palette; delay: number; repeat: number; dispose: number; transparent: boolean; transparentIndex: number;
    }): void;
    finish(): void;
    bytes(): Uint8Array<ArrayBuffer>;
  };
}

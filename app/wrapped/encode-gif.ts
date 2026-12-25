import { GIFEncoder, applyPalette, nearestColorIndex, quantize } from "gifenc";
import { delayMs, frameCount, marketSky } from "./market-sky";

const unchanged = 255;

// Quantize the poster once. The motion layer needs its own shades even on
// cards with just two colors, especially on the off-white background.
function posterPalette(data: Uint8ClampedArray, colors: string[]) {
  const palette = quantize(data, 223);
  for (const hex of colors) {
    const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    for (let n = 1; n <= 16; n++) {
      palette.push(rgb.map((value, i) => Math.round(data[i] + (value - data[i]) * n / 16)));
    }
  }
  return palette;
}

export async function encodeGif(source: ImageData, ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  progress: (percent: number) => void, signal?: AbortSignal) {
  const { width, height, data } = source;
  const sky = marketSky(source);
  const palette = posterPalette(data, sky.colors);
  const base = applyPalette(data, palette);
  const poster = new Uint32Array(data.buffer);
  const previous = new Uint8Array(base.length);
  const delta = new Uint8Array(base.length);
  const cache = new Uint8Array(65536).fill(unchanged);
  const encoder = GIFEncoder();
  const table = [...palette];
  while (table.length <= unchanged) table.push([0, 0, 0]);
  for (let frame = 0; frame < frameCount; frame++) {
    signal?.throwIfAborted();
    ctx.putImageData(source, 0, 0);
    sky.paint(ctx, frame / frameCount);
    const rgba = ctx.getImageData(0, 0, width, height).data;
    const pixels = new Uint32Array(rgba.buffer);
    // Keep the previous frame and replace only changed pixels, including
    // restoring the original poster wherever a particle has moved away.
    for (let i = 0; i < pixels.length; i++) {
      let color = base[i];
      if (pixels[i] !== poster[i]) {
        const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
        const key = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
        if (cache[key] === unchanged) cache[key] = nearestColorIndex(palette, [r, g, b]);
        color = cache[key];
      }
      delta[i] = frame && color === previous[i] ? unchanged : color;
      previous[i] = color;
    }
    encoder.writeFrame(delta, width, height, {
      palette: frame ? undefined : table, delay: delayMs, repeat: 0, dispose: 1,
      transparent: frame > 0, transparentIndex: unchanged,
    });
    if ((frame + 1) % 4 === 0) {
      progress(Math.round((frame + 1) * 100 / frameCount));
      // A signal is supplied in the main-thread fallback only.
      if (signal) await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  encoder.finish();
  return new Blob([encoder.bytes()], { type: "image/gif" });
}

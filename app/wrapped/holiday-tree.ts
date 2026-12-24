import type { WrappedProject } from "@/lib/farm-wrapped";
import { cardWidth } from "./card-format";
import { fade, ink, palette, projectEmblem } from "./poster-art";

export const firTexture = "/wrapped/kit/assets/fir.webp";

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, opacity: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.globalAlpha = opacity;
  ctx.beginPath();
  ctx.moveTo(0, -50);
  ctx.bezierCurveTo(5, -8, 6, -6, 40, 0);
  ctx.bezierCurveTo(6, 6, 5, 8, 0, 50);
  ctx.bezierCurveTo(-5, 8, -6, 6, -40, 0);
  ctx.bezierCurveTo(-6, -6, -5, -8, 0, -50);
  ctx.fill();
  ctx.restore();
}

const lights = [
  [625, 916, 26, 0.86], [972, 948, 34, 0.93], [663, 1042, 26, 0.85],
  [973, 1055, 42, 0.96], [591, 1163, 19, 0.95], [638, 1282, 40, 0.94],
  [375, 1648, 44, 0.88], [247, 1811, 23, 0.9], [97, 1865, 46, 0.8],
  [170, 1616, 15, 0.7], [957, 1380, 31, 1], [814, 1532, 55, 1],
  [598, 1741, 32, 0.9], [914, 1883, 41, 1],
] as const;

function paintFir(ctx: CanvasRenderingContext2D, tree: HTMLImageElement, height: number, top: number,
  accent: string, bounds: [number, number, number, number], mask: (art: CanvasRenderingContext2D) => void) {
  const layer = document.createElement("canvas");
  layer.width = cardWidth;
  layer.height = height;
  const art = layer.getContext("2d")!;
  art.fillStyle = "#000";
  art.fillRect(0, 0, cardWidth, height);
  art.drawImage(tree, ...bounds);

  // Tint the luminance of the supplied fir without tinting the card behind it.
  art.globalCompositeOperation = "multiply";
  const tint = art.createLinearGradient(0, top, 0, height);
  tint.addColorStop(0, ink);
  tint.addColorStop(0.16, accent);
  tint.addColorStop(1, accent);
  art.fillStyle = tint;
  art.fillRect(0, 0, cardWidth, height);

  mask(art);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  layer.width = 0;
}

type VolumeLabel = { labelX: number; labelY: number; span: number };

export function drawSummaryTree(ctx: CanvasRenderingContext2D, tree: HTMLImageElement, height: number, tip: number,
  labels: VolumeLabel[] = []) {
  const { accent } = palette.all;
  const cx = cardWidth / 2;
  // The first needles in the kit are at 49.8% across and 2.8% down the image.
  const w = 1260, h = (height - tip) * 1.68;
  paintFir(ctx, tree, height, tip, accent, [cx - w * 0.498, tip - h * 0.028, w, h], art => {
    // Thin only the branches behind the amounts. The background and grid stay intact.
    art.globalCompositeOperation = "destination-out";
    for (const { labelX, labelY, span } of labels) {
      if (labelY <= tip) continue;
      art.save();
      art.translate(labelX, labelY);
      art.scale(1, 0.36);
      const mask = art.createRadialGradient(0, 0, 0, 0, 0, span * 0.8);
      mask.addColorStop(0.54, "#000e");
      mask.addColorStop(1, "#0000");
      art.fillStyle = mask;
      art.fillRect(-span, -span, span * 2, span * 2);
      art.restore();
    }
  });
  fade(ctx, cx, tip, 184, accent, 0.22);

  ctx.save();
  ctx.fillStyle = accent;
  for (const [x, dy, size] of [[105, 231, 42], [947, 274, 34], [301, 310, 25],
    [729, 204, 32], [898, 424, 33], [341, 446, 42], [610, 377, 28]]) {
    if (labels.some(label => Math.abs(label.labelY - tip - dy) < 50 && Math.abs(label.labelX - x) < label.span / 2 + 24)) continue;
    sparkle(ctx, x, tip + dy, size, 0.92);
  }
  let seed = 2026;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 220; i++) {
    const x = 20 + random() * (cardWidth - 40), y = tip - 650 + random() * 1180;
    if (y < tip + 213 && Math.abs(x - cx) < 470) continue;
    ctx.globalAlpha = 0.22 + random() * 0.5;
    const size = 1.6 + random() * 4;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

// Keep the tree at its original proportions. A Story moves the tip up and
// crops the lowest branches rather than stretching the logo or type.
export function drawTree(ctx: CanvasRenderingContext2D, id: WrappedProject, symbol: HTMLImageElement,
  tree: HTMLImageElement, height: number, position: (y: number) => number) {
  const { accent } = palette[id];
  const top = position(1060);
  paintFir(ctx, tree, height, top, accent, [115, top - 50, 1380, 1560], art => {
    art.globalCompositeOperation = "destination-in";
    const mask = art.createLinearGradient(495, position(1120), 750, position(1260));
    mask.addColorStop(0, "#0000");
    mask.addColorStop(0.32, "#0006");
    mask.addColorStop(0.96, "#000");
    art.fillStyle = mask;
    art.fillRect(0, 0, cardWidth, height);
  });

  // Anchor every mark by its bottom edge to keep the gap above the fir constant.
  // Omni's wide base needs clearance from the stars on either side.
  const emblemHeight = id === "pacifica" ? 225 : id === "variational" ? 176 : 205;
  // The Robinhood feather rests on the end of its shaft, near its left edge.
  const cx = id === "lighter-rh" ? 875 : 802;
  const cy = top - 23 - emblemHeight / 2;
  fade(ctx, cx, cy, 248, accent, 0.135);
  projectEmblem(ctx, id, symbol, cx, cy, emblemHeight);

  ctx.save();
  ctx.fillStyle = accent;
  for (const [x, y, size, opacity] of lights) {
    const cy = position(y);
    if (cy + size / 2 < height) sparkle(ctx, x, cy, size, opacity);
  }
  // Fixed seed for repeatable previews, PNGs and ZIP entries.
  let seed = 479;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++) {
    const x = 20 + random() * 1040, y = position(885 + random() * 1150);
    if (Math.abs(x - cx) < 148 && Math.abs(y - cy) < 114) continue;
    if (x < 575 && y < position(1565)) continue;
    ctx.globalAlpha = 0.19 + random() * 0.59;
    const size = 1.6 + random() * 4;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

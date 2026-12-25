import type { WrappedProject } from "@/lib/farm-wrapped";
import { cardWidth } from "./card-format";
import { fade, ink, palette, projectEmblem, summaryGradient, type SummaryTheme } from "./poster-art";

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

function paintFir(ctx: CanvasRenderingContext2D, tree: HTMLImageElement, width: number, height: number, tint: CanvasGradient,
  bounds: [number, number, number, number], mask?: (art: CanvasRenderingContext2D) => void) {
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const art = layer.getContext("2d")!;
  art.fillStyle = "#000";
  art.fillRect(0, 0, width, height);
  art.drawImage(tree, ...bounds);

  // Tint the luminance of the supplied fir without tinting the card behind it.
  art.globalCompositeOperation = "multiply";
  art.fillStyle = tint;
  art.fillRect(0, 0, width, height);

  mask?.(art);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  layer.width = 0;
}

export function drawSummaryTree(ctx: CanvasRenderingContext2D, tree: HTMLImageElement, height: number, footerTop: number,
  theme: SummaryTheme, labels: { x: number; labelY: number }[]) {
  // The chart canvas is flush with the right edge in both formats.
  const cx = cardWidth - 112;
  let tip = footerTop - (footerTop === height ? 338 : 400);
  // Allow 90px from each label's center for the amount and padding. The
  // upper branches spread about two pixels outward per three pixels down.
  for (const { x, labelY } of labels) {
    const clearance = Math.max(0, cx - x - 90);
    tip = Math.max(tip, labelY + 36 - clearance * 1.5);
  }
  // The first needles are at 49.8% across and 2.8% down the kit texture.
  const h = 1080, w = h * tree.naturalWidth / tree.naturalHeight;
  const tint = summaryGradient(ctx, theme, cx - 265, cx + 265);
  paintFir(ctx, tree, cardWidth, height, tint, [cx - w * 0.498, tip - h * 0.028, w, h]);
  fade(ctx, cx, tip, 184, theme.accent, 0.22);

  ctx.save();
  ctx.fillStyle = tint;
  for (const [x, dy, size] of [[105, 231, 42], [947, 274, 34], [301, 310, 25],
    [729, 204, 32], [898, 424, 33], [341, 446, 42], [610, 377, 28]]) {
    if (tip + dy + size / 2 < footerTop) sparkle(ctx, x, tip + dy, size, 0.92);
  }
  let seed = 2026;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 220; i++) {
    const x = 20 + random() * (cardWidth - 40), y = tip - 650 + random() * 1180;
    if (y < tip + 213 && Math.abs(x - cardWidth / 2) < 470) continue;
    ctx.globalAlpha = 0.22 + random() * 0.5;
    const size = 1.6 + random() * 4;
    if (y + size < footerTop) ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

export function drawTree(ctx: CanvasRenderingContext2D, id: WrappedProject, symbol: HTMLImageElement,
  tree: HTMLImageElement, width: number, height: number, top: number) {
  const { accent } = palette[id];
  const landscape = width > height;
  const axis = landscape ? width - 465 : 802;
  const offset = axis - 802;
  const tint = ctx.createLinearGradient(0, top, 0, height);
  tint.addColorStop(0, ink);
  tint.addColorStop(0.16, accent);
  tint.addColorStop(1, accent);
  const h = 1560;
  const w = landscape ? h * tree.naturalWidth / tree.naturalHeight : 1380;
  paintFir(ctx, tree, width, height, tint, [axis - w * 0.498, top - 50, w, h], art => {
    art.globalCompositeOperation = "destination-in";
    const mask = landscape ? art.createLinearGradient(1000, 0, 1230, 0)
      : art.createLinearGradient(495, top + 60, 750, top + 200);
    mask.addColorStop(0, "#0000");
    mask.addColorStop(0.32, "#0006");
    mask.addColorStop(0.96, "#000");
    art.fillStyle = mask;
    art.fillRect(0, 0, width, height);
  });

  // Anchor every mark by its bottom edge to keep the gap above the fir constant.
  // Omni's wide base needs clearance from the stars on either side.
  const emblemHeight = id === "pacifica" ? 225 : id === "variational" ? 176 : 205;
  // The Robinhood feather rests on the end of its shaft, near its left edge.
  const cx = axis + (id === "lighter-rh" ? 73 : 0);
  const cy = top - 23 - emblemHeight / 2;
  fade(ctx, cx, cy, 248, accent, 0.135);
  projectEmblem(ctx, id, symbol, cx, cy, emblemHeight);

  ctx.save();
  ctx.fillStyle = accent;
  for (const [x, y, size, opacity] of lights) {
    const cy = top + y - 1060;
    if (landscape && x + offset < 1055) continue;
    if (cy + size / 2 < height) sparkle(ctx, x + offset, cy, size, opacity);
  }
  // Fixed seed for repeatable previews, PNGs and ZIP entries.
  let seed = 479;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++) {
    const x = landscape ? 1050 + random() * (width - 1070) : 20 + random() * 1040;
    const y = top - 175 + random() * 1150;
    if (Math.abs(x - cx) < 148 && Math.abs(y - cy) < 114) continue;
    if (x < 575 && y < top + 505) continue;
    ctx.globalAlpha = 0.19 + random() * 0.59;
    const size = 1.6 + random() * 4;
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();
}

import type { ProjectStats } from "@/lib/farm-wrapped";
import { cardHeight, cardWidth, hasVolume, type Logo } from "./card-format";
import { drawSummaryTree } from "./holiday-tree";
import { fade, left, logoColors, palette, right } from "./poster-art";

export function volumeAxes(items: ProjectStats[]) {
  const max = Math.max(0, ...items.map(item => Number(item.volume)));
  return items.map((item, i) => {
    const angle = i * Math.PI * 2 / items.length - Math.PI / 2;
    return {
      id: item.id, dx: Math.cos(angle), dy: Math.sin(angle),
      ratio: !hasVolume(item) ? null : max ? Number(item.volume) / max : 0,
    };
  });
}

// Align the outermost badges with the margins of the headline and footer.
export function roseLayout(items: ProjectStats[], height = cardHeight) {
  const axes = volumeAxes(items);
  const cx = cardWidth / 2, cy = 1110 * height / cardHeight;
  const diameter = 112;
  const orbit = cx - left - diameter / 2 - 2; // Allow for the badge outline.
  const radius = orbit - diameter / 2 - 32;
  // A vertex meets the tree for an even number of axes, an edge for an odd number.
  const bottom = Math.max(...axes.map(axis => axis.dy));
  return {
    cx, cy, diameter, radius, tip: cy + radius * bottom,
    axes: axes.map(axis => ({ ...axis, x: cx + axis.dx * orbit, y: cy + axis.dy * orbit })),
  };
}

export function drawVolumeRose(ctx: CanvasRenderingContext2D, items: ProjectStats[], logo: Logo,
  height: number, tree: HTMLImageElement | null) {
  const { axes, cx, cy, diameter, radius, tip } = roseLayout(items, height);

  // A fee-only manual entry has no volume. Use bars so a missing amount
  // cannot read as a zero or interrupt the line between two known amounts.
  if (axes.some(axis => axis.ratio === null)) {
    const step = 700 / axes.length;
    const size = Math.min(154, step * 0.72);
    const barX = left + size + 52;
    if (tree) drawSummaryTree(ctx, tree, height, cy + 375);
    axes.forEach(({ id, ratio }, i) => {
      const y = cy + (i - (axes.length - 1) / 2) * step;
      logo(i, left + size / 2, y, size, true);
      const color = logoColors[id];
      if (ratio === null) {
        ctx.fillStyle = color + "88";
        ctx.fillRect(barX, y - 2, 30, 4);
        return;
      }
      ctx.fillStyle = color + "22";
      ctx.fillRect(barX, y - 4, right - barX, 8);
      ctx.fillStyle = color;
      ctx.fillRect(barX, y - 4, ratio * (right - barX), 8);
    });
    return;
  }

  function polygon(scale?: number) {
    ctx.beginPath();
    axes.forEach(({ dx, dy, ratio }, i) => {
      const r = radius * (scale ?? ratio ?? 0);
      if (i === 0) ctx.moveTo(cx + dx * r, cy + dy * r);
      else ctx.lineTo(cx + dx * r, cy + dy * r);
    });
    ctx.closePath();
  }

  if (tree) drawSummaryTree(ctx, tree, height, tip);
  ctx.save();
  ctx.lineJoin = "round";
  fade(ctx, cx, cy, radius * 1.55, "#3899ff", 0.25);
  for (let ring = 1; ring <= 5; ring++) {
    polygon(ring / 5);
    ctx.strokeStyle = palette.all.accent + (ring === 5 ? "ac" : "64");
    ctx.lineWidth = ring === 5 ? 1.8 : 1.1;
    ctx.stroke();
  }
  ctx.strokeStyle = palette.all.accent + "6e";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const { dx, dy } of axes) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * radius, cy + dy * radius);
  }
  ctx.stroke();

  polygon();
  const fill = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
  fill.addColorStop(0, "#a6e0ffb3");
  fill.addColorStop(1, "#3475ff6b");
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = "#60b5ff";
  ctx.shadowBlur = 12;
  ctx.strokeStyle = "#baecff";
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  axes.forEach(({ x, y }, i) => logo(i, x, y, diameter, true));
}

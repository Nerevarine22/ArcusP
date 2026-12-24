import type { ProjectStats } from "@/lib/farm-wrapped";
import { cardHeight, cardWidth, hasVolume, volumeLabel, type Logo } from "./card-format";
import { drawSummaryTree } from "./holiday-tree";
import { fade, left, logoColors, palette, right } from "./poster-art";

export function volumeAxes(items: ProjectStats[]) {
  const max = Math.max(0, ...items.map(item => Number(item.volume)));
  return items.map((item, i) => {
    const angle = i * Math.PI * 2 / items.length - Math.PI / 2;
    return {
      id: item.id, dx: Math.cos(angle), dy: Math.sin(angle),
      value: hasVolume(item) ? volumeLabel(item.volume, true) : "—",
      ratio: !hasVolume(item) ? null : max ? Number(item.volume) / max : 0,
    };
  });
}

// Keep the logos and their amounts on the same centerline. Place the text
// outside the grid, above the upper badges and below the remaining ones.
export function roseLayout(items: ProjectStats[], height = cardHeight) {
  const axes = volumeAxes(items);
  const cx = cardWidth / 2, cy = 1110 * height / cardHeight + 28;
  const diameter = 96, labelWidth = 144;
  const orbit = cx - left - labelWidth / 2;
  const radius = orbit - diameter / 2 - 26;
  // A vertex meets the tree for an even number of axes, an edge for an odd number.
  const bottom = Math.max(...axes.map(axis => axis.dy));
  return {
    cx, cy, diameter, radius, labelWidth, tip: cy + radius * bottom,
    axes: axes.map(axis => {
      const y = cy + axis.dy * orbit;
      return { ...axis, x: cx + axis.dx * orbit, y, labelY: y + (axis.dy < -0.01 ? -82 : 82) };
    }),
  };
}

type Label = (value: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign) => void;

export function drawVolumeRose(ctx: CanvasRenderingContext2D, items: ProjectStats[], logo: Logo,
  text: Label, height: number, tree: HTMLImageElement | null) {
  const { axes, cx, cy, diameter, radius, labelWidth, tip } = roseLayout(items, height);

  // A fee-only manual entry has no volume. Use bars so a missing amount
  // cannot read as a zero or interrupt the line between two known amounts.
  if (axes.some(axis => axis.ratio === null)) {
    const step = 700 / axes.length;
    const size = Math.min(154, step * 0.72);
    const barX = left + size + 52;
    if (tree) drawSummaryTree(ctx, tree, height, cy + 375);
    const barWidth = right - barX - labelWidth - 40;
    axes.forEach(({ id, ratio, value }, i) => {
      const y = cy + (i - (axes.length - 1) / 2) * step;
      logo(i, left + size / 2, y, size, true);
      const color = logoColors[id];
      text(value, right, y, 36, labelWidth, color, "right");
      if (ratio === null) return;
      ctx.fillStyle = color + "22";
      ctx.fillRect(barX, y - 4, barWidth, 8);
      ctx.fillStyle = color;
      ctx.fillRect(barX, y - 4, ratio * barWidth, 8);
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

  if (tree) drawSummaryTree(ctx, tree, height, tip, axes);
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

  axes.forEach(({ id, value, x, y, labelY }, i) => {
    logo(i, x, y, diameter, true);
    text(value, x, labelY, 36, labelWidth, logoColors[id], "center");
  });
}

import type { ProjectStats } from "@/lib/farm-wrapped";
import { cardHeight, cardWidth, hasVolume, volumeLabel, type Logo } from "./card-format";
import { drawSummaryTree } from "./holiday-tree";
import { dot, fade, left, logoColors, palette } from "./poster-art";

export function volumeAxes(items: ProjectStats[]) {
  const max = Math.max(0, ...items.map(item => Number(item.volume)));
  return items.map((item, i) => {
    const angle = i * Math.PI * 2 / items.length - Math.PI / 2;
    return {
      id: item.id, dx: Math.cos(angle), dy: Math.sin(angle),
      value: hasVolume(item) ? volumeLabel(item.volume) : "—",
      ratio: !hasVolume(item) ? null : max ? Number(item.volume) / max : 0,
    };
  });
}

// Keep the emblems on a circle. Only the value markers scale with trading volume.
export function roseLayout(items: ProjectStats[], height = cardHeight) {
  const axes = volumeAxes(items);
  const dense = axes.length > 8;
  const orbit = dense ? 337 : 321;
  const radius = orbit - 96;
  // Spread amounts horizontally on dense charts so they clear the next badge.
  // Leave a gap between adjacent labels near the top and bottom of the circle.
  const labelRadius = dense ? 379 : orbit;
  const offset = dense ? 86 : 93;
  const labelWidth = dense ? labelRadius * Math.sin(2 * Math.PI / axes.length) - 24
    : axes.length > 6 ? 2 * orbit * Math.sin(Math.PI / axes.length) - 24 : 305;
  const cx = cardWidth / 2, cy = 1110 * height / cardHeight;
  // A vertex meets the tree for an even number of axes, an edge for an odd number.
  const bottom = Math.max(...axes.map(axis => axis.dy));
  return {
    cx, cy, radius, tip: cy + radius * bottom,
    axes: axes.map(axis => {
      const x = cx + axis.dx * orbit, y = cy + axis.dy * orbit;
      const labelX = cx + axis.dx * labelRadius;
      const span = Math.min(labelWidth, 2 * (Math.min(labelX, cardWidth - labelX) - left));
      return { ...axis, x, y, span, labelX, labelY: y + (axis.dy < -0.01 ? -offset : offset) };
    }),
  };
}

type Label = (value: string, x: number, y: number, size: number, width: number,
  color?: string, align?: CanvasTextAlign) => void;

export function drawVolumeRose(ctx: CanvasRenderingContext2D, items: ProjectStats[], logo: Logo, text: Label,
  height: number, tree: HTMLImageElement | null) {
  const { axes, cx, cy, radius, tip } = roseLayout(items, height);
  const visible = axes.filter(axis => axis.ratio !== null);
  const complete = visible.length === axes.length;

  if (visible.length < 3) {
    // A point or a line cannot enclose a radar chart. Use the same linear scale for bars.
    const pair = axes.length === 2;
    const step = 700 / axes.length;
    const barWidth = pair ? 370 : 590;
    if (tree) drawSummaryTree(ctx, tree, height, cy + (pair ? 112 : 375));
    axes.forEach(({ id, ratio, value }, i) => {
      const color = logoColors[id];
      const x = pair ? cx + (i === 0 ? -245 : 245) : 220;
      const y = pair ? cy - 135 : cy + (i - (axes.length - 1) / 2) * step;
      const barX = pair ? x - barWidth / 2 : 365;
      const barY = pair ? cy + 110 : y + 35;
      if (pair) {
        logo(i, x, y, 218, true);
        text(value, x, cy + 45, 69, barWidth, color, "center");
      } else {
        logo(i, x, y, Math.min(172, step * 0.7), true);
        text(value, barX, y - (ratio === null ? 0 : 22), step * 0.39, barWidth, color, "left");
      }
      if (ratio === null) return;
      ctx.fillStyle = color + "22";
      ctx.fillRect(barX, barY, barWidth, 14);
      ctx.fillStyle = color;
      ctx.fillRect(barX, barY, ratio * barWidth, 14);
    });
    return;
  }

  function path(scale?: number) {
    ctx.beginPath();
    for (let i = 0; i <= axes.length; i++) {
      const { dx, dy, ratio } = axes[i % axes.length];
      const r = radius * (scale ?? ratio ?? 0);
      const x = cx + r * dx, y = cy + r * dy;
      if (!i || (scale === undefined && (ratio === null || axes[i - 1].ratio === null))) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }

  if (tree) drawSummaryTree(ctx, tree, height, tip, axes);
  ctx.save();
  ctx.lineJoin = "round";
  fade(ctx, cx, cy, radius * 1.67, "#3899ff", 0.31);
  for (let ring = 1; ring <= 5; ring++) {
    path(ring / 5);
    ctx.strokeStyle = palette.all.accent + (ring === 5 ? "ac" : "59");
    ctx.lineWidth = ring === 5 ? 3 : 2;
    ctx.stroke();
  }
  ctx.strokeStyle = palette.all.accent + "68";
  ctx.lineWidth = 2;
  for (const { dx, dy } of axes) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * radius, cy + dy * radius);
    ctx.stroke();
  }
  path();
  if (complete) {
    const fill = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
    fill.addColorStop(0, "#a6e0ffb3");
    fill.addColorStop(1, "#3475ff6b");
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.shadowColor = "#60b5ff";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = "#baecff";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();

  axes.forEach(({ id, dx, dy, ratio, value, x, y, labelX, labelY, span }, i) => {
    const color = logoColors[id];
    if (ratio !== null) {
      const vx = cx + dx * radius * ratio, vy = cy + dy * radius * ratio;
      dot(ctx, vx, vy, 21, palette.all.base);
      dot(ctx, vx, vy, 16, color);
    }
    logo(i, x, y, 110, true);
    text(value, labelX, labelY, 46, span, color, "center");
  });
}

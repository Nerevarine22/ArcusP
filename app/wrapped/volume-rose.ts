import { projectNames, type ProjectStats } from "@/lib/farm-wrapped";
import { cardHeight, cardWidth, hasVolume, marketRows, volumeLabel, type Logo, type SymbolId } from "./card-format";
import { drawSummaryTree } from "./holiday-tree";
import { contentCenterY, fade, left, logoColors, right, summaryGradient, type SummaryTheme } from "./poster-art";

export function volumeAxes(items: ProjectStats[]) {
  const entries: { id: SymbolId; name: string; volume: string | null; value: string }[] = [];
  for (const item of items) {
    if (item.hyperliquidVolumes) {
      // Replace the aggregate on the chart only. Keep native between the two HIP-3 markets.
      const [native, io, xyz] = marketRows(item, true);
      for (const { key, name, volume, value } of [io, native, xyz]) {
        entries.push({ id: key === "native" ? "entropy" : key, name: key === "native" ? "Hyperliquid native" : name,
          volume, value });
      }
    } else {
      const volume = hasVolume(item) ? item.volume : null;
      entries.push({ id: item.id, name: projectNames[item.id], volume,
        value: volume === null ? "—" : volumeLabel(volume, true) });
    }
  }
  const max = Math.max(0, ...entries.map(entry => Number(entry.volume)));
  return entries.map((entry, i) => {
    const angle = i * Math.PI * 2 / entries.length - Math.PI / 2;
    return {
      ...entry, dx: Math.cos(angle), dy: Math.sin(angle),
      ratio: entry.volume === null ? null : max ? Number(entry.volume) / max : 0,
    };
  });
}

// Keep the logos and their amounts on the same centerline. Place the text
// outside the grid, above the upper badges and below the remaining ones.
export function roseLayout(items: ProjectStats[], height = cardHeight) {
  const axes = volumeAxes(items);
  const cx = cardWidth / 2;
  const bars = axes.some(axis => axis.ratio === null);
  const dense = axes.length >= 14;
  const diameter = dense ? 92 : 96, labelWidth = 144;
  const offset = diameter / 2 + (dense ? 32 : 34);
  const orbit = cx - left - labelWidth / 2;
  const radius = orbit - diameter / 2 - 26;
  const bottom = axes.length ? Math.max(...axes.map(axis => axis.dy)) : 1;
  // Center the outer amounts below the header. With odd counts the lowest
  // two labels sit above the bottom of the orbit. Bars are already symmetric.
  const cy = height === cardHeight ? 1138 : contentCenterY(height) + (bars ? 0 : orbit * (1 - bottom) / 2);
  return {
    cx, cy, bars, diameter, radius, labelWidth,
    axes: axes.map(axis => {
      const y = cy + axis.dy * orbit;
      return { ...axis, x: cx + axis.dx * orbit, y, labelY: y + (axis.dy < -0.01 ? -offset : offset) };
    }),
  };
}

type Label = (value: string, x: number, y: number, size: number, width: number, color: string, align: CanvasTextAlign) => void;

export function drawVolumeRose(ctx: CanvasRenderingContext2D, items: ProjectStats[], logo: Logo,
  text: Label, height: number, tree: HTMLImageElement | null, theme: SummaryTheme, footerTop = height) {
  const { axes, cx, cy, bars, diameter, radius, labelWidth } = roseLayout(items, height);

  // A fee-only manual entry has no volume. Use bars so a missing amount
  // cannot read as a zero or interrupt the line between two known amounts.
  if (bars) {
    const step = 700 / axes.length;
    const size = Math.min(154, step * 0.72);
    const barX = left + size + 52;
    const lastY = cy + (axes.length - 1) * step / 2;
    if (tree) drawSummaryTree(ctx, tree, height, footerTop, theme, [{ x: right, labelY: lastY }]);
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

  if (tree) drawSummaryTree(ctx, tree, height, footerTop, theme, axes);
  ctx.save();
  ctx.lineJoin = "round";
  const grid = summaryGradient(ctx, theme, cx - radius, cx + radius, "65");
  fade(ctx, cx, cy, radius * 1.55, theme.lights[1], 0.17);
  for (let ring = 1; ring <= 5; ring++) {
    polygon(ring / 5);
    ctx.strokeStyle = ring === 5 ? summaryGradient(ctx, theme, cx - radius, cx + radius, "bc") : grid;
    ctx.lineWidth = ring === 5 ? 1.8 : 1.1;
    ctx.stroke();
  }
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (const { dx, dy } of axes) {
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx * radius, cy + dy * radius);
  }
  ctx.stroke();

  polygon();
  const fill = ctx.createLinearGradient(cx - radius * 0.65, cy - radius * 0.4, cx + radius * 0.65, cy + radius * 0.4);
  fill.addColorStop(0, theme.stops[0] + "b0");
  fill.addColorStop(0.5, theme.lights[1] + "92");
  fill.addColorStop(1, theme.stops[2] + "b0");
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = theme.stops[1];
  ctx.shadowBlur = 15;
  ctx.strokeStyle = summaryGradient(ctx, theme, cx - radius * 0.7, cx + radius * 0.7);
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.restore();

  axes.forEach(({ id, value, x, y, labelY }, i) => {
    logo(i, x, y, diameter, true);
    text(value, x, labelY, 36, labelWidth, logoColors[id], "center");
  });
}

import type { CardId, WrappedReport } from "@/lib/farm-wrapped";
import { type Logo, cardHeight, cardTitle, feeLabel, volumeLabel } from "./card-format";

export function drawSummary(
  ctx: CanvasRenderingContext2D, report: WrappedReport, logo: Logo, colors: Record<CardId, string>,
  note: string, year: HTMLImageElement | null,
) {
  function glow(x: number, y: number, radius: number, color: string) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + "00");
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function text(value: string, y: number, size: number, color: string | CanvasGradient, tracking: number) {
    // Scale the type and tracking together so long totals keep their proportions.
    function setSize(px: number) {
      ctx.font = "700 " + px + "px Satoshi, sans-serif";
      ctx.letterSpacing = px * tracking + "px";
    }
    setSize(size);
    const width = ctx.measureText(value).width;
    if (width > 962) setSize(size * 962 / width);
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.fillText(value, 540, y, 966);
  }

  function hairline(y: number, width: number, color: string) {
    const edge = (1080 - width) / 2;
    const line = ctx.createLinearGradient(edge, 0, 1080 - edge, 0);
    line.addColorStop(0, "#b297ff00");
    line.addColorStop(0.5, color);
    line.addColorStop(1, "#b297ff00");
    ctx.fillStyle = line;
    ctx.fillRect(edge, y, width, 2);
  }

  function medallion(index: number, x: number, y: number, r: number) {
    const id = report.projects[index].id;
    const tint = colors[id];
    glow(x, y, r * 1.8, tint + "28");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    const glass = ctx.createLinearGradient(x - r * 0.55, y - r, x + r * 0.55, y + r);
    glass.addColorStop(0, "#595572");
    glass.addColorStop(0.3, "#242236");
    glass.addColorStop(0.65, "#0b0914");
    glass.addColorStop(1, "#332d4b");
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.save();
    ctx.clip();
    glow(x - r * 0.2, y + r * 0.86, r * 1.72, tint + "30");
    ctx.restore();
    const rim = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    rim.addColorStop(0, tint);
    rim.addColorStop(0.2, "#ffffffdc");
    rim.addColorStop(0.45, "#efecff30");
    rim.addColorStop(0.76, tint + "6b");
    rim.addColorStop(1, "#fff");
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    logo(index, x, y, r * (id === "arcus" || id === "bulk" ? 1.86 : 1.72), true);
  }

  ctx.fillStyle = "#06050d";
  ctx.fillRect(0, 0, 1080, cardHeight);
  glow(82, 420, 525, "#5338bd49");
  glow(935, 170, 525, "#8445fb3b");
  glow(540, 427, 500, "#663ae237");
  glow(540, 1780, 760, "#42207982");
  // Fixed positions keep the exported sky identical to the preview.
  for (let i = 1; i <= 145; i++) {
    const x = (i * 677) % 1080, y = (i * i * 13 + 57) % 629;
    const size = i % 5 === 0 ? 2.8 : 1.7;
    ctx.fillStyle = i % 7 === 0 ? "#eee5ffbd" : "#b6abff5c";
    ctx.fillRect(x, y, size, size);
  }

  if (year) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(year, 24, 192, 1032, 688);
    ctx.restore();
  } else {
    text("2026", 524, 345, "#cfbaff", -0.055);
  }
  text(cardTitle, 133, 66, "#faf8ff", -0.045);
  if (note) text(note, 216, 31, "#cec9df", 0);
  text("TOTAL TRADING VOLUME", 1040, 37, "#d4c7fc", 0.105);
  const foil = ctx.createLinearGradient(500, 1127, 523, 1293);
  foil.addColorStop(0, "#ffffff");
  foil.addColorStop(0.44, "#f7f4ff");
  foil.addColorStop(1, "#bea4ff");
  text(volumeLabel(report.total.volume), 1200, 164, foil, -0.033);
  text("Total fees paid  " + feeLabel(report.total.feesPaid), 1380, 44, "#ede6ff", -0.02);

  const count = report.projects.length;
  const gap = Math.min(196, 970 / count);
  const radius = Math.min(84, gap * 0.424);
  hairline(1720, 1060, "#cab1ff99");
  for (let i = 0; i < count; i++) {
    medallion(i, 540 + (i - (count - 1) / 2) * gap, 1720, radius);
  }

}

import type { CardId, WrappedProject } from "@/lib/farm-wrapped";
import { cardWidth } from "./card-format";

type Palette = { base: string; glow: string; accent: string };
export const palette: Record<CardId, Palette> = {
  all:         { base: "#061321", glow: "#174575", accent: "#9cd4ff" },
  entropy:     { base: "#031719", glow: "#0c5956", accent: "#83fbe2" },
  arcus:       { base: "#0b1712", glow: "#4d481f", accent: "#ffde94" },
  txflow:      { base: "#081610", glow: "#265c24", accent: "#a3fc78" },
  risex:       { base: "#021610", glow: "#045a39", accent: "#38f4a4" },
  bulk:        { base: "#1c110e", glow: "#773716", accent: "#ffb270" },
  pacifica:    { base: "#031326", glow: "#105182", accent: "#71dcff" },
  lighter:     { base: "#0d0c1b", glow: "#554492", accent: "#e0d6ff" },
  "lighter-rh": { base: "#0d1406", glow: "#445e10", accent: "#c3f53c" },
  extended:    { base: "#091b19", glow: "#165445", accent: "#99ffc4" },
  variational: { base: "#091329", glow: "#2c457f", accent: "#93adff" },
  nado:        { base: "#1b0911", glow: "#79213d", accent: "#ff807c" },
  ondo:        { base: "#050c1b", glow: "#203e85", accent: "#dce8ff" },
};

export const logoColors = Object.fromEntries(
  Object.entries(palette).map(([id, theme]) => [id, theme.accent]),
) as Record<CardId, string>;

export const left = 76, right = cardWidth - left, width = right - left;
export const ink = "#f5f8f2";

export function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function fade(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, opacity: number) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color + "00");
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

// The kit's snowflake and dot-matrix year stay at the same size in both formats.
export const year = [
  [14, 17, 1, 2, 4, 8, 31],
  [14, 17, 17, 17, 17, 17, 14],
  [14, 17, 1, 2, 4, 8, 31],
  [7, 8, 16, 30, 17, 17, 14],
];

export function drawBackdrop(ctx: CanvasRenderingContext2D, theme: Palette, height: number) {
  const { base, glow, accent } = theme;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, cardWidth, height);
  fade(ctx, 830, height * 0.73, 830, glow, 0.51);
  fade(ctx, 80, 20, 710, glow, 0.19);

  ctx.save();
  ctx.translate(104, 109);
  ctx.strokeStyle = accent;
  ctx.lineCap = "square";
  ctx.lineWidth = 4.5;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -29);
    ctx.moveTo(-8, -22);
    ctx.lineTo(0, -14);
    ctx.lineTo(8, -22);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = accent;
  year.forEach((digit, index) => digit.forEach((bits, row) => {
    for (let col = 0; col < 5; col++) {
      if (bits & (16 >> col)) ctx.fillRect(right - 167 + index * 44 + col * 7.3, 85 + row * 7.3, 6, 6);
    }
  }));
}

// The first three marks are the transparent PNGs in the kit. For the other
// venues the bounds refer to the original SVG viewBox or PNG dimensions.
export const kitMarks: Partial<Record<WrappedProject, string>> = {
  arcus: "/wrapped/kit/assets/arcus.png",
  entropy: "/wrapped/kit/assets/hyperliquid.png",
  txflow: "/wrapped/kit/assets/txflow.png",
};
type Bounds = [width: number, height: number, x: number, y: number, markWidth: number, markHeight: number];
const bounds: Record<WrappedProject, Bounds> = {
  arcus:       [203, 203, 0, 1, 202, 202],
  entropy:     [275, 203, 0, 1, 274, 202],
  txflow:      [209, 204, 1, 1, 206, 202],
  risex:       [48, 48, 4, 6, 40, 35.52],
  bulk:        [17, 17, 0.71, 0, 16, 16],
  pacifica:    [192, 192, 0, 0, 192, 192],
  lighter:     [14, 26, 0, 0.502, 13.8, 24.996],
  "lighter-rh": [32, 42, 0, 0, 32, 42],
  extended:    [64, 64, 6.615, 6.615, 50, 50],
  variational: [35, 24, 0, 0, 35, 24],
  nado:        [186, 188, 0, 0, 185.4, 188],
  ondo:        [28, 28, 0, 0, 28, 28],
};

// Each source has different padding. Keep the center of the visible mark
// aligned with the treetop or with the center of the circular badge.
function markLayer(id: WrappedProject, symbol: HTMLImageElement, scale: number, color: string, frame?: number) {
  const [sourceW, sourceH, x, y, markW, markH] = bounds[id];
  const centerX = (x + markW / 2) * scale;
  const centerY = (y + markH / 2) * scale;
  const icon = document.createElement("canvas");
  icon.width = frame ?? Math.ceil(sourceW * scale);
  icon.height = frame ?? Math.ceil(sourceH * scale);
  const mask = icon.getContext("2d")!;
  mask.drawImage(symbol, frame ? frame / 2 - centerX : 0, frame ? frame / 2 - centerY : 0, sourceW * scale, sourceH * scale);
  mask.globalCompositeOperation = "source-in";
  mask.fillStyle = color;
  mask.fillRect(0, 0, icon.width, icon.height);
  return { icon, mask, centerX, centerY };
}

export function projectEmblem(ctx: CanvasRenderingContext2D, id: WrappedProject, symbol: HTMLImageElement,
  cx: number, cy: number, height: number) {
  const { icon, centerX, centerY } = markLayer(id, symbol, height / bounds[id][5], palette[id].accent);
  ctx.drawImage(icon, cx - centerX, cy - centerY);
}

// Wide and round marks can fill more of the disc without touching its rim.
const badgeFill: Partial<Record<WrappedProject, number>> = {
  arcus: 0.62, txflow: 0.62, entropy: 0.76, variational: 0.76, pacifica: 0.7, ondo: 0.7, bulk: 0.7,
  lighter: 0.71, "lighter-rh": 0.71,
};

export function projectBadge(ctx: CanvasRenderingContext2D, id: WrappedProject, symbol: HTMLImageElement,
  cx: number, cy: number, diameter: number, outlined: boolean) {
  const [, , , , markW, markH] = bounds[id];
  const size = Math.round(diameter) + (outlined ? 4 : 0);
  const frame = size * 4;
  const scale = diameter * 4 * (badgeFill[id] ?? 0.65) / Math.max(markW, markH);
  const color = id === "arcus" ? "#1e3b25" : id === "bulk" ? "#1b1a14" : palette[id].accent;
  const base = id === "arcus" ? "#f3e6bc" : id === "bulk" ? "#f2bc70" : outlined ? palette[id].base : "#ffffff20";
  const { icon, mask } = markLayer(id, symbol, scale, color, frame);
  const center = frame / 2;
  mask.globalCompositeOperation = "destination-over";
  dot(mask, center, center, center - (outlined ? 8 : 0), base);
  if (outlined) dot(mask, center, center, center, palette[id].accent + "ae");

  // Halve twice so even a bilinear canvas samples all sixteen subpixels of
  // both the symbol and its rim. Only the badge needs the larger bitmap.
  const half = document.createElement("canvas");
  half.width = half.height = size * 2;
  half.getContext("2d")!.drawImage(icon, 0, 0, half.width, half.height);
  ctx.drawImage(half, Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
  icon.width = half.width = 0;
}

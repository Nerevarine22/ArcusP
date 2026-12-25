import type { WrappedProject } from "@/lib/farm-wrapped";
import { cardHeight, cardWidth, type SymbolId } from "./card-format";

type Palette = { base: string; glow: string; accent: string };
export const palette: Record<SymbolId | "all", Palette> = {
  all:         { base: "#061321", glow: "#174575", accent: "#9cd4ff" },
  entropy:     { base: "#031719", glow: "#0c5956", accent: "#83fbe2" },
  io:          { base: "#181b19", glow: "#43575c", accent: "#f2f1f0" },
  xyz:         { base: "#211c12", glow: "#735820", accent: "#ffc64a" },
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
) as Record<keyof typeof palette, string>;

export const left = 76, right = cardWidth - left, width = right - left;
export const ink = "#f5f8f2";
export const headerRuleY = 193, ruleThickness = 1.8;

export function contentCenterY(height: number) {
  return (headerRuleY + ruleThickness + height) / 2;
}

// Light stops keep the text and fine lines legible. The richer colors light
// the sky and fill the volume chart without changing the exchange marks.
export type SummaryTheme = Palette & {
  stops: readonly [string, string, string];
  lights: readonly [string, string, string];
  print?: { ink: string; muted: string; light: boolean };
};

function printTheme(base: string, accent: string, foreground: string, muted: string, light = false): SummaryTheme {
  return {
    base, accent, glow: accent, stops: [accent, accent, accent], lights: [accent, accent, accent],
    print: { ink: foreground, muted, light },
  };
}

export const summaryThemes = {
  Gold: printTheme("#191715", "#f5ce84", "#fcf7ed", "#d5c7b1"),
  "Graphite Mint": printTheme("#151a19", "#90e9bf", "#f4faf7", "#bfd2c9"),
  "Arctic Blue": printTheme("#0c1929", "#89d7ff", "#f5faff", "#c0d2e4"),
  Lilac: printTheme("#1c1826", "#c8a8fa", "#faf6ff", "#dbcee9"),
  "Paper Cobalt": printTheme("#f1f1ef", "#344fa4", "#112031", "#435061", true),
  Aurora: { ...palette.all, stops: ["#72f5d9", "#88d6ff", "#c9a6ff"], lights: ["#00deb9", "#166dff", "#944bff"] },
  Sunset: { base: "#1c0d18", glow: "#833749", accent: "#ffbd91",
    stops: ["#ffdc8a", "#ff9c79", "#ff94c4"], lights: ["#ff961d", "#ff5234", "#fa287d"] },
  Pine: { base: "#041914", glow: "#165947", accent: "#96efc5",
    stops: ["#76f2da", "#a5f6a0", "#ffe3a0"], lights: ["#00d8ad", "#10bf61", "#e7aa25"] },
  Violet: { base: "#120b27", glow: "#50357e", accent: "#d5b6ff",
    stops: ["#b4baff", "#dd9bff", "#ff9ae6"], lights: ["#635bff", "#b136ff", "#ff33a2"] },
} as const satisfies Record<string, SummaryTheme>;
export type SummaryColor = keyof typeof summaryThemes;
export const defaultSummaryColor: SummaryColor = "Gold";

export function summaryGradient(ctx: CanvasRenderingContext2D, theme: SummaryTheme, from: number, to: number, alpha = "") {
  const gradient = ctx.createLinearGradient(from, 0, to, 0);
  theme.stops.forEach((color, index) => gradient.addColorStop(index / 2, color + alpha));
  return gradient;
}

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

// The kit's snowflake and dot-matrix year stay at the same size in every format.
export const year = [
  [14, 17, 1, 2, 4, 8, 31],
  [14, 17, 17, 17, 17, 17, 14],
  [14, 17, 1, 2, 4, 8, 31],
  [7, 8, 16, 30, 17, 17, 14],
];

function summaryLights(ctx: CanvasRenderingContext2D, canvasWidth: number, height: number, theme: SummaryTheme) {
  const [west, center, east] = theme.lights;
  // Keep the brightest areas outside the labels, with softer light toward the fir.
  function glow(x: number, y: number, rx: number, ry: number, tilt: number, color: string, opacity: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(1, ry / rx);
    fade(ctx, 0, 0, rx, color, opacity);
    ctx.restore();
  }
  ctx.save();
  ctx.scale(canvasWidth / cardWidth, height / cardHeight);
  ctx.globalCompositeOperation = "screen";
  glow(35, 0, 610, 450, 0, west, 0.17);
  glow(1030, 0, 560, 500, 0, east, 0.23);
  glow(-30, 926, 495, 757, -0.5, west, 0.21);
  glow(1130, 865, 540, 838, 0.48, east, 0.26);
  glow(540, 1200, 690, 825, 0, center, 0.22);
  glow(35, 1530, 250, 610, -0.68, west, 0.24);
  glow(1042, 1560, 285, 578, 0.65, east, 0.28);

  // Overlapping curtains fade toward the middle, clear of the volume figure.
  for (let i = 0; i < 2; i++) {
    ctx.save();
    if (i) { ctx.translate(cardWidth, -52); ctx.scale(-1, 1); }
    const color = i ? theme.stops[2] : theme.stops[0];
    glow(48, 638, 640, 120, 0.46, color, 0.18);
    glow(160, 692, 372, 58, 0.48, color, 0.09);
    glow(396, 767, 275, 64, 0.05, theme.stops[1], 0.1);
    ctx.restore();
  }
  ctx.restore();
}

export function drawBackdrop(ctx: CanvasRenderingContext2D, theme: Palette | SummaryTheme, canvasWidth: number, height: number) {
  const { base, glow, accent } = theme;
  const print = "print" in theme && theme.print;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvasWidth, height);
  if ("stops" in theme) {
    if (!print) summaryLights(ctx, canvasWidth, height, theme);
  } else {
    fade(ctx, canvasWidth - 250, height * 0.73, canvasWidth > height ? 1100 : 830, glow, 0.51);
    fade(ctx, 80, 20, 710, glow, 0.19);
  }

  ctx.save();
  ctx.translate(print ? 114 : 104, print ? 115 : 109);
  ctx.strokeStyle = "stops" in theme ? theme.stops[0] : accent;
  ctx.lineCap = "square";
  ctx.lineWidth = print ? 2.7 : 4.5;
  if (print) dot(ctx, 0, 0, 12, accent);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, print ? -26 : -29);
    if (!print) {
      ctx.moveTo(-8, -22);
      ctx.lineTo(0, -14);
      ctx.lineTo(8, -22);
    }
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = "stops" in theme ? theme.stops[2] : accent;
  const pitch = print ? 8.7 : 7.3;
  const block = print ? 7 : 6;
  year.forEach((digit, index) => digit.forEach((bits, row) => {
    for (let col = 0; col < 5; col++) {
      if (bits & (16 >> col)) ctx.fillRect(canvasWidth - (print ? 90 : left) - (22 - index * 6 - col) * pitch - block,
        (print ? 83 : 85) + row * pitch, block, block);
    }
  }));
}

// The first three marks are the transparent PNGs in the kit. For the other
// venues the bounds refer to the original SVG viewBox or PNG dimensions.
export const kitMarks: Partial<Record<SymbolId, string>> = {
  arcus: "/wrapped/kit/assets/arcus.png",
  entropy: "/wrapped/kit/assets/hyperliquid.png",
  txflow: "/wrapped/kit/assets/txflow.png",
};
type Bounds = [width: number, height: number, x: number, y: number, markWidth: number, markHeight: number];
const bounds: Record<SymbolId, Bounds> = {
  arcus:       [203, 203, 0, 1, 202, 202],
  entropy:     [275, 203, 0, 1, 274, 202],
  io:          [235, 183, 0, 0, 235, 183],
  xyz:         [160, 160, 0, 45, 160, 70],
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
function markLayer(id: SymbolId, symbol: HTMLImageElement, scale: number, color: string, frame?: number) {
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
const badgeFill: Partial<Record<SymbolId, number>> = {
  io: 0.66, xyz: 0.82,
  arcus: 0.62, txflow: 0.62, entropy: 0.76, variational: 0.76, pacifica: 0.7, ondo: 0.7, bulk: 0.7,
  lighter: 0.71, "lighter-rh": 0.71,
};

export function projectBadge(ctx: CanvasRenderingContext2D, id: SymbolId, symbol: HTMLImageElement,
  cx: number, cy: number, diameter: number, outlined: boolean, solid = false) {
  const rim = outlined && !solid;
  const [, , , , markW, markH] = bounds[id];
  const size = Math.round(diameter) + (rim ? 4 : 0);
  const frame = size * 4;
  const scale = diameter * 4 * (badgeFill[id] ?? 0.65) / Math.max(markW, markH);
  const color = id === "arcus" ? "#1e3b25" : id === "bulk" ? "#1b1a14" : palette[id].accent;
  const base = id === "arcus" ? "#f3e6bc" : id === "bulk" ? "#f2bc70" : outlined || solid ? palette[id].base : "#ffffff20";
  const { icon, mask } = markLayer(id, symbol, scale, color, frame);
  const center = frame / 2;
  mask.globalCompositeOperation = "destination-over";
  dot(mask, center, center, center - (rim ? 8 : 0), base);
  if (rim) dot(mask, center, center, center, palette[id].accent + "ae");

  // Halve twice so even a bilinear canvas samples all sixteen subpixels of
  // both the symbol and its rim. Only the badge needs the larger bitmap.
  const half = document.createElement("canvas");
  half.width = half.height = size * 2;
  half.getContext("2d")!.drawImage(icon, 0, 0, half.width, half.height);
  ctx.drawImage(half, Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
  icon.width = half.width = 0;
}

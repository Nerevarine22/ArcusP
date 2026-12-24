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
  extended:    [64, 64, 6.615, 6.615, 50, 50],
  variational: [35, 24, 0, 0, 35, 24],
  nado:        [186, 188, 0, 0, 185.4, 188],
  ondo:        [28, 28, 0, 0, 28, 28],
};

export function projectEmblem(ctx: CanvasRenderingContext2D, id: WrappedProject, symbol: HTMLImageElement,
  cx: number, cy: number, height: number) {
  const [sourceW, sourceH, x, y, markW, markH] = bounds[id];
  const scale = height / markH;
  const icon = document.createElement("canvas");
  icon.width = Math.ceil(sourceW * scale);
  icon.height = Math.ceil(sourceH * scale);
  const mask = icon.getContext("2d")!;
  mask.drawImage(symbol, 0, 0, sourceW * scale, sourceH * scale);
  mask.globalCompositeOperation = "source-in";
  mask.fillStyle = palette[id].accent;
  mask.fillRect(0, 0, icon.width, icon.height);
  ctx.drawImage(icon, cx - (x + markW / 2) * scale, cy - (y + markH / 2) * scale);
}

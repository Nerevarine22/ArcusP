import { cardBrand, type CardId, type WrappedProject, type WrappedReport } from "@/lib/farm-wrapped";
import { hasVolume, marketRows } from "./card-format";
import { drawHorizon } from "./horizon";
import { drawStudio } from "./studio";
import { drawSummary } from "./summary";

export { feeLabel, hasVolume, marketRows, pointLabel, projectValue, volumeLabel } from "./card-format";
export type CardView = { style: "horizon" | "studio"; breakdown: boolean };

export const example: WrappedReport = {
  total: {
    volume: "1784250", fills: 9930, days: 226, streak: 31, peakMonth: "November", wallets: 3, partial: false,
    feesPaid: "599.15", favoriteToken: "ETH", manualTrading: true,
  },
  projects: [
    { id: "arcus", volume: "482300", fills: 2840, days: 74, streak: 31, peakMonth: "November", manualPoints: 12840, feesPaid: "142.35", favoriteToken: "BTC" },
    { id: "txflow", volume: "321500", fills: 2100, days: 102, streak: 15, peakMonth: "October", manualPoints: 8210, feesPaid: "117.6", favoriteToken: "ETH" },
    { id: "risex", volume: "246800", fills: 1642, days: 91, streak: 24, peakMonth: "August", manualPoints: 5425.5, feesPaid: "107.43", favoriteToken: "SOL" },
    { id: "entropy", volume: "148050", fills: 951, days: 38, streak: 8, peakMonth: "April", manualPoints: 3260, feesPaid: "68.51", favoriteToken: "SNDK",
      hyperliquidVolumes: { native: "72600", io: "45300", xyz: "30150" } },
    { id: "bulk", volume: "86000", fills: 309, days: 24, streak: 5, peakMonth: "December", manualPoints: 1840, feesPaid: "32.12", favoriteToken: "SOL" },
    { id: "pacifica", volume: "187900", fills: 1238, days: 67, streak: 14, peakMonth: "November", manualPoints: 4680, feesPaid: "56.37", favoriteToken: "SOL" },
    { id: "extended", volume: "192400", fills: 850, days: 53, streak: 13, peakMonth: "June", points: 3860, feesPaid: "74.77", favoriteToken: "ETH" },
    { id: "variational", volume: "119300", fills: 0, days: 0, streak: 0, peakMonth: "—", manualPoints: 2810, feesPaid: "0", favoriteToken: "BTC", manualTrading: true },
  ].map(row => ({ partial: false, wallets: row.manualTrading ? 0 : 1, manualTrading: false, ...row, id: row.id as WrappedProject })),
};

const colors: Record<CardId, string> = {
  all: "#ceb4ff", arcus: "#fae1a0", txflow: "#b5fa80", risex: "#72ffd2",
  entropy: "#97fce4", bulk: "#ffb754", pacifica: "#6ddced", extended: "#79ffbd", variational: "#8ac8ff",
};

export type SymbolId = WrappedProject | "io" | "xyz";

export function symbol(id: SymbolId) {
  if (id === "arcus") return "/brand/arcus-symbol.svg";
  if (id === "txflow") return "/brand/txflow/logo.svg";
  if (id === "io") return "/brand/entropy/symbol.svg";
  if (id === "xyz") return "/brand/trade-xyz/symbol.png";
  if (id === "pacifica") return "/brand/pacifica/symbol.png";
  return "/brand/" + cardBrand(id) + "/symbol.svg";
}

function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

export async function renderCard(
  report: WrappedReport, id: CardId, scannedAt: number | null, view: CardView,
) {
  const project = report.projects.find(row => row.id === id);
  const stats = project ?? report.total;
  const items = project ? [project] : report.projects;
  const hasManual = items.some(item => item.manualPoints !== undefined);
  const cover = id === "all" && hasVolume(stats) && !view.breakdown;
  const horizon = view.style === "horizon";
  const single = !cover && items.length === 1 ? items[0] : undefined;
  const scene = cardBrand(single?.id ?? id);
  const [logos, artwork, marketIcons] = await Promise.all([
    Promise.all(items.map(item => loadImage(symbol(item.id)))),
    horizon ? loadImage("/wrapped/horizon/" + scene + ".webp")
      : cover ? loadImage("/wrapped/year-2026.webp").catch(() => null) : null,
    horizon && single?.hyperliquidVolumes
      ? Promise.all([loadImage(symbol("io")), loadImage(symbol("xyz"))])
      : null,
    document.fonts.load("700 60px Satoshi"),
    document.fonts.load("500 34px Satoshi"),
    horizon && document.fonts.load('400 60px "Hedvig Letters Serif"'),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "middle";

  function logo(index: number, x: number, y: number, size: number, emblem = false) {
    const img = logos[index], key = items[index].id;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, Math.PI * 2);
    ctx.clip();
    if (!emblem || key === "arcus" || key === "bulk") {
      ctx.fillStyle = key === "arcus" ? "#f3e6bc" : key === "bulk" ? "#f2bc70" : "#ffffff20";
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
    const side = key === "arcus" ? size : key === "entropy" ? size * 0.92 : size * 0.72;
    if (key === "txflow") {
      // Only the first square of the wordmark contains the TxFlow symbol.
      ctx.drawImage(img, 0, 0, img.naturalHeight, img.naturalHeight, x - side / 2, y - side / 2, side, side);
    } else {
      const height = side * img.naturalHeight / img.naturalWidth;
      ctx.drawImage(img, x - side / 2, y - height / 2, side, height);
    }
    ctx.restore();
  }
  const date = scannedAt ? new Date(scannedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "Sample data";
  const note = [stats.partial && "Partial data", stats.manualTrading ? "Manual data" : !cover && hasManual && "Manual points", date].filter(Boolean).join("  ·  ");
  if (horizon && artwork) {
    const icons = marketIcons && { native: logos[0], io: marketIcons[0], xyz: marketIcons[1] };
    const markets = icons ? marketRows(single).map(row => ({ ...row, icon: icons[row.key] })) : [];
    drawHorizon(ctx, { artwork, cover, items, stats, logo, markets, note: scannedAt ? note : date });
  }
  else if (cover) drawSummary(ctx, report, logo, colors, scannedAt ? note : date, artwork);
  else drawStudio(ctx, id, items, stats, logo, colors, note);
  return canvas;
}

// Main-thread PNG encoders can wait several seconds for an idle frame.
async function encodeInWorker(card: HTMLCanvasElement) {
  const bitmap = await createImageBitmap(card);
  let worker: Worker | undefined;
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      worker = new Worker(new URL("./png.worker.ts", import.meta.url));
      worker.onmessage = event => resolve(event.data);
      worker.onerror = worker.onmessageerror = reject;
      worker.postMessage(bitmap, [bitmap]);
    });
  } finally {
    worker?.terminate();
    bitmap.close();
  }
}

export async function png(card: HTMLCanvasElement): Promise<Blob> {
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined") {
    const blob = await encodeInWorker(card).catch(() => null);
    if (blob) return blob;
  }
  return new Promise((resolve, reject) => card.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG export failed.")), "image/png"));
}

export function cardFilename(id: CardId, scannedAt: number | null) {
  return "farm-wrapped-2026-" + (scannedAt === null ? "sample-" : "") + cardBrand(id) + ".png";
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export async function downloadCards(report: WrappedReport, scannedAt: number | null, view: CardView) {
  const { zipSync } = await import("fflate");
  const files: Record<string, Uint8Array> = {};
  for (const id of ["all" as const, ...report.projects.map(row => row.id)]) {
    const blob = await png(await renderCard(report, id, scannedAt, view));
    files[cardFilename(id, scannedAt)] = new Uint8Array(await blob.arrayBuffer());
  }
  download(new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }),
    scannedAt === null ? "farm-wrapped-2026-samples.zip" : "farm-wrapped-2026.zip");
}

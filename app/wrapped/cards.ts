import { cardBrand, type CardId, type WrappedProject, type WrappedReport } from "@/lib/farm-wrapped";
import { cardHeight, cardWidth, hasVolume, marketRows, storyHeight } from "./card-format";
import { firTexture } from "./holiday-tree";
import { drawHorizon } from "./horizon";
import { kitMarks, logoColors, projectBadge } from "./poster-art";
import { drawStudio } from "./studio";
import { drawSummary } from "./summary";

export { feeLabel, hasVolume, marketRows, pnlLabel, pointLabel, projectValue, volumeLabel } from "./card-format";
export type CardView = { style: "horizon" | "studio"; breakdown: boolean; story?: boolean };

export { example } from "./sample";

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

// Only projects with activity or entered totals have cards. Inactive scans
// can still appear in the results list without adding a summary or ZIP entry.
export function cardIds(report: WrappedReport): CardId[] {
  const ids: CardId[] = report.projects.map(row => row.id);
  if (ids.length > 1) ids.unshift("all");
  return ids;
}

export async function renderCard(
  report: WrappedReport, requested: CardId, scannedAt: number | null, view: CardView,
) {
  const id = requested === "all" ? cardIds(report)[0] ?? requested : requested;
  const project = report.projects.find(row => row.id === id);
  const stats = project ?? report.total;
  const items = project ? [project] : report.projects;
  const hasManual = items.some(item => item.manualPoints !== undefined);
  const cover = id === "all" && hasVolume(stats) && !view.breakdown;
  const horizon = view.style === "horizon";
  // A manually entered total alone has no token ranking or activity table.
  const totalsOnly = project?.manualTrading && !project.favoriteToken;
  const needsTree = horizon && (cover || (project && (!view.breakdown || !hasVolume(stats) || totalsOnly)));
  const height = horizon && view.story ? storyHeight : cardHeight;
  const [logos, artwork, marketIcons] = await Promise.all([
    Promise.all(items.map(item => loadImage((horizon && kitMarks[item.id]) || symbol(item.id)))),
    needsTree ? loadImage(firTexture) : !horizon && cover ? loadImage("/wrapped/year-2026.webp").catch(() => null) : null,
    horizon && project?.hyperliquidVolumes
      ? Promise.all([loadImage(symbol("io")), loadImage(symbol("xyz"))])
      : null,
    document.fonts.load(horizon ? '700 100px "Wrapped Manrope"' : "700 60px Satoshi"),
    document.fonts.load(horizon ? '400 39px "Wrapped Mono"' : "500 34px Satoshi"),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = cardWidth;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "middle";

  function logo(index: number, x: number, y: number, size: number, emblem = false) {
    const img = logos[index], key = items[index].id;
    if (horizon) return projectBadge(ctx, key, img, x, y, size, emblem);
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
  const showPoints = !cover && (!horizon || view.breakdown || !hasVolume(stats));
  const source = stats.manualTrading ? "Manual data" : showPoints && hasManual && "Manual points";
  const note = [stats.partial && "Partial data", scannedAt !== null && source].filter(Boolean).join("  ·  ");
  if (horizon) {
    const icons = marketIcons && { native: logos[0], io: marketIcons[0], xyz: marketIcons[1] };
    const markets = icons ? marketRows(project).map(row => ({ ...row, icon: icons[row.key] })) : [];
    drawHorizon(ctx, { symbol: logos[0], project, cover, items, stats, logo, markets, note, tree: artwork, height,
      breakdown: view.breakdown });
  } else if (cover) drawSummary(ctx, report, logo, logoColors, note, artwork);
  else drawStudio(ctx, id, items, stats, logo, logoColors, note);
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

export function cardFilename(id: CardId, scannedAt: number | null, story = false) {
  return "perp-wrapped-2026-" + (scannedAt === null ? "sample-" : "") + cardBrand(id) + (story ? "-story" : "") + ".png";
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
  for (const id of cardIds(report)) {
    const blob = await png(await renderCard(report, id, scannedAt, view));
    files[cardFilename(id, scannedAt, view.story)] = new Uint8Array(await blob.arrayBuffer());
  }
  download(new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }),
    "perp-wrapped-2026" + (scannedAt === null ? "-samples" : "") + (view.story ? "-stories" : "") + ".zip");
}

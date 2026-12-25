import { hyperliquidMarkets, pointUnit, type ProjectStats, type WrappedProject, type WrappedReport, type WrappedStats } from "@/lib/farm-wrapped";

export const cardTitle = "PERP Wrapped";
export const mostTradedLabel = "Most traded";
export const cardWidth = 1080;
export const cardHeight = 2050;

export type Logo = (index: number, x: number, y: number, diameter: number, emblem?: boolean) => void;
export type SymbolId = WrappedProject | "io" | "xyz";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const feesUsd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const smallPnlUsd = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 });
const points = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
function amount(value: number, small = false) {
  if (value > 0 && value < 0.01) return "<0.01";
  if (value < 100) return number.format(value);
  return (value >= (small ? 10000 : 1e11) ? compact : integer).format(value);
}
export function pointLabel(project: ProjectStats) {
  const value = project.manualPoints ?? project.points;
  if (value === undefined) return "";
  const unit = pointUnit(project.id);
  const label = value === 1 && unit !== "AURA" ? unit.slice(0, -1) : unit;
  return (value > 0 && value < 0.000001 ? "<0.000001" : points.format(value)) + " " + label;
}

export function feeLabel(fees: string | null) {
  if (fees === null) return "—";
  const value = Number(fees);
  if (value > 0 && value < 0.01) return "<$0.01";
  return "$" + feesUsd.format(value);
}

export function pnlLabel(pnl?: string, small = false) {
  if (pnl === undefined) return "—";
  const value = Number(pnl), magnitude = Math.abs(value);
  const sign = value < 0 ? "−" : value > 0 ? "+" : "";
  if (magnitude > 0 && magnitude < 0.000001) return value < 0 ? ">−$0.000001" : "<+$0.000001";
  const format = small && magnitude >= 10000 ? compact : magnitude > 0 && magnitude < 0.01 ? smallPnlUsd : feesUsd;
  return sign + "$" + format.format(magnitude);
}

export function hasVolume(stats: WrappedReport["total"]) {
  return !!stats.fills || stats.volume !== "0";
}

// Keep scan warnings in the results list even when the local card uses manual data.
export function showPartialOnCard(stats: WrappedStats) {
  return stats.partial && !(process.env.NODE_ENV === "development" && stats.manualTrading);
}

export function projectValue(project: ProjectStats, small = false) {
  if (hasVolume(project)) return volumeLabel(project.volume, small);
  return pointLabel(project) || (project.feesPaid === null ? "—" : feeLabel(project.feesPaid) + " fees");
}

// Widths for the compact single-line table in the Studio renderer.
export function breakdownColumns(items: ProjectStats[], stats: WrappedReport["total"]) {
  const columns: { title: string; weight: number; format: (item: ProjectStats) => string }[] = [];
  if (hasVolume(stats)) columns.push({ title: "Volume", weight: 128,
    format: row => hasVolume(row) ? volumeLabel(row.volume, true) : "—" });
  if (stats.feesPaid !== null) columns.push({ title: "Fees paid", weight: 120, format: row => feeLabel(row.feesPaid) });
  if (hasVolume(stats)) columns.push({ title: mostTradedLabel, weight: 110, format: row => row.favoriteToken || "—" });
  if (items.some(row => pointLabel(row))) columns.push({ title: "Points", weight: 207, format: row => pointLabel(row) || "—" });
  const unit = 712 / columns.reduce((sum, col) => sum + col.weight, 0);
  let edge = 304;
  return columns.map(({ title, weight, format }) => {
    edge += weight * unit;
    return { title, edge, width: weight * unit - 12, format };
  });
}

export function volumeLabel(volume: string, small = false) {
  const value = amount(Number(volume), small);
  return value.startsWith("<") ? "<$0.01" : "$" + value;
}

const posterDollars = new Intl.NumberFormat("en-US", {
  notation: "compact", minimumFractionDigits: 2, maximumFractionDigits: 2,
});
export function posterVolume(volume: string) {
  const value = Number(volume);
  return value >= 1_000_000 ? "$" + posterDollars.format(value) : volumeLabel(volume);
}

export function marketRows(item?: ProjectStats, small = false) {
  const volumes = item?.hyperliquidVolumes;
  if (!volumes) return [];
  return hyperliquidMarkets.map(({ key, name }) => {
    const volume = item.partial && volumes[key] === "0" ? null : volumes[key];
    return { key, name, volume, value: volume === null ? "—" : volumeLabel(volume, small) };
  });
}

export type MarketRow = ReturnType<typeof marketRows>[number];

const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });

function shareLabel(share: number) {
  return share > 0 && share < 0.001 ? "<0.1%" : share > 0.999 && share < 1 ? ">99.9%" : percent.format(share);
}

export function tokenRows(stats: WrappedStats) {
  const total = Number(stats.scannedVolume ?? stats.volume);
  if (!(total > 0)) return [];
  return stats.topTokens.map(({ token, volume }) => {
    const share = Number(volume) / total;
    return { token, value: volumeLabel(volume), share, percentage: shareLabel(share) };
  });
}

// Compare raw volumes, never the rounded dollar labels. A deployment and a
// token describe overlapping sets of fills, so only one gets the headline.
export function volumeHighlight(project: ProjectStats) {
  if (project.scannedVolume !== undefined) return null;
  const total = Number(project.volume);
  if (!(total > 0)) return null;
  const token = project.topTokens[0];
  const groups = project.hyperliquidVolumes;
  if (groups) {
    const leader = hyperliquidMarkets.reduce((best, row) =>
      Number(groups[row.key]) > Number(groups[best.key]) ? row : best);
    const volume = Number(groups[leader.key]);
    if (volume > Number(token?.volume ?? 0) && volume <= total && (leader.key !== "native" || volume < total)) {
      const label = leader.key === "native" ? "in native perps" : "on " + leader.name;
      return { value: shareLabel(volume / total), label: "of volume " + label };
    }
  }
  if (token && Number(token.volume) > 0 && Number(token.volume) <= total) {
    return { value: shareLabel(Number(token.volume) / total), label: "of volume in " + token.token };
  }
  return null;
}

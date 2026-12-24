import { hyperliquidMarkets, pointUnit, type ProjectStats, type WrappedReport } from "@/lib/farm-wrapped";

export type Logo = (index: number, x: number, y: number, diameter: number, emblem?: boolean) => void;

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const feesUsd = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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

export function hasVolume(stats: WrappedReport["total"]) {
  return !!stats.fills || stats.volume !== "0";
}

export function projectValue(project: ProjectStats, small = false) {
  if (hasVolume(project)) return volumeLabel(project.volume, small);
  return pointLabel(project) || feeLabel(project.feesPaid) + " fees";
}

export function volumeLabel(volume: string, small = false) {
  const value = amount(Number(volume), small);
  return value.startsWith("<") ? "<$0.01" : "$" + value;
}

export function marketRows(item?: ProjectStats) {
  const volumes = item?.hyperliquidVolumes;
  if (!volumes) return [];
  return hyperliquidMarkets.map(({ key, name }) => ({
    key, name, value: item.partial && volumes[key] === "0" ? "—" : volumeLabel(volumes[key]),
  }));
}

export type MarketRow = ReturnType<typeof marketRows>[number];

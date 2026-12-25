import { isBulkAddress } from "./bulk-wallet";
import { isHyperliquidPerpMarket } from "./entropy-wallet";
import { parsePoints } from "./estimator";
import { isRisexWallet } from "./risex-points";
import { txAtoms, txUsd, type TxScan } from "./txflow-wallet";
import { closedPositionPnl, combinedPositionPnl, type PositionExecution, type PositionPnl, type PositionStep } from "./wrapped-positions";

export const WRAPPED_START = Date.UTC(2026, 0, 1);
export const WRAPPED_END = Date.UTC(2027, 0, 1);
const dayMs = 86_400_000;

export const wrappedProjects = ["arcus", "txflow", "risex", "entropy", "bulk", "pacifica", "lighter", "lighter-rh"] as const;
// Manual entries are included in reports, never in the wallet picker.
export const manualProjects = ["extended", "variational", "nado", "ondo"] as const;
export type ManualProject = typeof manualProjects[number];
export const supportedWrappedProjects = [...wrappedProjects, ...manualProjects] as const;
export type WrappedProject = typeof supportedWrappedProjects[number];
export type CardId = "all" | WrappedProject;
// Keep scan and point keys independent from the public card names.
export const cardBrand = (id: CardId) => id === "entropy" ? "hyperliquid" : id;
export const projectNames: Record<CardId, string> = {
  all: "All projects", arcus: "Arcus", txflow: "TxFlow", risex: "RISEx",
  entropy: "Hyperliquid", bulk: "BULK", pacifica: "Pacifica",
  lighter: "Lighter", "lighter-rh": "Lighter RH",
  extended: "Extended", variational: "Variational", nado: "Nado", ondo: "ONDO",
};
export const entryNames = { ...projectNames, variational: "Omni" };

export const hyperliquidMarkets = [
  { key: "native", name: "Hyperliquid" },
  { key: "io", name: "Entropy IO" },
  { key: "xyz", name: "trade.xyz" },
] as const;
type HyperliquidVolumes = Record<typeof hyperliquidMarkets[number]["key"], string>;

// The deployment is encoded in the market name, independent of the frontend used.
export function hyperliquidGroup(coin: unknown) {
  if (!isHyperliquidPerpMarket(coin)) return null;
  if (coin.startsWith("io:")) return "io";
  if (coin.startsWith("xyz:")) return "xyz";
  return coin.includes(":") ? null : "native";
}

export type ManualPoints = Partial<Record<WrappedProject, number>>;
export type ManualPnl = Partial<Record<WrappedProject, string>>;
// One absolute USD amount per scanned project, across all its wallets.
export type VolumeEdits = Partial<Record<WrappedProject, string>>;

export function editedVolume(input: string, current = "0") {
  let value = input.trim().replace(/^\$\s*/, "");
  // Accept the card's USD formatting as well as ungrouped decimal commas.
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replaceAll(",", "");
  if (/^\d{1,3}(\s\d{3})+([.,]\d+)?$/.test(value)) value = value.replace(/\s/g, "");
  value = value.replace(",", ".");
  if (!/^(?:\d{1,15}(?:\.\d{1,18})?|\.\d{1,18})$/.test(value)) return null;
  const amount = txAtoms(value.startsWith(".") ? "0" + value : value);
  const total = txAtoms(current) + amount;
  if (total >= txAtoms("1000000000000000")) return null;
  return txUsd(total);
}

export function pointUnit(id: WrappedProject) {
  if (id === "entropy") return "Entropy points";
  return id === "bulk" ? "AURA" : id === "extended" ? "Xpoints" : "points";
}

// An empty field uses the source data. An explicit zero is a user's project total.
export function parseWrappedPoints(input: string) {
  const value = input.trim();
  if (!value) return undefined;
  if (!/^(?:\d+(?:[.,]\d{0,6})?|[.,]\d{1,6})$/.test(value) || value.replace(/[.,]/, "").length > 15) return null;
  return parsePoints(value);
}

export function parseWrappedPnl(input: string) {
  const value = input.trim().replace("−", "-").replace(",", ".");
  if (!value) return undefined;
  if (!/^[+-]?(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/.test(value) || value.replace(/\D/g, "").length > 15) return null;
  const absolute = value.replace(/^[+-]/, "").replace(/^\./, "0.").replace(/\.$/, "");
  return txUsd(value.startsWith("-") ? -txAtoms(absolute) : txAtoms(absolute));
}

export function normalizeWallet(value: string) {
  if (isRisexWallet(value)) return value.toLowerCase();
  return isBulkAddress(value) ? value : null;
}

export function parseWallets(input: string) {
  const wallets = new Set<string>();
  const invalid: number[] = [];
  let duplicates = 0;
  input.split(/[\s,;]+/).filter(Boolean).forEach((word, index) => {
    const wallet = normalizeWallet(word);
    if (!wallet) invalid.push(index + 1);
    else if (wallets.has(wallet)) duplicates++;
    else wallets.add(wallet);
  });
  return { wallets: [...wallets], invalid, duplicates };
}

// Extended also has an optional read-only source for local use.
export function manualOnly(project: WrappedProject) {
  return project !== "extended" && isManualProject(project);
}

export function acceptsWallet(project: WrappedProject, wallet: string) {
  if (manualOnly(project)) return false;
  if (project === "pacifica") return isRisexWallet(wallet) || isBulkAddress(wallet);
  return project === "bulk" ? isBulkAddress(wallet) : isRisexWallet(wallet);
}

function isManualProject(id: WrappedProject): id is ManualProject {
  return manualProjects.some(project => project === id);
}

export type TokenVolume = { token: string; volume: string };
type TradingEntry = { feesPaid?: string; tokens: TokenVolume[] };
export type ManualTrading = Partial<Record<ManualProject, TradingEntry>>;

// Only merge different quote conventions for the same base ticker. Keep contract
// multipliers and distinct assets (e.g. 1000PEPE and PEPE) separate.
export function wrappedToken(market: string) {
  const name = market.trim().toUpperCase().replace(/^(?:IO|XYZ):/, "")
    .replace(/[-/_ ]PERP(?:ETUAL)?$/, "").replace(/[-/_ ]USD[CT]?$/, "");
  return /^[A-Z0-9][A-Z0-9_.-]{0,23}$/.test(name) && !/^(?:\d+|UNDEFINED|NULL|UNKNOWN)$/.test(name) ? name : "";
}

export function parseTradingInput(fees: string, rows: TokenVolume[]) {
  const feesPaid = parseWrappedPoints(fees);
  const tokens: TokenVolume[] = [];
  let error = feesPaid === null ? "Enter a fee of zero or greater." : "";
  for (const row of rows) {
    if (!row.token.trim() && !row.volume.trim()) continue;
    const token = wrappedToken(row.token);
    const volume = parseWrappedPoints(row.volume);
    if (row.token.trim() && !token) error = "Enter a valid ticker such as BTC.";
    else if (!volume) error = "Enter a positive volume for each token.";
    else tokens.push({ token, volume: String(volume) });
  }
  const value = !error && (feesPaid != null || tokens.length)
    ? { feesPaid: feesPaid == null ? undefined : String(feesPaid), tokens }
    : undefined;
  return { value, error };
}

type TradingDay = { day: number; volume: string; fills: number };
export type WrappedScan = {
  project: WrappedProject;
  status: TxScan<unknown>["status"];
  days: TradingDay[];
  feesPaid?: string;
  realizedPnl?: string;
  positionPnl?: PositionPnl;
  tokens?: TokenVolume[];
  hyperliquidVolumes?: HyperliquidVolumes;
  points?: number;
};

// The adapters normalize realized PnL to USD after signed execution fees, excluding funding.
export type WrappedFill = {
  time: number; notional: string; fee: string; feeToken: string; market: string; realizedPnl?: string;
  position?: PositionStep;
  // Lighter can report multiple executions in the same UTC day as one entry.
  fillCount?: number;
};

function addVolume(totals: Map<string, bigint>, token: string, volume: bigint) {
  totals.set(token, (totals.get(token) ?? BigInt(0)) + volume);
}

// Only aggregates leave the server. Venue volumes describe the fills already counted in days.
export function tradingActivity(
  project: WrappedProject, fills: WrappedFill[], now: number, status: WrappedScan["status"],
): WrappedScan {
  const totals = new Map<number, { volume: bigint; fills: number }>();
  const markets = new Map<string, bigint>();
  const groups = project === "entropy" ? { native: BigInt(0), io: BigInt(0), xyz: BigInt(0) } : null;
  let paid = BigInt(0), knownFee = false;
  let pnl = BigInt(0), pnlKnown = true;
  let executions: PositionExecution[] | undefined = status === "complete" ? [] : undefined;
  for (const { time, notional, fee, feeToken, market, realizedPnl, position, fillCount = 1 } of fills) {
    if (time < WRAPPED_START || time >= WRAPPED_END || time > now) continue;
    const volume = txAtoms(notional);
    if (groups) {
      const group = hyperliquidGroup(market);
      if (!group) continue;
      groups[group] += volume;
    }
    const day = Math.floor((time - WRAPPED_START) / dayMs);
    const total = totals.get(day) ?? { volume: BigInt(0), fills: 0 };
    total.volume += volume;
    total.fills += fillCount;
    totals.set(day, total);
    const token = wrappedToken(market);
    if (token) addVolume(markets, token, volume);
    else status = "partial";
    const cost = txAtoms(fee);
    const usdFee = cost === BigInt(0) || /^(USD|USDC)$/i.test(feeToken.trim());
    if (usdFee) {
      knownFee = true;
      if (cost > BigInt(0)) paid += cost;
    } else status = "partial";
    if (!usdFee || realizedPnl === undefined) pnlKnown = false;
    else if (pnlKnown) pnl += txAtoms(realizedPnl);
    if (!position || status !== "complete") executions = undefined;
    else executions?.push({ ...position, time, value: volume, fee: cost, grouped: fillCount > 1 });
  }
  const positionPnl = executions?.length ? closedPositionPnl(executions) : undefined;
  return {
    project, status,
    ...(groups && { hyperliquidVolumes: { native: txUsd(groups.native), io: txUsd(groups.io), xyz: txUsd(groups.xyz) } }),
    days: [...totals].map(([day, total]) => ({ day, volume: txUsd(total.volume), fills: total.fills })),
    feesPaid: knownFee ? txUsd(paid) : undefined,
    ...(pnlKnown && totals.size > 0 && { realizedPnl: txUsd(pnl) }),
    ...(positionPnl && { positionPnl }),
    tokens: [...markets].map(([token, volume]) => ({ token, volume: txUsd(volume) })),
  };
}

export type WrappedStats = {
  volume: string;
  scannedVolume?: string;
  feesPaid: string | null;
  favoriteToken: string | null;
  topTokens: TokenVolume[];
  manualTrading: boolean;
  fills: number;
  days: number;
  streak: number;
  peakMonth: string;
  wallets: number;
  partial: boolean;
};
export type ProjectStats = WrappedStats & {
  id: WrappedProject; points?: number; manualPoints?: number; hyperliquidVolumes?: HyperliquidVolumes;
  realizedPnl?: string; manualPnl?: boolean;
  positionPnl?: PositionPnl;
};
export type WrappedReport = { total: WrappedStats; projects: ProjectStats[] };

const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

function summarize(scans: WrappedScan[], wallets: number, entries: TradingEntry[]): WrappedStats {
  const days = new Set<number>();
  const months = Array<bigint>(12).fill(BigInt(0));
  const volumes = new Map<string, bigint>();
  let fees: bigint | null = null, manualVolume = BigInt(0);
  for (const data of [...scans, ...entries]) {
    if (data.feesPaid !== undefined) fees = (fees ?? BigInt(0)) + txAtoms(data.feesPaid);
    for (const row of data.tokens ?? []) {
      const volume = txAtoms(row.volume);
      if (!("days" in data)) manualVolume += volume;
      if (row.token) addVolume(volumes, row.token, volume);
    }
  }
  // Rank after merging wallets. Unknown markets still count in total volume.
  const topTokens = [...volumes].filter(([, volume]) => volume > 0)
    .sort(([a, x], [b, y]) => x === y ? Number(a > b) - Number(a < b) : x > y ? -1 : 1)
    .slice(0, 3).map(([token, volume]) => ({ token, volume: txUsd(volume) }));
  let fills = 0;
  for (const scan of scans) {
    for (const row of scan.days) {
      const month = new Date(WRAPPED_START + row.day * dayMs).getUTCMonth();
      months[month] += txAtoms(row.volume);
      days.add(row.day);
      fills += row.fills;
    }
  }
  let streak = 0, run = 0;
  for (const day of [...days].sort((a, b) => a - b)) {
    run = days.has(day - 1) ? run + 1 : 1;
    streak = Math.max(streak, run);
  }
  const peak = months.reduce((best, value, index) => value > months[best] ? index : best, 0);
  return {
    volume: txUsd(months.reduce((sum, amount) => sum + amount, manualVolume)), fills, days: days.size,
    feesPaid: fees === null ? null : txUsd(fees), favoriteToken: topTokens[0]?.token ?? null, topTokens,
    manualTrading: entries.length > 0,
    streak, peakMonth: fills ? monthName.format(Date.UTC(2026, peak, 1)) : "—",
    wallets, partial: scans.some(scan => scan.status !== "complete")
      || entries.some(entry => entry.tokens.some(row => !row.token) || !entry.tokens.length || entry.feesPaid === undefined),
  };
}

export type WalletScan = { wallet: string; scan: WrappedScan };

function combinedHyperliquidVolumes(scans: WrappedScan[]) {
  const totals = { native: BigInt(0), io: BigInt(0), xyz: BigInt(0) };
  for (const { hyperliquidVolumes } of scans) {
    if (!hyperliquidVolumes) continue;
    for (const { key } of hyperliquidMarkets) totals[key] += txAtoms(hyperliquidVolumes[key]);
  }
  return { native: txUsd(totals.native), io: txUsd(totals.io), xyz: txUsd(totals.xyz) };
}

export function buildWrappedReport(
  results: WalletScan[], points: ManualPoints = {}, selected: readonly WrappedProject[] = wrappedProjects,
  trading: ManualTrading = {}, pnl: ManualPnl = {}, volumes: VolumeEdits = {},
): WrappedReport {
  const active = new Set<string>();
  const scans: WrappedScan[] = [];
  const manual: TradingEntry[] = [];
  const projects: ProjectStats[] = [];
  for (const id of supportedWrappedProjects) {
    if (!selected.includes(id)) continue;
    const byWallet = new Map<string, WrappedScan>();
    for (const { wallet, scan } of results) {
      if (scan.project === id) byWallet.set(isRisexWallet(wallet) ? wallet.toLowerCase() : wallet, scan);
    }
    const projectScans = [...byWallet.values()];
    scans.push(...projectScans);
    const participants = [...byWallet].filter(([, scan]) => scan.days.length || (scan.points ?? 0) > 0);
    const manualPoints = points[id];
    const extra = isManualProject(id) && !byWallet.size ? trading[id] : undefined;
    if (extra) manual.push(extra);
    // Only the local development editor may override a scan, even when
    // rebuilding a report after a separate manual entry was changed.
    const volume = process.env.NODE_ENV === "development" && byWallet.size && volumes[id] !== undefined
      ? editedVolume(volumes[id]) : null;
    const hasVolumeEntry = volume !== null && volume !== "0";
    if (!participants.length && manualPoints === undefined && pnl[id] === undefined && !extra && !hasVolumeEntry) continue;
    for (const [wallet] of participants) active.add(wallet);
    const rewards = projectScans.flatMap(scan => scan.points === undefined ? [] : [scan.points]);
    const stats = summarize(projectScans, participants.length, extra ? [extra] : []);
    // Keep the original fills, fees, token and market amounts intact. The
    // detailed breakdown still uses the scan as its basis for percentages.
    if (volume !== null && volume !== stats.volume) {
      stats.scannedVolume = stats.volume;
      stats.volume = volume;
      stats.manualTrading = true;
      if (!stats.fills) stats.partial = true;
    }
    const traded = projectScans.filter(scan => scan.days.length);
    const positionPnl = !stats.partial && combinedPositionPnl(traded.map(scan => scan.positionPnl));
    // A missing wallet or an unknown fill must never turn into a zero or a misleading net result.
    const automaticPnl = !stats.partial && traded.length && traded.every(scan => scan.realizedPnl !== undefined)
      ? txUsd(traded.reduce((sum, scan) => sum + txAtoms(scan.realizedPnl), BigInt(0))) : undefined;
    projects.push({
      id, ...stats, manualPoints,
      realizedPnl: pnl[id] ?? automaticPnl, manualPnl: pnl[id] !== undefined,
      ...(positionPnl && { positionPnl }),
      ...(id === "entropy" && stats.fills > 0 && { hyperliquidVolumes: combinedHyperliquidVolumes(projectScans) }),
      points: rewards.length ? Number(rewards.reduce((a, b) => a + b, 0).toPrecision(15)) : undefined,
    });
  }
  const total = summarize(scans, active.size, manual);
  if (process.env.NODE_ENV === "development" && projects.some(project => project.scannedVolume !== undefined)) {
    total.volume = txUsd(projects.reduce((sum, project) => sum + txAtoms(project.volume), BigInt(0)));
    total.manualTrading = true;
    total.partial ||= projects.some(project => project.partial);
  }
  return { total, projects };
}

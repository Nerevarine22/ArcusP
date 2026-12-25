import { WRAPPED_END, WRAPPED_START, type WrappedProject, type WrappedScan } from "./farm-wrapped";
import { txAtoms, txUsd } from "./txflow-wallet";

// A tab only needs the fixed cutoff and the next inclusive time / slot boundary.
// The server always selects its own provider, account scope and page limits.
export type WrappedCursor = { asOf: number; edge: number; account?: number; gaps?: number[] };
export type WrappedBatch = WrappedScan & { next?: WrappedCursor; segmentComplete?: boolean; retryAfter?: number };

export function validCursor(project: WrappedProject, value: unknown, now: number): value is WrappedCursor {
  if (!value || typeof value !== "object") return false;
  const { asOf, edge, account, gaps } = value as WrappedCursor;
  if (!Number.isSafeInteger(asOf) || asOf < WRAPPED_START || asOf > now || asOf >= WRAPPED_END
    || !Number.isSafeInteger(edge)) return false;
  if (project === "arcus") return typeof account === "number" && Number.isInteger(account) && account >= 0 && account <= 9
    && edge >= WRAPPED_START * 1000 && edge < (asOf + 1) * 1000
    && (gaps === undefined || (Array.isArray(gaps) && gaps.length > 0 && gaps.length <= 14
      && gaps.every((week, i) => Number.isInteger(week) && week >= 1 && week <= 14 && (!i || week < gaps[i - 1]))));
  if (account !== undefined || gaps !== undefined) return false;
  if (project === "bulk") return edge > 0;
  return (project === "txflow" || project === "entropy") && edge >= WRAPPED_START && edge <= asOf;
}

export function advances(project: WrappedProject, previous: WrappedCursor, next: WrappedCursor) {
  if (next.asOf !== previous.asOf) return false;
  if (next.account !== previous.account) return (next.account ?? 0) > (previous.account ?? 0);
  if (previous.gaps && !next.gaps) return false;
  if (!previous.gaps && next.gaps) return next.edge <= previous.edge;
  return project === "entropy" ? next.edge > previous.edge : next.edge < previous.edge;
}

export function continuing(scan: WrappedScan, next: WrappedCursor): WrappedBatch {
  // A single API response with more pages outstanding is never a full report.
  return { ...scan, next, segmentComplete: scan.status === "complete", status: "partial" };
}

// Only merge disjoint execution ranges. A day, token or HIP-3 group may
// straddle any number of requests. Never add rounded display amounts.
export function mergeBatches(parts: WrappedBatch[]): WrappedScan {
  const project = parts[0].project;
  if (parts.length === 1 && !parts[0].next) return parts[0];
  const days = new Map<number, { volume: bigint; fills: number }>();
  const tokens = new Map<string, bigint>();
  const groups = { native: BigInt(0), io: BigInt(0), xyz: BigInt(0) };
  let complete = !parts.at(-1)?.next, fees: bigint | undefined, realized = BigInt(0), pnlKnown = true;
  for (const part of parts) {
    if (part.project !== project) throw new Error("Unexpected exchange in scan.");
    if (part.next ? !part.segmentComplete : part.status !== "complete") complete = false;
    for (const row of part.days) {
      const day = days.get(row.day) ?? { volume: BigInt(0), fills: 0 };
      day.volume += txAtoms(row.volume);
      day.fills += row.fills;
      days.set(row.day, day);
    }
    for (const { token, volume } of part.tokens ?? []) tokens.set(token, (tokens.get(token) ?? BigInt(0)) + txAtoms(volume));
    if (part.feesPaid !== undefined) fees = (fees ?? BigInt(0)) + txAtoms(part.feesPaid);
    if (part.realizedPnl !== undefined) realized += txAtoms(part.realizedPnl);
    else if (part.days.length) pnlKnown = false;
    if (part.hyperliquidVolumes) {
      for (const key of ["native", "io", "xyz"] as const) groups[key] += txAtoms(part.hyperliquidVolumes[key]);
    }
  }
  // A position can cross a boundary. Local best/worst values are not composable.
  return {
    project, status: complete ? "complete" : days.size ? "partial" : "unavailable",
    days: [...days].map(([day, { volume, fills }]) => ({ day, volume: txUsd(volume), fills })),
    tokens: [...tokens].map(([token, volume]) => ({ token, volume: txUsd(volume) })),
    ...(fees !== undefined && { feesPaid: txUsd(fees) }),
    ...(complete && pnlKnown && days.size > 0 && { realizedPnl: txUsd(realized) }),
    ...(project === "entropy" && { hyperliquidVolumes: {
      native: txUsd(groups.native), io: txUsd(groups.io), xyz: txUsd(groups.xyz),
    } }),
  };
}

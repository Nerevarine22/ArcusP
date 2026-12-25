import { parse } from "lossless-json";
import { anchorBulkFills, collectBulkHistory, normalizeBulkFill, type BulkFill } from "./bulk-wallet";
import { collectEntropyHistory, normalizeHyperliquidPerpFill } from "./entropy-wallet";
import { riseFill, riseMarketNames, riseRecord, scanRisex } from "./risex-wallet";
import { collectTxHistory, normalizeTxFill, txAtoms, txRecord, txUsd, type TxFill } from "./txflow-wallet";
import { collectFills, pointsDistributionAt, pointsWeekIndex, SEASON_ONE_START, type WalletFill } from "./wallet-analytics";
import { hyperliquidGroup, manualOnly, tradingActivity, WRAPPED_END, WRAPPED_START, type WrappedFill, type WrappedProject, type WrappedScan } from "./farm-wrapped";
import { readExtended } from "./farm-wrapped-extended";
import { readLighter } from "./farm-wrapped-lighter";
import { readPacifica } from "./farm-wrapped-pacifica";
import { continuing, type WrappedBatch, type WrappedCursor } from "./wrapped-batches";
import { wrappedFetch } from "./wrapped-fetch";

export class WrappedRateLimit extends Error {
  seconds: number;
  constructor(seconds: number) {
    super("History rate limited.");
    this.seconds = seconds;
  }
}

// Read only executions and rewards, without account balances or research writes.
export async function readWrapped(
  project: WrappedProject, address: string, signal: AbortSignal, now = Date.now(), cursor?: WrappedCursor,
): Promise<WrappedBatch | null> {
  const state = { retryAfter: 0 };
  const part = await readSegment(project, address, signal, now, cursor, state);
  if (!state.retryAfter) return part;
  if (!part?.next) throw new WrappedRateLimit(state.retryAfter);
  return { ...part, retryAfter: state.retryAfter };
}

async function readSegment(
  project: WrappedProject, address: string, signal: AbortSignal, now: number,
  cursor: WrappedCursor | undefined, state: { retryAfter: number },
): Promise<WrappedBatch | null> {
  const from = WRAPPED_START;
  const to = cursor?.asOf ?? Math.min(now, WRAPPED_END - 1);
  const init = { cache: "no-store", redirect: "error", signal } as const;

  async function history(url: string, body?: object) {
    if (state.retryAfter) throw new WrappedRateLimit(state.retryAfter);
    const resumable = ["arcus", "txflow", "bulk", "entropy"].includes(project);
    const options = {
      ...init, method: body ? "POST" : "GET",
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(project === "txflow" ? { "x-api-version": "2026-08-16" } : {}),
      },
      body: body && JSON.stringify(body),
    };
    const response = resumable ? await wrappedFetch(url, options, true) : await fetch(url, options);
    if (resumable && response.status === 429) {
      const value = response.headers.get("retry-after") ?? "";
      const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
      // TxFlow can return a separate history quota error without a header.
      state.retryAfter = seconds > 0 && Number.isSafeInteger(seconds) ? seconds : project === "txflow" ? 60 : 5;
      await response.body?.cancel();
      throw new WrappedRateLimit(state.retryAfter);
    }
    if (!response.ok) throw new Error("History unavailable.");
    return parse(await response.text(), null, { parseNumber: value => value });
  }

  if (manualOnly(project)) throw new Error("Manual data only.");
  if (to < from) return { project, status: "complete", days: [] };
  if (project === "extended") return readExtended(address, signal, to);
  if (project === "pacifica") return readPacifica(address, to, history);
  if (project === "lighter" || project === "lighter-rh") return readLighter(project, address, to, signal);

  if (project === "arcus") {
    const fills: WalletFill[] = [];
    const limit = 1000;
    // Arcus uses inclusive microseconds, including the last fractional millisecond in December.
    const endMicros = to === WRAPPED_END - 1 ? WRAPPED_END * 1000 - 1 : to * 1000;
    const page = (subaccount: number, start: number, end: number) => {
      const params = new URLSearchParams({
        address, accountIndex: String(subaccount), from: String(start), to: String(end), limit: String(limit),
      });
      return history("https://api.arcus.xyz/v1/fills?" + params);
    };
    let remaining = 16, complete = true;
    const result = () => arcusResult(fills, complete ? "complete" : fills.length ? "partial" : "unavailable", to);
    let account = cursor?.account ?? 0, end = cursor?.edge ?? endMicros, gaps = cursor?.gaps;
    while (account < 10) {
      const week = gaps?.[0];
      const start = !week ? from * 1000 : (week === 1 ? SEASON_ONE_START : pointsDistributionAt(week - 1)) * 1000;
      if (week) end = Math.min(end, pointsDistributionAt(week) * 1000 - 1);
      if (remaining <= 0 || signal.aborted || state.retryAfter) {
        return continuing(result(), { asOf: to, account, edge: end, gaps });
      }
      const scan = await collectFills(bound => page(account, start, bound), {
        address, subaccount: account, from: start, to: end, limit, maxPages: remaining,
      });
      remaining -= scan.pages;
      if (!scan.complete) {
        // Keep the entire boundary microsecond for the next request, including
        // executions with the same timestamp that did not fit in this page.
        const edge = scan.fills.reduce((min, row) => Math.min(min, row.createdAtMicros), end);
        if (edge < end) {
          fills.push(...scan.fills.filter(row => row.createdAtMicros > edge));
          return continuing(result(), { asOf: to, account, edge, gaps });
        }
        if (state.retryAfter || signal.aborted) {
          // No progress at this boundary: let the client retry this exact part.
          if (cursor && cursor.account === account && cursor.edge === end && !!cursor.gaps === !!gaps) break;
          if (!cursor && !account && end === endMicros && !gaps) break;
          return continuing(result(), { asOf: to, account, edge: end, gaps });
        }
        complete = false;
      }
      fills.push(...scan.fills);
      // Like verifyEmptyPointsWeeks, recheck empty distribution weeks with
      // explicit bounds. A throttled verification is itself resumable.
      if (gaps) gaps = gaps.slice(1);
      else if (scan.complete && scan.fills.length) {
        const occupied = new Set(scan.fills.map(row => pointsWeekIndex(Math.floor(row.createdAtMicros / 1000))));
        gaps = [];
        for (let i = pointsWeekIndex(Math.floor(end / 1000)); i > 0; i--) if (!occupied.has(i)) gaps.push(i);
      }
      if (gaps?.length) continue;
      gaps = undefined;
      account++;
      end = endMicros;
    }
    if (account < 10) complete = false;
    return result();
  }

  if (project === "txflow") {
    const limit = 2000;
    const scan = await collectTxHistory((offset, endTimeMs) => history("https://rpc.txflow.com/info", {
      type: "userFills", user: address, accountType: ["perp"], startTimeMs: from, endTimeMs, limit, offset,
    }), normalizeTxFill, { from, to: cursor?.edge ?? to, limit, maxPages: 8, windowLimit: limit });
    const edge = scan.resumeThrough;
    const rows = edge === undefined ? scan.rows : scan.rows.filter(row => row.time > edge);
    const result = tradingActivity(project, rows.map(fill => netFill(fill, fill.sequence)), to,
      edge === undefined ? scan.status : "complete");
    return edge === undefined ? result : continuing(result, { asOf: to, edge });
  }

  if (project === "risex") {
    const scan = await scanRisex(async page => {
      const params = new URLSearchParams({
        account: address, page: String(page), sorted_by: "-time", limit: "1000",
        end_time: (BigInt(to + 1) * BigInt(1_000_000) - BigInt(1)).toString(),
      });
      return riseRecord(await history("https://api.rise.trade/v1/trade-history?" + params)).data;
    }, riseFill, { field: "trades", limit: 24, deduplicate: true, label: "trade history" });
    const names = scan.rows.length
      ? await history("https://api.rise.trade/v1/markets").then(value => riseMarketNames(riseRecord(value).data)).catch(() => null)
      : null;
    // RISEx includes the fee in realized_pnl. Its fallback zero is not a reported result.
    return tradingActivity(project, scan.rows.map(fill => ({
      ...fill, market: names?.get(fill.instrument) ?? "",
      position: positionStep(fill),
      realizedPnl: fill.closedPnlKnown ? fill.closedPnl : undefined,
    })), to, scan.status);
  }

  if (project === "entropy") {
    // Unrelated markets advance the account cursor but need no financial parsing.
    const normalize = (raw: unknown) => hyperliquidGroup(txRecord(raw).coin) ? normalizeHyperliquidPerpFill(raw) : null;
    const scan = await collectEntropyHistory(startTime => history("https://api.hyperliquid.xyz/info", {
      type: "userFillsByTime", user: address, startTime, endTime: to, aggregateByTime: false,
    }), normalize, { from: cursor?.edge ?? from, to, limit: 2000, maxPages: 8, kind: "fills" });
    // Hyperliquid trade IDs are not chronological within one millisecond.
    const edge = scan.resumeFrom;
    const rows = edge === undefined ? scan.rows : scan.rows.filter(row => row.time < edge);
    const result = tradingActivity(project, rows.map((fill, i) => netFill(fill, String(i))), to,
      !cursor && scan.retentionLimited && scan.firstTime !== from ? "partial" : edge === undefined ? scan.status : "complete");
    return edge === undefined ? result : continuing(result, { asOf: to, edge });
  }

  const pages = 4;
  const scan = await collectBulkHistory(next => history("https://mainnet-api1.bulk.trade/api/v1/account", {
    type: "fills", user: address, limit: 5000, ...(next ? { cursor: next } : cursor ? { endSlot: cursor.edge } : {}),
  }), row => {
    const fill = normalizeBulkFill(row, address);
    if (cursor && BigInt(fill.slot) > BigInt(cursor.edge)) throw new Error("Invalid BULK slot range.");
    return fill;
  }, pages);
  if (!scan.exhausted && (scan.pages === pages || state.retryAfter || signal.aborted) && scan.rows.length) {
    const edge = scan.rows.reduce((min, row) => Math.min(min, Number(row.slot)), Infinity);
    if (Number.isSafeInteger(edge) && edge > 0 && scan.rows.some(row => Number(row.slot) > edge)) {
      const covered = scan.coverage.length === 1 && scan.coverage[0] === "complete";
      const rows = scan.rows.filter(row => Number(row.slot) > edge);
      return continuing(tradingActivity(project, rows, to, covered ? "complete" : "partial"), { asOf: to, edge });
    }
  }
  return tradingActivity(project, !cursor && scan.status === "complete" ? bulkTradingFills(scan.rows) : scan.rows, to, scan.status);
}

function positionStep(fill: TxFill, startPosition = fill.startPosition, sequence = fill.sequence) {
  const { instrument, marginMode, side, size } = fill;
  return { instrument: marginMode + ":" + instrument, side, size, startPosition, sequence };
}

// TxFlow and Hyperliquid report the price change separately from the signed fee.
function netFill(fill: TxFill, sequence: string): WrappedFill {
  const { time, market, notional, fee, feeToken } = fill;
  const realizedPnl = txUsd(txAtoms(fill.closedPnl) - txAtoms(fee));
  const position = fill.startPosition === null ? undefined : positionStep(fill, fill.startPosition, sequence);
  return { time, market, notional, fee, feeToken, realizedPnl, position };
}

// BULK has no realized field. Replay complete history, including pre-2026 entries,
// using the average cost of each account/market. Only the year's cash flows are summed.
function bulkTradingFills(fills: BulkFill[]): WrappedFill[] {
  const positions = new Map<string, { size: bigint; cost: bigint }>();
  const zero = BigInt(0);
  return anchorBulkFills(fills, null, false).map(fill => {
    const { time, market, instrument, notional, fee, feeToken } = fill;
    const position = positions.get(instrument) ?? { size: zero, cost: zero };
    const step = positionStep(fill, txUsd(position.size));
    const amount = txAtoms(fill.size), value = txAtoms(notional);
    const buy = fill.side === "BUY";
    let realized = -txAtoms(fee);
    if (position.size === zero || (position.size > zero) === buy) {
      position.cost += value;
    } else {
      const open = buy ? -position.size : position.size;
      const closed = amount < open ? amount : open;
      const basis = position.cost * closed / open;
      const proceeds = value * closed / amount;
      realized += buy ? basis - proceeds : proceeds - basis;
      position.cost = amount > open ? value - proceeds : position.cost - basis;
    }
    position.size += buy ? amount : -amount;
    positions.set(instrument, position);
    return { time, market, notional, fee, feeToken, realizedPnl: txUsd(realized), position: step };
  });
}

function arcusResult(fills: WalletFill[], status: WrappedScan["status"], to: number): WrappedScan {
  return tradingActivity("arcus", fills.map(fill => ({
    time: Math.floor(fill.createdAtMicros / 1000), notional: fill.notionalUsd,
    fee: fill.feeUsd, feeToken: "USD", market: fill.market,
    realizedPnl: fill.closedPnl, // Arcus already includes the fee in closedPnl.
    position: {
      instrument: fill.subaccount + ":" + (fill.marketId ?? fill.market),
      side: fill.side, size: fill.size,
      startPosition: /^OPEN_(LONG|SHORT)$/.test(fill.positionEffect ?? "") ? "0" : null,
      sequence: String(fill.createdAtMicros) + (fill.sequenceNumber ?? (/^\d+$/.test(fill.tradeId) ? fill.tradeId : "0")).padStart(20, "0"),
    },
  })), to, status);
}

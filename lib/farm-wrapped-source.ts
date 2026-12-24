import { parse } from "lossless-json";
import { anchorBulkFills, collectBulkHistory, normalizeBulkFill, type BulkFill } from "./bulk-wallet";
import { collectEntropyHistory, normalizeHyperliquidPerpFill } from "./entropy-wallet";
import { riseFill, riseMarketNames, riseRecord, scanRisex } from "./risex-wallet";
import { collectTxHistory, normalizeTxFill, txAtoms, txRecord, txUsd, type TxFill } from "./txflow-wallet";
import { collectFills, verifyEmptyPointsWeeks, type WalletFill } from "./wallet-analytics";
import { hyperliquidGroup, manualOnly, tradingActivity, WRAPPED_END, WRAPPED_START, type WrappedFill, type WrappedProject, type WrappedScan } from "./farm-wrapped";
import { readExtended } from "./farm-wrapped-extended";
import { readLighter } from "./farm-wrapped-lighter";
import { readPacifica } from "./farm-wrapped-pacifica";

// Read only executions and rewards, without account balances or research writes.
export async function readWrapped(
  project: WrappedProject, address: string, signal: AbortSignal, now = Date.now(),
): Promise<WrappedScan | null> {
  const from = WRAPPED_START;
  const to = Math.min(now, WRAPPED_END - 1);
  const init = { cache: "no-store", redirect: "error", signal } as const;

  async function history(url: string, body?: object) {
    const response = await fetch(url, {
      ...init, method: body ? "POST" : "GET",
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(project === "txflow" ? { "x-api-version": "2026-08-16" } : {}),
      },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) throw new Error("History unavailable.");
    return parse(await response.text(), null, { parseNumber: value => value });
  }

  if (manualOnly(project)) throw new Error("Manual data only.");
  if (to < from) return { project, status: "complete", days: [] };
  if (project === "extended") return readExtended(address, signal, to);
  if (project === "pacifica") return readPacifica(address, to, history);
  if (project === "lighter" || project === "lighter-rh") return readLighter(project, address, to, signal);

  if (project === "arcus") {
    const subaccounts = Array.from({ length: 10 }, (_, index) => index);
    const fills: WalletFill[] = [];
    const limit = 1000;
    // Arcus uses inclusive microseconds, including the last fractional millisecond in December.
    const endMicros = Math.min((to + 1) * 1000 - 1, now * 1000);
    const page = (subaccount: number, start: number, end: number) => {
      const params = new URLSearchParams({
        address, accountIndex: String(subaccount), from: String(start), to: String(end), limit: String(limit),
      });
      return history("https://api.arcus.xyz/v1/fills?" + params);
    };
    let remaining = 25;
    for (const subaccount of subaccounts) {
      const scan = await collectFills(cursor => page(subaccount, from * 1000, cursor), {
        address, subaccount, from: from * 1000, to: endMicros, limit, maxPages: remaining,
      });
      fills.push(...scan.fills);
      remaining -= scan.pages;
      if (!scan.complete) {
        return arcusResult(fills, scan.failed && !fills.length ? "unavailable" : "partial", to);
      }
    }
    const verified = await verifyEmptyPointsWeeks(fills, query => page(query.subaccount, query.from, query.to), {
      address, subaccounts, from, to, limit, maxPages: remaining, shouldStop: () => signal.aborted,
    });
    return arcusResult(verified.fills, verified.complete ? "complete" : "partial", to);
  }

  if (project === "txflow") {
    const scan = await collectTxHistory((offset, endTimeMs) => history("https://rpc.txflow.com/info", {
      type: "userFills", user: address, accountType: ["perp"], startTimeMs: from, endTimeMs, limit: 300, offset,
    }), normalizeTxFill, { from, to, limit: 300, maxPages: 80, windowLimit: 2000 });
    return tradingActivity(project, scan.rows.map(fill => netFill(fill, fill.sequence)), to, scan.status);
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
    const scan = await collectEntropyHistory(cursor => history("https://api.hyperliquid.xyz/info", {
      type: "userFillsByTime", user: address, startTime: Math.max(cursor, from), endTime: to, aggregateByTime: false,
    }), normalize, { to, limit: 2000, maxPages: 8, kind: "fills" });
    // Hyperliquid trade IDs are not chronological within one millisecond.
    return tradingActivity(project, scan.rows.map((fill, i) => netFill(fill, String(i))), to,
      scan.retentionLimited ? "partial" : scan.status);
  }

  const scan = await collectBulkHistory(cursor => history("https://mainnet-api1.bulk.trade/api/v1/account", {
    type: "fills", user: address, limit: 5000, ...(cursor ? { cursor } : {}),
  }), row => normalizeBulkFill(row, address));
  return tradingActivity(project, scan.status === "complete" ? bulkTradingFills(scan.rows) : scan.rows, to, scan.status);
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

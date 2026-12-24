import { parse } from "lossless-json";
import { collectBulkHistory, normalizeBulkFill } from "./bulk-wallet";
import { collectEntropyHistory, normalizeHyperliquidPerpFill } from "./entropy-wallet";
import { riseFill, riseMarketNames, riseRecord, scanRisex } from "./risex-wallet";
import { collectTxHistory, normalizeTxFill, txRecord } from "./txflow-wallet";
import { collectFills, verifyEmptyPointsWeeks, type WalletFill } from "./wallet-analytics";
import { hyperliquidGroup, tradingActivity, WRAPPED_END, WRAPPED_START, type WrappedProject, type WrappedScan } from "./farm-wrapped";
import { readExtended } from "./farm-wrapped-extended";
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

  if (project === "variational") throw new Error("Manual data only.");
  if (to < from) return { project, status: "complete", days: [] };
  if (project === "extended") return readExtended(address, signal, to);
  if (project === "pacifica") return readPacifica(address, to, history);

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
    return tradingActivity(project, scan.rows, to, scan.status);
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
    return tradingActivity(project, scan.rows.map(fill => ({
      ...fill, market: names?.get(fill.instrument) ?? "",
    })), to, scan.status);
  }

  if (project === "entropy") {
    // Unrelated markets advance the account cursor but need no financial parsing.
    const normalize = (raw: unknown) => hyperliquidGroup(txRecord(raw).coin) ? normalizeHyperliquidPerpFill(raw) : null;
    const scan = await collectEntropyHistory(cursor => history("https://api.hyperliquid.xyz/info", {
      type: "userFillsByTime", user: address, startTime: Math.max(cursor, from), endTime: to, aggregateByTime: false,
    }), normalize, { to, limit: 2000, maxPages: 8, kind: "fills" });
    return tradingActivity(project, scan.rows, to, scan.retentionLimited ? "partial" : scan.status);
  }

  const scan = await collectBulkHistory(cursor => history("https://mainnet-api1.bulk.trade/api/v1/account", {
    type: "fills", user: address, limit: 5000, ...(cursor ? { cursor } : {}),
  }), row => normalizeBulkFill(row, address));
  return tradingActivity(project, scan.rows, to, scan.status);
}

function arcusResult(fills: WalletFill[], status: WrappedScan["status"], to: number): WrappedScan {
  return tradingActivity("arcus", fills.map(fill => ({
    time: Math.floor(fill.createdAtMicros / 1000), notional: fill.notionalUsd,
    fee: fill.feeUsd, feeToken: "USD", market: fill.market,
  })), to, status);
}

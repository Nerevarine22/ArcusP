import { tradingActivity, WRAPPED_START, type WrappedFill, type WrappedScan } from "./farm-wrapped";
import { txAtoms, txRecord, txUsd } from "./txflow-wallet";

const scale = txAtoms("1");
const pageSize = 1000;
const maxPages = 50;
const perpSides = new Set(["open_long", "close_long", "open_short", "close_short"]);

// Pacifica's price is the execution price. entry_price can be the cost basis of a closed position.
function execution(row: Record<string, unknown>, to: number): WrappedFill | null {
  const time = Number(row.created_at);
  if (!Number.isSafeInteger(time) || time <= 0) throw new Error("Invalid Pacifica timestamp.");
  if (time < WRAPPED_START || time > to) return null;
  if (row.spot_fee != null || row.side === "buy" || row.side === "sell") return null;
  if (!perpSides.has(String(row.side)) || typeof row.symbol !== "string") throw new Error("Invalid Pacifica fill.");
  const amount = txAtoms(row.amount), price = txAtoms(row.price);
  if (amount <= BigInt(0) || price <= BigInt(0)) throw new Error("Invalid Pacifica trade size.");
  return {
    time, market: row.symbol, fee: txUsd(txAtoms(row.fee)), feeToken: "USD",
    // The trade event already accounts for the execution fee.
    realizedPnl: typeof row.pnl === "string" && /^-?\d{1,40}(\.\d{1,18})?$/.test(row.pnl) ? row.pnl : undefined,
    notional: txUsd((amount * price + scale / BigInt(2)) / scale),
  };
}

export async function readPacifica(address: string, to: number, history: (url: string) => Promise<unknown>): Promise<WrappedScan> {
  // Supplying both bounds limits the range to 30 days. Request from Jan 1 and
  // enforce the scan cutoff locally. A cursor keeps distinct fills in the same millisecond.
  const query = new URLSearchParams({ account: address, start_time: String(WRAPPED_START), limit: String(pageSize) });
  const fills: WrappedFill[] = [];
  const seen = new Set<string>();
  const cursors = new Set<string>();
  let incomplete = false;
  for (let page = 0; page < maxPages; page++) {
    try {
      const response = txRecord(await history("https://api.pacifica.fi/api/v1/trades/history?" + query));
      if (response.success !== true || !Array.isArray(response.data) || response.data.length > pageSize) break;
      for (const entry of response.data) {
        try {
          const row = txRecord(entry);
          const id = String(row.history_id);
          if (!/^\d+$/.test(id)) throw new Error("Invalid Pacifica history ID.");
          if (seen.has(id)) continue;
          const fill = execution(row, to);
          if (fill) fills.push(fill);
          seen.add(id);
        } catch { incomplete = true; }
      }
      if (response.has_more === false) return tradingActivity("pacifica", fills, to, incomplete ? "partial" : "complete");
      const cursor = response.next_cursor;
      if (response.has_more !== true || !response.data.length || typeof cursor !== "string" || !cursor || cursors.has(cursor)) break;
      cursors.add(cursor);
      query.set("cursor", cursor);
    } catch { break; }
  }
  return tradingActivity("pacifica", fills, to, fills.length ? "partial" : "unavailable");
}

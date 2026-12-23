import { parse } from "lossless-json";
import { tradingActivity, WRAPPED_START, type WrappedFill, type WrappedScan } from "./farm-wrapped";
import { txAtoms, txRecord, txUsd } from "./txflow-wallet";

// Extended's authenticated endpoints describe the key's account, not an arbitrary
// EVM address. Keep the explicit wallet-to-subaccount mapping on the local server.
export function hasLocalExtendedKeys() {
  return process.env.NODE_ENV === "development" && !!process.env.WRAPPED_EXTENDED_KEYS;
}

function keysFor(address: string): string[] {
  if (!hasLocalExtendedKeys()) return [];
  const config = process.env.WRAPPED_EXTENDED_KEYS!;
  const entries = Object.entries(txRecord(JSON.parse(config)));
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const [owner, list] of entries) {
    if (!/^0x[0-9a-f]{40}$/i.test(owner) || !Array.isArray(list) || list.length > 10) throw new Error("Invalid Extended settings.");
    for (const key of list) {
      if (typeof key !== "string" || !key.trim() || seen.has(key)) throw new Error("Invalid Extended key mapping.");
      seen.add(key);
      if (owner.toLowerCase() === address.toLowerCase()) keys.push(key);
    }
  }
  return keys;
}

function earnedPoints(seasons: unknown, to: number) {
  if (!Array.isArray(seasons)) throw new Error("Missing Extended seasons.");
  let points = BigInt(0), found = false;
  for (const season of seasons) {
    const epochs = txRecord(season).epochRewards;
    if (!Array.isArray(epochs)) throw new Error("Missing Extended epochs.");
    for (const entry of epochs) {
      const epoch = txRecord(entry);
      const end = Date.parse(String(epoch.endDate));
      if (!Number.isFinite(end)) throw new Error("Invalid epoch end.");
      if (end < WRAPPED_START || end > to) continue;
      points += txAtoms(epoch.pointsReward);
      found = true;
    }
  }
  return found ? Number(txUsd(points)) : undefined;
}

export async function readExtended(address: string, signal: AbortSignal, to: number): Promise<WrappedScan | null> {
  const keys = keysFor(address);
  if (!keys.length) return null;
  async function get(path: string, key?: string) {
    const response = await fetch("https://api.starknet.extended.exchange/api/v1/" + path, {
      cache: "no-store", redirect: "error", signal,
      headers: { Accept: "application/json", ...(key ? { "X-Api-Key": key } : {}) },
    });
    if (!response.ok) throw new Error("Extended unavailable.");
    const body = txRecord(parse(await response.text(), null, { parseNumber: value => value }));
    if (body.status !== "OK" || !Array.isArray(body.data)) throw new Error("Invalid Extended response.");
    return { rows: body.data.map(txRecord), pagination: body.pagination };
  }

  // Rewards are client-wide. Count them once even with multiple sub-account keys.
  const rewards = get("user/rewards/earned", keys[0]).then(({ rows }) => earnedPoints(rows, to)).catch(() => undefined);
  const trades: WrappedFill[] = [];
  const seen = new Set<string>();
  let partial = false;
  const markets = await get("info/markets").catch(() => null);
  const names = new Map(markets?.rows.map(row => [row.name, row]));
  if (!markets) partial = true;
  else for (const key of keys) {
    try {
      let cursor = "";
      const cursors = new Set<string>();
      for (;;) {
        const params = new URLSearchParams({ limit: "1000", endTime: String(to) });
        if (cursor) params.set("cursor", cursor);
        const { rows, pagination } = await get("user/trades?" + params, key);
        if (!rows.length) break;
        let oldest = Infinity;
        for (const row of rows) {
          const time = Number(row.createdTime);
          if (!Number.isSafeInteger(time) || !row.id || !row.accountId) throw new Error("Invalid execution.");
          oldest = Math.min(oldest, time);
          const id = row.accountId + "/" + row.id;
          if (time < WRAPPED_START || time > to || seen.has(id)) continue;
          seen.add(id);
          const market = names.get(row.market);
          if (market?.type === "SPOT" || row.tradeType === "CONVERSION") continue;
          if (market?.type !== "PERPETUAL" || !["USD", "USDC"].includes(String(market.collateralAssetName))) {
            partial = true;
            continue;
          }
          const value = txAtoms(row.value);
          if (value <= BigInt(0)) throw new Error("Invalid trade value.");
          trades.push({ time, market: String(market.assetName), notional: txUsd(value), fee: txUsd(txAtoms(row.fee)), feeToken: "USD" });
        }
        if (oldest < WRAPPED_START) break;
        const next = pagination && txRecord(pagination).cursor;
        if (next == null || next === "") {
          if (!pagination && rows.length >= 1000) partial = true;
          break;
        }
        cursor = String(next);
        if (!/^\d+$/.test(cursor) || cursors.has(cursor) || cursors.size >= 49) {
          partial = true;
          break;
        }
        cursors.add(cursor);
      }
    } catch { partial = true; }
    if (signal.aborted) break;
  }
  const points = await rewards;
  const status = !partial ? "complete" : trades.length || points !== undefined ? "partial" : "unavailable";
  return { ...tradingActivity("extended", trades, to, status), points };
}

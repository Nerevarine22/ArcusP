import { parse } from "lossless-json";
import { tradingActivity, WRAPPED_START, type WrappedFill, type WrappedScan } from "./farm-wrapped";
import { txAtoms, txRecord, txUsd } from "./txflow-wallet";

// Each deployment has its own account indexes, trade IDs and cursor space.
const hosts = {
  lighter: "https://mainnet.zklighter.elliot.ai",
  "lighter-rh": "https://api.rh.lighter.xyz",
};
const ordersPerPage = 1000;
const maxOrderPages = 25;
const utcDay = (ms: number) => Math.floor(ms / 86_400_000);

function nextCursor(value: unknown, seen: Set<string>) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || seen.has(value)) throw new Error("Invalid Lighter cursor.");
  seen.add(value);
  return value;
}

function identifier(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,24}$/.test(value)) throw new Error("Invalid Lighter ID.");
  return value;
}

function positive(amount: bigint) {
  return amount > BigInt(0) ? amount : BigInt(0);
}

function feeRate(value: unknown) {
  if (value === undefined) return BigInt(0);
  if (typeof value !== "string" || !/^-?\d{1,7}$/.test(value)) throw new Error("Invalid Lighter fee.");
  return BigInt(value);
}

// Position fields are optional. Losing a checkpoint must not drop the order
// from volume, fees or activity. A single account can have many order groups.
function positionStep(instrument: string, isAsk: unknown, size: unknown, before: unknown,
  sequence: string, lastSequence: string, signedFee: bigint): WrappedFill["position"] {
  if (typeof isAsk !== "boolean" || typeof size !== "string" || !/^\d{1,40}(\.\d{1,18})?$/.test(size)
    || typeof before !== "string" || !/^-?\d{1,40}(\.\d{1,18})?$/.test(before)
    || BigInt(lastSequence) < BigInt(sequence)) return;
  return { instrument, side: isAsk ? "SELL" : "BUY", size, startPosition: before, sequence, lastSequence, signedFee };
}

function timestamp(value: unknown) {
  const time = Number(value);
  if (!Number.isSafeInteger(time) || time <= 0) throw new Error("Invalid Lighter timestamp.");
  return time;
}

function amount(row: Record<string, unknown>) {
  const volume = txAtoms(row.usd_amount);
  if (volume <= BigInt(0)) throw new Error("Invalid Lighter volume.");
  return volume;
}

export async function readLighter(
  project: keyof typeof hosts, address: string, to: number, signal: AbortSignal,
): Promise<WrappedScan> {
  const fills: WrappedFill[] = [];
  const accounts = new Set<string>();
  const seen = new Set<string>();
  let partial = false;
  let detailPages = 15;

  async function request(path: "accountsByL1Address" | "aggregatedTrades" | "trades", query: URLSearchParams): Promise<Record<string, unknown>> {
    const response = await fetch(hosts[project] + "/api/v1/" + path + "?" + query, {
      cache: "no-store", redirect: "error", signal, headers: { Accept: "application/json" },
    });
    const data = txRecord(parse(await response.text(), null, { parseNumber: value => value }));
    if (path === "accountsByL1Address" && !query.has("cursor") && response.status === 400 && data.code === "21100") {
      return { sub_accounts: [] };
    }
    if (!response.ok || data.code !== "200") throw new Error("Lighter history unavailable.");
    return data;
  }

  // An order spanning midnight cannot be assigned to one trading day. Retrieve
  // only its fills, filtered to the same market, trade type and maker/taker role.
  async function splitOrder(row: Record<string, unknown>, index: string, expected: number) {
    const role = row.role;
    if (role !== "maker" && role !== "taker") throw new Error("Unknown Lighter role.");
    const query = new URLSearchParams({
      account_index: index, market_id: identifier(row.market_id), market_type: "perp",
      order_index_str: identifier(row.order_id), type: String(row.type), role,
      sort_by: "timestamp", sort_dir: "desc", limit: "100",
    });
    const cursors = new Set<string>();
    const ids = new Set<string>();
    while (detailPages > 0) {
      detailPages--;
      const data = await request("trades", query);
      if (!Array.isArray(data.trades)) throw new Error("Invalid Lighter fills.");
      for (const entry of data.trades) {
        const trade = txRecord(entry);
        const id = identifier(trade.trade_id_str ?? trade.trade_id);
        if (ids.has(id)) continue;
        const side = (role === "maker") === trade.is_maker_ask ? "ask" : "bid";
        if (typeof trade.is_maker_ask !== "boolean" || trade[side + "_account_id"] !== index ||
          trade.market_id !== row.market_id || trade.market_kind !== "perps" ||
          (trade[side + "_id_str"] ?? trade[side + "_id"]) !== row.order_id) throw new Error("Unexpected Lighter fill.");
        ids.add(id);
        const time = timestamp(trade.timestamp);
        if (time < WRAPPED_START || time > to) continue;
        // Unlike the aggregate's USD fees, individual fill fees are rates
        // in millionths of notional (100 = 1 bp). Zero rates are omitted.
        const rate = feeRate(trade[role + "_fee"]), integrator = feeRate(trade["integrator_" + role + "_fee"]);
        const volume = amount(trade);
        fills.push({ time, market: String(row.market_symbol), notional: txUsd(volume),
          fee: txUsd(volume * (positive(rate) + positive(integrator)) / BigInt(1_000_000)), feeToken: "USD",
          position: row.fee_asset_id === "3" ? positionStep(index + ":" + row.market_id, side === "ask", trade.size,
            trade[role + "_position_size_before"], id, id, volume * (rate + integrator) / BigInt(1_000_000)) : undefined });
      }
      const cursor = nextCursor(data.next_cursor, cursors);
      if (!cursor || !data.trades.length) break;
      query.set("cursor", cursor);
    }
    if (ids.size !== expected) partial = true;
  }

  async function addOrder(row: Record<string, unknown>, index: string) {
    if (row.market_kind === "spot" || row.market_kind === "bo") return;
    if (row.account_index !== index || row.market_kind !== "perps") throw new Error("Unexpected Lighter order.");
    const first = timestamp(row.first_timestamp), last = timestamp(row.last_timestamp);
    const count = Number(row.fill_count);
    if (last < first || !Number.isSafeInteger(count) || count < 1) throw new Error("Invalid Lighter order.");
    if (last < WRAPPED_START || first > to) return;
    // A single order can have separate maker and taker groups. Use the
    // execution range, not the order ID, to remove overlapping page entries.
    const key = [row.market_id, row.first_trade_id, row.last_trade_id].map(identifier).join(":");
    if (seen.has(key)) return;
    seen.add(key);
    if (utcDay(first) !== utcDay(last) || last > to) return splitOrder(row, index, count);
    const fee = txAtoms(row.fee), integrator = txAtoms(row.integrator_fee ?? "0");
    fills.push({
      time: first, fillCount: count, market: String(row.market_symbol), notional: txUsd(amount(row)),
      fee: txUsd(positive(fee) + positive(integrator)), feeToken: row.fee_asset_id === "3" ? "USD" : "",
      position: row.fee_asset_id === "3" ? positionStep(index + ":" + row.market_id, row.is_ask, row.size,
        row.position_size_before, identifier(row.first_trade_id), identifier(row.last_trade_id), fee + integrator) : undefined,
    });
  }

  try {
    const lookup = new URLSearchParams({ l1_address: address });
    const cursors = new Set<string>();
    for (let page = 0; page < 5; page++) {
      const data = await request("accountsByL1Address", lookup);
      if (!Array.isArray(data.sub_accounts)) throw new Error("Missing Lighter accounts.");
      for (const entry of data.sub_accounts) {
        const account = txRecord(entry);
        // Only main and personal subaccounts. Public pools have separate volume.
        if (account.account_type !== "0" && account.account_type !== "1") continue;
        if (String(account.l1_address).toLowerCase() !== address.toLowerCase()) {
          partial = true;
          continue;
        }
        accounts.add(identifier(account.index));
      }
      const cursor = nextCursor(data.next_cursor, cursors);
      if (!cursor) break;
      if (page === 4) partial = true;
      lookup.set("cursor", cursor);
    }

    // Visit every account before fetching a second page for any one of them.
    const queue = [...accounts].map(index => ({ index, cursor: "", cursors: new Set<string>() }));
    for (let page = 0; queue.length && page < maxOrderPages; page++) {
      const account = queue.shift()!;
      const query = new URLSearchParams({
        account_index: account.index, market_type: "perp", limit: String(ordersPerPage),
        start_timestamp: String(WRAPPED_START), end_timestamp: String(to + 1),
      });
      if (account.cursor) query.set("cursor", account.cursor);
      const data = await request("aggregatedTrades", query);
      if (!Array.isArray(data.trades)) throw new Error("Invalid Lighter page.");
      for (const entry of data.trades) {
        try { await addOrder(txRecord(entry), account.index); }
        catch { partial = true; }
      }
      account.cursor = nextCursor(data.next_cursor, account.cursors);
      if (account.cursor && data.trades.length) queue.push(account);
      else if (account.cursor) partial = true;
    }
    if (queue.length) partial = true;
  } catch {
    return tradingActivity(project, fills, to, fills.length ? "partial" : "unavailable");
  }
  return tradingActivity(project, fills, to, partial ? "partial" : "complete");
}

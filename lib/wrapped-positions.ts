import { txAtoms, txUsd, type TxFill } from "./txflow-wallet";

export type PositionPnl = { best?: string; worst?: string };

// Local to one wallet scan. Keep the actual instrument (including the venue,
// account and margin mode), even when multiple markets share a display ticker.
export type PositionStep = Pick<TxFill, "instrument" | "side" | "size" | "startPosition" | "sequence"> & {
  lastSequence?: string;
  signedFee?: bigint;
};
export type PositionExecution = PositionStep & { time: number; value: bigint; fee: bigint; grouped: boolean };

const zero = BigInt(0);

function extremes(best: bigint, worst: bigint): PositionPnl {
  return { ...(best > zero && { best: txUsd(best) }), ...(worst < zero && { worst: txUsd(worst) }) };
}

// Only positions opened AND fully closed within the scan count. For a flat
// position, proceeds minus purchases minus signed fees is the realized USD
// result, independent of the venue's convention for per-fill closed PnL.
export function closedPositionPnl(rows: PositionExecution[]): PositionPnl | undefined {
  const books = new Map<string, { size: bigint; cash: bigint | null; last?: bigint }>();
  let best = zero, worst = zero;
  rows.sort((a, b) => a.time - b.time || Number(BigInt(a.sequence) - BigInt(b.sequence)));
  for (const row of rows) {
    const book = books.get(row.instrument);
    const before = row.startPosition === null ? book?.size : txAtoms(row.startPosition);
    if (before === undefined) return; // No confirmed starting size for this market.
    if (book && book.size !== before) return; // Missing or inconsistent executions.
    if (book?.last !== undefined && BigInt(row.sequence) <= book.last) return;
    const last = row.lastSequence === undefined ? undefined : BigInt(row.lastSequence);
    const amount = txAtoms(row.size);
    if (amount <= zero) return;
    const buy = row.side === "BUY";
    const size = before + (buy ? amount : -amount);
    const cash = (buy ? -row.value : row.value) - (row.signedFee ?? row.fee);
    const accrued = before === zero ? zero : book?.cash ?? null;
    const flipped = before !== zero && size !== zero && (before > zero) !== (size > zero);
    if (flipped && row.grouped) return; // The prices on each side of zero are unknown.
    if (size === zero || flipped) {
      // A reversal at one price closes the old side and opens a new one.
      // Split the fee proportionally and conserve the exact remainder.
      const closing = flipped ? cash * (before < zero ? -before : before) / amount : cash;
      if (accrued !== null) {
        const pnl = accrued + closing;
        if (pnl > best) best = pnl;
        if (pnl < worst) worst = pnl;
      }
      books.set(row.instrument, { size, cash: cash - closing, last });
    } else {
      books.set(row.instrument, { size, cash: accrued === null ? null : accrued + cash, last });
    }
  }
  return extremes(best, worst);
}

// Wallets were replayed separately. Never offset different positions or
// publish a project record when a participating wallet lacks coverage.
export function combinedPositionPnl(wallets: (PositionPnl | undefined)[]) {
  let best = zero, worst = zero;
  for (const row of wallets) {
    if (!row) return;
    const gain = txAtoms(row.best ?? "0"), loss = txAtoms(row.worst ?? "0");
    if (gain > best) best = gain;
    if (loss < worst) worst = loss;
  }
  return best || worst ? extremes(best, worst) : undefined;
}

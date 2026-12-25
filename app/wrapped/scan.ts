import { acceptsWallet, type WalletScan, type WrappedProject } from "@/lib/farm-wrapped";
import { advances, mergeBatches, validCursor, type WrappedBatch, type WrappedCursor } from "@/lib/wrapped-batches";

function pause(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });
  });
}

async function scanAddress(project: WrappedProject, address: string, signal: AbortSignal) {
  const parts: WrappedBatch[] = [];
  let cursor: WrappedCursor | undefined;
  // Each request is independently bounded by the function deadline. Retry the
  // same boundary on interruption, and only commit after reading a full response.
  for (let retries = 0; parts.length < 256;) {
    signal.throwIfAborted();
    try {
      const response = await fetch("/api/wrapped", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project, address, cursor }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(55_000)]),
      });
      if (response.status === 204 && project === "extended") return null;
      if (response.status === 429) {
        const seconds = Number(response.headers.get("retry-after")) || 5;
        if (++retries > 5 || seconds > 120) break;
        await pause(1000 * Math.max(seconds, 2 ** retries), signal);
        continue;
      }
      if (!response.ok) {
        if (response.status < 500) break;
        throw new Error();
      }
      const part: WrappedBatch = await response.json();
      if (part.project !== project || !Array.isArray(part.days)) break;
      if (cursor && part.status === "unavailable" && !part.days.length) throw new Error();
      const next = part.next;
      if (next) {
        if (!validCursor(project, next, Number.MAX_SAFE_INTEGER)) break;
        if (cursor && !advances(project, cursor, next)) break;
      }
      parts.push(part);
      if (!next) break;
      cursor = next;
      retries = 0;
      if (part.retryAfter) {
        if (part.retryAfter > 120) break;
        await pause(part.retryAfter * 1000, signal);
      }
    } catch (error) {
      signal.throwIfAborted();
      const interrupted = error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError");
      if ((!cursor && !interrupted) || retries++ >= 2) break;
      await pause(1000 * retries, signal);
    }
  }
  if (!parts.length) throw new Error();
  return mergeBatches(parts);
}

// One in-flight wallet per provider. A failed request cannot erase the rest of a batch.
export async function scanWallets(
  wallets: string[], projects: WrappedProject[], signal: AbortSignal, progress: (done: number, total: number) => void,
) {
  const queues = projects.map(project => ({
    project, addresses: wallets.filter(wallet => acceptsWallet(project, wallet)),
  }));
  const total = queues.reduce((count, queue) => count + queue.addresses.length, 0);
  const results: WalletScan[] = [];
  let done = 0;
  progress(0, total);
  await Promise.all(queues.map(async ({ project, addresses }) => {
    for (const wallet of addresses) {
      signal.throwIfAborted();
      try {
        const scan = await scanAddress(project, wallet, signal);
        if (scan) results.push({ wallet, scan });
      } catch {
        signal.throwIfAborted();
        results.push({ wallet, scan: { project, status: "unavailable", days: [] } });
      } finally {
        progress(++done, total);
      }
    }
  }));
  return results;
}

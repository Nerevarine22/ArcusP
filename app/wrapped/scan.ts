import { acceptsWallet, type WalletScan, type WrappedProject } from "@/lib/farm-wrapped";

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
        const response = await fetch("/api/wrapped", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ project, address: wallet }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(55_000)]),
        });
        if (response.status === 204 && project === "extended") continue;
        if (!response.ok) throw new Error();
        const scan = await response.json();
        if (scan.project !== project || !Array.isArray(scan.days)) throw new Error();
        results.push({ wallet, scan });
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

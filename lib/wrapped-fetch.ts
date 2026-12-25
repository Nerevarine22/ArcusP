import { setTimeout as wait } from "node:timers/promises";

// Only for read-only exchange queries. Back off on transient failures without
// consuming another page or moving the wallet's cursor.
export async function wrappedFetch(url: string, init: RequestInit & { signal: AbortSignal }, defer = false) {
  for (let attempt = 0; ; attempt++) {
    init.signal.throwIfAborted();
    let delay = 500 * 2 ** attempt;
    try {
      const response = await fetch(url, init);
      if (defer && response.status === 429) return response;
      if (attempt >= 2 || (response.status !== 429 && response.status !== 408 && response.status < 500)) return response;
      const retry = response.headers.get("retry-after");
      if (retry) {
        const ms = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now();
        if (ms > 8000) return response;
        if (ms > delay) delay = ms;
      }
      await response.body?.cancel();
    } catch (error) {
      if (attempt >= 2 || init.signal.aborted) throw error;
    }
    await wait(delay, undefined, { signal: init.signal });
  }
}

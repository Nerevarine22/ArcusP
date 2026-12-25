import { featureFlags } from "@/lib/features";
import { acceptsWallet, normalizeWallet, supportedWrappedProjects } from "@/lib/farm-wrapped";
import { readWrapped, WrappedRateLimit } from "@/lib/farm-wrapped-source";
import { validCursor } from "@/lib/wrapped-batches";

export const runtime = "nodejs";
export const maxDuration = 60;

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return new Response(null, { status: 415, headers });
  }
  const body = await request.json().catch(() => null);
  const project = supportedWrappedProjects.find(id => id === body?.project);
  const address = typeof body?.address === "string" ? normalizeWallet(body.address.trim()) : null;
  if (!project || !address || !acceptsWallet(project, address)) {
    return Response.json({ error: "Enter a valid address for this project." }, { status: 400, headers });
  }
  if (project === "txflow" && !featureFlags.multiExchange && !featureFlags.txflow) {
    return new Response(null, { status: 503, headers });
  }
  const now = Date.now();
  if (body.cursor !== undefined && !validCursor(project, body.cursor, now)) {
    return new Response(null, { status: 400, headers });
  }
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(50_000)]);
  try {
    const scan = await readWrapped(project, address, signal, now, body.cursor);
    if (!scan) return new Response(null, { status: 204, headers });
    return Response.json(scan, { headers });
  } catch (error) {
    if (error instanceof WrappedRateLimit) {
      return new Response(null, { status: 429, headers: { ...headers, "Retry-After": String(error.seconds) } });
    }
    return Response.json({ error: "Project data is unavailable." }, { status: 502, headers });
  }
}

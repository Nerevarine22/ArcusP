import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(specifier, context, next) {
  if (specifier.startsWith("@/lib/")) return next(new URL(".." + specifier.slice(1) + ".ts", import.meta.url).href, context);
  if (/^\.\/[\w-]+$/.test(specifier) && context.parentURL.endsWith(".ts")) {
    return next(specifier + ".ts", context);
  }
  return next(specifier, context);
} });
const { WRAPPED_START, WRAPPED_END, parseWallets, parseWrappedPoints, parseTradingInput, wrappedToken, tradingActivity, wrappedProjects, buildWrappedReport } = await import("../lib/farm-wrapped.ts");
const { cardFilename, example, marketRows, png, pointLabel, projectValue, renderCard, symbol } = await import("../app/wrapped/cards.ts");
const { readWrapped } = await import("../lib/farm-wrapped-source.ts");
const { collectTxHistory } = await import("../lib/txflow-wallet.ts");
const { scanWallets } = await import("../app/wrapped/scan.ts");
const { POST } = await import("../app/api/wrapped/route.ts");
const evm = "0x" + "a".repeat(40), other = "0x" + "1".repeat(40);
const solana = "GCymMCdrcxffEnUdUwzaxjAYXHduvrnoPg4o4XBzkqur";
const day = (day, volume, fills = 1) => ({ day, volume, fills });
const result = (wallet, project, days, extra = {}) => ({ wallet, scan: { project, days, status: "complete", ...extra } });

const fill = (market, notional, fee, feeToken = "USDC", time = WRAPPED_START) => ({ market, notional, fee, feeToken, time });

test("wallet input keeps Solana case, ignores EVM duplicates and flags invalid entries", () => {
  const input = [evm, evm.toUpperCase(), solana, "bad", solana].join(",\n ");
  assert.deepEqual(parseWallets(input), { wallets: [evm, solana], duplicates: 2, invalid: [4] });
  assert.deepEqual(parseWallets(" ;   "), { wallets: [], duplicates: 0, invalid: [] });
});

test("UTC year boundaries, current cutoff and exact decimal volume", () => {
  const fills = [WRAPPED_START - 1, WRAPPED_START, WRAPPED_START + 1, WRAPPED_END - 1, WRAPPED_END]
    .map(time => fill("BTC-USD", "0.100000000000000001", "0.01", "USD", time));
  const first = day(0, "0.200000000000000002", 2);
  assert.deepEqual(tradingActivity("arcus", fills, WRAPPED_START + 1, "complete").days, [first]);
  const activity = tradingActivity("arcus", fills, WRAPPED_END + 100, "complete");
  assert.deepEqual(activity.days, [first, day(364, "0.100000000000000001")]);
  assert.deepEqual(activity.tokens, [{ token: "BTC", volume: "0.300000000000000003" }]);
  assert.equal(activity.feesPaid, "0.03");
});

test("one project card per active source, one count per wallet, fill and UTC day", () => {
  const first = result(evm, "arcus", [day(30, "10"), day(31, "10")]);
  const report = buildWrappedReport([
    first, { ...first, wallet: evm.toUpperCase() },
    result(other, "arcus", [day(31, "14"), day(32, "10", 2)]),
    result(other, "txflow", [day(30, "101"), day(76, "1")], { status: "partial" }),
    result(evm, "extended", [], { points: 40 }),
    result(other, "extended", [], { points: 60 }),
    result(evm, "entropy", []), result(solana, "bulk", [], { status: "unavailable" }),
  ]);
  assert.deepEqual(report.total, { volume: "146", fills: 7, days: 4, streak: 3, peakMonth: "January", wallets: 2, partial: true,
    feesPaid: null, favoriteToken: null, manualTrading: false });
  assert.deepEqual(report.projects.map(row => row.id), ["arcus", "txflow", "extended"]);
  const [arcus, txflow, extended] = report.projects;
  assert.equal(arcus.volume, "44");
  assert.equal(arcus.days, 3);
  assert.equal(arcus.peakMonth, "February");
  assert.equal(arcus.partial, false);
  assert.equal(txflow.partial, true);
  assert.equal(extended.points, 100);
  assert.ok(!JSON.stringify(report).includes(evm));
});

test("unavailable scans do not turn into zero activity or sample cards", () => {
  const missing = result(other, "arcus", [], { status: "unavailable" });
  const empty = buildWrappedReport([missing, result(evm, "extended", [], { points: 0 })]);
  assert.deepEqual(empty.projects, []);
  assert.equal(empty.total.partial, true);
  const mixed = buildWrappedReport([missing, result(evm, "arcus", [day(12, "500")])]);
  assert.equal(mixed.projects[0].partial, true);
  assert.equal(mixed.projects[0].wallets, 1);
  assert.equal(mixed.total.volume, "500");
});

test("manual project totals distinguish blank, zero, decimal and invalid input", () => {
  assert.equal(parseWrappedPoints("   "), undefined);
  assert.equal(parseWrappedPoints("0"), 0);
  assert.equal(parseWrappedPoints(" 72834,57 "), 72834.57);
  assert.equal(parseWrappedPoints(".000001"), 0.000001);
  assert.equal(parseWrappedPoints("1.2"), 1.2);
  for (const input of ["-5", "2,3.4", "Infinity", "1e3", "0x10", "0.0000001", "1234567890123456"]) {
    assert.equal(parseWrappedPoints(input), null);
  }
});

test("points apply once per selected project across wallets, including projects with no trading history", () => {
  const scans = [result(evm, "arcus", [day(1, "100")]), result(other, "arcus", [day(2, "5")]),
    result(evm, "risex", [], { status: "unavailable" })];
  const totals = { arcus: 12345.67, risex: 0, bulk: 0.000001, txflow: 500 };
  const report = buildWrappedReport(scans, totals, ["arcus", "risex", "bulk"]);
  assert.deepEqual(report.total, buildWrappedReport(scans).total);
  assert.deepEqual(report.projects.map(row => row.id), ["arcus", "risex", "bulk"]);
  assert.deepEqual(report.projects.map(pointLabel), ["12,345.67 points", "0 points", "0.000001 AURA"]);
  assert.deepEqual(report.projects.map(row => projectValue(row)), ["$105", "0 points", "0.000001 AURA"]);
  assert.equal(report.projects[1].partial, true);
  assert.equal(report.projects[2].wallets, 0);
  assert.equal(buildWrappedReport(scans).projects.length, 1);
  assert.equal(buildWrappedReport([], { entropy: 1 }).projects.map(pointLabel)[0], "1 Entropy point");
});

test("manual Extended Xpoints replace wallet Xpoints until cleared", () => {
  const scans = [result(evm, "extended", [], { points: 40 }), result(other, "extended", [], { points: 60 })];
  const manual = buildWrappedReport(scans, { extended: 0 });
  assert.equal(projectValue(manual.projects[0]), "0 Xpoints");
  const restored = buildWrappedReport(scans, {});
  assert.equal(projectValue(restored.projects[0]), "100 Xpoints");
});

test("fees are positive costs only and favorites are chosen by summed token volume, including runners-up", () => {
  const scan = (project, rows) => tradingActivity(project, rows, WRAPPED_END, "complete");
  const first = { wallet: evm, scan: scan("arcus", [fill("BTC-USD", "55", "0.03"), fill("eth-USD", "50", "-0.015")]) };
  const report = buildWrappedReport([first, first,
    { wallet: other, scan: scan("arcus", [fill("BTC-PERP", "3", "0.000000000000000001")]) },
    { wallet: evm, scan: scan("risex", [fill("SOL/USDC", "64", "0.02"), fill("ETH/USDC", "35", "0.05")]) },
  ]);
  assert.deepEqual(report.projects.map(row => row.favoriteToken), ["BTC", "SOL"]);
  assert.equal(report.total.favoriteToken, "ETH");
  assert.equal(report.total.feesPaid, "0.100000000000000001");
  assert.equal(report.total.volume, "207");
  assert.equal(report.total.wallets, 2);
  const unknown = scan("txflow", [fill("Market #21", "133", "0.25", "BTC")]);
  assert.equal(unknown.status, "partial");
  assert.equal(unknown.feesPaid, undefined);
  assert.deepEqual(unknown.tokens, []);
  assert.equal(wrappedToken("io:SNDK"), "SNDK");
  assert.equal(wrappedToken("xyz:SNDK"), "SNDK");
  assert.equal(wrappedToken("1000pepe-USD-PERP"), "1000PEPE");
  assert.equal(wrappedToken(evm), "");
});

test("Variational Omni manual rows combine with wallet data without creating synthetic fills or addresses", () => {
  assert.equal(wrappedProjects.includes("jumper"), false);
  const { value, error } = parseTradingInput("12,62", [{ token: "btc", volume: "32500" }, { token: "ETH", volume: "18540" }]);
  assert.equal(error, "");
  assert.ok(parseTradingInput("-5", []).error);
  assert.ok(parseTradingInput("", [{ token: "ABC", volume: "" }]).error);
  assert.ok(parseTradingInput("", [{ token: evm, volume: "100" }]).error);
  const scans = [{ wallet: evm, scan: tradingActivity("extended", [fill("ETH", "24000", "24.5")], WRAPPED_END, "complete") }];
  const report = buildWrappedReport(scans, { variational: 123 }, wrappedProjects, { variational: value, extended: value });
  assert.equal(report.total.favoriteToken, "ETH");
  assert.equal(report.projects[1].favoriteToken, "BTC");
  assert.equal(report.projects[1].volume, "51040");
  assert.equal(report.total.volume, "75040");
  assert.equal(report.total.feesPaid, "37.12");
  assert.equal(report.total.fills, 1);
  assert.equal(report.total.wallets, 1);
  assert.equal(report.total.partial, false);
  assert.equal(report.projects[1].wallets, 0);
  assert.deepEqual(buildWrappedReport(scans, {}, ["arcus"], { variational: value }).projects, []);
  const noTicker = parseTradingInput("0", [{ token: "", volume: "500" }]).value;
  const manual = buildWrappedReport([], {}, wrappedProjects, { variational: noTicker });
  assert.equal(manual.total.feesPaid, "0");
  assert.equal(manual.total.partial, true);
  assert.equal(manual.total.favoriteToken, null);
  assert.equal(manual.total.volume, "500");
});

const pacificaFill = (history_id, extra = {}) => ({
  history_id, order_id: 75, created_at: WRAPPED_START, symbol: "SOL", side: "close_long",
  event_type: "fulfill_taker", amount: "0.3", price: "80.5", entry_price: "60", fee: "0.04", spot_fee: null, ...extra,
});

test("Pacifica reads both address types, keeps unique fills at identical timestamps and excludes spot", async t => {
  const cutoff = WRAPPED_START + 90 * 86400000;
  const requests = [];
  const first = pacificaFill("9007199254740992");
  const second = pacificaFill("9007199254740993", { fee: "-0.01", side: "open_short", event_type: "fulfill_maker" });
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    const account = url.searchParams.get("account");
    const cursor = url.searchParams.get("cursor");
    requests.push([url.origin + url.pathname, account, cursor, url.searchParams.get("start_time"),
      url.searchParams.has("end_time"), init.method, init.headers]);
    if (account === evm) return Response.json({ success: true, has_more: false, data: [
      pacificaFill(15, { symbol: "ETH", price: "100", amount: "1.15", created_at: cutoff }),
    ] });
    if (!cursor) return Response.json({ success: true, data: [first], has_more: true, next_cursor: "next/+=" });
    return Response.json({ success: true, has_more: false, data: [
      first, second, pacificaFill(3, { created_at: cutoff + 1 }), pacificaFill(4, { created_at: WRAPPED_START - 1 }),
      pacificaFill(5, { spot_fee: "0.001" }), pacificaFill(6, { side: "sell" }),
    ] });
  });
  const read = wallet => readWrapped("pacifica", wallet, new AbortController().signal, cutoff);
  const sol = await read(solana);
  const eth = await read(evm);
  assert.deepEqual(requests, [[solana, null], [solana, "next/+="], [evm, null]].map(([address, cursor]) =>
    ["https://api.pacifica.fi/api/v1/trades/history", address, cursor, String(WRAPPED_START), false, "GET", { Accept: "application/json" }]));
  assert.deepEqual(sol, { project: "pacifica", status: "complete", days: [day(0, "48.3", 2)],
    tokens: [{ token: "SOL", volume: "48.3" }], feesPaid: "0.04" });
  const report = buildWrappedReport([{ wallet: solana, scan: sol }, { wallet: evm, scan: eth }], { pacifica: 123.5 });
  assert.equal(report.projects.length, 1);
  assert.equal(pointLabel(report.projects[0]), "123.5 points");
  assert.equal(report.projects[0].favoriteToken, "ETH");
  assert.equal(report.total.volume, "163.3");
  assert.equal(report.total.feesPaid, "0.08");
  assert.equal(report.total.fills, 3);
  assert.equal(report.total.days, 2);
  assert.equal(report.total.favoriteToken, "ETH");
});

test("Pacifica flags malformed fills, repeated cursors and rate limits without losing valid activity", async t => {
  let pages = [];
  const more = { success: true, data: [pacificaFill(1)], has_more: true, next_cursor: "cursor" };
  t.mock.method(globalThis, "fetch", async () => {
    const page = pages.shift();
    return page ? Response.json(page) : new Response(null, { status: 429 });
  });
  const read = () => readWrapped("pacifica", solana, new AbortController().signal, WRAPPED_END);
  assert.equal((await read()).status, "unavailable");
  for (const responses of [[more], [more, more], [{ ...more, next_cursor: null }],
    [{ success: true, data: [pacificaFill(1), pacificaFill(2, { amount: "invalid" })], has_more: false }]]) {
    pages = responses;
    const scan = await read();
    assert.equal(scan.status, "partial");
    assert.deepEqual(scan.days, [day(0, "24.15")]);
  }
});

test("RISEx resolves market IDs to tickers and preserves trades when the market list fails", async t => {
  const trade = { market_id: "3", side: "BUY", price: "3", size: "2", fee: "0.15", id: "1", order_id: "12",
    blockchain_data: { block_number: "100", log_index: "2" }, time: String(WRAPPED_START) + "000000" };
  let missing = false;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/markets")) return missing ? new Response(null, { status: 503 })
      : Response.json({ data: { markets: [{ market_id: "3", display_name: "BNB/USDC" }] } });
    return Response.json({ data: { trades: [trade], page: 1, has_next_page: false } });
  });
  const read = () => readWrapped("risex", evm, new AbortController().signal, WRAPPED_END);
  const scan = await read();
  assert.deepEqual(scan.tokens, [{ token: "BNB", volume: "6" }]);
  assert.equal(scan.feesPaid, "0.15");
  missing = true;
  const fallback = await read();
  assert.equal(fallback.status, "partial");
  assert.equal(fallback.feesPaid, "0.15");
  assert.deepEqual(fallback.days, scan.days);
});

test("Extended only reads configured wallets, counts one annual points balance and paginates subaccounts", async t => {
  const old = process.env.WRAPPED_EXTENDED_KEYS;
  const env = process.env.NODE_ENV;
  t.after(() => {
    if (old === undefined) delete process.env.WRAPPED_EXTENDED_KEYS;
    else process.env.WRAPPED_EXTENDED_KEYS = old;
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
  });
  process.env.WRAPPED_EXTENDED_KEYS = JSON.stringify({ [evm]: ["first-fixture", "second-fixture"] });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { origin, pathname, searchParams } = new URL(url);
    assert.equal(origin, "https://api.starknet.extended.exchange");
    assert.equal(init.redirect, "error");
    const key = init.headers["X-Api-Key"];
    calls.push([pathname, key]);
    const ok = (data, cursor = null) => Response.json({ status: "OK", data, pagination: { cursor } });
    if (pathname.endsWith("/markets")) {
      assert.equal(key, undefined);
      return ok([{ name: "BTC-USD", type: "PERPETUAL", collateralAssetName: "USD", assetName: "BTC" },
        { name: "BTC-SPOT", type: "SPOT" }]);
    }
    if (pathname.endsWith("/earned")) return ok([{ epochRewards: [
      { endDate: "2025-12-31T00:00:00Z", pointsReward: "42" }, { endDate: "2026-03-03T00:00:00Z", pointsReward: "45.3" },
      { endDate: "2027-01-01T00:00:00Z", pointsReward: "1000" },
    ] }]);
    const trade = { accountId: key === "first-fixture" ? "44" : "45", id: "10", createdTime: WRAPPED_START, value: "120", market: "BTC-USD", fee: "0.20" };
    if (searchParams.has("cursor")) return ok([trade, { ...trade, id: "9", fee: "-0.05" }]);
    return ok([trade, { ...trade, id: "52", market: "BTC-SPOT" }], "1784963886257016832");
  });
  const read = address => readWrapped("extended", address, new AbortController().signal, WRAPPED_END);
  process.env.NODE_ENV = "production";
  assert.equal(await read(evm), null);
  process.env.NODE_ENV = "development";
  assert.equal(await read(other), null);
  assert.deepEqual(calls, []);
  const scan = await read(evm);
  assert.equal(scan.status, "complete");
  assert.equal(scan.points, 45.3);
  assert.deepEqual(scan.tokens, [{ token: "BTC", volume: "480" }]);
  assert.equal(scan.feesPaid, "0.4");
  assert.equal(calls.filter(([path]) => path.endsWith("/earned")).length, 1);
  assert.equal(calls.filter(([path]) => path.endsWith("/trades")).length, 4);
  assert.ok(!JSON.stringify(scan).includes("fixture"));
});

test("the summary PNG shows all project logos and total volume, with optional detailed statistics", async t => {
  const labels = [];
  const logos = [];
  const art = "/wrapped/year-2026.webp";
  let offline = false;
  const ctx = {
    drawImage(image) { logos.push(image.src); },
    save() {}, beginPath() {}, arc() {}, clip() {}, fillRect() {}, restore() {},
    moveTo() {}, bezierCurveTo() {}, stroke() {}, fill() {},
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
    measureText(text) { return { width: text.length * 20 }; },
    fillText(text) { labels.push(text); },
  };
  globalThis.Image = class {
    naturalWidth = 64;
    naturalHeight = 64;
    async decode() { if (offline && this.src === art) throw Error("Artwork unavailable"); }
  };
  globalThis.document = { fonts: { load() {} }, createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.Image; delete globalThis.document; });
  async function draw(report, id, breakdown = false, style = "studio") {
    labels.length = 0;
    logos.length = 0;
    const card = await renderCard(report, id, WRAPPED_END, { breakdown, style });
    assert.deepEqual([card.width, card.height], [1080, 1350]);
    assert.doesNotMatch(labels.join(" "), /active wallets?/i);
    return labels.join(" ");
  }
  const scans = [{ wallet: evm, scan: tradingActivity("arcus", [fill("SOL", "123", "4.5")], WRAPPED_END, "complete") }];
  const report = buildWrappedReport(scans, { arcus: 2450.25, bulk: 42, extended: 0, entropy: 3 });
  for (let count = 1; count <= example.projects.length; count++) {
    const group = { ...example, projects: example.projects.slice(0, count) };
    const cover = await draw(group, "all");
    assert.ok(cover.includes("TOTAL TRADING VOLUME $1,784,250"));
    assert.doesNotMatch(cover, /Fees paid|Favorite|points|Fills|AURA/i);
    assert.deepEqual(logos, [art, ...group.projects.map(row => symbol(row.id))]);
  }
  assert.match(await draw(report, "all"), /TOTAL TRADING VOLUME \$123/);
  assert.deepEqual(logos, [art, ...report.projects.map(row => symbol(row.id))]);
  offline = true;
  assert.match(await draw(report, "all"), /2026.*TOTAL TRADING VOLUME \$123/);
  assert.deepEqual(logos, report.projects.map(row => symbol(row.id)));
  offline = false;
  const summary = await draw(report, "all", true);
  assert.ok(!logos.includes(art));
  assert.ok(summary.includes("$4.50") && summary.includes("SOL"));
  for (const row of report.projects) {
    assert.ok(summary.includes(pointLabel(row)));
    const card = await draw(report, row.id);
    assert.ok(!logos.includes(art));
    assert.ok(card.includes(pointLabel(row).split(" ")[0]));
    assert.ok(card.includes("Manual points"));
    if (row.fills) assert.ok(card.includes("$4.50") && card.includes("SOL"));
    else assert.doesNotMatch(card, /\$0|Fills|Fees paid|Favorite token/);
  }
  const single = buildWrappedReport(scans, { arcus: 2450.25 }, ["arcus"]);
  assert.match(await draw(single, "all", true), /2,450\.25/);
  const withoutPoints = buildWrappedReport(scans);
  for (const id of ["arcus", "all"]) {
    const card = await draw(withoutPoints, id, true);
    assert.match(card, /\$123.*Fees paid.*\$4\.50.*Favorite token.*SOL.*Active days/);
  }
  const onlyPoints = buildWrappedReport([], { bulk: 500, entropy: 75 });
  assert.match(await draw(onlyPoints, "all"), /75 Entropy points.*500 AURA/);
  assert.doesNotMatch(await draw(onlyPoints, "all"), /\$0|TRADING VOLUME/);
  for (const row of example.projects) {
    const print = await draw(example, row.id, false, "horizon");
    if (row.id === "entropy") {
      assert.deepEqual(logos, ["/wrapped/horizon/hyperliquid.webp", "/brand/hyperliquid/symbol.svg",
        "/brand/hyperliquid/symbol.svg", "/brand/entropy/symbol.svg", "/brand/trade-xyz/symbol.png"]);
      assert.match(print, /Hyperliquid.*TOTAL TRADING VOLUME \$148,050.*Hyperliquid \$72,600 Entropy IO \$45,300 trade\.xyz \$30,150/);
      assert.ok(print.includes("Entropy points 3,260"));
    } else assert.deepEqual(logos, ["/wrapped/horizon/" + row.id + ".webp", symbol(row.id)]);
    assert.ok(print.includes(projectValue(row)) && print.includes(pointLabel(row).split(" ")[0]));
    assert.ok(print.includes("Fees paid") && print.includes(row.favoriteToken));
    assert.equal(print.includes("Active days"), row.fills > 0);
  }
  const landscape = "/wrapped/horizon/all.webp";
  for (let n = 1; n <= example.projects.length; n++) {
    const group = { ...example, projects: example.projects.slice(0, n) };
    const cover = await draw(group, "all", false, "horizon");
    assert.deepEqual(logos, [landscape, ...group.projects.map(row => symbol(row.id))]);
    assert.match(cover, /TOTAL TRADING VOLUME \$1,784,250/);
    assert.doesNotMatch(cover, /Fees paid|Favorite|points|Fills|AURA/i);
    const details = await draw(group, "all", true, "horizon");
    assert.ok(details.includes("$599.15") && details.includes("ETH"));
    if (n > 1) for (const row of group.projects) assert.ok(details.includes(pointLabel(row)));
  }
  const pointPrint = await draw(onlyPoints, "all", false, "horizon");
  assert.match(pointPrint, /75 Entropy points.*500 AURA/);
  assert.doesNotMatch(pointPrint, /\$0|TRADING VOLUME|Fills|Fees paid/);
  const feePrint = await draw(buildWrappedReport([], {}, ["variational"], { variational: { feesPaid: "22.5", tokens: [] } }), "all", false, "horizon");
  assert.match(feePrint, /FEES PAID \$22.50/);
  assert.doesNotMatch(feePrint, /VOLUME|Fills|Favorite/);
});

test("sample and report downloads have distinct filenames for the summary and every project", () => {
  const ids = ["all", ...wrappedProjects];
  const filenames = new Set();
  for (const id of ids) {
    const name = id === "entropy" ? "hyperliquid" : id;
    assert.equal(cardFilename(id, WRAPPED_END), `farm-wrapped-2026-${name}.png`);
    assert.equal(cardFilename(id, null), `farm-wrapped-2026-sample-${name}.png`);
    filenames.add(cardFilename(id, WRAPPED_END));
    filenames.add(cardFilename(id, null));
  }
  assert.equal(filenames.size, 2 * ids.length);
});

test("PNG export releases the bitmap and falls back to the canvas if the worker fails", async t => {
  const workerBlob = new Blob(["worker"], { type: "image/png" });
  const canvasBlob = new Blob(["fallback"], { type: "image/png" });
  const card = { toBlob(callback, type) { assert.equal(type, canvasBlob.type); callback(canvasBlob); } };
  assert.equal(await png(card), canvasBlob);
  let closed = 0, terminated = 0, fail = false;
  globalThis.OffscreenCanvas = class {};
  globalThis.createImageBitmap = async () => ({ close() { closed++; } });
  globalThis.Worker = class {
    postMessage(bitmap, transfer) {
      assert.equal(transfer[0], bitmap);
      if (fail) this.onerror(new Error("Worker blocked"));
      else this.onmessage({ data: workerBlob });
    }
    terminate() { terminated++; }
  };
  t.after(() => { delete globalThis.Worker; delete globalThis.OffscreenCanvas; delete globalThis.createImageBitmap; });
  assert.equal(await png(card), workerBlob);
  fail = true;
  assert.equal(await png(card), canvasBlob);
  assert.deepEqual([closed, terminated], [2, 2]);
});

test("TxFlow continues past a capped final page with an inclusive, deduplicated boundary", async () => {
  const rows = [4, 3, 2, 1].map(time => ({ key: String(time), time }));
  const options = { from: 0, to: 5, limit: 3, maxPages: 5, windowLimit: 3 };
  const read = async (_, end) => {
    const data = rows.filter(row => row.time <= end).slice(0, 3);
    return { code: 0, data: { data, hasMore: false, total: data.length } };
  };
  const result = await collectTxHistory(read, row => row, options);
  assert.equal(result.status, "complete");
  assert.deepEqual(result.rows, rows);
  assert.equal(result.pages, 2);
  const restricted = await collectTxHistory(read, row => row, { ...options, maxPages: 1 });
  assert.equal(restricted.status, "partial");
  const tied = await collectTxHistory(read, row => ({ ...row, time: 5 }), options);
  assert.equal(tied.status, "partial");
});

test("Arcus sums separate subaccounts and retains the final microsecond of 2026", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    const query = new URL(url).searchParams;
    const accountIndex = query.get("accountIndex");
    const createdAt = String(WRAPPED_END * 1000 - 1);
    const fill = { accountIndex, address: evm, createdAt, marketDisplayName: "ETH-USD", tradeId: "1", side: "BUY", role: "TAKER", size: "2", price: "11", fee: "0.01" };
    return Response.json({ fills: Number(accountIndex) < 2 && query.get("to") === createdAt ? [fill] : [] });
  });
  const scan = await readWrapped("arcus", evm, new AbortController().signal, WRAPPED_END + 1);
  assert.deepEqual(scan.days, [day(364, "44", 2)]);
  assert.deepEqual(scan.tokens, [{ token: "ETH", volume: "44" }]);
  assert.equal(scan.feesPaid, "0.02");
  assert.ok(!JSON.stringify(scan).includes(evm));
});

const hlFill = (coin, tid, px, extra = {}) => ({
  time: WRAPPED_START, coin, tid, oid: "8", px, sz: "1", side: "B", fee: "0.01", feeToken: "USDC", closedPnl: "0", ...extra,
});

test("one Hyperliquid scan splits native, io and xyz perps, ignoring spot, outcomes and unrelated DEXs", async t => {
  const native = hlFill("BTC", 1, "345");
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json([
    native, native, hlFill("io:SNDK", 1, "80", { sz: "3" }), hlFill("xyz:SNDK", 1, "120", { fee: "-0.4" }),
    hlFill("cash:TSLA", 9, "unavailable", { fee: null }),
    ...["flx:BTC", "xyz2:SNDK", "notio:ETH", "@107", "PURR/USDC", "#123", "+123"].map(coin => hlFill(coin, 7, "9999")),
  ]));
  const scan = await readWrapped("entropy", evm, new AbortController().signal, WRAPPED_END + 1);
  assert.equal(scan.status, "complete");
  assert.deepEqual(scan.days, [day(0, "705", 3)]);
  assert.deepEqual(scan.hyperliquidVolumes, { native: "345", io: "240", xyz: "120" });
  assert.deepEqual(scan.tokens, [{ token: "BTC", volume: "345" }, { token: "SNDK", volume: "360" }]);
  assert.equal(scan.feesPaid, "0.02");
  assert.equal(mock.mock.calls.length, 1);
  assert.deepEqual(JSON.parse(mock.mock.calls[0].arguments[1].body), {
    type: "userFillsByTime", user: evm, startTime: WRAPPED_START, endTime: WRAPPED_END - 1, aggregateByTime: false,
  });
  const second = tradingActivity("entropy", [
    fill("ETH", "25.01", "0.04"), fill("xyz:TSLA", "2.5", "0.02", "USDC", WRAPPED_START + 86400000),
    fill("io:OAI", "2000", "1", "USDC", WRAPPED_END),
  ], WRAPPED_END, "complete");
  const report = buildWrappedReport([
    { wallet: evm, scan }, { wallet: evm.toUpperCase(), scan }, { wallet: other, scan: second },
    { wallet: evm, scan: tradingActivity("arcus", [fill("BTC", "20", "0.01")], WRAPPED_END, "complete") },
  ], { entropy: 125.5 });
  assert.deepEqual(report.projects.map(row => row.id), ["arcus", "entropy"]);
  const hl = report.projects[1];
  assert.deepEqual(hl.hyperliquidVolumes, { native: "370.01", io: "240", xyz: "122.5" });
  assert.equal(hl.volume, "732.51");
  assert.equal(hl.feesPaid, "0.08");
  assert.equal(hl.favoriteToken, "SNDK");
  assert.equal(hl.days, 2);
  assert.equal(hl.fills, 5);
  assert.equal(pointLabel(hl), "125.5 Entropy points");
  assert.equal(report.total.volume, "752.51");
  assert.equal(report.total.favoriteToken, "BTC");
  assert.equal(report.total.feesPaid, "0.09");
  assert.equal(report.total.fills, 6);
  assert.equal(report.total.days, 2);
});

test("Hyperliquid deduplicates page boundaries and flags a truncated account history", async t => {
  const first = Array.from({ length: 2000 }, (_, i) => hlFill(i === 1999 ? "xyz:GOLD" : "cash:TSLA", i, "1.25", { time: WRAPPED_START + i }));
  const pages = [first, [first.at(-1), hlFill("io:OAI", 2001, "1.5", { time: WRAPPED_START + 1999 })]];
  t.mock.method(globalThis, "fetch", async () => Response.json(pages.shift() ?? first));
  const read = () => readWrapped("entropy", evm, new AbortController().signal, WRAPPED_END);
  const complete = await read();
  assert.equal(complete.status, "complete");
  assert.deepEqual(complete.hyperliquidVolumes, { native: "0", io: "1.5", xyz: "1.25" });
  assert.deepEqual(complete.days, [day(0, "2.75", 2)]);
  const fullReport = buildWrappedReport([{ wallet: evm, scan: complete }]);
  assert.deepEqual(marketRows(fullReport.projects[0]).map(row => row.value), ["$0", "$1.5", "$1.25"]);
  const partial = await read();
  assert.equal(partial.status, "partial");
  assert.deepEqual(partial.hyperliquidVolumes, { native: "0", io: "0", xyz: "1.25" });
  const report = buildWrappedReport([{ wallet: evm, scan: partial }]);
  assert.ok(report.projects[0].partial && report.total.partial);
  assert.equal(report.total.volume, "1.25");
  assert.deepEqual(marketRows(report.projects[0]).map(row => row.value), ["—", "—", "$1.25"]);
  assert.deepEqual(marketRows(buildWrappedReport([], { entropy: 42 }).projects[0]), []);
});

test("only matching wallet types reach each project, failed calls preserve other results", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { address, project } = JSON.parse(init.body);
    calls.push([url, project, address]);
    if (project === "bulk") throw new Error();
    if (project === "pacifica") return Response.json({ project, status: "complete", days: [day(1, "12")] });
    return Response.json({ project, status: "complete", days: [], points: 250 });
  });
  const progress = [];
  const scans = await scanWallets([evm, solana], ["bulk", "extended", "variational", "pacifica"], new AbortController().signal, n => progress.push(n));
  assert.deepEqual(calls, [["/api/wrapped", "bulk", solana], ["/api/wrapped", "extended", evm],
    ["/api/wrapped", "pacifica", evm], ["/api/wrapped", "pacifica", solana]]);
  assert.deepEqual(progress, [0, 1, 2, 3, 4]);
  const report = buildWrappedReport(scans);
  assert.equal(report.total.partial, true);
  assert.equal(report.projects.find(row => row.id === "extended").points, 250);
  assert.equal(report.projects.find(row => row.id === "pacifica").volume, "24");
  assert.equal(report.total.volume, "24");
});

test("Wrapped accepts public wallet scans in production and rejects invalid input before fetch", async t => {
  const original = process.env.NODE_ENV;
  t.after(() => {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  });
  process.env.NODE_ENV = "production";
  const request = (project, type = "application/json") => new Request("http://localhost/api/wrapped", {
    method: "POST", headers: { "Content-Type": type }, body: JSON.stringify({ project, address: evm }),
  });
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  assert.equal((await POST(request("entropy", "text/plain"))).status, 415);
  assert.equal((await POST(request("jumper"))).status, 400);
  assert.equal((await POST(request("variational"))).status, 400);
  assert.equal((await POST(request("bulk"))).status, 400);
  assert.equal((await POST(request("unknown"))).status, 400);
  assert.equal((await POST(request("extended"))).status, 204);
  assert.equal(mock.mock.calls.length, 0);
  const response = await POST(request("entropy", "application/json; charset=utf-8"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const scan = await response.json();
  assert.equal(scan.project, "entropy");
  assert.equal(scan.status, "complete");
  assert.deepEqual(scan.days, []);
  assert.ok(!JSON.stringify(scan).includes(evm));
});

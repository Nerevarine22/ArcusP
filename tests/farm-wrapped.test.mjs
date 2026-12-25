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
const { WRAPPED_START, WRAPPED_END, editedVolume, parseWallets, parseWrappedPnl, parseWrappedPoints, parseTradingInput, wrappedToken, tradingActivity, wrappedProjects, manualProjects, supportedWrappedProjects, buildWrappedReport } = await import("../lib/farm-wrapped.ts");
const { cardFilename, cardFormat, cardIds, marketRows, png, pnlLabel, pointLabel, projectValue, renderCard, symbol } = await import("../app/wrapped/cards.ts");
const { example } = await import("../app/wrapped/sample.ts");
const { feeLabel, posterVolume, tokenRows, volumeHighlight } = await import("../app/wrapped/card-format.ts");
const { volumeAxes, roseLayout } = await import("../app/wrapped/volume-rose.ts");
const { summaryThemes, palette, defaultSummaryColor } = await import("../app/wrapped/poster-art.ts");
const { marketSky, motionSize, frameCount, loopMs } = await import("../app/wrapped/market-sky.ts");
const { gif } = await import("../app/wrapped/gif.ts");
const { readWrapped } = await import("../lib/farm-wrapped-source.ts");
const { collectTxHistory } = await import("../lib/txflow-wallet.ts");
const { scanWallets } = await import("../app/wrapped/scan.ts");
const { mergeBatches, continuing, validCursor } = await import("../lib/wrapped-batches.ts");
const { POST } = await import("../app/api/wrapped/route.ts");
const evm = "0x" + "a".repeat(40), other = "0x" + "1".repeat(40);
const solana = "GCymMCdrcxffEnUdUwzaxjAYXHduvrnoPg4o4XBzkqur";
const day = (day, volume, fills = 1) => ({ day, volume, fills });
const result = (wallet, project, days, extra = {}) => ({ wallet, scan: { project, days, status: "complete", ...extra } });

const fill = (market, notional, fee, feeToken = "USDC", time = WRAPPED_START) => ({ market, notional, fee, feeToken, time });

test("Wrapped samples include manual projects while wallet scans default to the eight public sources", () => {
  assert.deepEqual(wrappedProjects, ["arcus", "txflow", "risex", "entropy", "bulk", "pacifica", "lighter", "lighter-rh"]);
  assert.deepEqual(manualProjects, ["extended", "variational", "nado", "ondo"]);
  assert.deepEqual(example.projects.map(row => row.id), [...wrappedProjects, ...manualProjects]);
  assert.ok(example.projects.every(row => row.manualPoints === undefined));
  assert.equal(example.total.fills, 10000);
  const report = buildWrappedReport([
    result(evm, "arcus", [day(1, "100")], { feesPaid: "1" }),
    result(evm, "extended", [day(1, "500")], { feesPaid: "5" }),
  ], { variational: 20, extended: 50 });
  assert.deepEqual(report.projects.map(row => row.id), ["arcus"]);
  assert.equal(report.total.volume, "100");
  assert.equal(report.total.feesPaid, "1");
});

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
  ], {}, [...wrappedProjects, "extended"]);
  assert.deepEqual(report.total, { volume: "146", fills: 7, days: 4, streak: 3, peakMonth: "January", wallets: 2, partial: true,
    topTokens: [],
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
  const empty = buildWrappedReport([missing, result(evm, "extended", [], { points: 0 })], {}, ["arcus", "extended"]);
  assert.deepEqual(empty.projects, []);
  assert.equal(empty.total.partial, true);
  const mixed = buildWrappedReport([missing, result(evm, "arcus", [day(12, "500")])]);
  assert.equal(mixed.projects[0].partial, true);
  assert.equal(mixed.projects[0].wallets, 1);
  assert.equal(mixed.total.volume, "500");
});

test("USD volume edits accept pasted amounts and add to the current volume without rounding", () => {
  assert.equal(editedVolume("$2,500,000.25"), "2500000.25");
  assert.equal(editedVolume(" 2 500 000,5 ", "2508286.000000000000000001"), "5008286.500000000000000001");
  assert.equal(editedVolume("0,125"), "0.125");
  assert.equal(editedVolume(".8", "0.2"), "1");
  assert.equal(editedVolume("0"), "0");
  for (const input of ["", "-1", "NaN", "Infinity", "2e6", "9,54,111", "1.2.3", "1 4", "0.1234567890123456789"]) {
    assert.equal(editedVolume(input), null);
  }
  assert.equal(editedVolume("1", "999999999999999"), null);
});

function setReportEnvironment(t, mode) {
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = mode;
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
}

test("production ignores volume overrides on scanned exchanges and keeps manual entries separate", t => {
  setReportEnvironment(t, "production");
  const scans = [
    result(evm, "arcus", [day(1, "123")], { status: "partial" }),
    result(other, "arcus", [day(2, "77")]),
    result(evm, "txflow", [day(0, "35")]),
    result(evm, "risex", []),
    result(evm, "bulk", [], { status: "unavailable" }),
  ];
  const entry = { tokens: [{ token: "ETH", volume: "50" }] };
  const overrides = { arcus: "9999", txflow: "0", risex: "100", bulk: "250", ondo: "1000" };
  const report = buildWrappedReport(scans, {}, supportedWrappedProjects, {}, {}, overrides);
  assert.deepEqual(report, buildWrappedReport(scans));
  assert.equal(report.total.volume, "235");
  assert.equal(report.total.partial, true);
  for (const id of manualProjects) {
    const mixed = buildWrappedReport(scans, {}, supportedWrappedProjects, { [id]: entry, arcus: entry }, {}, overrides);
    assert.deepEqual(mixed.projects.map(row => [row.id, row.volume]), [["arcus", "200"], ["txflow", "35"], [id, "50"]]);
    assert.equal(mixed.total.volume, "285");
  }
});

test("volume edits apply once across wallets and survive independent manual project changes", t => {
  setReportEnvironment(t, "development");
  const first = result(evm, "arcus", [day(1, "60")], { tokens: [{ token: "BTC", volume: "60" }], feesPaid: "0.6" });
  const scans = [first, first, result(other, "arcus", [day(2, "40")], {
    tokens: [{ token: "ETH", volume: "40" }], feesPaid: "0.4", status: "partial",
  }), result(evm, "txflow", [day(2, "200")], { feesPaid: "2" })];
  const base = buildWrappedReport(scans);
  const edit = (volumes, manual = {}) => buildWrappedReport(scans, {}, supportedWrappedProjects, manual, {}, volumes);
  const adjusted = edit({ arcus: "25" });
  assert.equal(adjusted.total.volume, "225");
  assert.equal(adjusted.total.manualTrading, true);
  assert.equal(adjusted.total.partial, true);
  assert.equal(adjusted.total.feesPaid, "3");
  const [arcus, txflow] = adjusted.projects;
  assert.deepEqual(txflow, base.projects[1]);
  assert.deepEqual(arcus, { ...base.projects[0], scannedVolume: "100", volume: "25", manualTrading: true });
  assert.deepEqual(tokenRows(arcus).map(row => row.percentage), ["60%", "40%"]);
  assert.equal(volumeHighlight(arcus), null);
  const mixed = edit({ arcus: "25", txflow: "305.55", ondo: "500" },
    { ondo: { tokens: [{ token: "BTC", volume: "50.15" }], feesPaid: "0" } });
  assert.equal(mixed.total.volume, "380.7");
  assert.deepEqual(cardIds(mixed), ["all", "arcus", "txflow", "ondo"]);
  assert.deepEqual(volumeAxes(mixed.projects).map(axis => axis.value), ["$25", "$306", "$50.15"]);
  assert.equal(edit({ arcus: "0" }).total.volume, "200");
  assert.deepEqual(edit({ arcus: "100.00", txflow: "-20" }), base);
  assert.deepEqual(edit({}), base);
});

test("a manual volume on a missing scan is reversible and never creates fills or fees", t => {
  setReportEnvironment(t, "development");
  const scans = [result(evm, "arcus", [], { status: "unavailable" }), result(evm, "txflow", [])];
  const report = buildWrappedReport(scans, {}, wrappedProjects, {}, {}, { arcus: "150", txflow: "25", bulk: "100" });
  assert.deepEqual(cardIds(report), ["arcus", "txflow"]);
  assert.equal(report.total.volume, "175");
  assert.equal(report.total.feesPaid, null);
  assert.equal(report.total.wallets, 0);
  assert.equal(report.total.fills, 0);
  assert.ok(report.projects.every(project => project.partial && project.scannedVolume === "0"));
  assert.deepEqual(cardIds(buildWrappedReport(scans)), []);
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
  const manual = buildWrappedReport(scans, { extended: 0 }, ["extended"]);
  assert.equal(projectValue(manual.projects[0]), "0 Xpoints");
  const restored = buildWrappedReport(scans, {}, ["extended"]);
  assert.equal(projectValue(restored.projects[0]), "100 Xpoints");
});

test("fees are positive costs only and the most traded token is chosen by summed volume, including runners-up", () => {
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

test("matching UTC days count once and the top three shares include all traded volume in the denominator", () => {
  const first = { wallet: evm, scan: tradingActivity("arcus", [
    fill("SOL", "15", "0"), fill("BTC-USD", "30", "0"), fill("ETH", "25", "0"),
    fill("LTC", "10", "0"), fill("BTC", "4.1", "0", "USD", WRAPPED_END - 1),
  ], WRAPPED_END, "complete") };
  const otherWallet = { wallet: other, scan: tradingActivity("arcus", [
    fill("ETH-USD", "9.1", "0"), fill("Unknown #5", "6.8", "0", "USD", WRAPPED_END - 1),
  ], WRAPPED_END, "complete") };
  const [stats] = buildWrappedReport([first, otherWallet, first]).projects;
  assert.equal(stats.partial, true);
  assert.equal(stats.volume, "100");
  assert.equal(stats.favoriteToken, "BTC");
  assert.equal(stats.days, 2);
  assert.equal(stats.peakMonth, "January");
  assert.deepEqual(tokenRows(stats).map(row => [row.token, row.percentage]), [
    ["BTC", "34.1%"], ["ETH", "34.1%"], ["SOL", "15%"],
  ]);
  const [points] = buildWrappedReport([], { arcus: 456 }).projects;
  assert.equal(points.days, 0);
  assert.deepEqual(tokenRows(points), []);
});

test("Wrapped highlights a single leading share of recorded volume before rounding", () => {
  const hyperliquid = { volume: "1579970", topTokens: [{token:"NVDA",volume:"726819"}],
    hyperliquidVolumes: { native: "185349", io: "1378929", xyz: "15692" } };
  assert.deepEqual(volumeHighlight(hyperliquid), { value:"87.3%", label:"of volume on Entropy IO" });
  const arcus = { volume: "1478763", partial: true, topTokens: [{token:"SNDK", volume:"761020"}] };
  assert.deepEqual(volumeHighlight(arcus), { value:"51.5%", label:"of volume in SNDK" });
  const native = { volume: "100", topTokens: [{token:"SOL", volume:"0.05"}],
    hyperliquidVolumes: { native: "100", io: "0", xyz: "0" } };
  assert.deepEqual(volumeHighlight(native), {value:"<0.1%", label:"of volume in SOL"});
  assert.deepEqual(volumeHighlight({ ...native, hyperliquidVolumes:{native:"0",io:"0.01",xyz:"99.99"} }),
    {value:">99.9%", label:"of volume on trade.xyz"});
  assert.equal(volumeHighlight({volume:"0",topTokens:[]}), null);
  assert.equal(volumeHighlight({volume:"250",topTokens:[]}), null);
});

test("radar axes use the same linear USD scale and keep missing volume separate from zero", () => {
  const report = buildWrappedReport([
    result(evm, "txflow", [day(1, "15")]), result(evm, "arcus", [day(2, "60")]),
    result(evm, "risex", [day(3, "0")]),
  ], { bulk: 42 });
  const axes = volumeAxes(report.projects);
  assert.deepEqual(axes.map(({ id, value, ratio }) => [id, value, ratio]), [
    ["arcus", "$60", 1], ["txflow", "$15", 0.25], ["risex", "$0", 0], ["bulk", "—", null],
  ]);
  assert.deepEqual(axes.map(({ dx, dy }) => [Math.round(dx) || 0, Math.round(dy) || 0]), [[0,-1],[1,0],[0,1],[-1,0]]);
});

test("the radar replaces the Hyperliquid total with three adjacent markets on the same scale", () => {
  const axes = volumeAxes(example.projects);
  assert.equal(axes.length, example.projects.length + 2);
  assert.deepEqual(axes.slice(3, 6).map(({ id, name, value }) => [id, name, value]), [
    ["io", "Entropy IO", "$45.3K"], ["entropy", "Hyperliquid native", "$72.6K"],
    ["xyz", "trade.xyz", "$30.15K"],
  ]);
  assert.equal(axes[4].ratio, 72600 / 482300);
  assert.equal(axes.reduce((sum, row) => sum + Number(row.volume), 0), Number(example.total.volume));
  const onlyTotals = [{ ...example.projects[3], hyperliquidVolumes: undefined }];
  assert.deepEqual(volumeAxes(onlyTotals).map(row => row.value), ["$148.05K"]);
});

test("poster amounts use two decimals for millions and keep small amounts readable", () => {
  assert.deepEqual(["0", "0.002", "85000", "1000000", "1579970", "2540000000"].map(posterVolume),
    ["$0", "<$0.01", "$85,000", "$1.00M", "$1.58M", "$2.54B"]);
});

test("the five flat palettes fit every market count between the volume badge and the footer", () => {
  assert.equal(defaultSummaryColor, "Gold");
  assert.deepEqual(Object.keys(summaryThemes).filter(name => summaryThemes[name].print),
    ["Gold", "Graphite Mint", "Arctic Blue", "Lilac", "Paper Cobalt"]);
  for (const height of [1440, 2050]) for (let n = 3; n <= 14; n++) {
    for (let leader = 0; leader < n; leader++) {
      const items = Array.from({ length: n }, (_, i) => ({ ...example.projects[0], volume: i === leader ? "100" : "10" }));
      const { axes, diameter, radius, size, labelWidth } = roseLayout(items, height, true);
      assert.ok(axes[leader].leading);
      assert.ok(radius >= 320);
      if (n === 6) assert.ok(diameter >= 110 && size >= 42);
      for (const { x, labelY } of axes) {
        assert.ok(labelY - 22 > (height === 1440 ? 195 : 625));
        assert.ok(labelY + 22 < (height === 1440 ? 1306 : 1700));
        assert.ok(x - labelWidth / 2 >= 28 && x + labelWidth / 2 <= 1052);
        for (const axis of axes) {
          const dx = Math.max(0, Math.abs(axis.x - x) - labelWidth / 2);
          const dy = Math.max(0, Math.abs(axis.y - labelY) - Math.ceil(size * 0.46));
          assert.ok(Math.hypot(dx, dy) > diameter / 2 + 8);
        }
      }
    }
  }
});

test("the looping sky has deterministic frame positions in landscape and portrait", () => {
  assert.equal(frameCount, 80);
  assert.equal(loopMs, 4800);
  for (const [w, h, width, height] of [[1920,1440,1280,960], [1080,2050,720,1367]]) {
    assert.deepEqual(motionSize(w, h), { width, height });
    const sky = marketSky({ width, height, data: new Uint8ClampedArray(width * height * 4) });
    const positions = phase => {
      const points = [];
      sky.paint({
        save() {}, restore() {}, rotate() {}, beginPath() {}, lineTo() {}, fillRect() {}, fill() {},
        translate(x, y) { points.push([Math.round(x), Math.round(y)]); },
      }, phase);
      return points;
    };
    assert.ok(positions(0).length > 30);
    assert.deepEqual(positions(0), positions(1));
    assert.notDeepEqual(positions(0), positions(0.5));
  }
});

test("GIF export returns the worker animation and releases a cancelled export", async t => {
  let terminated = 0, ready = true;
  const file = new Blob(["GIF89a"], { type: "image/gif" });
  globalThis.OffscreenCanvas = class {};
  globalThis.Worker = class {
    postMessage() {
      this.onmessage({ data: 25 });
      if (ready) this.onmessage({ data: file });
    }
    terminate() { terminated++; }
  };
  t.after(() => { delete globalThis.Worker; delete globalThis.OffscreenCanvas; });
  const progress = [];
  assert.equal(await gif({}, p => progress.push(p)), file);
  assert.deepEqual(progress, [25]);
  ready = false;
  const controller = new AbortController();
  const pending = gif({}, () => {}, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(terminated, 2);
});

test("the wide radar keeps compact amounts clear of every badge, total and footer", () => {
  for (const height of [2050, 1440]) for (let n = 3; n <= example.projects.length; n++) {
    const minY = height === 1440 ? 195 + 120 : 610;
    const maxY = height === 1440 ? height - 120 : height - 275;
    const { axes, cx, cy, diameter, radius, labelWidth } = roseLayout(example.projects.slice(0, n), height);
    if (height === 1440) {
      const labels = axes.map(axis => axis.labelY);
      const topGap = Math.min(...labels) - 195;
      const bottomGap = height - Math.max(...labels);
      assert.ok(Math.abs(topGap - bottomGap) < 1, "outer amounts should center below the header for " + axes.length + " logos");
    }
    const lowest = Math.max(...axes.map(axis => axis.y));
    const base = axes.filter(axis => Math.abs(axis.y - lowest) < 1e-8);
    assert.equal(base.length, axes.length % 2 ? 2 : 1);
    assert.ok(Math.abs(base.reduce((sum, axis) => sum + axis.dx, 0)) < 1e-8);
    const distance = Math.hypot(axes[0].x - cx, axes[0].y - cy);
    assert.ok(radius >= 300, "amounts should not shrink the grid");
    const edge = diameter / 2 + 2;
    for (const [i, { x, y, labelY }] of axes.entries()) {
      assert.ok(Math.abs(Math.hypot(x - cx, y - cy) - distance) < 1e-8);
      const next = axes[(i + 1) % axes.length];
      assert.ok(Math.abs(Math.hypot(x - next.x, y - next.y) - 2 * distance * Math.sin(Math.PI / axes.length)) < 1e-8);
      assert.ok(distance - radius - edge >= 24);
      assert.ok(Math.hypot(x - next.x, y - next.y) > 2 * edge + 32);
      assert.ok(x - edge >= 76 && x + edge <= 1004);
      assert.ok(y - edge >= minY && y + edge <= maxY);
      assert.ok(x - labelWidth / 2 >= 76 && x + labelWidth / 2 <= 1004);
      assert.ok(labelY - 20 >= minY && labelY + 20 < maxY);
      for (const axis of axes) {
        const dx = Math.max(0, Math.abs(axis.x - x) - labelWidth / 2);
        const dy = Math.max(0, Math.abs(axis.y - labelY) - 20);
        assert.ok(Math.hypot(dx, dy) >= edge + 10, "amount overlaps a logo");
        assert.ok(axis === axes[i] || Math.abs(axis.labelY - labelY) > 50 || Math.abs(axis.x - x) > labelWidth + 12);
      }
    }
  }
});

test("realized PnL keeps signed decimals, zero, blank and missing data distinct", () => {
  assert.equal(parseWrappedPnl(" −0,015 "), "-0.015");
  assert.equal(parseWrappedPnl("+.25"), "0.25");
  assert.equal(parseWrappedPnl("-0"), "0");
  assert.equal(parseWrappedPnl(" "), undefined);
  for (const text of ["1,000.00", "1e2", "-", "++1", "$1", "0.0000001", "1 000", "1234567890123456"]) {
    assert.equal(parseWrappedPnl(text), null);
  }
  assert.deepEqual([undefined, "0", "1560.1", "-45.28", "-0.001"].map(value => pnlLabel(value)),
    ["—", "$0.00", "+$1,560.10", "−$45.28", "−$0.001"]);
});

test("PnL deduplicates wallets, honors the year window, and requires complete data unless overridden", () => {
  const trade = (realizedPnl, time = WRAPPED_START) => ({ ...fill("ETH", "11", "1", "USD", time), realizedPnl });
  const scan = tradingActivity("arcus", [trade("80", WRAPPED_START - 1), trade("100.000000000000000001"),
    trade("-30"), trade("30", WRAPPED_END)], WRAPPED_END, "complete");
  const rows = [{ wallet: evm, scan }, { wallet: evm.toUpperCase(), scan }, result(other, "arcus", [day(1, "10")], { realizedPnl: "-71" })];
  const report = buildWrappedReport(rows);
  assert.equal(report.projects[0].realizedPnl, "-0.999999999999999999");
  assert.equal(report.total.feesPaid, "2");
  assert.equal(tradingActivity("arcus", [trade("1"), trade(undefined)], WRAPPED_END, "complete").realizedPnl, undefined);
  assert.equal(tradingActivity("arcus", [trade("1"), trade("-1")], WRAPPED_END, "complete").realizedPnl, "0");
  for (const extra of [result(other, "arcus", [], {status:"unavailable"}), result(other, "arcus", [day(2,"55")]),
    result(other, "arcus", [day(2,"55")], { status: "partial", realizedPnl: "22" })]) {
    assert.equal(buildWrappedReport([rows[0], extra]).projects[0].realizedPnl, undefined);
  }
  const manual = buildWrappedReport(rows, {}, ["arcus", "extended", "variational"], {}, {
    arcus: "0", bulk: "888", variational: "-201", extended: "36.72",
  });
  assert.deepEqual(manual.projects.map(row => row.realizedPnl), ["0", "36.72", "-201"]);
  assert.ok(manual.projects.every(row => row.manualPnl));
  assert.deepEqual(manual.total, report.total);
  assert.equal(buildWrappedReport(rows).projects[0].realizedPnl, report.projects[0].realizedPnl);
});

test("position records combine partial closes, split reversals and ignore carry-in, open and break-even positions", () => {
  const trade = (sequence, startPosition, side, size, notional, fee = "0", instrument = "BTC") => ({
    ...fill(instrument, notional, fee), position: { instrument, startPosition, side, size, sequence: String(sequence) },
  });
  const rows = [
    trade(1, "1", "SELL", "1", "900"), // entered last year
    trade(2, "0", "BUY", "1", "100", "0.1"),
    trade(3, "1", "BUY", "2", "200", "-0.02"),
    trade(4, "3", "SELL", "1", "300", "0.2"), // a large gain on just one fill
    trade(5, "2", "SELL", "3", "216", "0.3"), // close 2 at $72, short 1
    trade(6, "-1", "BUY", "1", "125", "0.02"),
    trade(7, "0", "BUY", "2", "100"),
    trade(8, "2", "SELL", "1", "1000"), // still open
    trade(9, "0", "SELL", "1", "10", "0", "ETH"),
    trade(10, "-1", "BUY", "1", "10", "0", "ETH"),
  ];
  const scan = (fills, status = "complete") => tradingActivity("txflow", fills, WRAPPED_END, status);
  assert.deepEqual(scan([...rows].reverse()).positionPnl, { best: "143.52", worst: "-53.12" });
  assert.deepEqual(scan(rows.slice(0, 5)).positionPnl, { best: "143.52" });
  assert.deepEqual(scan(rows.slice(6)).positionPnl, {});
  assert.equal(scan(rows, "partial").positionPnl, undefined);
  assert.equal(scan(rows.filter(row => row.position.sequence !== "4")).positionPnl, undefined);
  assert.equal(scan([...rows, fill("ETH", "440", "0")]).positionPnl, undefined);
  assert.equal(scan([{ ...rows[1], feeToken: "HYPE" }, ...rows.slice(2)]).positionPnl, undefined);
  const outside = [{ ...rows[1], time: WRAPPED_START - 1 }, ...rows.slice(2, 5), { ...rows[5], time: WRAPPED_END }];
  assert.deepEqual(scan(outside).positionPnl, {});
  assert.doesNotMatch(JSON.stringify(scan(rows)), /instrument|startPosition|sequence|BUY|SELL/);
});

test("project records compare single positions across unique wallets and require full coverage", () => {
  const wallet = (address, positionPnl, status = "complete") =>
    result(address, "arcus", [day(0, "10")], { positionPnl, status });
  const first = wallet(evm, { best: "1.000000000000000002", worst: "-0.15" });
  const second = wallet(other, { best: "1.000000000000000001", worst: "-1.4" });
  const report = buildWrappedReport([wallet(evm, { best: "400" }), first, second]);
  assert.deepEqual(report.projects[0].positionPnl, { best: "1.000000000000000002", worst: "-1.4" });
  assert.equal(report.total.positionPnl, undefined);
  for (const missing of [wallet(other), wallet(other, {}, "partial"), wallet(other, {}, "unavailable")]) {
    assert.equal(buildWrappedReport([first, missing]).projects[0].positionPnl, undefined);
  }
  assert.equal(buildWrappedReport([wallet(evm, {})]).projects[0].positionPnl, undefined);
});

test("BULK estimates from average cost across increases, reductions, flips and isolated positions only for complete history", async t => {
  const trade = (sequence, isBuy, amount, price, extra = {}) => ({
    sequence, slot: 1, timestamp: String(BigInt(WRAPPED_START + sequence) * 1000000n), symbol: "BTC-USD",
    isBuy, amount, price, fee: "-0.25", ...extra,
  });
  const data = [
    trade(1, true, "2", "100", { timestamp: String(BigInt(WRAPPED_START - 1) * 1000000n) }),
    trade(2, true, "2", "200"), trade(3, false, "1", "190"), // average 150, +40
    trade(4, false, "4", "140"), trade(5, true, "1", "100"), // -30 then +40
    trade(6, false, "1", "180", { iso: true, isoPubkey: solana }),
    trade(7, true, "1", "400"), // different owner from the isolated trade
  ].reverse();
  const account = "11111111111111111111111111111111";
  let coverage = "complete";
  t.mock.method(globalThis, "fetch", async () => Response.json({data, page:{ hasMore: false, coverage }}));
  const read = () => readWrapped("bulk", account, new AbortController().signal, WRAPPED_END);
  const complete = await read();
  assert.equal(complete.feesPaid, "1.5");
  assert.equal(complete.realizedPnl, "48.5");
  assert.deepEqual(complete.positionPnl, { best: "39.6875" });
  coverage = "partial";
  const partial = await read();
  assert.equal(partial.realizedPnl, undefined);
  assert.equal(partial.positionPnl, undefined);
  assert.equal(partial.feesPaid, "1.5");
});

test("TxFlow subtracts signed fees exactly once from closed PnL", async t => {
  const trade = { instrumentId: "1", tid: "2", oid: "3", coin: "BTC", time: WRAPPED_START, feeToken: "USDC",
    sz: "1", px: "100", side: "B", fee: "0.32", closedPnl: "0" };
  const close = { ...trade, tid: "4", side: "A", px: "90", closedPnl: "-10", fee: "-0.01" };
  t.mock.method(globalThis, "fetch", async () => Response.json({ code: 0, data: { data: [close, trade], hasMore: false } }));
  const scan = await readWrapped("txflow", evm, new AbortController().signal, WRAPPED_END);
  assert.equal(scan.feesPaid, "0.32");
  assert.equal(scan.realizedPnl, "-10.31");
  assert.equal(scan.positionPnl, undefined);
  trade.startPosition = "0";
  close.startPosition = "1";
  const positions = await readWrapped("txflow", evm, new AbortController().signal, WRAPPED_END);
  assert.deepEqual(positions.positionPnl, { worst: "-10.31" });
});

test("Variational Omni manual rows combine with wallet data without creating synthetic fills or addresses", () => {
  assert.equal(wrappedProjects.includes("jumper"), false);
  const { value, error } = parseTradingInput("12,62", [{ token: "btc", volume: "32500" }, { token: "ETH", volume: "18540" }]);
  assert.equal(error, "");
  assert.ok(parseTradingInput("-5", []).error);
  assert.ok(parseTradingInput("", [{ token: "ABC", volume: "" }]).error);
  assert.ok(parseTradingInput("", [{ token: evm, volume: "100" }]).error);
  const scans = [{ wallet: evm, scan: tradingActivity("extended", [fill("ETH", "24000", "24.5")], WRAPPED_END, "complete") }];
  const report = buildWrappedReport(scans, { variational: 123 }, ["extended", "variational"], { variational: value, extended: value });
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
  const manual = buildWrappedReport([], {}, ["variational"], { variational: noTicker });
  assert.equal(manual.total.feesPaid, "0");
  assert.equal(manual.total.partial, true);
  assert.equal(manual.total.favoriteToken, null);
  assert.equal(manual.total.volume, "500");
});

test("manual cards work alone, together and alongside scanned volumes without inventing fills", () => {
  const data = {
    extended: parseTradingInput("25", [{ token: "ETH-USD", volume: "200" }]).value,
    variational: parseTradingInput("0", [{ token: "btc", volume: "310" }]).value,
    nado: parseTradingInput("4,50", [{ token: "eth", volume: "120" }, { token: "SOL", volume: "60.5" }]).value,
    ondo: parseTradingInput("1.25", [{ token: "nvda-usd", volume: "150.45" }]).value,
  };
  for (const id of manualProjects) {
    const single = buildWrappedReport([], {}, supportedWrappedProjects, { [id]: data[id] });
    assert.deepEqual(cardIds(single), [id]);
    assert.equal(single.total.manualTrading, true);
    assert.equal(single.total.partial, false);
    assert.equal(single.total.fills + single.total.days + single.total.wallets, 0);
  }
  const points = { extended: 52, variational: 0, nado: 24.5 };
  const report = buildWrappedReport([], points, supportedWrappedProjects, data);
  assert.deepEqual(cardIds(report), ["all", ...manualProjects]);
  assert.deepEqual(report.projects.map(pointLabel), ["52 Xpoints", "0 points", "24.5 points", ""]);
  assert.equal(report.projects.find(row => row.id === "ondo").favoriteToken, "NVDA");
  assert.equal(report.total.volume, "840.95");
  assert.equal(report.total.feesPaid, "30.75");
  assert.equal(report.total.favoriteToken, "ETH");
  const scan = { wallet: evm, scan: tradingActivity("arcus", [fill("BTC", "100", "0.5")], WRAPPED_END, "complete") };
  const combined = buildWrappedReport([scan], points, supportedWrappedProjects, data);
  assert.deepEqual(cardIds(combined), ["all", "arcus", ...manualProjects]);
  assert.equal(combined.total.volume, "940.95");
  assert.equal(combined.total.feesPaid, "31.25");
  assert.equal(combined.total.favoriteToken, "BTC");
  assert.equal(combined.total.fills, 1);
  assert.equal(combined.total.days, 1);
});

const lighterAccount = (index, account_type = 0) => ({ l1_address: evm, index, account_type });
const lighterOrder = (id, extra = {}) => ({
  account_index: 17, order_id: "9007199254740994", market_id: 1, market_kind: "perps", market_symbol: "BTC",
  role: "maker", type: "trade", first_trade_id: id, last_trade_id: id, fill_count: 1,
  first_timestamp: WRAPPED_START, last_timestamp: WRAPPED_START, usd_amount: "100.25",
  fee: "0.003208", integrator_fee: "0.001", fee_asset_id: 3, ...extra,
});

test("Lighter compares closed positions across orders and rejects ambiguous grouped fills", async t => {
  const open = lighterOrder("100", { is_ask: true, size: "2", position_size_before: "0", usd_amount: "200",
    fee: "-0.04", integrator_fee: "0.01", last_trade_id: "102", fill_count: 2 });
  const close = lighterOrder("103", { is_ask: false, size: "2", position_size_before: "-2", usd_amount: "180",
    fee: "0.08", integrator_fee: "0.03" });
  t.mock.method(globalThis, "fetch", async url => Response.json(url.includes("accountsByL1Address")
    ? { code: 200, sub_accounts: [lighterAccount(17)] }
    : { code: 200, trades: [close, open] }));
  const read = () => readWrapped("lighter-rh", evm, new AbortController().signal, WRAPPED_END);
  const scan = await read();
  assert.deepEqual(scan.positionPnl, { best: "19.92" });
  assert.equal(scan.feesPaid, "0.12");
  open.last_trade_id = "104";
  assert.equal((await read()).positionPnl, undefined);
  open.last_trade_id = "102";
  Object.assign(close, { size: "3", fill_count: 2, last_trade_id: "104" });
  assert.equal((await read()).positionPnl, undefined);
  close.position_size_before = null;
  const incomplete = await read();
  assert.equal(incomplete.positionPnl, undefined);
  assert.equal(incomplete.days[0].volume, "380");
});

test("Lighter and Robinhood Chain use separate public histories, subaccounts and card totals", async t => {
  const calls = [];
  const cutoff = WRAPPED_START + 86_400_000;
  const first = lighterOrder("9007199254740992");
  const second = lighterOrder("9007199254740993", { role: "taker", last_trade_id: "9007199254740996",
    fill_count: 4, market_symbol: "ETH", usd_amount: "420.45", fee: "0.02", integrator_fee: "0" });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const { origin, pathname, searchParams: p } = new URL(url);
    const rh = origin === "https://api.rh.lighter.xyz";
    calls.push([origin, pathname, p, init]);
    if (pathname === "/api/v1/accountsByL1Address") {
      if (rh) return Response.json({ code: 200, sub_accounts: [lighterAccount(17)] });
      if (p.has("cursor")) return Response.json({ code: 200, sub_accounts: [
        lighterAccount(17), lighterAccount(25, 1), lighterAccount(28, 2),
      ] });
      return Response.json({ code: 200, sub_accounts: [lighterAccount(17)], next_cursor: "accounts/+=" });
    }
    if (rh) return Response.json({ code: 200, trades: [lighterOrder("9007199254740992", {
      market_symbol: "TSLA", usd_amount: "760", fee: "0.114", integrator_fee: "0",
    })] });
    if (p.get("account_index") === "25") return Response.json({ code: 200, trades: [
      lighterOrder("77", { account_index: 25, fee: "-0.005", integrator_fee: "0",
        first_timestamp: cutoff, last_timestamp: cutoff }),
    ] });
    if (p.has("cursor")) return Response.json({ code: 200, trades: [first, second] });
    return Response.json({ code: 200, next_cursor: "orders/+=" , trades: [
      first, lighterOrder("21", { market_kind: "spot" }), lighterOrder("22", { market_kind: "bo" }),
      lighterOrder("23", { first_timestamp: WRAPPED_START - 1, last_timestamp: WRAPPED_START - 1 }),
      lighterOrder("24", { first_timestamp: cutoff + 1, last_timestamp: cutoff + 1 }),
    ] });
  });
  const read = id => readWrapped(id, evm, new AbortController().signal, cutoff);
  const core = await read("lighter"), rh = await read("lighter-rh");
  assert.deepEqual(calls.map(([origin, path, p]) => [origin, path, p.get("account_index"), p.get("cursor")]), [
    ["https://mainnet.zklighter.elliot.ai", "/api/v1/accountsByL1Address", null, null],
    ["https://mainnet.zklighter.elliot.ai", "/api/v1/accountsByL1Address", null, "accounts/+="],
    ["https://mainnet.zklighter.elliot.ai", "/api/v1/aggregatedTrades", "17", null],
    ["https://mainnet.zklighter.elliot.ai", "/api/v1/aggregatedTrades", "25", null],
    ["https://mainnet.zklighter.elliot.ai", "/api/v1/aggregatedTrades", "17", "orders/+="],
    ["https://api.rh.lighter.xyz", "/api/v1/accountsByL1Address", null, null],
    ["https://api.rh.lighter.xyz", "/api/v1/aggregatedTrades", "17", null],
  ]);
  for (const [, path, p, init] of calls) {
    assert.equal(init.cache, "no-store");
    assert.deepEqual(init.headers, { Accept: "application/json" });
    if (path.endsWith("accountsByL1Address")) assert.equal(p.get("l1_address"), evm);
    else assert.deepEqual([...p.getAll("market_type"), p.get("start_timestamp"), p.get("end_timestamp")],
      ["perp", String(WRAPPED_START), String(cutoff + 1)]);
  }
  assert.deepEqual(core.days, [day(0, "520.7", 5), day(1, "100.25")]);
  assert.equal(core.feesPaid, "0.024208");
  const records = [{ wallet: evm, scan: core }, { wallet: evm, scan: rh }];
  assert.deepEqual(cardIds(buildWrappedReport([records[1]])), ["lighter-rh"]);
  const report = buildWrappedReport(records);
  assert.deepEqual(cardIds(report), ["lighter", "lighter-rh"]);
  assert.deepEqual(report.projects.map(row => row.favoriteToken), ["ETH", "TSLA"]);
  assert.equal(report.total.volume, "1380.95");
  assert.equal(report.total.feesPaid, "0.138208");
  assert.equal(report.total.favoriteToken, "TSLA");
  assert.equal(report.total.partial, false);
  assert.equal(JSON.stringify(report).includes(evm), false);
});

test("Lighter expands orders crossing UTC boundaries and uses only the account's fee rates", async t => {
  const order = lighterOrder("400", { first_timestamp: WRAPPED_START - 1, last_timestamp: WRAPPED_START + 86_400_000,
    last_trade_id: "402", fill_count: 3, role: "taker" });
  const trade = (id, timestamp, extra = {}) => ({
    trade_id_str: id, timestamp, market_id: 1, market_kind: "perps", is_maker_ask: true,
    bid_account_id: 17, bid_id_str: order.order_id, usd_amount: "85.51", maker_fee: 32, ...extra,
  });
  let query;
  t.mock.method(globalThis, "fetch", async url => {
    const { pathname, searchParams: p } = new URL(url);
    if (pathname.endsWith("/accountsByL1Address")) return Response.json({ code: 200, sub_accounts: [lighterAccount(17)] });
    if (pathname.endsWith("/aggregatedTrades")) return Response.json({ code: 200, trades: [order] });
    query = p;
    const first = trade("401", WRAPPED_START, { taker_fee: 280, integrator_taker_fee: 20 });
    if (p.has("cursor")) return Response.json({ code: 200, trades: [first, trade("400", WRAPPED_START - 1)] });
    return Response.json({ code: 200, trades: [trade("402", order.last_timestamp), first], next_cursor: "older" });
  });
  const scan = await readWrapped("lighter", evm, new AbortController().signal, WRAPPED_END);
  assert.deepEqual([query.get("role"), query.get("order_index_str"), query.get("cursor")], ["taker", order.order_id, "older"]);
  assert.deepEqual(scan.days, [day(1, "85.51"), day(0, "85.51")]);
  assert.equal(scan.feesPaid, "0.025653");
  assert.equal(scan.status, "complete");
});

test("Lighter distinguishes absent accounts, failed lookups, malformed orders and incomplete pagination", async t => {
  let replies = [];
  t.mock.method(globalThis, "fetch", async () => replies.shift());
  const read = () => readWrapped("lighter-rh", evm, new AbortController().signal, WRAPPED_END);
  replies = [Response.json({ code: 21100 }, { status: 400 })];
  const empty = await read();
  assert.equal(empty.status, "complete");
  assert.deepEqual(empty.days, []);
  replies = [new Response(null, { status: 429 })];
  assert.equal((await read()).status, "unavailable");
  const lookup = { code: 200, sub_accounts: [lighterAccount(17)] };
  const page = { code: 200, trades: [lighterOrder("1")], next_cursor: "same" };
  for (const rest of [[page, page], [page, { code: 429 }],
    [{ code: 200, trades: [lighterOrder("1"), lighterOrder("2", { usd_amount: "invalid" })] }]]) {
    replies = [lookup, ...rest].map(data => Response.json(data));
    const scan = await read();
    assert.equal(scan.status, "partial");
    assert.deepEqual(scan.days, [day(0, "100.25")]);
  }
});

test("RH combines archived perps with live fills only from the next UTC day", async t => {
  const { archivedRH } = await import("../lib/lighter-rh-history.ts");
  const archive = await archivedRH("55506", WRAPPED_END - 1);
  assert.deepEqual(archive.scan.days.find(row => row.day === 354), day(354, "2790697.106113", 6666));
  assert.ok(archive.scan.tokens.every(row => !row.token.includes("/")));
  assert.equal(await archivedRH("55506", archive.from - 2), null);
  const account_index = 55506;
  const start = archive.from;
  const seen = [];
  t.mock.method(globalThis, "fetch", async url => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.endsWith("/accountsByL1Address")) return Response.json({ code: 200, sub_accounts: [lighterAccount(account_index)] });
    seen.push(searchParams.get("start_timestamp"));
    const order = (id, time) => lighterOrder(id, { account_index, first_timestamp: time, last_timestamp: time });
    return Response.json({ code: 200, trades: [order("1", start - 1), order("2", start), order("2", start)] });
  });
  const s = await readWrapped("lighter-rh", evm, new AbortController().signal, WRAPPED_END);
  if (start === WRAPPED_END) {
    assert.deepEqual(seen, []);
    return;
  }
  assert.deepEqual(seen, [String(start)]);
  assert.equal(s.status, "complete");
  assert.deepEqual(s.days.slice(0, -1), archive.scan.days);
  assert.deepEqual(s.days.at(-1), day((start - WRAPPED_START) / 86400000, "100.25"));
  assert.equal(s.feesPaid, "0.004208");
});

test("Lighter preserves in-year order totals when midnight details run out and flags the uncertain daily split", async t => {
  const order = lighterOrder("900", { first_timestamp: WRAPPED_START + 10, last_timestamp: WRAPPED_START + 86400000,
    last_trade_id: "901", fill_count: 2 });
  t.mock.method(globalThis, "fetch", async url => {
    if (url.includes("accountsByL1Address")) return Response.json({ code: 200, sub_accounts: [lighterAccount(17)] });
    if (url.includes("aggregatedTrades")) return Response.json({ code: 200, trades: [order] });
    return Response.json({ code: 200, trades: [] });
  });
  const scan = await readWrapped("lighter", evm, new AbortController().signal, WRAPPED_END);
  assert.equal(scan.status, "partial");
  assert.deepEqual(scan.days, [day(0, "100.25", 2)]);
  assert.equal(scan.feesPaid, "0.004208");
});

const pacificaFill = (history_id, extra = {}) => ({
  history_id, order_id: 75, created_at: WRAPPED_START, symbol: "SOL", side: "close_long",
  event_type: "fulfill_taker", amount: "0.3", price: "80.5", entry_price: "60", fee: "0.04", spot_fee: null, ...extra,
});

test("Pacifica reads both address types, keeps unique fills at identical timestamps and excludes spot", async t => {
  const cutoff = WRAPPED_START + 90 * 86400000;
  const requests = [];
  const first = pacificaFill("9007199254740992", { pnl: "6.11" });
  const second = pacificaFill("9007199254740993", { fee: "-0.01", pnl: "0.01", side: "open_short", event_type: "fulfill_maker" });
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
    tokens: [{ token: "SOL", volume: "48.3" }], feesPaid: "0.04", realizedPnl: "6.12" });
  assert.equal(eth.realizedPnl, undefined);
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
  assert.equal(scan.realizedPnl, undefined);
  trade.realized_pnl = "1.23";
  assert.equal((await read()).realizedPnl, "1.23");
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

test("card navigation and exports add a summary only from three projects with data", () => {
  const scans = [result(evm, "arcus", []), result(evm, "txflow", [day(1, "42")])];
  assert.deepEqual(cardIds(buildWrappedReport([])), []);
  assert.deepEqual(cardIds(buildWrappedReport(scans)), ["txflow"]);
  assert.deepEqual(cardIds(buildWrappedReport([], { entropy: 39 })), ["entropy"]);
  scans.push(result(evm, "risex", [day(1, "12")]), result(other, "txflow", [day(0, "2")]));
  assert.deepEqual(cardIds(buildWrappedReport(scans)), ["txflow", "risex"]);
  scans.push(result(evm, "arcus", [day(4, "60")]));
  assert.deepEqual(cardIds(buildWrappedReport(scans)), ["all", "arcus", "txflow", "risex"]);
  assert.deepEqual(cardIds(example), ["all", ...supportedWrappedProjects]);
});

test("the summary PNG shows all project logos and total volume, with optional detailed statistics", async t => {
  const labels = [];
  const logos = [];
  const dots = [];
  const textPositions = new Map();
  const strokes = [];
  const underlines = [];
  const widths = [];
  let start;
  const fir = "/wrapped/kit/assets/fir.webp";
  let firBounds;
  const marks = { arcus: "arcus", entropy: "hyperliquid", txflow: "txflow" };
  const posterMark = id => marks[id] ? "/wrapped/kit/assets/" + marks[id] + ".png" : symbol(id);
  const overlays = [];
  const resizes = [];
  const stars = [];
  let dollarTint = "";
  let pairRule;
  const art = "/wrapped/year-2026.webp";
  let offline = false;
  const ctx = {
    drawImage(image, x, y, width, height) {
      if (image.src === fir) firBounds = { x, y, width, height };
      if (image.src) logos.push(image.src);
      else if (width !== undefined) resizes.push({ x, y, width, height, sourceWidth: image.width, sourceHeight: image.height });
      else overlays.push([x, y, image.height]);
    },
    save() {}, beginPath() {}, arc(x, y, radius) { dots.push({ x, y, radius }); }, clip() {}, restore() {},
    fillRect(x, y, w, h) {
      if (w === h && w < 6) stars.push([x, y, w]);
      if (w === 776 && h === 1.8) pairRule = y;
    },
    rect() {}, ellipse() {}, roundRect() {}, translate() {}, scale() {}, rotate() {}, strokeText() {},
    moveTo(x, y) { start = [x, y]; },
    lineTo(x, y) { if (start) strokes.push([...start, x, y]); start = [x, y]; },
    bezierCurveTo() {}, closePath() {}, stroke() { widths.push(this.lineWidth); }, fill() {},
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient(x1, y1, x2, y2) {
      if (x1 === 76 && x2 > x1 && y1 > 0 && y1 === y2) underlines.push({ y: y1, width: x2 - x1 });
      return { addColorStop() {} };
    },
    measureText(text) { return { width: text.length * 20 }; },
    fillText(text, x, y) {
      textPositions.set(text, { x, y, font: this.font, spacing: this.letterSpacing, align: this.textAlign });
      if (text === "$") dollarTint = this.fillStyle;
      if (labels.at(-1) === "$") labels[labels.length - 1] += text;
      else labels.push(text);
    },
  };
  globalThis.Image = class {
    naturalWidth = 64;
    naturalHeight = 64;
    async decode() {
      if (this.src === fir) { this.naturalWidth = 1024; this.naturalHeight = 1536; }
      if (offline && this.src === art) throw Error("Artwork unavailable");
    }
  };
  globalThis.document = { fonts: { async load() {} }, createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.Image; delete globalThis.document; });
  async function draw(report, id, breakdown = false, style = "studio", landscape = false, summaryColor = "Aurora") {
    firBounds = undefined;
    labels.length = 0;
    logos.length = 0;
    dots.length = 0;
    textPositions.clear();
    strokes.length = 0;
    underlines.length = 0;
    widths.length = 0;
    start = null;
    overlays.length = 0;
    resizes.length = 0;
    stars.length = 0;
    dollarTint = "";
    pairRule = undefined;
    const card = await renderCard(report, id, WRAPPED_END, { breakdown, style, landscape, summaryColor });
    const wide = landscape && style === "horizon";
    assert.deepEqual([card.width, card.height], wide ? [1920, 1440] : [1080, 2050]);
    if (wide && firBounds) assert.equal(firBounds.width / firBounds.height, 2 / 3);
    assert.doesNotMatch(labels.join(" "), /active wallets?|Perp tools|Sample data|Favorite|Fav\.|Manual data|\bPartial\b|Jan 1, 2027|PnL|profit|loss|daily volume|calendar|Jan Feb/i);
    if (style === "horizon") {
      assert.ok(dots.length < 100, "no daily grid");
      assert.equal(labels[0], "PERP Wrapped");
      assert.match(textPositions.get("PERP Wrapped").font, /600 50px "Wrapped Space Grotesk"/);
      assert.doesNotMatch(labels.join(" "), /\d+\s*\/\s*\d+/);
    }
    return labels.join(" ");
  }
  const scans = [{ wallet: evm, scan: tradingActivity("arcus", [fill("SOL", "123", "4.5")], WRAPPED_END, "complete") }];
  const report = buildWrappedReport(scans, { arcus: 2450.25, bulk: 42, pacifica: 0, entropy: 3 });
  const partialScans = ["arcus", "txflow", "risex"].map(id => result(evm, id, [day(0, "10")], { status: "partial" }));
  let adjusted;
  const env = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "development";
    adjusted = buildWrappedReport([...scans,
      { wallet: evm, scan: tradingActivity("entropy", [fill("ETH", "75", "2"), fill("io:NVDA", "25", "0")], WRAPPED_END, "complete") },
      result(evm, "txflow", [day(0, "10")]),
    ], {}, wrappedProjects, {}, {}, { arcus: "200", entropy: "40" });
    const changed = buildWrappedReport(partialScans, {}, wrappedProjects, {}, {}, { arcus: "25" });
    assert.ok(changed.total.partial && changed.projects[0].partial, "scan warnings survive local edits");
    await draw(changed, "arcus", false, "horizon");
    process.env.NODE_ENV = "production";
    const incomplete = buildWrappedReport(partialScans);
    assert.ok(incomplete.total.partial && incomplete.projects.every(row => row.partial));
    for (const id of ["all", "arcus"]) for (const detail of [false, true]) {
      await draw(incomplete, id, detail, "studio");
      for (const landscape of [false, true]) {
        await draw(incomplete, id, detail, "horizon", landscape);
        await draw(incomplete, id, detail, "horizon", landscape, "Gold");
      }
    }
  } finally {
    if (env === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = env;
  }
  for (const landscape of [false, true]) {
    const summary = await draw(adjusted, "all", false, "horizon", landscape);
    assert.match(summary, /TOTAL TRADING VOLUME .*\$250.*\$200 \$10 \$25 \$75 \$0/);
    assert.match(summary, /HL markets from scan/);
    assert.doesNotMatch(summary, /\$40|Entropy IO|trade\.xyz/);
    const partialMarkets = { ...adjusted, projects: adjusted.projects.map(row => ({ ...row, partial: true })) };
    assert.match(await draw(partialMarkets, "all", false, "horizon", landscape), /\$25 \$75 —/);
    assert.ok(firBounds.x + firBounds.width * 0.498 > 900);
    assert.ok(firBounds.y + firBounds.height * 0.028 > textPositions.get("—").y + 24, "tree clears the last bar label");
    const barBadges = resizes.filter((_, i) => i % 2 === 1);
    assert.equal(barBadges.length, 5);
    assert.ok(barBadges.every(badge => badge.width === barBadges[0].width));
    assert.match(await draw(partialMarkets, "all", true, "horizon", landscape), /Hyperliquid .*\$40/);
    assert.doesNotMatch(await draw(report, "all", false, "horizon", landscape), /Entropy IO|trade\.xyz|HIP-3/);
    assert.match(await draw(adjusted, "arcus", false, "horizon", landscape), /TRADING VOLUME \$200 FEES PAID \$4\.50 MOST TRADED SOL/);
    assert.match(await draw(adjusted, "entropy", false, "horizon", landscape), /\$40 SCANNED VOLUME +\$100.*\$75.*\$25/);
    assert.match(await draw(adjusted, "entropy", true, "horizon", landscape), /\$40.*Scanned volume \$100.*ETH \$75 75%/);
    for (const n of [1, 2]) {
      const few = { ...adjusted, projects: adjusted.projects.slice(0, n) };
      assert.equal(await draw(few, "all", false, "horizon", landscape), await draw(few, "arcus", false, "horizon", landscape));
    }
  }
  for (let count = 3; count <= example.projects.length; count++) {
    const group = { ...example, projects: example.projects.slice(0, count) };
    const cover = await draw(group, "all");
    assert.ok(cover.includes("TOTAL TRADING VOLUME $2,950,000"));
    assert.match(cover, /Total fees paid\s+\$777\.00/);
    assert.doesNotMatch(cover, /Most traded|points|Fills|AURA/i);
    assert.deepEqual(logos, [art, ...group.projects.map(row => symbol(row.id))]);
  }
  assert.match(await draw(report, "all"), /TOTAL TRADING VOLUME \$123/);
  assert.deepEqual(logos, [art, ...report.projects.map(row => symbol(row.id))]);
  offline = true;
  assert.match(await draw(report, "all"), /2026.*TOTAL TRADING VOLUME \$123/);
  assert.deepEqual(logos, report.projects.map(row => symbol(row.id)));
  assert.equal(await draw(report, "arcus", false, "horizon"),
    "PERP Wrapped Arcus TRADING VOLUME $123 FEES PAID $4.50 MOST TRADED SOL");
  assert.match(await draw(report, "arcus", true, "horizon"), /TRADING VOLUME Manual points \$123.*Fees paid \$4\.50.*Active day 1/);
  assert.deepEqual(logos, ["/wrapped/kit/assets/arcus.png"]);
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
    else assert.doesNotMatch(card, /\$0|Fills|Fees paid|Most traded/);
  }
  const single = buildWrappedReport(scans, { arcus: 2450.25 }, ["arcus"]);
  const pair = { ...example, projects: example.projects.slice(0, 2) };
  assert.match(await draw(single, "all", true), /2,450\.25/);
  for (const style of ["horizon", "studio"]) for (const details of [false, true]) {
    assert.equal(await draw(single, "all", details, style), await draw(single, "arcus", details, style));
    assert.equal(await draw(pair, "all", details, style), await draw(pair, "arcus", details, style));
  }
  const withoutPoints = buildWrappedReport(scans);
  for (const id of ["arcus", "all"]) {
    const card = await draw(withoutPoints, id, true);
    assert.match(card, /\$123.*Fees paid.*\$4\.50.*Most traded.*SOL.*Active days/);
  }
  const onlyPoints = buildWrappedReport([], { bulk: 500, entropy: 75, pacifica: 90 });
  await draw(onlyPoints, "bulk", false, "horizon", true);
  assert.equal(underlines.length, 0);
  assert.match(await draw(onlyPoints, "all"), /75 Entropy points.*500 AURA/);
  assert.doesNotMatch(await draw(onlyPoints, "all"), /\$0|TRADING VOLUME/);
  const treeColors = new Set();
  for (const row of example.projects) {
    const poster = await draw(example, row.id, false, "horizon");
    const mark = posterMark(row.id);
    const volumeTitle = row.id === "entropy" ? "TOTAL TRADING VOLUME" : "TRADING VOLUME";
    if (row.id === "entropy") {
      assert.deepEqual(logos, [fir, mark, mark, "/brand/entropy/symbol.svg", "/brand/trade-xyz/symbol.png"]);
      assert.match(poster, /TOTAL TRADING VOLUME \$148,050 Hyperliquid \$72,600 Entropy IO \$45,300 trade\.xyz \$30,150 FEES PAID/);
      for (const { name, value } of marketRows(row)) {
        const amount = textPositions.get(value);
        const label = textPositions.get(name);
        assert.match(label.font, /Wrapped Space Grotesk/);
        assert.match(amount.font, /Wrapped Manrope/);
        assert.equal(amount.align, "center");
        const headingCenter = (label.x - 54 + label.x + ctx.measureText(name).width) / 2;
        assert.ok(Math.abs(amount.x - headingCenter) < 1);
        assert.ok(amount.y > 710 && amount.y < overlays[1][1] - 30);
      }
    } else {
      assert.deepEqual(logos, [fir, mark]);
      assert.doesNotMatch(poster, /Entropy IO|trade\.xyz/);
    }
    if (row.id === "variational") {
      assert.match(poster, /^PERP Wrapped Variational /);
      assert.doesNotMatch(poster, /Omni/);
    }
    if (row.id === "ondo") {
      assert.equal(mark, "/brand/ondo/symbol.svg");
      assert.match(poster, /^PERP Wrapped ONDO TRADING VOLUME \$150,450 FEES PAID \$32\.50 MOST TRADED NVDA/);
    }
    assert.equal(overlays.length, 2);
    assert.ok(stars.length > 100);
    assert.ok(dollarTint);
    for (const label of [volumeTitle, "FEES PAID", "MOST TRADED"]) {
      assert.match(textPositions.get(label).font, /600 39px "Wrapped Space Grotesk"/);
    }
    const digits = textPositions.get(posterVolume(row.volume).slice(1));
    assert.equal(underlines.length, 0, "portrait cards have no volume underline");
    assert.match(digits.font, /700 235px "Wrapped Manrope"/);
    assert.equal(digits.y, 710);
    assert.equal(digits.spacing, "-9.4px");
    assert.equal(textPositions.get(volumeTitle).y, 464);
    assert.match(textPositions.get(feeLabel(row.feesPaid)).font, /700 108px "Wrapped Manrope"/);
    assert.match(textPositions.get(row.favoriteToken).font, /600 108px "Wrapped Space Grotesk"/);
    if (row.id === "txflow") {
      assert.match(textPositions.get("TxFlow").font, /600 100px "Wrapped Space Grotesk"/);
      // TxFlow's middle step spans x=70..137 in the original kit.
      const stepCenter = overlays[1][0] + 104 * 205 / 202;
      assert.ok(Math.abs(stepCenter - 802) < 0.5);
    }
    if (row.id === "pacifica") {
      const [x, y, height] = overlays[1];
      assert.equal(height, 225);
      assert.equal(x + height / 2, 802);
      assert.equal(y + height, 1037);
    }
    treeColors.add(dollarTint);
    const firstDraw = stars.slice();
    await draw(example, row.id, false, "horizon");
    assert.deepEqual(stars, firstDraw);
    assert.equal(await draw(example, row.id, false, "horizon", true), poster);
    assert.equal(underlines.length, 1);
    const baseline = textPositions.get(posterVolume(row.volume).slice(1)).y;
    assert.ok(underlines[0].y > baseline && underlines[0].y < (row.id === "entropy" ? 794 : 965));
    assert.ok(firBounds && overlays[1][0] > 1004 && overlays[1][1] < 600, "landscape logo sits above the fir in the right column");
    assert.ok(textPositions.get("FEES PAID").y === textPositions.get("MOST TRADED").y);
    assert.ok(poster.includes("TRADING VOLUME " + posterVolume(row.volume)));
    assert.ok(poster.includes("FEES PAID " + feeLabel(row.feesPaid)));
    assert.ok(poster.includes("MOST TRADED " + row.favoriteToken));
    assert.doesNotMatch(poster, /points|AURA|Fills|Active days|streak|Peak month|Top tokens|Share|%/i);
    const highlight = volumeHighlight(row);
    const print = await draw(example, row.id, true, "horizon");
    assert.equal(stars.length, 0);
    if (row.id === "entropy") {
      assert.deepEqual(logos, [mark, mark, "/brand/entropy/symbol.svg", "/brand/trade-xyz/symbol.png"]);
      assert.match(print, /Hyperliquid.*TOTAL TRADING VOLUME \$148,050.*Hyperliquid \$72,600 Entropy IO \$45,300 trade\.xyz \$30,150/);
    } else assert.deepEqual(logos, [mark]);
    assert.ok(print.includes(projectValue(row)));
    assert.doesNotMatch(print, /points|AURA/i);
    assert.ok(print.includes("Fees paid") && print.includes(row.favoriteToken));
    assert.ok(!print.includes(pnlLabel(row.realizedPnl)));
    assert.equal(print.includes("Active days"), row.fills > 0);
    assert.ok(print.includes("Top tokens"));
    for (const { token, percentage } of tokenRows(row)) {
      assert.ok(print.includes(token) && print.includes(percentage));
    }
    assert.ok(print.includes(highlight.value + " " + highlight.label));
    if (row.manualTrading) {
      assert.doesNotMatch(print, /Fills|Active day|Longest streak|Peak month/);
    } else {
      assert.ok(print.includes("Active days " + row.days));
      assert.ok(print.includes("Longest streak " + row.streak));
      assert.ok(print.includes("Peak month " + row.peakMonth));
    }
    assert.doesNotMatch(print, /0x[a-f0-9]{40}|traders|rank|scan to open/i);
    const widePrint = await draw(example, row.id, true, "horizon", true);
    assert.equal(widePrint, print);
    assert.equal(underlines.length, 1);
  }
  assert.equal(treeColors.size, supportedWrappedProjects.length);
  // Changing the length scales the two glyph runs independently of the radar.
  const measure = t.mock.method(ctx, "measureText", function (value) {
    const size = parseFloat(this.font.split(" ")[1]);
    return { width: value.length * size * 0.58, actualBoundingBoxAscent: size * 0.75,
      actualBoundingBoxDescent: size * (value.includes(",") ? 0.17 : 0.05) };
  });
  const lengths = [];
  for (const volume of ["0.001", "1000", "23014661"]) {
    await draw({ ...single, projects: [{ ...single.projects[0], volume }] }, "arcus", false, "horizon", true);
    assert.equal(underlines.length, 1);
    if (volume === "1000") assert.ok(underlines[0].y > 838 + 235 * 0.17, "allow for comma tails");
    lengths.push(underlines[0].width);
  }
  assert.ok(lengths[2] > lengths[1], "underline adapts to the width of the amount");
  for (const volume of ["250", "119417", "23014661", "123456789"]) {
    await draw({ ...example, total: { ...example.total, volume } }, "all", false, "horizon", true);
    const titleY = textPositions.get("TOTAL TRADING VOLUME").y;
    assert.match(textPositions.get("TOTAL TRADING VOLUME").font, /Wrapped Space Grotesk/);
    assert.match(textPositions.get("$777.00").font, /Wrapped Manrope/);
    const topGap = titleY - 42 * 0.75 - 194.8;
    const bottomGap = 1440 - (textPositions.get("$777.00").y + 70 * 0.05);
    assert.ok(Math.abs(topGap - bottomGap) < 0.01, "metrics should center in the space below the header");
    for (const part of ["$", posterVolume(volume).slice(1)]) {
      const { y, font } = textPositions.get(part);
      const center = y - parseFloat(font.split(" ")[1]) * 0.35;
      assert.ok(Math.abs(center - (titleY + pairRule) / 2) < 0.01, part + " should center between the label and divider");
    }
  }
  measure.mock.restore();
  const large = { ...example, total: { ...example.total, volume: "16014661" } };
  const tied = { ...example, projects: example.projects.map(row =>
    ["extended", "variational"].includes(row.id) ? { ...row, volume: "5000000" } : row) };
  for (const landscape of [false, true]) {
    const chart = roseLayout(tied.projects, landscape ? 1440 : 2050, true);
    assert.deepEqual(chart.axes.filter(axis => axis.leading).map(axis => axis.id), ["extended", "variational"]);
    for (const [name, colors] of Object.entries(summaryThemes)) {
      const tiedPoster = await draw(tied, "all", false, "horizon", landscape, name);
      assert.doesNotMatch(tiedPoster, /Extended|Variational| · /);
      assert.equal(labels.filter(label => label === "$5M").length, 2);
      const poster = await draw(large, "all", false, "horizon", landscape, name);
      assert.equal(underlines.length, 0, "the main card keeps its original volume treatment");
      assert.ok(poster.includes("$16.01M"));
      assert.ok(!poster.includes("$16,014,661"));
      if (colors.print) {
        assert.equal(firBounds, undefined);
        assert.equal(dollarTint, (colors.print.light ? "#ffffff" : colors.base) + "b0");
        assert.match(poster, /FEES PAID \$777\.00 MOST TRADED ETH/);
        assert.ok(poster.includes("$482.3K"));
        assert.doesNotMatch(poster, /Arcus| · /);
        assert.match(poster, /perp-tool\.vercel\.app\/wrapped/);
        assert.match(textPositions.get("TOTAL TRADING VOLUME").font, /Wrapped Mono/);
        assert.ok(textPositions.get("16.01M").y > textPositions.get("TOTAL TRADING VOLUME").y);
        assert.ok(textPositions.get("16.01M").y < textPositions.get("FEES PAID").y);
      } else {
        assert.match(textPositions.get("16.01M").font, landscape ? /242px/ : /262px/);
        assert.equal(dollarTint, colors.stops[0]);
      }
      const details = await draw(large, "all", true, "horizon", landscape, name);
      assert.equal(underlines.length, 0);
      assert.ok(details.includes("$16,014,661"));
      assert.equal(dollarTint, colors.stops[0]);
      await draw(large, "arcus", false, "horizon", landscape, name);
      assert.equal(dollarTint, palette.arcus.accent);
    }
  }
  for (let n = 3; n <= example.projects.length; n++) {
    const group = { ...example, projects: example.projects.slice(0, n) };
    const cover = await draw(group, "all", false, "horizon");
    const projectMarks = group.projects.map(row => posterMark(row.id));
    const radar = volumeAxes(group.projects);
    function checkMarkets(card) {
      assert.deepEqual(logos, [fir, ...radar.map(axis => posterMark(axis.id))]);
      assert.doesNotMatch(card, /Hyperliquid|Entropy IO|trade\.xyz|HIP-3|\$148\.05K/i);
      for (const axis of radar) assert.ok(card.includes(axis.value));
      const treeX = firBounds.x + firBounds.width * 0.498;
      const tip = firBounds.y + firBounds.height * 0.028;
      assert.ok(treeX > 900 && treeX < 1040, "fir stays near the right edge of the 1080px chart area");
      assert.equal(firBounds.width / firBounds.height, 2 / 3);
      for (const { value } of radar) {
        const { x, y } = textPositions.get(value);
        if (x + 80 > treeX) assert.ok(tip > y + 24, "amounts above the fir have room");
      }
    }
    checkMarkets(cover);
    assert.ok(firBounds.y > 1350 && firBounds.y < 1550, "the portrait fir appears above the footer");
    assert.match(cover, /TOTAL TRADING VOLUME \$2\.95M/);
    assert.match(cover, /TOTAL FEES PAID \$777\.00 MOST TRADED ETH/);
    assert.doesNotMatch(cover, /points|Fills|AURA/i);
    assert.doesNotMatch(cover, /Arcus|TxFlow|RISEx|BULK|Pacifica|Lighter|Variational|Omni|Extended|Nado|ONDO/i);
    function checkCover(height) {
      assert.equal(resizes.length, radar.length * 2, "each chart badge is downsampled in two passes");
      for (const draw of resizes) {
        assert.equal(draw.sourceWidth, draw.width * 2);
        assert.equal(draw.sourceHeight, draw.height * 2);
        assert.ok(Number.isInteger(draw.x) && Number.isInteger(draw.y));
      }
      for (const field of ["TOTAL FEES PAID", "MOST TRADED"]) {
        assert.ok(textPositions.get(field).y > height - 190);
        assert.match(textPositions.get(field).font, /28px/);
      }
      assert.equal(dots.length, 2 * radar.length, "only each badge's background and rim are circles");
      assert.ok(widths.slice(-7, -1).every(width => width < 2), "fine rings and spokes");
      assert.ok(widths.at(-1) < 4, "fine volume outline");
      const { cx, cy, radius, axes, diameter } = roseLayout(group.projects, height);
      axes.forEach(({ x, y, value, labelY }, i) => {
        const badge = resizes[2 * i + 1];
        assert.equal(badge.width, diameter + 4, "all exchange and market logos use the same diameter");
        assert.ok(Math.abs(badge.x + badge.width / 2 - x) <= 0.5);
        assert.ok(Math.abs(badge.y + badge.height / 2 - y) <= 0.5);
        const amount = textPositions.get(value);
        assert.match(amount.font, /Wrapped Manrope/);
        assert.deepEqual([amount.x, amount.y, amount.align], [x, labelY, "center"]);
      });
      const spokes = strokes.filter(([x, y]) => x === cx && y === cy);
      assert.deepEqual(spokes, axes.map(({ dx, dy }) => [cx, cy, cx + dx * radius, cy + dy * radius]));
    }
    checkCover(2050);
    const details = await draw(group, "all", true, "horizon");
    assert.deepEqual(logos, projectMarks);
    assert.ok(details.includes("$777.00") && details.includes("Most traded ETH"));
    assert.doesNotMatch(details, /points|AURA/i);
    const wide = await draw(group, "all", false, "horizon", true);
    checkMarkets(wide);
    assert.match(wide, /TOTAL TRADING VOLUME \$2\.95M TOTAL FEES PAID \$777\.00 MOST TRADED ETH/);
    assert.ok(firBounds.y > 1050 && firBounds.y < 1220, "the landscape fir starts in the lower right corner");
    const wideDetails = await draw(group, "all", true, "horizon", true);
    assert.deepEqual(logos, projectMarks);
    assert.match(wideDetails, /TOTAL FEES PAID \$777\.00 MOST TRADED ETH FILLS/);
    const badges = resizes.filter((_, i) => i % 2 === 1);
    assert.equal(badges.length, n);
    for (let i = 1; i < badges.length; i++) {
      const prev = badges[i - 1], next = badges[i];
      assert.ok(next.y - prev.y - prev.height >= 19, "landscape project logos have space for a divider");
    }
    for (const row of group.projects) {
      assert.ok(details.includes(projectValue(row)));
      assert.ok(wideDetails.includes(projectValue(row)));
      assert.ok(!details.includes(pnlLabel(row.realizedPnl)));
    }
  }
  const pointPrint = await draw(onlyPoints, "all", false, "horizon");
  assert.match(pointPrint, /75 Entropy points.*500 AURA/);
  assert.doesNotMatch(pointPrint, /\$0|TRADING VOLUME|Fills|Fees paid/);
  const singlePointPrint = await draw(onlyPoints, "bulk", false, "horizon");
  assert.match(singlePointPrint, /AURA 500/);
  assert.doesNotMatch(singlePointPrint, /Top tokens|Active day|Daily volume|Fees paid|Realized PnL/);
  const mixed = buildWrappedReport(scans, {}, supportedWrappedProjects, {
    nado: { tokens: [{ token: "BTC", volume: "880" }] },
    ondo: { feesPaid: "2", tokens: [] },
  });
  const mixedCover = await draw(mixed, "all", false, "horizon");
  assert.match(mixedCover, /TOTAL TRADING VOLUME .*\$1,003/);
  assert.match(mixedCover, /\$123 \$880 —/);
  assert.deepEqual(logos, [fir, ...mixed.projects.map(row => posterMark(row.id))]);
  assert.match(await draw(mixed, "all", true, "horizon"), /\$123.*\$880/);
  const feePrint = await draw(buildWrappedReport([], {}, ["variational"], { variational: { feesPaid: "22.5", tokens: [] } }), "all", false, "horizon");
  assert.match(feePrint, /FEES PAID.*\$22.50/);
  assert.doesNotMatch(feePrint, /VOLUME|Fills|Most traded/i);
  const totals = buildWrappedReport([], { extended: 4321 }, supportedWrappedProjects, {
    extended: parseTradingInput("0", [{ token: "", volume: "1234567" }]).value,
  });
  assert.match(await draw(totals, "all", false, "horizon"), /TRADING VOLUME \$1\.23M FEES PAID \$0\.00$/);
  const full = await draw(totals, "all", true, "horizon");
  assert.match(full, /TRADING VOLUME \$1,234,567 FEES PAID \$0\.00 XPOINTS 4,321/);
  assert.doesNotMatch(full, /Most traded|Fills|Top tokens|Active day/i);
  const pnlOnly = buildWrappedReport([], {}, ["extended"], {}, { extended: "-0.25" });
  assert.equal(projectValue(pnlOnly.projects[0]), "—");
  const privatePnl = buildWrappedReport(scans, { arcus: 14, bulk: 44 }, ["arcus", "bulk"], {}, { arcus: "-4753.27", bulk: "6742" });
  const bothWallets = buildWrappedReport([
    result(evm, "arcus", [day(0, "100")], { feesPaid: "1", realizedPnl: "721.12", positionPnl: { best: "842.17" } }),
    result(other, "arcus", [day(0, "230")], { feesPaid: "2.3", realizedPnl: "-195.53", positionPnl: { worst: "-316.52" } }),
  ]);
  assert.deepEqual(cardIds(bothWallets), ["arcus"]);
  assert.equal(bothWallets.projects[0].realizedPnl, "525.59");
  assert.deepEqual(bothWallets.projects[0].positionPnl, { best: "842.17", worst: "-316.52" });
  for (const landscape of [false, true]) for (const details of [false, true]) {
    const visible = await draw(bothWallets, "arcus", details, "horizon", landscape);
    assert.ok(visible.includes("$330") && visible.includes("$3.30"));
    assert.doesNotMatch(visible, /PnL|Best|Worst|525\.59|842\.17|316\.52/i);
  }
  for (const style of ["horizon", "studio"]) {
    const card = await draw(pnlOnly, "extended", false, style);
    assert.doesNotMatch(card, /0\.25|fees paid|trading volume|Fills/i);
    for (const id of ["arcus", "bulk", "all"]) {
      const print = await draw(privatePnl, id, true, style);
      assert.doesNotMatch(print, /4,753|6,742/);
      assert.match(print, /Manual points/i);
    }
    const missing = buildWrappedReport([], {}, ["extended"], { extended: { tokens: [{token:"BTC", volume:"180"}] } });
    const partial = await draw(missing, "all", false, style);
    assert.match(partial, /Fees paid\s+—/i);
    assert.equal(missing.projects[0].partial, true);
    assert.equal(partial, await draw(missing, "extended", false, style));
  }
});

test("Wrapped cards default to 4:3 and the portrait toggle applies to both views", () => {
  for (const breakdown of [false, true]) {
    const view = { style: "horizon", breakdown };
    assert.deepEqual(cardFormat(view), { width: 1920, height: 1440, suffix: "-4x3" });
    assert.deepEqual(cardFormat({ ...view, landscape: false }), { width: 1080, height: 2050, suffix: "" });
    assert.equal(cardFormat({ ...view, landscape: true }), cardFormat(view));
  }
});

test("sample and report downloads have distinct filenames for the summary and every project", () => {
  const ids = ["all", ...supportedWrappedProjects];
  const filenames = new Set();
  for (const id of ids) {
    const name = id === "entropy" ? "hyperliquid" : id;
    assert.equal(cardFilename(id, WRAPPED_END), `perp-wrapped-2026-${name}-4x3.png`);
    assert.equal(cardFilename(id, null), `perp-wrapped-2026-sample-${name}-4x3.png`);
    const portrait = { style: "horizon", breakdown: false, landscape: false };
    assert.equal(cardFilename(id, WRAPPED_END, portrait), `perp-wrapped-2026-${name}.png`);
    assert.equal(cardFilename(id, null, portrait), `perp-wrapped-2026-sample-${name}.png`);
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

test("Arcus replays executions in microsecond order and keeps subaccounts separate", async t => {
  const row = (micros, side, price, positionEffect) => ({
    tradeId: String(10 - micros), marketId: "1", marketDisplayName: "ETH-USD", role: "TAKER",
    createdAt: String(WRAPPED_START * 1000 + micros), side, price, size: "1", fee: "0.01", positionEffect,
  });
  const data = [
    [row(3, "SELL", "125", "CLOSE_LONG"), row(1, "BUY", "100", "OPEN_LONG")],
    [row(4, "BUY", "105", "CLOSE_SHORT"), row(2, "SELL", "95", "OPEN_SHORT")],
  ];
  t.mock.method(globalThis, "fetch", async url => Response.json({ fills: data[new URL(url).searchParams.get("accountIndex")] ?? [] }));
  const read = () => readWrapped("arcus", evm, new AbortController().signal, WRAPPED_START + 1);
  const scan = await read();
  assert.deepEqual(scan.positionPnl, { best: "24.98", worst: "-10.02" });
  delete data[0][1].positionEffect;
  assert.equal((await read()).positionPnl, undefined);
});

test("Arcus sums separate subaccounts and retains the final microsecond of 2026", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    const query = new URL(url).searchParams;
    const accountIndex = query.get("accountIndex");
    const createdAt = String(WRAPPED_END * 1000 - 1);
    const fill = { accountIndex, address: evm, createdAt, marketDisplayName: "ETH-USD", tradeId: "1", side: "BUY", role: "TAKER", size: "2", price: "11", fee: "0.01", closedPnl: "-0.01" };
    const row = accountIndex === "1" ? { ...fill, role: "", liquidation: { method: "LIQUIDATION" }, closedPnl: "-3.08" } : fill;
    return Response.json({ fills: Number(accountIndex) < 2 && query.get("to") === createdAt ? [row] : [] });
  });
  const scan = await readWrapped("arcus", evm, new AbortController().signal, WRAPPED_END + 1);
  assert.deepEqual(scan.days, [day(364, "44", 2)]);
  assert.deepEqual(scan.tokens, [{ token: "ETH", volume: "44" }]);
  assert.equal(scan.realizedPnl, "-3.09");
  assert.equal(scan.feesPaid, "0.02");
  assert.ok(!JSON.stringify(scan).includes(evm));
});

const hlFill = (coin, tid, px, extra = {}) => ({
  time: WRAPPED_START, coin, tid, oid: "8", px, sz: "1", side: "B", fee: "0.01", feeToken: "USDC", closedPnl: "0", ...extra,
});

test("Hyperliquid keeps same-ticker positions on distinct deployments in API order", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json([
    hlFill("io:SNDK", 99, "10", { startPosition: "0" }),
    hlFill("xyz:SNDK", 87, "12", { startPosition: "0", side: "A" }),
    hlFill("io:SNDK", 5, "15", { startPosition: "1", side: "A", closedPnl: "5" }),
    hlFill("xyz:SNDK", 4, "14", { startPosition: "-1", closedPnl: "-2" }),
  ]));
  const scan = await readWrapped("entropy", evm, new AbortController().signal, WRAPPED_END);
  assert.deepEqual(scan.positionPnl, { best: "4.98", worst: "-2.02" });
  assert.deepEqual(scan.tokens, [{ token: "SNDK", volume: "51" }]);
  assert.equal(scan.realizedPnl, "2.96");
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
  assert.equal(scan.realizedPnl, "0.38");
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

test("nine distinct wallets can require 53 project checks", async t => {
  const addresses = [..."abcdef1"].map(char => "0x" + char.repeat(40));
  const { wallets } = parseWallets([...addresses, evm, solana, "1".repeat(32)].join("\n"));
  assert.equal(wallets.length, 9);
  t.mock.method(globalThis, "fetch", async (_, init) =>
    Response.json({ project: JSON.parse(init.body).project, status: "complete", days: [] }));
  const progress = [];
  const scans = await scanWallets(wallets, wrappedProjects, new AbortController().signal,
    (done, total) => progress.push([done, total]));
  assert.equal(new Set(scans.map(({ wallet, scan }) => wallet + ":" + scan.project)).size, 53);
  assert.deepEqual(progress, Array.from({ length: 54 }, (_, i) => [i, 53]));
});

test("Arcus hands off the full tied microsecond, then continues across subaccounts", async t => {
  const end = WRAPPED_START + 1000;
  const edge = end * 1000 - 500;
  const trade = (id, micros) => ({ tradeId: String(id), createdAt: String(micros), marketDisplayName: "BTC-USD",
    role: "TAKER", side: "BUY", size: "0.3", price: "2", fee: "0.0001" });
  const tied = [trade("999", edge), trade("1000", edge)];
  let limited = false;
  t.mock.method(globalThis, "fetch", async url => {
    const params = new URL(url).searchParams;
    const index = Number(params.get("accountIndex"));
    if (index > 0) return Response.json({ fills: index === 2 ? [trade("1000", edge)] : [] });
    if (+params.get("to") === edge) {
      if (!limited) { limited = true; return new Response(null, { status: 429, headers: { "Retry-After": "22" } }); }
      return Response.json({ fills: [...tied, trade("1001", edge - 1)] });
    }
    return Response.json({ fills: [...Array.from({ length: 998 }, (_, i) => trade(i, edge + 1)), ...tied] });
  });
  const signal = new AbortController().signal;
  const first = await readWrapped("arcus", evm, signal, end);
  assert.equal(first.retryAfter, 22);
  assert.deepEqual(first.next, { account: 0, edge, asOf: end, gaps: undefined });
  assert.equal(first.status, "partial");
  assert.deepEqual(first.days, [day(0, "598.8", 998)]);
  const tail = await readWrapped("arcus", evm, signal, end + 7000, first.next);
  const full = mergeBatches([first, tail]);
  assert.equal(full.status, "complete");
  assert.deepEqual(full.days, [day(0, "601.2", 1002)]);
  assert.equal(full.feesPaid, "0.1002");
  assert.deepEqual(full.tokens, [{ token: "BTC", volume: "601.2" }]);
});

test("Arcus retries a throttled gap check without counting the main page twice", async t => {
  const end = Date.UTC(2026, 9, 20);
  const trade = (createdAt, tradeId) => ({ tradeId, createdAt, marketDisplayName: "ETH-USD", role: "MAKER",
    side: "SELL", size: "1", price: "5", fee: "0" });
  let limited = false, main = 0;
  t.mock.method(globalThis, "fetch", async url => {
    const p = new URL(url).searchParams;
    if (p.get("accountIndex") !== "0") return Response.json({ fills: [] });
    if (+p.get("from") === WRAPPED_START * 1000) {
      main++;
      return Response.json({ fills: [trade(end * 1000, "7")] });
    }
    if (!limited) { limited = true; return new Response(null, { status: 429 }); }
    return Response.json({ fills: [trade(+p.get("from"), p.get("from"))] });
  });
  const signal = new AbortController().signal;
  const first = await readWrapped("arcus", evm, signal, end);
  assert.deepEqual(first.next.gaps, [2, 1]);
  assert.ok(validCursor("arcus", first.next, end));
  const tail = await readWrapped("arcus", evm, signal, end, first.next);
  const scan = mergeBatches([first, tail]);
  assert.equal(main, 1);
  assert.equal(scan.status, "complete");
  assert.equal(scan.days.length, 3);
  assert.equal(scan.tokens[0].volume, "15");
});

test("TxFlow resumes older 2,000-row windows without recounting the edge", async t => {
  const end = WRAPPED_START + 40000;
  const trade = i => ({ instrumentId: "1", tid: String(i), oid: "3", coin: "BTC", time: end - i,
    feeToken: "USDC", sz: "1", px: "10", side: "B", fee: "0.02", closedPnl: "0" });
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const { endTimeMs, limit } = JSON.parse(init.body);
    const start = end - endTimeMs;
    const data = Array.from({ length: Math.min(limit, 19000 - start) }, (_, i) => trade(start + i));
    return Response.json({ code: 0, data: { data, hasMore: false, total: data.length } });
  });
  const signal = new AbortController().signal;
  const first = await readWrapped("txflow", evm, signal, end);
  assert.ok(first.next);
  const second = await readWrapped("txflow", evm, signal, end, first.next);
  const scan = mergeBatches([first, second]);
  assert.equal(scan.status, "complete");
  assert.deepEqual(scan.days, [day(0, "190000", 19000)]);
  assert.equal(scan.feesPaid, "380");
});

test("Hyperliquid continues after eight full pages even if a boundary belongs to a different DEX", async t => {
  const end = WRAPPED_START + 30000;
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const start = JSON.parse(init.body).startTime - WRAPPED_START;
    return Response.json(Array.from({ length: Math.min(2000, 16500 - start) }, (_, i) => {
      const id = start + i;
      return hlFill(id === 15992 ? "other:SOL" : id === 16499 ? "io:NVDA" : "xyz:GOLD", id, "2", { time: WRAPPED_START + id });
    }));
  });
  const signal = new AbortController().signal;
  const first = await readWrapped("entropy", evm, signal, end);
  assert.equal(first.next.edge, WRAPPED_START + 15992);
  const second = await readWrapped("entropy", evm, signal, end, first.next);
  const scan = mergeBatches([first, second]);
  assert.deepEqual(scan.days, [day(0, "32998", 16499)]);
  assert.deepEqual(scan.hyperliquidVolumes, { native: "0", io: "2", xyz: "32996" });
  assert.equal(scan.status, "complete");
});

test("BULK resumes with an inclusive slot bound and preserves unknown coverage", async t => {
  const row = (slot, sequence) => ({ slot, sequence, timestamp: String(BigInt(WRAPPED_START + slot) * 1000000n),
    symbol: "ETH-USD", isBuy: true, amount: "1", price: "20", fee: -3.24e-6 });
  t.mock.method(globalThis, "fetch", async (_, init) => {
    const { cursor, endSlot } = JSON.parse(init.body);
    if (endSlot) return Response.json({ data: [row(endSlot, 1), row(endSlot, 2)], page: { hasMore: false, coverage: "complete" } });
    const slot = Number(cursor || 10);
    return Response.json({ data: [row(slot, 1)], page: { hasMore: true, coverage: "unknown", nextCursor: String(slot - 1) } });
  });
  const signal = new AbortController().signal;
  const first = await readWrapped("bulk", solana, signal, WRAPPED_END);
  assert.equal(first.next.edge, 7);
  const last = await readWrapped("bulk", solana, signal, WRAPPED_END, first.next);
  const scan = mergeBatches([first, last]);
  assert.equal(scan.status, "partial");
  assert.equal(scan.feesPaid, "0.0000162");
  assert.deepEqual(scan.days, [day(0, "100", 5)]);
});

test("a cursor loop cannot duplicate a batch, progress counts the wallet once", async t => {
  const data = continuing({ project: "txflow", status: "complete", days: [day(0, "15")] },
    { asOf: WRAPPED_START + 10, edge: WRAPPED_START + 8 });
  const mock = t.mock.method(globalThis, "fetch", async () => Response.json(data));
  const progress = [];
  const [{ scan }] = await scanWallets([evm], ["txflow"], new AbortController().signal, done => progress.push(done));
  assert.deepEqual(scan.days, [day(0, "15")]);
  assert.equal(scan.status, "partial");
  assert.deepEqual(progress, [0, 1]);
  assert.equal(mock.mock.calls.length, 2);
  assert.equal(validCursor("arcus", { account: 10, edge: WRAPPED_START * 1000, asOf: WRAPPED_START }, WRAPPED_END), false);
  assert.equal(validCursor("entropy", { edge: WRAPPED_START - 1, asOf: WRAPPED_START }, WRAPPED_END), false);
});

test("the Wrapped route forwards exchange backoff and rejects out-of-year resume points before fetching", async t => {
  const request = cursor => new Request("http://localhost/api/wrapped", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: evm, project: "arcus", cursor }) });
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 429, headers: { "Retry-After": "22" } }));
  assert.equal((await POST(request({ asOf: WRAPPED_END, account: 0, edge: WRAPPED_END * 1000 }))).status, 400);
  assert.equal(mock.mock.calls.length, 0);
  const response = await POST(request());
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("Retry-After"), "22");
  assert.equal(mock.mock.calls.length, 1);
});

test("cancelling an exchange backoff stops the scan immediately", async t => {
  const controller = new AbortController();
  const mock = t.mock.method(globalThis, "fetch", async () => {
    setImmediate(() => controller.abort());
    return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
  });
  await assert.rejects(scanWallets([evm], ["txflow"], controller.signal, () => {}), { name: "AbortError" });
  assert.equal(mock.mock.calls.length, 1);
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
  const selected = ["bulk", ...manualProjects, "pacifica"];
  const scans = await scanWallets([evm, solana], selected, new AbortController().signal, n => progress.push(n));
  assert.deepEqual(calls, [["/api/wrapped", "bulk", solana], ["/api/wrapped", "extended", evm],
    ["/api/wrapped", "pacifica", evm], ["/api/wrapped", "pacifica", solana]]);
  assert.deepEqual(progress, [0, 1, 2, 3, 4]);
  const report = buildWrappedReport(scans, {}, selected);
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
  assert.equal((await POST(request("nado"))).status, 400);
  assert.equal((await POST(request("ondo"))).status, 400);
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

import { buildWrappedReport, supportedWrappedProjects, wrappedProjects, type WalletScan } from "@/lib/farm-wrapped";

// Example-only inputs. Use the same grouping and rounding as a wallet report.
const data = {
  arcus: { fills: 2840, days: 74, peak: 307, streak: 31, feesPaid: "142.35", realizedPnl: "3206.81",
    volumes: { BTC: 217700, ETH: 161250, SOL: 82450, XRP: 20900 } },
  txflow: { fills: 2100, days: 102, peak: 285, streak: 15, feesPaid: "117.6", realizedPnl: "-482.37",
    volumes: { ETH: 166450, BTC: 90300, SOL: 47600, XRP: 17150 } },
  risex: { fills: 1642, days: 91, peak: 215, streak: 24, feesPaid: "107.43", realizedPnl: "815.9",
    volumes: { SOL: 103000, ETH: 92700, BTC: 42700, XRP: 8400 } },
  entropy: { fills: 951, days: 38, peak: 99, streak: 8, feesPaid: "68.51", realizedPnl: "1274.63",
    volumes: { SNDK: 45300, BTC: 42600, NVDA: 30150, ETH: 30000 } },
  bulk: { fills: 309, days: 24, peak: 340, streak: 5, feesPaid: "32.12", realizedPnl: "-76.08",
    volumes: { SOL: 37200, ETH: 31140, BTC: 15360, XRP: 2300 } },
  pacifica: { fills: 1238, days: 67, peak: 311, streak: 14, feesPaid: "56.37", realizedPnl: "538.21",
    volumes: { SOL: 83600, ETH: 64700, BTC: 33400, XRP: 6200 } },
  lighter: { fills: 650, days: 53, peak: 201, streak: 10, feesPaid: "32.12", realizedPnl: undefined,
    volumes: { ETH: 168000, BTC: 104500, LIT: 47500 } },
  "lighter-rh": { fills: 270, days: 28, peak: 318, streak: 6, feesPaid: "27", realizedPnl: undefined,
    volumes: { TSLA: 92000, NVDA: 51000, BTC: 37000 } },
};

const samples = wrappedProjects.map((project, index): WalletScan => {
  const row = data[project];
  const volume = Object.values(row.volumes).reduce((sum, amount) => sum + amount, 0);
  // Seeded so a preview and its downloaded PNG always use the same sample dates.
  let seed = index + 1;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const weeks = Array.from({ length: 53 }, random);
  const dates = Array.from({ length: 365 }, (_, day) => ({ day, weight: weeks[Math.floor(day / 7)] + random() }))
    .filter(({ day }) => day < row.peak - 1 || day > row.peak + row.streak)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, row.days - row.streak).map(({ day }) => day);
  for (let i = 0; i < row.streak; i++) dates.push(row.peak + i);
  const weights = dates.map((_, i) => (0.12 + random() ** 2) * (i >= row.days - row.streak ? 2.4 : 1));
  const weight = weights.reduce((sum, n) => sum + n, 0);
  let used = 0;
  const days = dates.map((day, i) => {
    const amount = i === dates.length - 1 ? volume - used : Math.round(volume * weights[i] / weight);
    used += amount;
    return { day, volume: String(amount), fills: Math.floor(row.fills / row.days) + Number(i < row.fills % row.days) };
  });
  return { wallet: "sample-" + index % 3, scan: {
    project, days, status: "complete", feesPaid: row.feesPaid, realizedPnl: row.realizedPnl,
    tokens: Object.entries(row.volumes).map(([token, amount]) => ({ token, volume: String(amount) })),
    ...(project === "entropy" && { hyperliquidVolumes: { native: "72600", io: "45300", xyz: "30150" } }),
  } };
});

export const example = buildWrappedReport(samples, {}, supportedWrappedProjects, {
  extended: { feesPaid: "119.50", tokens: [{ token: "ETH", volume: "242000" }, { token: "BTC", volume: "150000" }] },
  variational: { feesPaid: "0", tokens: [{ token: "SOL", volume: "160000" }, { token: "ETH", volume: "100000" }] },
  nado: { feesPaid: "41.50", tokens: [{ token: "BTC", volume: "100000" }, { token: "ETH", volume: "75000" }] },
  ondo: { feesPaid: "32.50", tokens: [{ token: "NVDA", volume: "96450" }, { token: "TSLA", volume: "54000" }] },
});

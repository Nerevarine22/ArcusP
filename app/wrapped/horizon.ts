import { pointUnit, projectNames, type ProjectStats, type WrappedStats } from "@/lib/farm-wrapped";
import { type Logo, type MarketRow, feeLabel, hasVolume, pointLabel, volumeLabel } from "./card-format";

type Poster = {
  artwork: HTMLImageElement;
  items: ProjectStats[];
  stats: WrappedStats;
  logo: Logo;
  markets: (MarketRow & { icon: HTMLImageElement })[];
  cover: boolean;
  note: string;
};

const ink = "#191916";
const paper = "#fff4df";
const vermilion = "#cb3519";
const muted = "#c9c3b8";
const count = new Intl.NumberFormat("en-US");
const highlights = {
  arcus: "#ffca69", txflow: "#cded59", risex: "#7ae7bc", entropy: "#97fce4",
  bulk: "#ff9f59", pacifica: "#75e1f2", extended: "#65e0bb", variational: "#91bcff",
};
type Metric = [label: string, value: string];

export function drawHorizon(ctx: CanvasRenderingContext2D, { artwork, cover, items, stats, logo, markets, note }: Poster) {
  const volume = hasVolume(stats);
  const onlyPoints = !volume && stats.feesPaid === null;
  const project = !cover && items.length === 1 ? items[0] : null;
  const table = !cover && !project;

  function text(value: string, x: number, y: number, size: number, width: number,
    color = ink, align: CanvasTextAlign = "left", weight: 400 | 500 | 700 = 700, spacing = -0.03) {
    const setFont = (px: number) => {
      ctx.font = weight + " " + px + "px " + (weight === 400 ? '"Hedvig Letters Serif", serif' : "Satoshi, sans-serif");
      ctx.letterSpacing = spacing * px + "px";
    };
    setFont(size);
    const actual = ctx.measureText(value).width;
    if (actual > width) setFont(Math.max(size * width / actual, Math.min(27, size)));
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
  }
  function rule(y: number, color = "#fff4df4d") {
    ctx.fillStyle = color;
    ctx.fillRect(62, y, 956, 1.5);
  }
  function badge(index: number, x: number, y: number, size: number) {
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = "#212225";
    ctx.fill();
    logo(index, x, y, size, true);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "#fff4df57";
    ctx.stroke();
  }

  function metrics(fields: Metric[], y: number, size: number, highlight = paper) {
    const step = 990 / fields.length;
    fields.forEach(([label, value], i) => {
      const x = 45 + step * (i + 0.5);
      text(label, x, y, size >= 52 ? 32 : 29, step - 23, muted, "center", 500, -0.01);
      text(value, x, y + size * 0.65 + 21, size, step - 22, highlight, "center");
    });
  }
  function projectStats(item: ProjectStats) {
    if (markets.length) {
      const tints = { native: highlights.entropy, io: "#b8ddff", xyz: "#ffcc66" };
      markets.forEach(({ name, value, key, icon }, i) => {
        const x = 210 + 330 * i;
        const width = key === "io" ? 38 : 49;
        const height = width * icon.naturalHeight / icon.naturalWidth;
        ctx.font = "700 33px Satoshi, sans-serif";
        ctx.letterSpacing = "-0.66px";
        const labelWidth = Math.min(220, ctx.measureText(name).width);
        const left = x - (width + 10 + labelWidth) / 2;
        ctx.drawImage(icon, left, 901 - height / 2, width, height);
        text(name, left + width + 10, 901, 33, 220, paper, "left", 700, -0.02);
        text(value, x, 959, 53, 300, tints[key], "center");
      });
      rule(1005);
    }
    const primary: Metric[] = [];
    if (!onlyPoints && pointLabel(item)) {
      const unit = pointUnit(item.id);
      primary.push([unit === "points" ? "Points" : unit, pointLabel(item).split(" ")[0]]);
    }
    if (volume) primary.push(["Fees paid", feeLabel(stats.feesPaid)], ["Favorite token", stats.favoriteToken || "—"]);
    if (!primary.length) badge(0, 540, 1111, 158);
    else if (markets.length) metrics(primary, 1044, 48);
    else metrics(primary, stats.fills ? 1033 : 1080, stats.fills ? 58 : 68, highlights[item.id]);
    if (stats.fills) {
      rule(markets.length ? 1139 : 1130);
      metrics([
        ["Fills", count.format(stats.fills)], ["Active days", String(stats.days)],
        ["Longest streak", stats.streak + (stats.streak === 1 ? " day" : " days")], ["Peak month", stats.peakMonth],
      ], 1171, 42);
    }
  }

  // Reserve more landscape when there are only a few rows in the breakdown.
  function breakdown() {
    const fields: Metric[] = [];
    if (volume) fields.push(["Fees paid", feeLabel(stats.feesPaid)], ["Favorite token", stats.favoriteToken || "—"]);
    if (stats.fills) fields.push(["Fills", count.format(stats.fills)], ["Active days", String(stats.days)]);
    const rowHeight = Math.min(113, 462 / items.length);
    const header = 1232 - items.length * rowHeight;
    const top = header - (fields.length ? 143 : 0);
    const shade = ctx.createLinearGradient(0, top - 162, 0, top - 20);
    shade.addColorStop(0, "#14151600");
    shade.addColorStop(1, "#141516");
    ctx.fillStyle = shade;
    ctx.fillRect(0, top - 162, 1080, 1350);
    if (fields.length) metrics(fields, top + 10, 46);

    const hasPoints = items.some(row => pointLabel(row));
    const columns: [string, number, number, (row: ProjectStats) => string][] = [];
    if (volume) columns.push(["Volume", hasPoints ? 451 : 540, hasPoints ? 146 : 190,
      row => hasVolume(row) ? volumeLabel(row.volume, true) : "—"]);
    if (stats.feesPaid !== null) columns.push(["Fees paid", volume ? hasPoints ? 611 : 767 : 620, 144, row => feeLabel(row.feesPaid)]);
    if (volume) columns.push(["Favorite", hasPoints ? 766 : 1018, 138, row => row.favoriteToken || "—"]);
    if (hasPoints) columns.push(["Points", 1018, volume ? 235 : 362, row => pointLabel(row) || "—"]);
    text("Project", 62, header, 30, 235, muted, "left", 500);
    for (const [title, edge, width] of columns) text(title, edge, header, 30, width, muted, "right", 500);
    items.forEach((item, i) => {
      const y = header + rowHeight * (i + 1);
      rule(y - rowHeight / 2, i === 0 ? "#fff4df72" : "#fff4df2c");
      const size = onlyPoints ? Math.min(72, rowHeight - 16) : 46;
      badge(i, 62 + size / 2, y, size);
      text(projectNames[item.id], 76 + size, y, onlyPoints ? 41 : 33, onlyPoints ? 390 : 174, paper);
      for (const [title, edge, width, format] of columns) {
        text(format(item), edge, y, onlyPoints ? 43 : 32, width, title === "Points" ? highlights[item.id] : paper, "right");
      }
    });
  }

  ctx.drawImage(artwork, 0, table ? -75 : 0, 1080, 1350);
  if (project) {
    badge(0, 101, 81, 80);
    text(projectNames[project.id], 161, 81, 62, 429, ink, "left", 700, -0.05);
    text("Farm Wrapped", 906, 81, 40, 285, ink, "right", 400, -0.035);
    text("2026", 1018, 81, 40, 100, vermilion, "right", 400);
  } else {
    text("Farm Wrapped", 62, 83, 66, 690, ink, "left", 400, -0.04);
    text("2026", 1018, 83, 62, 215, vermilion, "right", 400, -0.05);
  }
  rule(142, "#19191680");

  const label = volume ? project && !markets.length ? "TRADING VOLUME" : "TOTAL TRADING VOLUME"
    : onlyPoints ? project ? "PROJECT TOTAL" : "POINTS BY PROJECT" : "FEES PAID";
  const hero = volume ? volumeLabel(stats.volume) : !onlyPoints ? feeLabel(stats.feesPaid)
    : project ? pointLabel(project) : items.length + " projects";
  text(label, 540, table ? 190 : 203, 33, 950, ink, "center", 700, 0.11);
  text(hero, 540, table ? 284 : 322, table ? 138 : 178, 966, ink, "center", 700, -0.036);

  if (cover) {
    const gap = Math.min(164, 959 / items.length);
    items.forEach((_, i) => badge(i, 540 + (i - (items.length - 1) / 2) * gap, 1196, 98));
  } else if (project) projectStats(project);
  else breakdown();
  ctx.fillStyle = paper;
  [13, 22, 31].forEach((h, i) => ctx.fillRect(63 + i * 12, 1316 - h, 7, h));
  text("Perp tools", 108, 1303, 33, 230, paper);
  text(note, 1018, 1303, 28, 670, muted, "right", 500, 0);
}

import { projectNames, type CardId, type ProjectStats, type WrappedStats } from "@/lib/farm-wrapped";
import { type Logo, breakdownColumns, cardHeight, cardTitle, feeLabel, hasVolume, marketRows, mostTradedLabel, pointLabel, volumeLabel } from "./card-format";

// Each project has its own light, shadow and curve profile. All artwork is
// deterministic so a second render for the ZIP matches the preview.
const themes: Record<CardId, [string, string, string, number]> = {
  all: ["#b396ff", "#7255fd", "#0b0817", 0.32],
  arcus: ["#ffe196", "#8c9b39", "#080e09", 0.08],
  txflow: ["#abff67", "#52c728", "#080f06", 0.72],
  risex: ["#38fca0", "#009cb8", "#020e10", 0.49],
  entropy: ["#97fce4", "#169988", "#031919", 0.9],
  bulk: ["#ffb344", "#e45115", "#130a04", 0.38],
  pacifica: ["#68dff0", "#008fad", "#031419", 0.36],
  lighter: ["#e0d6ff", "#7761dc", "#0d0c1b", 0.56],
  "lighter-rh": ["#c3f53c", "#699916", "#0d1406", 0.24],
  extended: ["#4fffb5", "#009a68", "#020f0b", 0.19],
  variational: ["#68bcff", "#1659eb", "#030915", 0.61],
  nado: ["#ff807c", "#e83d58", "#1b0911", 0.42],
  ondo: ["#dce8ff", "#3561c4", "#050c1b", 0.48],
};

function illuminate(ctx: CanvasRenderingContext2D, id: CardId, placement: "large" | "center" | "right", logo: Logo) {
  const [light, tint, base, shape] = themes[id];
  const overview = id === "all";
  const x = overview ? 1040 : placement === "right" ? 789 : 540;
  const y = overview ? 356 : placement === "large" ? 1310 : 965;
  function glow(cx: number, cy: number, radius: number, color: string) {
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1080, cardHeight);
  }
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1080, cardHeight);
  glow(1060, -80, 850, tint + "52");
  glow(x, y, 590, tint + "93");
  glow(100, 1540, 555, tint + "23");

  // Two illuminated sweeps of fine curved lines pass behind the emblem.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (const layer of [0, 1]) {
    const ink = ctx.createLinearGradient(0, 0, 1080, 0);
    ink.addColorStop(0, light + (overview ? "00" : "5c"));
    ink.addColorStop(0.38, tint + "21");
    ink.addColorStop(0.72, light + "ad");
    ink.addColorStop(1, tint + "aa");
    ctx.strokeStyle = ink;
    const cross = y + (layer ? 52 : 0);
    for (let line = 0; line < 94; line++) {
      const t = line / 93;
      const d = (layer ? -1 : 1) * t;
      ctx.globalAlpha = (layer ? 0.5 : 0.74) * (1 - t * 0.91);
      ctx.lineWidth = 1.25 + 1.15 * Math.cos(t * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(-80, cross + 140 + 260 * d);
      ctx.bezierCurveTo(325, cross + 95 + shape * 215 - d * 360,
        580 + 255 * d, cross + (overview ? 265 : -25 - shape * 315) + d * 430, 1160, cross - 180 + d * 440 - shape * 150);
      ctx.stroke();
    }
  }
  ctx.restore();
  if (overview) {
    const veil = ctx.createLinearGradient(0, 0, 0, 520);
    veil.addColorStop(0, base + "00");
    veil.addColorStop(1, base + "f2");
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, 1080, cardHeight);
    return;
  }

  const radius = placement === "large" ? 223 : 186;
  const bevel = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  for (const [position, color] of [[0, light], [0.22, "#ffffff"], [0.45, tint], [0.69, base], [0.9, light], [1, tint]] as const) {
    bevel.addColorStop(position, color);
  }
  const glass = ctx.createRadialGradient(x - radius * 0.55, y - radius * 0.7, 0, x, y, radius);
  glass.addColorStop(0, light + "77");
  glass.addColorStop(0.47, base + "ee");
  glass.addColorStop(0.88, base + "f5");
  glass.addColorStop(1, tint + "ab");
  function circle(r: number) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  glow(x - radius * 0.65, y + radius * 0.63, 165, light + "bb");
  ctx.save();
  circle(radius);
  ctx.fillStyle = glass;
  ctx.shadowBlur = 55;
  ctx.shadowColor = base;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = bevel;
  ctx.lineWidth = 4;
  ctx.stroke();
  circle(radius - 11);
  ctx.lineWidth = 1;
  ctx.stroke();
  // The clipped symbol uses the actual project asset, including its native aspect ratio.
  logo(0, x, y, radius * 1.55, true);
  glow(x - radius * 0.68, y - radius * 0.73, 52, "#ffffff88");
}

export function drawStudio(
  ctx: CanvasRenderingContext2D, id: CardId, items: ProjectStats[], stats: WrappedStats, logo: Logo,
  colors: Record<CardId, string>, note: string,
) {
  const overview = id === "all" && items.length > 1;
  const volume = hasVolume(stats);
  const onlyPoints = !volume && stats.feesPaid === null;
  const project = items[0];
  const reward = pointLabel(project);
  const [light] = themes[id];
  const white = "#fbfafc", muted = "#c2c1cb", accent = colors[id];
  const integer = new Intl.NumberFormat("en-US");
  illuminate(ctx, overview ? "all" : project.id, onlyPoints ? "large" : reward ? "right" : "center", logo);
  function text(value: string, x: number, y: number, size: number, color: string | CanvasGradient = white,
    width = 948, align: CanvasTextAlign = "left", weight = 700, tracking = -0.025) {
    ctx.font = weight + " " + size + "px Satoshi, sans-serif";
    ctx.textAlign = align;
    ctx.letterSpacing = tracking * size + "px";
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
  }
  function rule(y: number, alpha = "28") {
    ctx.fillStyle = "#ffffff" + alpha;
    ctx.fillRect(66, y, 948, 1.5);
  }
  function hero(value: string, y: number, size: number) {
    const gradient = ctx.createLinearGradient(64, y - size * 0.48, 860, y + size * 0.48);
    gradient.addColorStop(0, white);
    gradient.addColorStop(0.5, accent);
    gradient.addColorStop(1, light);
    text(value, 59, y, size, gradient, 951, "left", 700, -0.03);
  }
  function metric(label: string, value: string, x: number, y: number, size: number, width: number, color = white) {
    text(label, x, y, 32, muted, width, "left", 500, 0);
    text(value, x, y + size * 0.74 + 24, size, color, width);
  }
  const year = "2026";
  if (note) text(note, 1014, 174, 29, muted, 800, "right", 500, 0);
  if (overview) {
    text(cardTitle, 64, 86, 53);
    text(year, 1014, 86, 53, accent, 190, "right");
    if (!volume && stats.feesPaid === null) {
      text(onlyPoints ? "Points by project" : "Project totals", 66, 212, 46, muted, 900, "left", 500);
      hero(items.length + (items.length === 1 ? " project" : " projects"), 346, 148);
    } else {
      text(volume ? "Total trading volume" : "Total fees paid", 66, 190, 40, muted, 860, "left", 500);
      hero(volume ? volumeLabel(stats.volume) : feeLabel(stats.feesPaid), 306, 143);
      const metrics = [
        ...(volume ? [["Fees paid", feeLabel(stats.feesPaid)], [mostTradedLabel, stats.favoriteToken || "—"]] : []),
        ...(stats.fills ? [["Fills", integer.format(stats.fills)], ["Active days", String(stats.days)]] : []),
      ];
      const w = 970 / Math.max(1, metrics.length);
      metrics.forEach(([label, value], i) => metric(label, value, 66 + i * w, 429, 54, w - 22, i === 1 ? accent : white));
    }

    if (items.length <= 3) {
      const step = items.length === 2 ? 490 : 359;
      const start = items.length === 2 ? 838 : 785;
      items.forEach((item, index) => {
        const y = start + index * step;
        rule(y);
        const center = y + (onlyPoints ? step / 2 : step * 0.28);
        const diameter = onlyPoints ? 116 : 78;
        logo(index, 66 + diameter / 2, center, diameter);
        text(projectNames[item.id], 88 + diameter, center, onlyPoints ? 58 : 48, white, 369);
        text(pointLabel(item), 1014, center, onlyPoints ? 59 : 46, colors[item.id], 418, "right");
        if (!onlyPoints) {
          const top = y + step * 0.55;
          const fields = breakdownColumns(items, stats).filter(col => col.title !== "Points");
          const width = 960 / fields.length;
          fields.forEach(({ title, format }, i) => metric(title, format(item), 66 + width * i, top, 44, width - 14));
        }
      });
    } else {
      const rowHeight = Math.min(256, 1160 / items.length);
      const top = 1890 - items.length * rowHeight;
      const columns = breakdownColumns(items, stats);
      text("Project", 66, top - 40, 30, muted, 220, "left", 500);
      for (const { title, edge, width } of columns) text(title, edge, top - 40, 30, muted, width, "right", 500);
      items.forEach((item, index) => {
        const y = top + (index + 0.5) * rowHeight;
        const large = onlyPoints;
        rule(top + index * rowHeight, index ? "19" : "4c");
        const size = large ? 58 : 48;
        logo(index, 66 + size / 2, y, size);
        text(projectNames[item.id], 66 + size + 13, y, large ? 42 : 32, white, large ? 416 : 167);
        for (const { title, edge, width, format } of columns) {
          const color = title === "Points" ? colors[item.id] : white;
          text(format(item), edge, y, large ? 43 : 32, color, width, "right");
        }
      });
    }
  } else {
    logo(0, 100, 98, 68);
    text(projectNames[project.id], 151, 99, 53, white, 442);
    text(cardTitle, 901, 99, 33, muted, 244, "right", 500);
    text(year, 1014, 99, 35, accent, 99, "right");
    const mainLabel = volume ? id === "all" || project.hyperliquidVolumes ? "Total trading volume" : "Trading volume"
      : onlyPoints ? "Project total" : "Fees paid";
    text(mainLabel, 66, 328, 43, muted, 820, "left", 500);
    hero(volume ? volumeLabel(stats.volume) : onlyPoints ? reward || "—" : feeLabel(stats.feesPaid), 487, 163);
    if (!onlyPoints && reward) {
      const [value, ...words] = reward.split(" ");
      const unit = words.join(" ");
      text(unit === "points" ? "Points" : unit === "point" ? "Point" : unit, 66, 783, 40, muted, 453, "left", 500);
      text(value, 64, 892, 88, accent, 480);
    }
    if (volume) {
      marketRows(project).forEach(({ name, value }, index) => metric(name, value, 66 + index * 320, 1252, 50, 290, accent));
      const y = stats.fills ? 1504 : 1670;
      metric("Fees paid", feeLabel(stats.feesPaid), 66, y, 60, 450);
      metric(mostTradedLabel, stats.favoriteToken || "—", 555, y, 60, 459, accent);
      if (stats.fills) {
        rule(1695);
        metric("Fills", integer.format(stats.fills), 66, 1810, 52, 188);
        metric("Active days", String(stats.days), 272, 1810, 52, 210);
        metric("Longest streak", stats.streak + (stats.streak === 1 ? " day" : " days"), 501, 1810, 52, 237);
        metric("Peak month", stats.peakMonth, 763, 1810, 52, 251);
      }
    }
  }
}

import { pointUnit, projectNames, type ProjectStats, type WrappedStats } from "@/lib/farm-wrapped";
import {
  type Logo, type MarketRow, cardHeight, cardTitle, cardWidth, feeLabel, hasVolume, pointLabel, posterVolume, tokenRows, volumeHighlight, volumeLabel,
} from "./card-format";
import { drawTree } from "./holiday-tree";
import { drawBackdrop, ink, left, right, width, palette, projectEmblem } from "./poster-art";
import { drawVolumeRose } from "./volume-rose";

type Poster = {
  symbol: HTMLImageElement;
  tree: HTMLImageElement | null;
  project?: ProjectStats;
  items: ProjectStats[];
  stats: WrappedStats;
  logo: Logo;
  markets: (MarketRow & { icon: HTMLImageElement })[];
  cover: boolean;
  breakdown: boolean;
  height: number;
  note: string;
};

const count = new Intl.NumberFormat("en-US");
type Metric = { label: string; value: string; icon?: HTMLImageElement };
const muted = "#c4d5d1";
const bold = '"Wrapped Manrope", sans-serif';
const mono = '"Wrapped Mono", monospace';

export function drawHorizon(ctx: CanvasRenderingContext2D, poster: Poster) {
  const { symbol, project, cover, items, stats, logo, markets, note, tree, height } = poster;
  const theme = palette[project?.id ?? "all"];
  const { accent } = theme;
  const volume = hasVolume(stats);
  const volumeTitle = markets.length ? "TOTAL TRADING VOLUME" : "TRADING VOLUME";
  const active = stats.fills > 0;
  const tokens = tokenRows(stats);
  const fills = count.format(stats.fills);
  const dayUnit = stats.days === 1 ? "Active day" : "Active days";
  const streak = stats.streak + (stats.streak === 1 ? " day" : " days");
  const scaleY = height / cardHeight;
  const posterY = height === cardHeight ? 1 : 0.955;
  const isProjectPoster = project !== undefined && tree !== null;

  function measure(value: string, size: number, spacing: number, family = bold) {
    ctx.font = (family === bold ? "700 " : "400 ") + size + "px " + family;
    ctx.letterSpacing = spacing * size + "px";
    return ctx.measureText(value);
  }

  // Match the supplied poster's baselines and visible left edges. Shrink only
  // the affected field for long totals, symbols and amounts entered by hand.
  function type(value: string, x: number, y: number, size: number, maxWidth: number, color = ink,
    spacing = -0.04, family = bold, align: CanvasTextAlign = "left", centered = false) {
    ctx.textAlign = align;
    let bounds = measure(value, size, spacing, family);
    if (bounds.width > maxWidth) {
      size *= maxWidth / bounds.width * 0.997;
      bounds = measure(value, size, spacing, family);
    }
    const dx = align === "left" ? (bounds.actualBoundingBoxLeft || 0) - size * spacing * 0.62 : 0;
    const dy = centered ? (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2 || 0 : 0;
    ctx.fillStyle = color;
    ctx.fillText(value, x + dx, y + dy, maxWidth);
    return Math.min(bounds.width, maxWidth);
  }

  // The radar positions its own labels in the final canvas coordinates.
  function text(value: string, x: number, y: number, size: number, maxWidth: number,
    color = ink, align: CanvasTextAlign = "left", spacing = -0.025) {
    return type(value, x, cover ? y : y * scaleY, size, maxWidth, color, spacing, bold, align, true);
  }

  function rule(y: number, length = width) {
    ctx.fillStyle = accent + "42";
    ctx.fillRect(left, y, length, 1.8);
  }

  function caption(label: string, y: number, size = 39, align: "left" | "right" = "left") {
    type(label, align === "left" ? left : right, y, size, width, accent, 0.065, mono, align);
  }

  function amount(value: string, baseline: number, size: number) {
    const spacing = isProjectPoster ? -0.04 : -0.052;
    if (!value.startsWith("$")) {
      type(value, left, baseline, size, width, ink, spacing);
      return;
    }
    const digits = value.slice(1);
    // This advance includes the dollar glyph. Only the whitespace after it shrinks.
    const advance = (isProjectPoster ? 120 : 124) * size / 257;
    const scale = Math.min(1, (width - 6) / (measure(digits, size, spacing).width + advance));
    const fontSize = size * scale;
    type("$", left, baseline - 31 * fontSize / 257, 178 * fontSize / 257, advance * scale, accent, -0.03);
    type(digits, left + advance * scale, baseline, fontSize, width - advance * scale, ink, spacing);
  }

  function projectPoster(item: ProjectStats, fir: HTMLImageElement) {
    const y = (v: number) => v * posterY;
    // Move the tree and both secondary metrics together to make room for the venue volumes.
    const lowerY = (v: number) => y(v + (markets.length ? 168 : 0));
    drawTree(ctx, item.id, symbol, fir, height, lowerY);
    const status = note.toUpperCase();
    const badge = status ? Math.min(507, Math.max(298, measure(status, 30, 0.049, mono).width + 60)) : 0;
    type(projectNames[item.id], left, y(311), 100, width - badge - 34, ink, -0.05);
    if (status) {
      ctx.strokeStyle = accent + "b0";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.roundRect(right - badge, y(276) - 31, badge, 62, 31);
      ctx.stroke();
      type(status, right - badge / 2, y(276), 30, badge - 48, accent, 0.049, mono, "center", true);
    }

    const points = pointLabel(item);
    if (!volume && !points && item.feesPaid === null) {
      caption("NO TRADING DATA", y(464));
      return;
    }
    const title = volume ? volumeTitle : points ? pointUnit(item.id).toUpperCase() : "FEES PAID";
    const format = poster.breakdown ? volumeLabel : posterVolume;
    const value = volume ? format(item.volume) : points ? points.split(" ")[0] : feeLabel(item.feesPaid);
    caption(title, y(464));
    amount(value, y(710), 235);
    if (markets.length) {
      rule(y(794));
      marketVolumes(863);
    }
    if (volume || (points && item.feesPaid !== null)) {
      rule(lowerY(928), 452);
      caption("FEES PAID", lowerY(1036));
      type(feeLabel(item.feesPaid), left, lowerY(1173), 108, 478, ink, -0.043);
    }
    const secondary = item.favoriteToken || (volume && poster.breakdown && points.split(" ")[0]);
    if (secondary) {
      rule(lowerY(1278), 452);
      caption(item.favoriteToken ? "FAVORITE TOKEN" : pointUnit(item.id).toUpperCase(), lowerY(1386));
      type(secondary, left, lowerY(1523), 108, 465, ink, -0.044);
    }
  }

  function summary() {
    caption("TOTAL TRADING VOLUME", 333 * scaleY, 37);
    if (note) type(note, right, 333 * scaleY, 30, 377, muted, 0.01, mono, "right");
    amount(volumeLabel(stats.volume), 540 * scaleY, 216);
    drawVolumeRose(ctx, items, logo, text, height, tree);

    const foot = height - 192;
    const shade = ctx.createLinearGradient(0, foot - 165, 0, height);
    shade.addColorStop(0, theme.base + "00");
    shade.addColorStop(0.55, theme.base + "eb");
    shade.addColorStop(1, theme.base);
    ctx.fillStyle = shade;
    ctx.fillRect(0, foot - 165, cardWidth, height - foot + 165);
    rule(foot);
    caption("TOTAL FEES PAID", foot + 60, 28);
    type(feeLabel(stats.feesPaid), left, foot + 132, 55, 484);
    if (stats.favoriteToken) {
      caption("FAVORITE TOKEN", foot + 60, 28, "right");
      type(stats.favoriteToken, right, foot + 132, 55, 385, ink, -0.04, bold, "right");
    }
  }

  function hero(label: string, value: string) {
    type(label, left, 472 * scaleY, 34, note ? 475 : width, accent, 0.065, mono);
    if (note) type(note, right, 472 * scaleY, 29, 414, muted, 0, mono, "right");
    amount(value, 665 * scaleY, 190);
  }

  function highlight(item: ProjectStats, y: number, size: number) {
    const fact = volumeHighlight(item);
    if (!fact) return;
    const valueWidth = text(fact.value, left, y, size, 265, accent);
    text(fact.label, left + valueWidth + 16, y, size, width - valueWidth - 16, ink, "left");
  }

  function metrics(fields: Metric[], y: number) {
    const step = (width + 28) / fields.length;
    const cell = step - 28;
    fields.forEach(({ label, value, icon }, i) => {
      const x = left + i * step;
      const centered = isProjectPoster && !!icon;
      const scale = centered ? 0.9 : 1;
      const labelSize = 35 * scale;
      const indent = icon ? 60 * scale : 0;
      // Center the mark and name as one heading, independently of the dollar amount.
      const center = x + cell / 2;
      const start = centered
        ? center - Math.min(cell, indent + measure(label, labelSize, 0.005).width) / 2
        : x;
      if (icon) {
        const w = 46 * scale, h = w * icon.naturalHeight / icon.naturalWidth;
        ctx.drawImage(icon, start, y * scaleY - h / 2, w, h);
      }
      const valueSize = icon && !isProjectPoster ? 48 : 58 * scale;
      text(label, start + indent, y, labelSize, cell - indent, muted, "left", 0.005);
      text(value, centered ? center : x, y + 67 * scale, valueSize, cell, ink, centered ? "center" : "left");
    });
  }

  function marketVolumes(y: number) {
    metrics(markets.map(({ name, value, icon }) => ({ label: name, value, icon })), y);
  }

  function ranking(y: number, bottom: number) {
    if (!tokens.length) return;
    text(tokens.length === 1 ? "Top token" : "Top tokens", left, y, 37, 364, muted);
    text("Volume", right - 215, y, 37, 221, muted, "right");
    text("Share", right, y, 37, 169, muted, "right");
    const row = Math.min(120, (bottom - y - 32) / tokens.length);
    tokens.forEach(({ token, value, percentage }, i) => {
      const cy = y + 37 + row * (i + 0.5);
      text(token, left, cy, 52, 369, ink, "left", -0.02);
      text(value, right - 215, cy, 47, 304, ink, "right");
      text(percentage, right, cy, 49, 179, accent, "right");
    });
  }

  function projectDetails(item: ProjectStats) {
    projectEmblem(ctx, item.id, symbol, right - 79, 303 * scaleY, 101);
    hero(volumeTitle, volumeLabel(stats.volume));
    const points = pointLabel(item);
    const fields: Metric[] = [{ label: "Fees paid", value: feeLabel(item.feesPaid) }];
    if (active) fields.push({ label: "Fills", value: fills }, { label: dayUnit, value: String(stats.days) });
    if (points) {
      const unit = pointUnit(item.id);
      fields.push({ label: unit === "points" ? "Points" : unit, value: points.split(" ")[0] });
    }
    metrics(fields, 806);
    rule(995 * scaleY);
    if (markets.length) marketVolumes(1088);
    highlight(item, markets.length ? 1304 : 1152, 52);
    ranking(markets.length ? 1425 : 1330, 1794);
    if (active) {
      rule(1840 * scaleY);
      const label = text("Longest streak", left, 1930, 36, 260, muted);
      text(streak, left + label + 18, 1930, 39, 173);
      const monthWidth = Math.min(221, measure(stats.peakMonth, 39, -0.025).width);
      text("Peak month", right - monthWidth - 18, 1930, 36, 210, muted, "right");
      text(stats.peakMonth, right, 1930, 39, 221, ink, "right");
    }
  }

  function breakdown() {
    const onlyPoints = !volume && stats.feesPaid === null;
    const hasPoints = items.some(item => pointLabel(item));
    hero(volume ? "TOTAL TRADING VOLUME" : onlyPoints ? "POINTS BY PROJECT" : "PROJECT TOTALS",
      volume ? volumeLabel(stats.volume) : items.length + " projects");
    if (volume) {
      const fields = [{ label: "Total fees paid", value: feeLabel(stats.feesPaid) },
        { label: "Favorite token", value: stats.favoriteToken || "—" }];
      if (active) fields.push({ label: "Fills", value: fills }, { label: dayUnit, value: String(stats.days) });
      metrics(fields, 806);
    }
    const start = volume ? (items.length > 8 ? 1056 : 1104) : 920;
    const row = Math.min(251, (1980 - start) / items.length);
    const top = start + (1980 - start - row * items.length) / 2;
    // Reserve space on both sides of the rule, including at Stories height.
    const diameter = Math.min(84, row * scaleY - 20);
    const compact = row * scaleY < 100;
    const projectX = left + diameter + 21;
    const feesX = hasPoints ? 765 : right;
    const volumeX = hasPoints ? 558 : 666;
    text("Project", left, top - 53, 33, 280, muted);
    if (volume) text("Volume", volumeX, top - 53, 33, 180, muted, "right");
    if (!onlyPoints) text("Fees paid", feesX, top - 53, 33, 210, muted, "right");
    if (hasPoints) text("Points", right, top - 53, 33, 210, muted, "right");
    items.forEach((item, i) => {
      const y = top + i * row, middle = y + row * 0.5;
      const main = volume ? middle - (compact ? 17 : 20) : middle;
      const sub = middle + (compact ? 20 : 25);
      const points = pointLabel(item);
      rule(y * scaleY);
      logo(i, left + diameter / 2, middle * scaleY, diameter);
      text(projectNames[item.id], projectX, main, onlyPoints ? 47 : compact ? 34 : 37, volume ? 207 : 296);
      if (volume) {
        text(item.favoriteToken ? "Fav. " + item.favoriteToken : "—", projectX, sub, compact ? 26 : 28, 198, muted, "left");
        text(hasVolume(item) ? volumeLabel(item.volume, hasPoints) : "—", volumeX, middle, 39, volumeX - 408, ink, "right");
      }
      if (!onlyPoints) text(feeLabel(item.feesPaid), feesX, middle, 36, hasPoints ? 178 : 308, ink, "right");
      if (hasPoints && volume && points) {
        const [value, ...unit] = points.split(" ");
        text(value, right, main, 40, 214, accent, "right");
        text(unit.join(" "), right, sub, 27, 214, muted, "right");
      } else if (hasPoints) text(points || "—", right, middle, onlyPoints ? 46 : 36, onlyPoints ? 477 : 216, accent, "right");
    });
  }

  ctx.textBaseline = "alphabetic";
  drawBackdrop(ctx, theme, height);
  type(cardTitle, 156, 127, 50, 625, ink, -0.038);
  rule(193);
  if (isProjectPoster) return projectPoster(project, tree);
  if (cover) return summary();

  type(project ? projectNames[project.id] : "All projects", left, 337 * scaleY, 94, width - 180, ink, -0.05);
  if (project) projectDetails(project);
  else breakdown();
}

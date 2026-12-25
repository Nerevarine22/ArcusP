import { pointUnit, projectNames, type ProjectStats, type WrappedStats } from "@/lib/farm-wrapped";
import {
  type Logo, type MarketRow, cardTitle, cardWidth, feeLabel, hasVolume, mostTradedLabel, pointLabel, posterVolume, tokenRows, volumeHighlight, volumeLabel,
} from "./card-format";
import { drawTree } from "./holiday-tree";
import {
  contentCenterY, drawBackdrop, headerRuleY, ink as defaultInk, left, right, width, palette, projectEmblem, ruleThickness,
  summaryGradient, type SummaryTheme,
} from "./poster-art";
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
  summaryTheme: SummaryTheme;
  width: number;
  height: number;
  note: string;
};

const count = new Intl.NumberFormat("en-US");
type Metric = { label: string; value: string; icon?: HTMLImageElement; isToken?: boolean };
const figures = '"Wrapped Manrope", sans-serif';
const lettering = '"Wrapped Space Grotesk", sans-serif';
const mono = '"Wrapped Mono", monospace';
const captionSpacing = 0.065;
const mostTradedCaption = mostTradedLabel.toUpperCase();

export function drawHorizon(ctx: CanvasRenderingContext2D, poster: Poster) {
  const { symbol, project, cover, items, stats, logo, markets, note, tree, width: canvasWidth, height } = poster;
  const { summaryTheme } = poster;
  const print = project ? undefined : summaryTheme.print;
  const ink = print?.ink ?? defaultInk;
  const muted = print?.muted ?? "#c4d5d1";
  const theme = project ? palette[project.id] : summaryTheme;
  const { accent } = theme;
  const primary = project ? accent : summaryTheme.stops[0];
  const secondary = project ? accent : summaryTheme.stops[2];
  const volume = hasVolume(stats);
  const volumeTitle = markets.length ? "TOTAL TRADING VOLUME" : "TRADING VOLUME";
  const active = stats.fills > 0;
  const tokens = tokenRows(stats);
  const fills = count.format(stats.fills);
  const dayUnit = stats.days === 1 ? "Active day" : "Active days";
  const streak = stats.streak + (stats.streak === 1 ? " day" : " days");
  const landscape = canvasWidth > height;
  // The right column contains an unscaled radar, project list or token breakdown.
  const chartX = canvasWidth - cardWidth;
  const column = chartX - 64;
  const isProjectPoster = project !== undefined && tree !== null;
  const scannedMarkets = cover && items.some(item => item.hyperliquidVolumes && item.scannedVolume !== undefined);

  function measure(value: string, size: number, spacing: number, family = figures) {
    ctx.font = (family === figures ? "700 " : family === mono ? "400 " : "600 ") + size + "px " + family;
    ctx.letterSpacing = spacing * size + "px";
    return ctx.measureText(value);
  }

  // Match the supplied poster's baselines and visible left edges. Shrink only
  // the affected field for long totals, symbols and amounts entered by hand.
  function fit(value: string, size: number, maxWidth: number, spacing = -0.04, family = figures) {
    let bounds = measure(value, size, spacing, family);
    if (bounds.width > maxWidth) {
      size *= maxWidth / bounds.width * 0.997;
      bounds = measure(value, size, spacing, family);
    }
    return { size, bounds };
  }

  function type(value: string, x: number, y: number, initialSize: number, maxWidth: number, color = ink,
    spacing = -0.04, family = figures, align: CanvasTextAlign = "left", centered = false, weight = 0) {
    ctx.textAlign = align;
    const { size, bounds } = fit(value, initialSize, maxWidth, spacing, family);
    const dx = align === "left" ? (bounds.actualBoundingBoxLeft || 0) - size * spacing * 0.62 : 0;
    // Commas affect the width, but their tails shouldn't lift the figures above the dollar sign.
    const glyphs = centered && cover && value.includes(",") ? measure(value.replaceAll(",", ""), size, spacing, family) : bounds;
    const dy = centered ? (glyphs.actualBoundingBoxAscent - glyphs.actualBoundingBoxDescent) / 2 || 0 : 0;
    ctx.fillStyle = color;
    if (weight) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineJoin = "round";
      ctx.lineWidth = weight * size;
      ctx.strokeText(value, x + dx, y + dy, maxWidth);
      ctx.restore();
    }
    ctx.fillText(value, x + dx, y + dy, maxWidth);
    return Math.min(bounds.width, maxWidth);
  }

  function text(value: string, x: number, y: number, size: number, maxWidth: number,
    color = ink, align: CanvasTextAlign = "left", spacing = -0.02) {
    return type(value, x, y, size, maxWidth, color, spacing, lettering, align, true);
  }

  function figure(value: string, x: number, y: number, size: number, maxWidth: number,
    color = ink, align: CanvasTextAlign = "left") {
    return type(value, x, y, size, maxWidth, color, -0.025, figures, align, true, print && cover ? 0.023 : 0);
  }

  function rule(y: number, length = width) {
    const inset = print && length === canvasWidth - 2 * left ? 9 : 0;
    ctx.fillStyle = print ? muted + "50" : project ? accent + "42" : summaryGradient(ctx, summaryTheme, left, left + length, "55");
    ctx.fillRect(left + inset, y, length - inset * 2, ruleThickness);
  }

  function caption(label: string, y: number, size = 39, align: "left" | "right" = "left") {
    const color = align === "left" ? primary : secondary;
    type(label, align === "left" ? left : right, y, size, width, color, captionSpacing, lettering, align);
  }

  function underlineVolume(length: number, bottom: number, size: number) {
    const y = bottom + size * 0.07;
    const thickness = Math.min(size * 0.046, length * 0.018);
    const end = left + length;
    const stroke = ctx.createLinearGradient(left, y, end, y);
    stroke.addColorStop(0, accent + "db");
    stroke.addColorStop(0.36, accent);
    stroke.addColorStop(0.75, accent + "cc");
    stroke.addColorStop(1, accent + "00");
    ctx.fillStyle = stroke;
    ctx.beginPath();
    ctx.moveTo(left, y + 1.4 * thickness);
    ctx.bezierCurveTo(left + length * 0.26, y - thickness * 0.24, left + length * 0.73, y - thickness * 0.6, end, y);
    ctx.bezierCurveTo(left + length * 0.69, y + thickness * 0.53, left + length * 0.3, y + thickness, left, y + 1.85 * thickness);
    ctx.closePath();
    ctx.fill();
  }

  function amount(value: string, y: number, size: number, maxWidth = width, centered = false) {
    const spacing = isProjectPoster ? -0.04 : -0.052;
    let offset = 0;
    if (value.startsWith("$")) {
      value = value.slice(1);
      // This advance includes the dollar glyph. Only the whitespace after it shrinks.
      const advance = (isProjectPoster ? 120 : 124) * size / 257;
      const scale = Math.min(1, (maxWidth - 6) / (measure(value, size, spacing).width + advance));
      size *= scale;
      offset = advance * scale;
      const dollarY = centered ? y : y - 31 * size / 257;
      type("$", left, dollarY, 178 * size / 257, offset, primary, -0.03, figures, "left", centered);
    }
    const digitsWidth = type(value, left + offset, y, size, maxWidth - offset, ink, spacing, figures, "left", centered);
    if (landscape && project && volume) {
      // Keep the stroke clear of comma tails in full dollar amounts.
      const descent = ctx.measureText(value).actualBoundingBoxDescent || 0;
      underlineVolume(offset + digitsWidth, y + descent, size);
    }
  }

  function highlightedTotal() {
    const value = posterVolume(stats.volume);
    const x = 55, y = landscape ? 586 : 375;
    const w = landscape ? 740 : cardWidth - 2 * x, h = landscape ? 198 : 250;
    const max = w - 38;
    const center = y + h / 2;
    const color = print?.light ? "#ffffff" : theme.base;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 13);
    ctx.fill();
    if (!value.startsWith("$")) {
      type(value, x + w / 2, center, h * 0.88, max, color, -0.065, figures, "center", true);
      return;
    }
    const digits = value.slice(1);
    const spacing = -0.058;
    const size = h * 0.92;
    const advance = size * 0.49;
    const natural = advance + measure(digits, size, spacing).width;
    const scale = Math.min(1, max / natural);
    const start = x + (w - natural * scale) / 2 - size * scale * 0.04;
    type("$", start, center + 6, size * scale * 0.76, advance * scale, color + "b0", -0.03, figures, "left", true);
    type(digits, start + advance * scale, center - 3, size * scale, max - advance * scale, color, spacing, figures, "left", true, 0.028);
  }

  function printCover() {
    const edge = 85;
    const foot = height - (landscape ? 134 : 150);
    const metricsY = landscape ? 906 : foot - 165;
    const tokenX = landscape ? 526 : 615;
    const space = landscape ? 794 : cardWidth - edge;
    const titleY = landscape ? 560 : 338;
    type("TOTAL TRADING VOLUME", edge, titleY, landscape ? 36 : 38, 560, muted, 0, mono);
    if (!landscape && note) type(note, right, titleY, 29, 355, muted, 0, lettering, "right");
    if (scannedMarkets) type("HL markets from scan", landscape ? canvasWidth - 342 : right,
      landscape ? (note ? 163 : 121) : 275, 24, 360, muted, 0, lettering, "right");
    highlightedTotal();
    type("FEES PAID", edge, metricsY, 31, 350, muted, 0, mono);
    type(feeLabel(stats.feesPaid), edge, metricsY + 94, 70, stats.favoriteToken ? tokenX - edge - 38 : space - edge);
    if (stats.favoriteToken) {
      type(mostTradedCaption, tokenX, metricsY, 31, space - tokenX, muted, 0, mono);
      type(stats.favoriteToken, tokenX, metricsY + 94, 70, space - tokenX, ink, -0.035, lettering);
    }
    ctx.save();
    ctx.translate(chartX, 0);
    drawVolumeRose(ctx, items, logo, figure, height, null, summaryTheme);
    ctx.restore();
    rule(foot, canvasWidth - 2 * left);
    type("perp-tool.vercel.app/wrapped", edge, foot + 76, 29, width, muted, -0.015, mono);
  }

  const pairWidth = project ? width : column;
  const pairSize = project ? 86 : 70;
  const pairBaseline = 116 + pairSize;
  const otherWidth = pairWidth * 0.4;

  function landscapePair(top: number, label: string, value: string, second: string, other: string, otherFont = figures) {
    const labelSize = project ? 35 : 31;
    rule(top, pairWidth);
    caption(label, top + 86, labelSize);
    type(value, left, top + pairBaseline, pairSize, other ? pairWidth * 0.55 : pairWidth);
    if (other) {
      type(second, left + pairWidth, top + 86, labelSize, otherWidth, secondary, captionSpacing, lettering, "right");
      type(other, left + pairWidth, top + pairBaseline, pairSize, otherWidth, ink, -0.04, otherFont, "right");
    }
  }

  function projectPoster(item: ProjectStats, fir: HTMLImageElement) {
    const marketSpace = markets.length ? 168 : 0;
    drawTree(ctx, item.id, symbol, fir, canvasWidth, height, landscape ? 600 : 1060 + marketSpace);
    const status = note.toUpperCase();
    const badge = status ? Math.min(507, Math.max(298, measure(status, 30, 0.049, lettering).width + 60)) : 0;
    type(projectNames[item.id], left, landscape ? 371 : 311, 100, landscape ? width : width - badge - 34, ink, -0.035, lettering);
    if (status) {
      const edge = landscape ? canvasWidth - left - 226 : right;
      const cy = landscape ? 109 : 276;
      ctx.strokeStyle = accent + "b0";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.roundRect(edge - badge, cy - 31, badge, 62, 31);
      ctx.stroke();
      type(status, edge - badge / 2, cy, 30, badge - 48, accent, 0.049, lettering, "center", true);
    }

    const points = pointLabel(item);
    const labelY = landscape ? (markets.length ? 512 : 588) : 464;
    if (!volume && !points && item.feesPaid === null) {
      caption("NO TRADING DATA", labelY);
      return;
    }
    const title = volume ? volumeTitle : points ? pointUnit(item.id).toUpperCase() : "FEES PAID";
    const format = poster.breakdown ? volumeLabel : posterVolume;
    const value = volume ? format(item.volume) : points ? points.split(" ")[0] : feeLabel(item.feesPaid);
    caption(title, labelY);
    amount(value, landscape && !markets.length ? 838 : 710, 235);
    if (markets.length) {
      rule(794);
      if (item.scannedVolume !== undefined) {
        caption("SCANNED VOLUME  " + volumeLabel(item.scannedVolume), 852, 28);
        marketVolumes(918);
      } else marketVolumes(863);
    }
    const secondary = item.favoriteToken || (volume && poster.breakdown && points.split(" ")[0]);
    const secondaryLabel = item.favoriteToken ? mostTradedCaption : pointUnit(item.id).toUpperCase();
    const secondaryFont = item.favoriteToken ? lettering : figures;
    if (volume || (points && item.feesPaid !== null)) {
      if (landscape) return landscapePair(markets.length ? 1078 : 965, "FEES PAID", feeLabel(item.feesPaid),
        secondaryLabel, secondary || "", secondaryFont);
      rule(928 + marketSpace, 452);
      caption("FEES PAID", 1036 + marketSpace);
      type(feeLabel(item.feesPaid), left, 1173 + marketSpace, 108, 478, ink, -0.043);
    }
    if (secondary) {
      rule(1278 + marketSpace, 452);
      caption(secondaryLabel, 1386 + marketSpace);
      type(secondary, left, 1523 + marketSpace, 108, 465, ink, -0.04, secondaryFont);
    }
  }

  function summary() {
    caption("TOTAL TRADING VOLUME", 333, 37);
    if (note) type(note, right, 333, 30, 377, muted, 0.01, lettering, "right");
    if (scannedMarkets) type("HL markets from scan", right, note ? 289 : 333, 24, 377, muted, 0, lettering, "right");
    amount(posterVolume(stats.volume), 574, 262);
    const foot = height - 192;
    drawVolumeRose(ctx, items, logo, figure, height, tree, summaryTheme, foot);

    const fadeFrom = foot - 165;
    const shade = ctx.createLinearGradient(0, fadeFrom, 0, height);
    shade.addColorStop(0, theme.base + "00");
    shade.addColorStop(0.55, theme.base + "eb");
    shade.addColorStop(1, theme.base);
    ctx.fillStyle = shade;
    ctx.fillRect(0, fadeFrom, cardWidth, height - fadeFrom);
    rule(foot);
    caption("TOTAL FEES PAID", foot + 60, 28);
    type(feeLabel(stats.feesPaid), left, foot + 132, 55, 484);
    if (stats.favoriteToken) {
      caption(mostTradedCaption, foot + 60, 28, "right");
      type(stats.favoriteToken, right, foot + 132, 55, 385, ink, -0.04, lettering, "right");
    }
  }

  function landscapeSummary() {
    const title = volume ? "TOTAL TRADING VOLUME" : stats.feesPaid === null ? "POINTS BY PROJECT" : "PROJECT TOTALS";
    const value = cover ? posterVolume(stats.volume) : volume ? volumeLabel(stats.volume) : items.length + " projects";
    const showActivity = !cover && active;
    const fees = feeLabel(stats.feesPaid), favorite = stats.favoriteToken || (cover ? "" : "—");
    const gap = 146, titleSize = 42;
    let y = !volume ? 713 : showActivity ? 479 : 568;
    if (cover) {
      // Center the visible block from the top of the caption to the lowest glyph in the last row.
      const ascent = measure(title, titleSize, captionSpacing, lettering).actualBoundingBoxAscent || 0;
      const descent = Math.max(
        fit(fees, pairSize, favorite ? pairWidth * 0.55 : pairWidth).bounds.actualBoundingBoxDescent || 0,
        favorite ? fit(favorite, pairSize, otherWidth, -0.04, lettering).bounds.actualBoundingBoxDescent || 0 : 0,
      );
      y = contentCenterY(height) - (2 * gap + pairBaseline + descent - ascent) / 2;
    }
    if (scannedMarkets) type("HL markets from scan", canvasWidth - left - 226, note ? 162 : 121, 24, 680, muted, 0, lettering, "right");
    caption(title, y, titleSize);
    if (cover) amount(value, y + gap, 242, column, true);
    else amount(value, y + 205, 210, column);
    if (volume) {
      landscapePair(y + 2 * gap, "TOTAL FEES PAID", fees, mostTradedCaption, favorite, lettering);
      if (showActivity) landscapePair(y + 545, "FILLS", fills, dayUnit.toUpperCase(), String(stats.days));
    }
    ctx.save();
    ctx.translate(chartX, 0);
    if (cover) drawVolumeRose(ctx, items, logo, figure, height, tree, summaryTheme);
    else projectTable(354, height - left);
    ctx.restore();
  }

  function hero(label: string, value: string) {
    const y = 472;
    type(label, left, y, 34, note ? 475 : width, accent, captionSpacing, lettering);
    if (note) type(note, right, y, 29, 414, muted, 0, lettering, "right");
    amount(value, 665, 190);
  }

  function highlight(item: ProjectStats, y: number, size: number) {
    const fact = volumeHighlight(item);
    if (!fact) return;
    const valueWidth = figure(fact.value, left, y, size, 265, accent);
    text(fact.label, left + valueWidth + 16, y, size, width - valueWidth - 16, ink, "left");
  }

  function metrics(fields: Metric[], y: number, space = width) {
    const step = (space + 28) / fields.length;
    const cell = step - 28;
    fields.forEach(({ label, value, icon, isToken }, i) => {
      const x = left + i * step;
      const centered = !!icon && isProjectPoster;
      const scale = centered ? 0.9 : 1;
      const labelSize = 35 * scale;
      const indent = icon ? 60 * scale : 0;
      // Center the mark and name as one heading, independently of the dollar amount.
      const center = x + cell / 2;
      const start = centered
        ? center - Math.min(cell, indent + measure(label, labelSize, 0.005, lettering).width) / 2
        : x;
      if (icon) {
        const w = 46 * scale, h = w * icon.naturalHeight / icon.naturalWidth;
        ctx.drawImage(icon, start, y - h / 2, w, h);
      }
      const valueSize = icon && !centered ? 48 : 58 * scale;
      text(label, start + indent, y, labelSize, cell - indent, muted, "left", 0.005);
      const drawValue = isToken ? text : figure;
      drawValue(value, centered ? center : x, y + 67 * scale, valueSize, cell, ink, centered ? "center" : "left");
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
      figure(value, right - 215, cy, 47, 304, ink, "right");
      figure(percentage, right, cy, 49, 179, accent, "right");
    });
  }

  function projectDetails(item: ProjectStats) {
    const space = landscape ? column : width;
    type(projectNames[item.id], left, landscape ? 445 : 337, 94, space - 180, ink, -0.035, lettering);
    projectEmblem(ctx, item.id, symbol, left + space - 79, landscape ? 411 : 303, 101);
    if (landscape) {
      caption(volumeTitle, 637, 38);
      amount(volumeLabel(stats.volume), 831, 190, space);
    } else hero(volumeTitle, volumeLabel(stats.volume));
    const points = pointLabel(item);
    const fields: Metric[] = [{ label: "Fees paid", value: feeLabel(item.feesPaid) }];
    if (active) fields.push({ label: "Fills", value: fills }, { label: dayUnit, value: String(stats.days) });
    if (points) {
      const unit = pointUnit(item.id);
      fields.push({ label: unit === "points" ? "Points" : unit, value: points.split(" ")[0] });
    }
    metrics(fields, landscape ? 1020 : 806, space);
    const top = landscape ? 347 : 995;
    ctx.save();
    ctx.translate(chartX, 0);
    rule(top);
    if (item.scannedVolume !== undefined) {
      text("Scanned volume", left, top + 105, 39, 370, muted);
      figure(volumeLabel(item.scannedVolume), right, top + 105, 50, 520, accent, "right");
      if (markets.length) marketVolumes(top + 220);
    } else {
      if (markets.length) marketVolumes(top + 93);
      highlight(item, top + (markets.length ? 309 : 157), 52);
    }
    ranking(top + (markets.length ? 430 : 335), top + 799);
    if (active) {
      rule(top + 845);
      const y = top + 935;
      const label = text("Longest streak", left, y, 36, 260, muted);
      figure(streak, left + label + 18, y, 39, 173);
      const monthWidth = Math.min(221, measure(stats.peakMonth, 39, -0.02, lettering).width);
      text("Peak month", right - monthWidth - 18, y, 36, 210, muted, "right");
      text(stats.peakMonth, right, y, 39, 221, ink, "right");
    }
    ctx.restore();
  }

  function breakdown() {
    const onlyPoints = !volume && stats.feesPaid === null;
    hero(volume ? "TOTAL TRADING VOLUME" : onlyPoints ? "POINTS BY PROJECT" : "PROJECT TOTALS",
      volume ? volumeLabel(stats.volume) : items.length + " projects");
    if (volume) {
      const fields = [{ label: "Total fees paid", value: feeLabel(stats.feesPaid) },
        { label: mostTradedLabel, value: stats.favoriteToken || "—", isToken: true }];
      if (active) fields.push({ label: "Fills", value: fills }, { label: dayUnit, value: String(stats.days) });
      metrics(fields, 806);
    }
    projectTable(volume ? (items.length > 8 ? 1056 : 1104) : 920, 1980);
  }

  function projectTable(start: number, bottom: number) {
    const onlyPoints = !volume && stats.feesPaid === null;
    const hasPoints = items.some(item => pointLabel(item));
    const row = Math.min(251, (bottom - start) / items.length);
    const top = start + (bottom - start - row * items.length) / 2;
    const diameter = Math.min(84, row - 20);
    const compact = row < 100;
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
      rule(y);
      logo(i, left + diameter / 2, middle, diameter);
      text(projectNames[item.id], projectX, main, onlyPoints ? 47 : compact ? 34 : 37, volume ? 207 : 296);
      if (volume) {
        text(item.favoriteToken ? mostTradedLabel + " " + item.favoriteToken : "—", projectX, sub, compact ? 26 : 28, 198, muted, "left");
        figure(hasVolume(item) ? volumeLabel(item.volume, hasPoints) : "—", volumeX, middle, 39, volumeX - 408, ink, "right");
      }
      if (!onlyPoints) figure(feeLabel(item.feesPaid), feesX, middle, 36, hasPoints ? 178 : 308, ink, "right");
      if (hasPoints && volume && points) {
        const [value, ...unit] = points.split(" ");
        figure(value, right, main, 40, 214, accent, "right");
        text(unit.join(" "), right, sub, 27, 214, muted, "right");
      } else if (hasPoints) figure(points || "—", right, middle, onlyPoints ? 46 : 36, onlyPoints ? 477 : 216, accent, "right");
    });
  }

  ctx.textBaseline = "alphabetic";
  drawBackdrop(ctx, theme, canvasWidth, height);
  type(cardTitle, print ? 163 : 156, print ? 133 : 127, 50, 625, ink, -0.035, lettering, "left", false, print ? 0.022 : 0);
  rule(headerRuleY, canvasWidth - 2 * left);
  if (isProjectPoster) return projectPoster(project, tree);
  if (landscape && note) type(note, canvasWidth - (print ? 342 : left + 226), 121, 30, 680, muted, 0.01, lettering, "right");
  if (project) return projectDetails(project);
  if (cover && print) return printCover();
  if (landscape) return landscapeSummary();
  if (cover) return summary();
  type("All projects", left, 337, 94, width - 180, ink, -0.035, lettering);
  breakdown();
}

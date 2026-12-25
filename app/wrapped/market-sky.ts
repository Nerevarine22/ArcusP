// Preview and export share one timebase. Each particle fades out before
// returning to its own start position, including at the loop boundary.
export const frameCount = 80;
export const delayMs = 60;
export const loopMs = frameCount * delayMs;
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function motionSize(width: number, height: number) {
  const w = width > height ? 1280 : 720;
  return { width: w, height: Math.round(w * height / width) };
}

function buildSky() {
  let seed = 2026;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  return Array.from({ length: 112 }, (_, index) => ({
    star: index % 5 < 2, up: random() > 0.5,
    x: random(), y: random(), offset: random(), drift: random() * 22 - 11,
    depth: random(), tilt: random() * 0.25 - 0.125,
  }));
}

const sky = buildSky();
const tau = Math.PI * 2;

// A small occupancy map lets the same animation avoid text, marks and
// highlights on any card, including custom amounts and the inverse palette.
export function marketSky({ width, height, data }: ImageData) {
  const light = data[0] > 180;
  const colors = light ? ["#009675", "#e14b52"] : ["#5ae3bb", "#ff767e"];
  const step = 8;
  const cols = Math.ceil(width / step), rows = Math.ceil(height / step);
  const occupied = new Uint8Array(cols * rows);
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const brightness = Math.max(data[i], data[i + 1], data[i + 2]);
      if (light ? brightness < 216 : brightness > 134) {
        occupied[Math.floor(y / step) * cols + Math.floor(x / step)] = 1;
      }
    }
  }
  // Soften the transition as candles pass behind a label.
  const clear = new Float32Array(occupied.length);
  for (let i = 0; i < clear.length; i++) {
    let weight = 0;
    // Leave room for the wicks and close the dark strokes inside the total.
    for (let dy = -4; dy <= 4; dy++) for (let dx = -3; dx <= 3; dx++) {
      const col = i % cols + dx;
      if (col < 0 || col >= cols || !occupied[i + dy * cols + dx]) continue;
      const distance = Math.max(0, Math.abs(dy) - 2) / 3 + Math.max(0, Math.abs(dx) - 2) / 2;
      weight = Math.max(weight, 1 - distance);
    }
    clear[i] = 1 - weight;
  }
  function visibility(x: number, y: number) {
    const u = Math.max(0, Math.min(cols - 1.01, x / step - 0.5));
    const v = Math.max(0, Math.min(rows - 1.01, y / step - 0.5));
    const i = Math.floor(v) * cols + Math.floor(u);
    const a = u % 1, b = v % 1;
    return (clear[i] * (1 - a) + clear[i + 1] * a) * (1 - b) + (clear[i + cols] * (1 - a) + clear[i + cols + 1] * a) * b;
  }

  function paint(ctx: Context, phase: number) {
    for (const p of sky) {
      const t = (phase + p.offset) % 1;
      const depth = 0.45 + p.depth * 0.55;
      const x = p.x * width + Math.sin(t * Math.PI) * p.drift;
      const y = p.y * (height + 160) - 80 + (t - 0.5) * (p.star ? 180 : 320) * depth;
      if (y < -20 || y > height + 20) continue;
      const opacity = visibility(x, y) * Math.min(1, t * 5, (1 - t) * 5) * depth;
      if (opacity < 0.025) continue;
      const color = colors[p.up ? 0 : 1];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.tilt);
      ctx.fillStyle = color;
      if (p.star) {
        const twinkle = 0.64 + 0.36 * Math.cos(t * tau * 2 + p.x * tau);
        const radius = (5 + 6 * p.depth) * twinkle;
        ctx.globalAlpha = opacity * twinkle * 0.92;
        ctx.shadowBlur = 6;
        ctx.shadowColor = color;
        ctx.rotate(t * 0.7);
        ctx.beginPath();
        for (let i = 0; i < 12; i++) {
          const r = i % 2 ? radius * 0.23 : radius;
          ctx.lineTo(Math.cos(i * tau / 12) * r, Math.sin(i * tau / 12) * r);
        }
        ctx.fill();
        ctx.fillStyle = light ? color : "#fff4df";
        ctx.fillRect(-0.9, -0.9, 1.8, 1.8);
      } else {
        const body = (7 + p.offset * 9) * depth, w = 4.5 * depth;
        ctx.globalAlpha = opacity * 0.36;
        ctx.fillRect(-0.6, -body * 1.05, 1.2, body * 2.1);
        ctx.fillRect(-w / 2, -body / 2, w, body);
      }
      ctx.restore();
    }
  }
  return { paint, colors };
}

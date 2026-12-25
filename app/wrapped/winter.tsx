import { useEffect, useRef, useState } from "react";
import styles from "./winter.module.css";

export function useMotion() {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPlaying(!reduced.matches);
    sync();
    reduced.addEventListener("change", sync);
    return () => reduced.removeEventListener("change", sync);
  }, []);
  return [playing, setPlaying] as const;
}

// The snowfall has its own viewport layer, independent of the export canvas.
function Snowfall() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const layer = canvas.current!;
    const ctx = layer.getContext("2d");
    if (!ctx) return;
    let width = 0, height = 0, frame = 0, last = 0;
    const flakes: { x: number; y: number; phase: number; depth: number }[] = [];
    const resize = () => {
      width = layer.clientWidth;
      height = layer.clientHeight;
      const ratio = Math.min(1.5, window.devicePixelRatio);
      layer.width = Math.round(width * ratio);
      layer.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#d4edff";
      const count = Math.min(340, Math.ceil(width * height / 5300));
      flakes.length = Math.min(count, flakes.length);
      while (flakes.length < count) {
        flakes.push({ x: Math.random(), y: Math.random(), phase: Math.random() * 2 * Math.PI, depth: Math.random() ** 2 });
      }
    };
    const fall = (time: number) => {
      frame = requestAnimationFrame(fall);
      if (time - last < 32 || !width || !height) return;
      const dt = Math.min((time - last) / 1000, 0.08);
      last = time;
      ctx.clearRect(0, 0, width, height);
      const wind = 7 * Math.sin(time * 0.00045);
      for (const flake of flakes) {
        const { phase, depth } = flake;
        const sway = Math.sin(time * 0.001 + phase);
        flake.x = (1 + flake.x + (wind + 10 * sway) * dt / (width + 10)) % 1;
        flake.y = (flake.y + (17 + depth * 49) * dt / (height + 10)) % 1;
        ctx.globalAlpha = 0.32 + depth * 0.45 + sway * 0.13;
        ctx.beginPath();
        ctx.arc(flake.x * (width + 10) - 5, flake.y * (height + 10) - 5, 0.68 + depth * 1.42, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    resize();
    window.addEventListener("resize", resize);
    frame = requestAnimationFrame(fall);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={canvas} />;
}

export function WinterScene({ snow }: { snow: boolean }) {
  return <>
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.reindeer} />
      <div className={styles.fir} />
      <div className={styles.stars}><i /><i /><i /><i /><i /><i /><i /></div>
      {snow && <Snowfall />}
    </div>
    <div className={styles.bauble} aria-hidden="true" />
  </>;
}

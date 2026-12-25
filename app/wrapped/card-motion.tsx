import { useEffect, useRef, useState } from "react";
import { download } from "./cards";
import { gif } from "./gif";
import { loopMs, marketSky } from "./market-sky";
import styles from "./wrapped.module.css";

export function CardMotion({ source, playing }: { source: ImageData; playing: boolean }) {
  const layer = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  useEffect(() => {
    const canvas = layer.current!;
    const ctx = canvas.getContext("2d")!;
    let sky: ReturnType<typeof marketSky> | undefined;
    let frame = 0, last = 0;
    function paint(time: number) {
      if (playing) frame = requestAnimationFrame(paint);
      if (last && time - last < 1000 / 32) return;
      if (playing && last) elapsed.current = (elapsed.current + time - last) % loopMs;
      last = time;
      sky ??= marketSky(source);
      ctx.clearRect(0, 0, source.width, source.height);
      sky.paint(ctx, elapsed.current / loopMs);
    }
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      last = 0;
      if (entry.isIntersecting) frame = requestAnimationFrame(paint);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [source, playing]);
  return <canvas ref={layer} className={styles.motion} width={source.width} height={source.height} aria-hidden="true" />;
}

export function useGifDownload(source: ImageData | undefined, filename: string) {
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(() => {
    setProgress(null);
    setFailed(false);
    return () => {
      job.current?.abort();
      job.current = null;
    };
  }, [source]);

  async function save() {
    if (!source || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setFailed(false);
    setProgress(0);
    try {
      const blob = await gif(source, setProgress, controller.signal);
      if (!controller.signal.aborted) download(blob, filename);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (job.current === controller) {
        job.current = null;
        setProgress(null);
      }
    }
  }
  return { progress, failed, save };
}

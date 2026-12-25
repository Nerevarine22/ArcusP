import { motionSize } from "./market-sky";

export function motionSource(card: HTMLCanvasElement) {
  const { width, height } = motionSize(card.width, card.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(card, 0, 0, width, height);
  const source = ctx.getImageData(0, 0, width, height);
  canvas.width = 0;
  return source;
}

type Progress = (percent: number) => void;

export async function gif(source: ImageData, progress: Progress = () => {}, signal = new AbortController().signal) {
  signal.throwIfAborted();
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    let worker: Worker | undefined;
    let cancel: (() => void) | undefined;
    try {
      return await new Promise<Blob>((resolve, reject) => {
        worker = new Worker(new URL("./gif.worker.ts", import.meta.url));
        cancel = () => reject(signal.reason);
        signal.addEventListener("abort", cancel, { once: true });
        worker.onmessage = ({ data }: MessageEvent<Blob | number | null>) => {
          if (typeof data === "number") progress(data);
          else if (data) resolve(data);
          else reject(new Error("GIF worker failed"));
        };
        worker.onerror = worker.onmessageerror = reject;
        worker.postMessage(source);
      });
    } catch {
      signal.throwIfAborted();
    } finally {
      if (cancel) signal.removeEventListener("abort", cancel);
      worker?.terminate();
    }
  }
  const { encodeGif } = await import("./encode-gif");
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  try {
    return await encodeGif(source, canvas.getContext("2d", { willReadFrequently: true })!, progress, signal);
  } finally {
    canvas.width = 0;
  }
}

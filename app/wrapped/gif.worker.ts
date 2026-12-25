import { encodeGif } from "./encode-gif";

self.onmessage = async ({ data }: MessageEvent<ImageData>) => {
  try {
    const canvas = new OffscreenCanvas(data.width, data.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    self.postMessage(await encodeGif(data, ctx, percent => self.postMessage(percent)));
  } catch {
    self.postMessage(null);
  }
};

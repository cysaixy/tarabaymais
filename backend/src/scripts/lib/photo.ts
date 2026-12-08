import { readFileSync } from "fs";
import { createCanvas, loadImage } from "@napi-rs/canvas";

/** Reads a photo and shrinks it so its longer side is at most maxSide, as the app does before upload. */
export async function loadPhoto(path: string, maxSide: number): Promise<Buffer> {
  const img = await loadImage(readFileSync(path));
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = createCanvas(Math.round(img.width * scale), Math.round(img.height * scale));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toBuffer("image/jpeg", 82);
}

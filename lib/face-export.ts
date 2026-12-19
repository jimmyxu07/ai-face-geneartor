// Client-side export: rasterise one generated face to a standard PNG file the
// visitor's next tool accepts as-is, and hand it to the browser as a download.
// Both tools use this; nothing is uploaded anywhere.

import { faceSvg } from "./face-svg";
import type { FaceParams } from "./faces";

const W = 680;
const H = 800;

async function faceImage(face: FaceParams): Promise<HTMLImageElement> {
  const svg = faceSvg(face);
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  return img;
}

async function faceCanvas(face: FaceParams): Promise<HTMLCanvasElement> {
  const img = await faceImage(face);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unavailable");
  ctx.drawImage(img, 0, 0, W, H);
  return canvas;
}

/** Draw one face into a visible preview canvas (2x for crisp text-free output). */
export async function drawFace(canvas: HTMLCanvasElement, face: FaceParams): Promise<void> {
  const img = await faceImage(face);
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(img, 0, 0, W, H);
}

/** Export one face as a PNG download named after its library seed. */
export async function downloadFacePng(face: FaceParams, filename: string): Promise<void> {
  const canvas = await faceCanvas(face);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("png-encode-failed");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

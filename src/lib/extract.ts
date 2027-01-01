import type { ErrorCode } from "./i18n";
import { LIMITS } from "./limits";

/** Browser-side reading of files. Nothing leaves the device here. */

export type Input = { text: string } | { images: { mimeType: "image/jpeg"; data: string }[] };

export class InputError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

const MAX_SIDE = 2000;

function toJpeg(canvas: HTMLCanvasElement, quality: number) {
  return { mimeType: "image/jpeg" as const, data: canvas.toDataURL("image/jpeg", quality).split(",")[1]! };
}

/** Encodes pages so that the whole request stays under the server limit. */
function encode(pages: HTMLCanvasElement[]): Input {
  for (const quality of [0.85, 0.7, 0.5, 0.3]) {
    const images = pages.map((p) => toJpeg(p, quality));
    if (images.reduce((n, i) => n + i.data.length, 0) < LIMITS.requestBytes - 10_000) return { images };
  }
  throw new InputError("too_large");
}

async function photoToCanvas(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new InputError("unsupported");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

async function readPdf(file: File): Promise<Input> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise.catch(() => {
      throw new InputError("unsupported");
    });
    let text = "";
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent();
      text += content.items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("") + "\n";
      if (text.length > LIMITS.textChars) throw new InputError("too_long");
    }
    // A scanned PDF has no text layer: read its pages as photos instead.
    if (text.replace(/[^\p{L}]/gu, "").length >= 40) return { text: text.trim() };
    if (doc.numPages > LIMITS.pages) throw new InputError("too_long");

    const pages: HTMLCanvasElement[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(3, MAX_SIDE / Math.max(base.width, base.height)) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport, background: "#fff" }).promise;
      pages.push(canvas);
    }
    return encode(pages);
  } finally {
    await task.destroy();
  }
}

export async function readFiles(files: File[]): Promise<Input> {
  const first = files[0];
  if (!first) throw new InputError("unsupported");
  if (files.some((f) => f.size > LIMITS.fileBytes)) throw new InputError("too_large");
  if (first.type === "application/pdf" || /\.pdf$/i.test(first.name)) return readPdf(first);
  if (first.type.startsWith("text/")) {
    const text = (await first.text()).trim();
    if (!text) throw new InputError("unreadable");
    if (text.length > LIMITS.textChars) throw new InputError("too_long");
    return { text };
  }
  if (files.length > LIMITS.pages) throw new InputError("too_long");
  return encode(await Promise.all(files.map(photoToCanvas)));
}

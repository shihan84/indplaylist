import { sanitizeFilename } from "@/utils/sanitize";
import { shortId } from "@/utils/id";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const SVG_TYPES = new Set(["image/svg+xml"]);

export interface ProcessedImage {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  format: "webp" | "png" | "jpeg";
  originalName: string;
}

export interface ImageProcessOptions {
  maxDimension: number;
  quality: number;
  maxUploadBytes: number;
  defaultFormat: "webp" | "png" | "jpeg";
}

export interface ImageValidation {
  ok: boolean;
  error?: string;
}

export function validateImageFile(file: File, maxUploadBytes: number): ImageValidation {
  if (SVG_TYPES.has(file.type) || /\.svg$/i.test(file.name)) {
    return { ok: false, error: "SVG files are not accepted (script-injection risk). Use PNG, JPEG or WebP." };
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return { ok: false, error: "Unsupported format. Use PNG, JPEG or WebP." };
  }
  if (file.size > maxUploadBytes) {
    return { ok: false, error: `File is too large (max ${Math.round(maxUploadBytes / 1024 / 1024)} MB)` };
  }
  return { ok: true };
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image file"));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image encoding failed"))), type, quality);
  });
}

/**
 * Resize (preserving aspect ratio) and compress a logo via canvas.
 * Transparency is preserved for webp/png output.
 */
export async function processLogo(file: File, opts: ImageProcessOptions): Promise<ProcessedImage> {
  const v = validateImageFile(file, opts.maxUploadBytes);
  if (!v.ok) throw new Error(v.error);

  const img = await loadImage(file);
  const { width, height } = img;
  const scale = Math.min(1, opts.maxDimension / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));

  const hasAlpha = file.type !== "image/jpeg";
  const format = hasAlpha ? (opts.defaultFormat === "jpeg" ? "webp" : opts.defaultFormat) : opts.defaultFormat;
  const mime = `image/${format}`;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available in this browser");
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await canvasToBlob(canvas, mime, opts.quality);

  const base = sanitizeFilename(file.name.replace(/\.[^.]+$/, ""));
  const filename = `${base}-${shortId()}.${format}`;
  return { blob, filename, width: w, height: h, format, originalName: file.name };
}

/**
 * Sanitization helpers for untrusted input: filenames, M3U metadata, URLs.
 * All imported playlist data, filenames and remote responses are treated as untrusted.
 */

const ATTR_FORBIDDEN = /["\r\n<>`]/g;
const TEXT_FORBIDDEN = /[\r\n]/g;

/** Escape a value for use inside an M3U double-quoted attribute. */
export function sanitizeM3uAttribute(value: string): string {
  return value.replace(ATTR_FORBIDDEN, "").trim().slice(0, 256);
}

/** Sanitize free text used in the channel-name part of #EXTINF. */
export function sanitizeM3uText(value: string): string {
  return value.replace(TEXT_FORBIDDEN, " ").replace(/,/g, "‚").trim().slice(0, 256);
}

const ALLOWED_STREAM_PROTOCOLS = new Set(["http:", "https:", "rtmp:", "rtsp:"]);

export interface UrlValidation {
  ok: boolean;
  error?: string;
  url?: string;
}

/** Validate a stream URL: no whitespace/newline injection, http(s)/rtmp/rtsp only. */
export function validateStreamUrl(raw: string): UrlValidation {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Stream URL is required" };
  if (/[\r\n\t]/.test(trimmed) || /\s/.test(trimmed)) {
    return { ok: false, error: "URL must not contain whitespace or newlines" };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL" };
  }
  if (!ALLOWED_STREAM_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: `Protocol "${parsed.protocol}" is not allowed` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URLs with embedded credentials are not allowed" };
  }
  return { ok: true, url: parsed.toString() };
}

/** Validate a generic https URL (EPG sources, external logos). */
export function validateHttpUrl(raw: string, opts: { allowHttp?: boolean } = {}): UrlValidation {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "URL is required" };
  if (/\s/.test(trimmed)) return { ok: false, error: "URL must not contain whitespace" };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL" };
  }
  const allowed = opts.allowHttp ? ["http:", "https:"] : ["https:"];
  if (!allowed.includes(parsed.protocol)) return { ok: false, error: "Only HTTPS URLs are allowed" };
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URLs with embedded credentials are not allowed" };
  }
  return { ok: true, url: parsed.toString() };
}

const SAFE_FILENAME_CHARS = /[^a-z0-9._-]+/g;

/** Sanitize a filename: lowercase, safe chars only, no traversal. */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(SAFE_FILENAME_CHARS, "-")
    .replace(/-{2,}/g, "-")
    .replace(/-+\./g, ".")
    .replace(/^[-.]+|[-.]+$/g, "");
  const safe = cleaned.slice(0, 100);
  return safe || "file";
}

/** Guard against path traversal in repo-relative paths. */
export function isSafeRepoPath(path: string): boolean {
  if (!path || path.length > 512) return false;
  if (path.startsWith("/") || path.startsWith("\\")) return false;
  if (/[\r\n\0]/.test(path)) return false;
  const segments = path.split("/");
  return segments.every((s) => s && s !== "." && s !== "..");
}

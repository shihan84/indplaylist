import { sanitizeM3uAttribute, validateStreamUrl } from "@/utils/sanitize";

export interface ParsedEntry {
  name: string;
  tvgId?: string;
  tvgName?: string;
  tvgLogo?: string;
  tvgChno?: string;
  groupTitle?: string;
  streamUrl: string;
  valid: boolean;
  error?: string;
  warnings: string[];
  /** Sensitive directives associated with this entry (rejected). */
  flaggedDirectives: string[];
  rawExtinf?: string;
}

export interface ParseResult {
  entries: ParsedEntry[];
  headerEpgUrl?: string;
  warnings: string[];
  totalLines: number;
}

/** Directives that may carry credentials/DRM/headers — flagged and never imported. */
const SENSITIVE_DIRECTIVES = [
  "#EXTVLCOPT",
  "#EXT-X-SESSION-KEY",
  "#EXT-X-KEY",
  "#KODIPROP",
  "#EXT-X-BYTERANGE",
];
const SENSITIVE_ATTRS = ["http-referrer", "http-user-agent", "authorization", "cookie", "drm", "license", "inputstream.adaptive"];

function parseAttributes(attrStr: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrStr))) {
    out[m[1].toLowerCase()] = m[2];
  }
  return out;
}

/**
 * Parse an M3U/M3U8 channel playlist.
 * Handles UTF-8 BOM, CRLF/LF, missing fields, unicode names, duplicate names/URLs.
 */
export function parseM3U(text: string): ParseResult {
  const warnings: string[] = [];
  const entries: ParsedEntry[] = [];
  let headerEpgUrl: string | undefined;

  const cleaned = text.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r\n|\r|\n/);
  let pending: Partial<ParsedEntry> | null = null;
  let pendingFlags: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith("#EXTM3U")) {
      const attrs = parseAttributes(line.slice(7));
      if (attrs["x-tvg-url"]) headerEpgUrl = attrs["x-tvg-url"];
      continue;
    }
    if (line.startsWith("#EXTINF")) {
      const colon = line.indexOf(":");
      const body = colon >= 0 ? line.slice(colon + 1) : "";
      const comma = body.indexOf(",");
      const attrPart = comma >= 0 ? body.slice(0, comma) : body;
      const name = comma >= 0 ? body.slice(comma + 1).trim() : "";
      const attrs = parseAttributes(attrPart);
      pending = {
        name: sanitizeM3uAttribute(name || attrs["tvg-name"] || "Unnamed"),
        tvgId: attrs["tvg-id"],
        tvgName: attrs["tvg-name"],
        tvgLogo: attrs["tvg-logo"],
        tvgChno: attrs["tvg-chno"],
        groupTitle: attrs["group-title"],
        rawExtinf: line.slice(0, 500),
      };
      continue;
    }
    if (line.startsWith("#EXTGRP:")) {
      if (pending) pending.groupTitle = pending.groupTitle || line.slice(8).trim();
      continue;
    }
    if (line.startsWith("#")) {
      const upper = line.toUpperCase();
      const sensitive = SENSITIVE_DIRECTIVES.find((d) => upper.startsWith(d)) ||
        (SENSITIVE_ATTRS.some((a) => line.toLowerCase().includes(a)) ? line.slice(0, 60) : undefined);
      if (sensitive) {
        if (pending) pendingFlags.push(sensitive);
        else warnings.push(`Sensitive directive ignored at line ${i + 1}: ${sensitive}`);
      }
      continue; // all other directives ignored
    }

    // Non-directive line → stream URL (or VLC option key=value for the pending entry)
    if (pending) {
      const lower = line.toLowerCase();
      if (lower.includes("=") && !/^https?:\/\//i.test(line) && SENSITIVE_ATTRS.some((a) => lower.includes(a))) {
        pendingFlags.push(line.slice(0, 60));
        continue;
      }
      const v = validateStreamUrl(line);
      const entryWarnings: string[] = [];
      if (!pending.name) entryWarnings.push("Missing channel name");
      if (!pending.tvgId) entryWarnings.push("Missing tvg-id");
      entries.push({
        name: pending.name || "Unnamed",
        tvgId: pending.tvgId,
        tvgName: pending.tvgName,
        tvgLogo: pending.tvgLogo,
        tvgChno: pending.tvgChno,
        groupTitle: pending.groupTitle,
        streamUrl: v.ok && v.url ? v.url : line.slice(0, 2048),
        valid: v.ok,
        error: v.ok ? undefined : v.error,
        warnings: entryWarnings,
        flaggedDirectives: pendingFlags,
        rawExtinf: pending.rawExtinf,
      });
      pending = null;
      pendingFlags = [];
    } else {
      warnings.push(`Orphaned URL at line ${i + 1} ignored`);
    }
  }
  if (pending) warnings.push("Last #EXTINF had no URL — ignored");

  return { entries, headerEpgUrl, warnings, totalLines: lines.length };
}

export interface DuplicateInfo {
  nameGroups: string[][];
  urlGroups: string[][];
}

/** Group indices of duplicate names and duplicate stream URLs. */
export function findDuplicates(entries: { name: string; streamUrl: string }[]): DuplicateInfo {
  const group = (key: (e: { name: string; streamUrl: string }) => string) => {
    const map = new Map<string, number[]>();
    entries.forEach((e, i) => {
      const k = key(e).trim().toLowerCase();
      if (!k) return;
      const arr = map.get(k) ?? [];
      arr.push(i);
      map.set(k, arr);
    });
    return [...map.values()].filter((g) => g.length > 1).map((g) => g.map(String));
  };
  return { nameGroups: group((e) => e.name), urlGroups: group((e) => e.streamUrl) };
}

/** Detect duplicates between parsed entries and existing channels. */
export function findExistingDuplicates(
  entries: { name: string; streamUrl: string }[],
  existing: { name: string; streamUrl: string }[],
): Set<number> {
  const urls = new Set(existing.map((e) => e.streamUrl.trim().toLowerCase()));
  const names = new Set(existing.map((e) => e.name.trim().toLowerCase()));
  const dup = new Set<number>();
  entries.forEach((e, i) => {
    if (urls.has(e.streamUrl.trim().toLowerCase()) || names.has(e.name.trim().toLowerCase())) dup.add(i);
  });
  return dup;
}

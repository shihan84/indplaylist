import type { Category, IPTVChannel, Settings } from "@/types";
import { sanitizeM3uAttribute, sanitizeM3uText, validateStreamUrl } from "@/utils/sanitize";

export interface GenerateOptions {
  settings: Pick<Settings, "playlist" | "repository">;
  categories: Category[];
  /** Override base URL for logo links (defaults to settings.repository.pagesBaseUrl). */
  baseUrl?: string;
}

export interface GenerateResult {
  content: string;
  included: number;
  skipped: { channel: IPTVChannel; reason: string }[];
}

const SORTERS: Record<Settings["playlist"]["sortBy"], (a: IPTVChannel, b: IPTVChannel) => number> = {
  sortOrder: (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  name: (a, b) => a.name.localeCompare(b.name),
  channelNumber: (a, b) => (a.channelNumber ?? 99999) - (b.channelNumber ?? 99999) || a.name.localeCompare(b.name),
  category: (a, b) => a.categoryId.localeCompare(b.categoryId) || a.sortOrder - b.sortOrder,
};

/** Deterministic channel ordering: category sortOrder, then configured sort. */
export function sortChannels(channels: IPTVChannel[], categories: Category[], sortBy: Settings["playlist"]["sortBy"]): IPTVChannel[] {
  const catOrder = new Map(categories.map((c) => [c.id, c.sortOrder]));
  const inner = [...channels].sort(SORTERS[sortBy]);
  return inner.sort((a, b) => (catOrder.get(a.categoryId) ?? 9999) - (catOrder.get(b.categoryId) ?? 9999));
}

/** Resolve the absolute public logo URL for a channel, or undefined. */
export function resolveLogoUrl(channel: IPTVChannel, baseUrl: string): string | undefined {
  if (channel.logoPath) {
    return `${baseUrl.replace(/\/$/, "")}/${channel.logoPath.replace(/^\//, "")}`;
  }
  const external = channel.logoUrl?.trim();
  if (external && /^https?:\/\//.test(external) && !/[\r\n"]/.test(external)) return external;
  return undefined;
}

function extinfLine(channel: IPTVChannel, catName: string, opts: GenerateOptions): string {
  const { playlist } = opts.settings;
  const base = opts.baseUrl ?? opts.settings.repository.pagesBaseUrl;
  const attrs: string[] = [];
  if (playlist.includeTvgId && channel.tvgId) attrs.push(`tvg-id="${sanitizeM3uAttribute(channel.tvgId)}"`);
  const tvgName = channel.tvgName || channel.name;
  if (tvgName) attrs.push(`tvg-name="${sanitizeM3uAttribute(tvgName)}"`);
  if (playlist.includeLogos) {
    const logo = resolveLogoUrl(channel, base);
    if (logo) attrs.push(`tvg-logo="${sanitizeM3uAttribute(logo)}"`);
  }
  attrs.push(`group-title="${sanitizeM3uAttribute(catName)}"`);
  if (playlist.includeChannelNumbers && channel.channelNumber != null) {
    attrs.push(`tvg-chno="${channel.channelNumber}"`);
  }
  const attrStr = attrs.length ? ` ${attrs.join(" ")}` : "";
  return `#EXTINF:-1${attrStr},${sanitizeM3uText(channel.name)}`;
}

/**
 * Generate an M3U/M3U8 playlist from the library.
 * Disabled channels and channels in disabled categories are excluded.
 */
export function generateM3U(channels: IPTVChannel[], opts: GenerateOptions): GenerateResult {
  const catById = new Map(opts.categories.map((c) => [c.id, c]));
  const enabledCats = new Set(opts.categories.filter((c) => c.enabled).map((c) => c.id));
  const skipped: GenerateResult["skipped"] = [];
  const valid: { channel: IPTVChannel; url: string }[] = [];

  for (const ch of channels) {
    if (!ch.enabled) {
      skipped.push({ channel: ch, reason: "disabled" });
      continue;
    }
    if (!enabledCats.has(ch.categoryId)) {
      skipped.push({ channel: ch, reason: "category-disabled-or-missing" });
      continue;
    }
    const v = validateStreamUrl(ch.streamUrl);
    if (!v.ok || !v.url) {
      skipped.push({ channel: ch, reason: `invalid-url:${v.error ?? "unknown"}` });
      continue;
    }
    valid.push({ channel: ch, url: v.url });
  }

  const sorted = sortChannels(valid.map((v) => v.channel), opts.categories, opts.settings.playlist.sortBy);
  const urlById = new Map(valid.map((v) => [v.channel.id, v.url]));

  const lines: string[] = ["#EXTM3U"];
  const epgUrl = opts.settings.playlist.epgUrl.trim();
  if (epgUrl && /^https?:\/\//.test(epgUrl) && !/[\r\n"]/.test(epgUrl)) {
    lines[0] = `#EXTM3U x-tvg-url="${sanitizeM3uAttribute(epgUrl)}"`;
  }
  for (const ch of sorted) {
    const catName = catById.get(ch.categoryId)?.name ?? "General";
    lines.push(extinfLine(ch, catName, opts));
    lines.push(urlById.get(ch.id)!);
  }
  return { content: lines.join("\n") + "\n", included: sorted.length, skipped };
}

export interface PlaylistFile {
  path: string;
  content: string;
}

/** Generate every publishable playlist artifact for the library. */
export function generateAllPlaylists(
  channels: IPTVChannel[],
  categories: Category[],
  customPlaylists: { name: string; slug: string; enabled: boolean; mode: import("@/types").CustomPlaylistMode }[],
  settings: Settings,
): { files: PlaylistFile[]; skipped: GenerateResult["skipped"] } {
  const opts: GenerateOptions = { settings, categories };
  const files: PlaylistFile[] = [];
  const allSkipped: GenerateResult["skipped"] = [];

  const master = generateM3U(channels, opts);
  files.push({ path: "public/playlist.m3u", content: master.content });
  files.push({ path: "public/playlist.m3u8", content: master.content });
  allSkipped.push(...master.skipped);

  const publishable = (list: IPTVChannel[]) =>
    list.filter((ch) => ch.enabled && categories.find((c) => c.id === ch.categoryId)?.enabled);

  const enabledChannels = publishable(channels);

  if (settings.playlist.generateCategoryPlaylists) {
    for (const cat of [...categories].sort((a, b) => a.sortOrder - b.sortOrder)) {
      if (!cat.enabled) continue;
      const list = enabledChannels.filter((ch) => ch.categoryId === cat.id);
      const r = generateM3U(list, opts);
      files.push({ path: `public/playlists/categories/${cat.slug}.m3u`, content: r.content });
    }
  }
  if (settings.playlist.generateLanguagePlaylists) {
    const langs = new Set(enabledChannels.map((c) => c.language?.trim()).filter((v): v is string => !!v));
    for (const lang of [...langs].sort()) {
      const list = enabledChannels.filter((c) => c.language?.trim() === lang);
      const r = generateM3U(list, opts);
      files.push({ path: `public/playlists/languages/${slugSafe(lang)}.m3u`, content: r.content });
    }
  }
  if (settings.playlist.generateCountryPlaylists) {
    const countries = new Set(enabledChannels.map((c) => c.country?.trim()).filter((v): v is string => !!v));
    for (const country of [...countries].sort()) {
      const list = enabledChannels.filter((c) => c.country?.trim() === country);
      const r = generateM3U(list, opts);
      files.push({ path: `public/playlists/countries/${slugSafe(country)}.m3u`, content: r.content });
    }
  }
  for (const cp of customPlaylists) {
    if (!cp.enabled) continue;
    let list: IPTVChannel[] = [];
    if (cp.mode.kind === "channels") {
      const ids = new Set(cp.mode.channelIds);
      list = enabledChannels.filter((c) => ids.has(c.id));
    } else {
      const f = cp.mode;
      list = enabledChannels.filter(
        (c) =>
          (!f.categoryIds?.length || f.categoryIds.includes(c.categoryId)) &&
          (!f.countries?.length || (c.country != null && f.countries.includes(c.country))) &&
          (!f.languages?.length || (c.language != null && f.languages.includes(c.language))) &&
          (!f.qualities?.length || (c.quality != null && f.qualities.includes(c.quality))) &&
          (!f.featuredOnly || c.featured),
      );
    }
    const r = generateM3U(list, opts);
    files.push({ path: `public/playlists/custom/${cp.slug}.m3u`, content: r.content });
  }
  return { files, skipped: allSkipped };
}

function slugSafe(v: string): string {
  return v
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "misc";
}

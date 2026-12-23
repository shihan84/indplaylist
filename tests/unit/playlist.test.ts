import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generateM3U, generateAllPlaylists, resolveLogoUrl, sortChannels } from "@/services/playlist/generate";
import { parseM3U, findDuplicates, findExistingDuplicates } from "@/services/playlist/parse";
import type { Category, IPTVChannel, Settings } from "@/types";

const settings: Settings = {
  schemaVersion: 1,
  repository: { owner: "shihan84", repo: "indplaylist", branch: "main", pagesBaseUrl: "https://shihan84.github.io/indplaylist", publishProxyUrl: "" },
  playlist: { sortBy: "sortOrder", includeChannelNumbers: true, includeTvgId: true, includeLogos: true, epgUrl: "", generateCategoryPlaylists: true, generateLanguagePlaylists: true, generateCountryPlaylists: true },
  images: { maxDimension: 512, quality: 0.85, maxUploadBytes: 5242880, defaultFormat: "webp" },
  preferences: { theme: "dark", channelView: "table", pageSize: 50, defaultCountry: "India", defaultLanguage: "Hindi", sessionTimeoutMinutes: 60 },
};

const cats: Category[] = [
  { id: "c-news", name: "News", slug: "news", sortOrder: 0, enabled: true, createdAt: "t", updatedAt: "t" },
  { id: "c-movies", name: "Movies", slug: "movies", sortOrder: 1, enabled: true, createdAt: "t", updatedAt: "t" },
  { id: "c-off", name: "Off", slug: "off", sortOrder: 2, enabled: false, createdAt: "t", updatedAt: "t" },
];

function ch(over: Partial<IPTVChannel>): IPTVChannel {
  return {
    id: over.id ?? "id", name: over.name ?? "Ch", tvgId: "", tvgName: "",
    streamUrl: "https://example.com/x.m3u8", categoryId: "c-news",
    enabled: true, featured: false, sortOrder: 0, createdAt: "t", updatedAt: "t", ...over,
  };
}

describe("generateM3U", () => {
  const channels = [
    ch({ id: "1", name: "B News", channelNumber: 102, tvgId: "b.news", logoPath: "logos/b.webp", sortOrder: 1 }),
    ch({ id: "2", name: "A News", channelNumber: 101, tvgId: "a.news", logoPath: "logos/a.webp", sortOrder: 0 }),
    ch({ id: "3", name: "Off Cat", categoryId: "c-off" }),
    ch({ id: "4", name: "Disabled", enabled: false }),
    ch({ id: "5", name: "Bad URL", streamUrl: "javascript:evil" }),
  ];

  it("produces valid M3U with metadata", () => {
    const r = generateM3U(channels, { settings, categories: cats });
    expect(r.content.startsWith("#EXTM3U\n")).toBe(true);
    expect(r.included).toBe(2);
    expect(r.skipped).toHaveLength(3);
    expect(r.content).toContain('tvg-id="a.news"');
    expect(r.content).toContain('tvg-logo="https://shihan84.github.io/indplaylist/logos/a.webp"');
    expect(r.content).toContain('group-title="News"');
    expect(r.content).toContain('tvg-chno="101"');
    expect(r.content).toContain(",A News\nhttps://example.com/x.m3u8");
  });

  it("is deterministic", () => {
    const a = generateM3U(channels, { settings, categories: cats }).content;
    const b = generateM3U([...channels].reverse(), { settings, categories: cats }).content;
    expect(a).toBe(b);
  });

  it("orders by channelNumber when configured", () => {
    const s = { ...settings, playlist: { ...settings.playlist, sortBy: "channelNumber" as const } };
    const r = generateM3U(channels, { settings: s, categories: cats });
    expect(r.content.indexOf("A News")).toBeLessThan(r.content.indexOf("B News"));
  });

  it("includes x-tvg-url when configured", () => {
    const s = { ...settings, playlist: { ...settings.playlist, epgUrl: "https://example.com/epg.xml" } };
    const r = generateM3U(channels, { settings: s, categories: cats });
    expect(r.content).toContain('#EXTM3U x-tvg-url="https://example.com/epg.xml"');
  });

  it("handles missing optional metadata gracefully", () => {
    const r = generateM3U([ch({ id: "9", name: "Bare", tvgId: "" })], { settings, categories: cats });
    expect(r.content).toContain(",Bare\n");
    expect(r.included).toBe(1);
  });
});

describe("generateAllPlaylists", () => {
  it("generates master, m3u8 and category playlists", () => {
    const channels = [
      ch({ id: "1", name: "N1", language: "Hindi", country: "India" }),
      ch({ id: "2", name: "M1", categoryId: "c-movies", language: "English", country: "India" }),
    ];
    const { files } = generateAllPlaylists(channels, cats, [], settings);
    const paths = files.map((f) => f.path);
    expect(paths).toContain("public/playlist.m3u");
    expect(paths).toContain("public/playlist.m3u8");
    expect(paths).toContain("public/playlists/categories/news.m3u");
    expect(paths).toContain("public/playlists/categories/movies.m3u");
    expect(paths).toContain("public/playlists/languages/hindi.m3u");
    expect(paths).toContain("public/playlists/countries/india.m3u");
    expect(paths).not.toContain("public/playlists/categories/off.m3u");
  });

  it("generates custom playlists by filter and channel list", () => {
    const channels = [ch({ id: "1", name: "N1", language: "Hindi", featured: true }), ch({ id: "2", name: "M1", categoryId: "c-movies" })];
    const cps = [
      { name: "Favs", slug: "favs", enabled: true, mode: { kind: "channels" as const, channelIds: ["1"] } },
      { name: "Hindi Only", slug: "hindi-only", enabled: true, mode: { kind: "filters" as const, languages: ["Hindi"] } },
      { name: "Off", slug: "off-pl", enabled: false, mode: { kind: "channels" as const, channelIds: ["1"] } },
    ];
    const { files } = generateAllPlaylists(channels, cats, cps, settings);
    const paths = files.map((f) => f.path);
    expect(paths).toContain("public/playlists/custom/favs.m3u");
    expect(paths).toContain("public/playlists/custom/hindi-only.m3u");
    expect(paths).not.toContain("public/playlists/custom/off-pl.m3u");
    const favs = files.find((f) => f.path.endsWith("favs.m3u"))!;
    expect(favs.content).toContain(",N1");
    expect(favs.content).not.toContain(",M1");
  });
});

describe("parseM3U", () => {
  const sample = readFileSync(join(import.meta.dirname, "../fixtures/sample.m3u"), "utf-8");

  it("parses entries with full metadata", () => {
    const r = parseM3U(sample);
    expect(r.headerEpgUrl).toBe("https://example.com/epg.xml");
    expect(r.entries).toHaveLength(3);
    const first = r.entries[0];
    expect(first.name).toBe("Demo News HD");
    expect(first.tvgId).toBe("demo.news");
    expect(first.groupTitle).toBe("News");
    expect(first.tvgChno).toBe("101");
    expect(first.valid).toBe(true);
  });

  it("flags sensitive directives without importing them", () => {
    const r = parseM3U(sample);
    // Orphan directives (before any URL) go to warnings and are never imported.
    expect(r.warnings.some((w) => w.includes("Sensitive directive"))).toBe(true);
    expect(r.entries.every((e) => !e.streamUrl.includes("EXTVLCOPT"))).toBe(true);
  });

  it("marks entries with no URL as warnings, non-entries", () => {
    const r = parseM3U(sample);
    expect(r.warnings.some((w) => w.includes("no URL"))).toBe(true);
  });

  it("handles BOM and CRLF", () => {
    const r = parseM3U("﻿#EXTM3U\r\n#EXTINF:-1,Test\r\nhttps://example.com/x.m3u8\r\n");
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0].name).toBe("Test");
  });

  it("handles missing tvg fields", () => {
    const r = parseM3U("#EXTM3U\n#EXTINF:-1,Plain\nhttps://example.com/x\n");
    expect(r.entries[0].warnings).toContain("Missing tvg-id");
    expect(r.entries[0].valid).toBe(true);
  });

  it("detects duplicates", () => {
    const entries = [
      { name: "A", streamUrl: "https://x.com/1" },
      { name: "a", streamUrl: "https://x.com/2" },
      { name: "B", streamUrl: "https://x.com/1" },
    ];
    const d = findDuplicates(entries);
    expect(d.nameGroups).toHaveLength(1);
    expect(d.urlGroups).toHaveLength(1);
    const ex = findExistingDuplicates(entries, [{ name: "A", streamUrl: "https://other.com/9" }]);
    expect(ex.has(0)).toBe(true);  // name match (case-insensitive)
    expect(ex.has(1)).toBe(true);  // "a" == "A" case-insensitively
    expect(ex.has(2)).toBe(false);
  });
});

describe("resolveLogoUrl / sortChannels", () => {
  it("builds absolute logo URLs", () => {
    expect(resolveLogoUrl(ch({ logoPath: "logos/a.webp" }), "https://shihan84.github.io/indplaylist")).toBe("https://shihan84.github.io/indplaylist/logos/a.webp");
    expect(resolveLogoUrl(ch({ logoUrl: "https://ext.com/l.png" }), "https://x/")).toBe("https://ext.com/l.png");
  });
  it("sorts by category order then channel order", () => {
    const sorted = sortChannels(
      [ch({ id: "m", categoryId: "c-movies", name: "Zed" }), ch({ id: "n", categoryId: "c-news", name: "Alpha" })],
      cats,
      "name",
    );
    expect(sorted[0].id).toBe("n");
  });
});

import { describe, it, expect } from "vitest";
import { generateAllPlaylists } from "@/services/playlist/generate";
import { parseM3U } from "@/services/playlist/parse";
import { channelsFileSchema } from "@/schemas/channel";
import type { Category, IPTVChannel, Settings } from "@/types";

const N = 5000;

const settings: Settings = {
  schemaVersion: 1,
  repository: { owner: "shihan84", repo: "indplaylist", branch: "main", pagesBaseUrl: "https://shihan84.github.io/indplaylist", publishProxyUrl: "" },
  playlist: { sortBy: "sortOrder", includeChannelNumbers: true, includeTvgId: true, includeLogos: true, epgUrl: "https://example.com/epg.xml", generateCategoryPlaylists: true, generateLanguagePlaylists: true, generateCountryPlaylists: true },
  images: { maxDimension: 512, quality: 0.85, maxUploadBytes: 5242880, defaultFormat: "webp" },
  preferences: { theme: "dark", channelView: "table", pageSize: 50, defaultCountry: "India", defaultLanguage: "Hindi", sessionTimeoutMinutes: 60 },
};

const cats: Category[] = Array.from({ length: 12 }, (_, i) => ({
  id: `cat-${i}`, name: `Cat${i}`, slug: `cat-${i}`, sortOrder: i, enabled: true, createdAt: "t", updatedAt: "t",
}));

function makeChannels(): IPTVChannel[] {
  return Array.from({ length: N }, (_, i) => ({
    id: `ch-${i}`, name: `Channel ${i}`, tvgId: `ch.${i}`, tvgName: `Ch ${i}`,
    channelNumber: i, streamUrl: `https://example.com/live/${i}.m3u8`,
    logoPath: `logos/logo-${i % 100}.webp`, categoryId: `cat-${i % 12}`,
    country: ["India", "USA", "UK"][i % 3], language: ["Hindi", "English", "Tamil"][i % 3],
    quality: (["SD", "HD", "FHD", "UHD"] as const)[i % 4],
    enabled: i % 7 !== 0, featured: false, sortOrder: i,
    createdAt: "t", updatedAt: "t",
  }));
}

describe("performance @ 5000 channels", () => {
  const channels = makeChannels();

  it("JSON parse + schema validation", () => {
    const json = JSON.stringify({ schemaVersion: 1, updatedAt: "t", channels });
    const t0 = performance.now();
    const parsed = channelsFileSchema.parse(JSON.parse(json));
    const ms = performance.now() - t0;
    console.log(`  parse+validate ${N} channels: ${ms.toFixed(1)} ms`);
    expect(parsed.channels).toHaveLength(N);
    expect(ms).toBeLessThan(15000);
  });

  it("full playlist generation", () => {
    const cps = [
      { name: "Favs", slug: "favs", enabled: true, mode: { kind: "channels" as const, channelIds: channels.slice(0, 500).map((c) => c.id) } },
      { name: "Hindi", slug: "hindi-only", enabled: true, mode: { kind: "filters" as const, languages: ["Hindi"] } },
    ];
    const t0 = performance.now();
    const { files } = generateAllPlaylists(channels, cats, cps, settings);
    const ms = performance.now() - t0;
    console.log(`  generate ${files.length} playlists: ${ms.toFixed(1)} ms, master ${files[0].content.length / 1024 | 0} KB`);
    expect(files.length).toBeGreaterThan(15);
    expect(ms).toBeLessThan(15000);
  });

  it("M3U parse of generated master", () => {
    const { files } = generateAllPlaylists(channels, cats, [], settings);
    const t0 = performance.now();
    const r = parseM3U(files[0].content);
    const ms = performance.now() - t0;
    console.log(`  parse ${r.entries.length} entries: ${ms.toFixed(1)} ms`);
    expect(r.entries.length).toBeGreaterThan(4000);
    expect(ms).toBeLessThan(15000);
  });

  it("filter by name substring (typical search)", () => {
    const t0 = performance.now();
    let hits = 0;
    const q = "annel 42";
    for (const c of channels) if (c.name.toLowerCase().includes(q)) hits++;
    const ms = performance.now() - t0;
    console.log(`  filter scan: ${ms.toFixed(1)} ms (${hits} hits)`);
    expect(hits).toBeGreaterThan(0);
  });
});

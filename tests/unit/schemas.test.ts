import { describe, it, expect } from "vitest";
import { channelSchema, channelsFileSchema } from "@/schemas/channel";
import { categorySchema } from "@/schemas/category";
import { backupFileSchema } from "@/schemas/backup";
import { migrateEnvelope, CURRENT_SCHEMA_VERSION } from "@/schemas/migrations";

const validChannel = {
  id: "ch-1",
  name: "Demo News",
  tvgId: "demo.news",
  tvgName: "Demo News",
  streamUrl: "https://example.com/live/news.m3u8",
  categoryId: "cat-news",
  enabled: true,
  featured: false,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("channelSchema", () => {
  it("accepts a valid channel", () => {
    expect(channelSchema.parse(validChannel).name).toBe("Demo News");
  });
  it("rejects missing name and bad URL", () => {
    expect(channelSchema.safeParse({ ...validChannel, name: "" }).success).toBe(false);
    expect(channelSchema.safeParse({ ...validChannel, streamUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(channelSchema.safeParse({ ...validChannel, streamUrl: "https://u:p@x.com/" }).success).toBe(false);
    expect(channelSchema.safeParse({ ...validChannel, streamUrl: "https://x.com/a\n#INJECT" }).success).toBe(false);
  });
  it("accepts optional fields omitted", () => {
    const c = channelSchema.parse(validChannel);
    expect(c.logoUrl).toBeUndefined();
  });
});

describe("categorySchema", () => {
  it("validates slug format", () => {
    const base = { id: "c", name: "News", sortOrder: 0, enabled: true, createdAt: "2026-01-01", updatedAt: "2026-01-01" };
    expect(categorySchema.safeParse({ ...base, slug: "news" }).success).toBe(true);
    expect(categorySchema.safeParse({ ...base, slug: "Bad Slug!" }).success).toBe(false);
  });
});

describe("channelsFileSchema", () => {
  it("parses a file envelope", () => {
    const r = channelsFileSchema.parse({ schemaVersion: 1, updatedAt: "x", channels: [validChannel] });
    expect(r.channels).toHaveLength(1);
  });
});

describe("migrations", () => {
  it("wraps version-0 data", () => {
    const r = migrateEnvelope({ channels: [] });
    expect(r.fromVersion).toBe(0);
    expect(r.migrated).toBe(true);
    expect((r.data as { schemaVersion: number }).schemaVersion).toBe(1);
  });
  it("rejects newer versions", () => {
    expect(() => migrateEnvelope({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow();
  });
});

describe("backupFileSchema", () => {
  it("validates a backup envelope", () => {
    const b = {
      schemaVersion: 1, backupVersion: 1, createdAt: "2026-01-01T00:00:00Z",
      channels: [validChannel], categories: [], epgSources: [], customPlaylists: [],
      settings: {
        schemaVersion: 1,
        repository: { owner: "shihan84", repo: "indplaylist", branch: "main", pagesBaseUrl: "https://shihan84.github.io/indplaylist" },
        playlist: { sortBy: "sortOrder", includeChannelNumbers: true, includeTvgId: true, includeLogos: true, epgUrl: "", generateCategoryPlaylists: true, generateLanguagePlaylists: true, generateCountryPlaylists: true },
        images: { maxDimension: 512, quality: 0.85, maxUploadBytes: 5242880, defaultFormat: "webp" },
        preferences: { theme: "dark", channelView: "table", pageSize: 50, defaultCountry: "India", defaultLanguage: "Hindi", sessionTimeoutMinutes: 60 },
      },
    };
    expect(backupFileSchema.safeParse(b).success).toBe(true);
  });
});

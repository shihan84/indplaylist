import type { Category, CustomPlaylist, EpgSource, IPTVChannel, LogoAsset, Settings } from "@/types";
import { channelsFileSchema } from "@/schemas/channel";
import { categoriesFileSchema } from "@/schemas/category";
import { settingsSchema } from "@/schemas/settings";
import { epgFileSchema } from "@/schemas/epg";
import { playlistsFileSchema } from "@/schemas/playlist";
import { migrateEnvelope } from "@/schemas/migrations";

export const DATA_PATHS = {
  channels: "public/data/channels.json",
  categories: "public/data/categories.json",
  settings: "public/data/settings.json",
  epg: "public/data/epg-sources.json",
  playlists: "public/data/playlists.json",
  publishMeta: "public/data/publish-meta.json",
  logosDir: "public/logos",
} as const;

export const MANAGED_PREFIXES = [
  "public/data/",
  "public/logos/",
  "public/playlists/",
  "public/playlist.m3u",
  "public/playlist.m3u8",
];

export interface LibraryData {
  channels: IPTVChannel[];
  categories: Category[];
  settings: Settings;
  epgSources: EpgSource[];
  customPlaylists: CustomPlaylist[];
  logos: LogoAsset[];
}

function parseWithMigration<T>(raw: string, schema: { parse: (v: unknown) => T }): T {
  const json = JSON.parse(raw);
  const { data } = migrateEnvelope<T>(json);
  return schema.parse(data);
}

export function parseChannelsFile(raw: string): IPTVChannel[] {
  return parseWithMigration(raw, { parse: (v) => channelsFileSchema.parse(v).channels });
}
export function parseCategoriesFile(raw: string): Category[] {
  return parseWithMigration(raw, { parse: (v) => categoriesFileSchema.parse(v).categories });
}
export function parseSettingsFile(raw: string): Settings {
  return parseWithMigration(raw, { parse: (v) => settingsSchema.parse(v) });
}
export function parseEpgFile(raw: string): EpgSource[] {
  return parseWithMigration(raw, { parse: (v) => epgFileSchema.parse(v).sources });
}
export function parsePlaylistsFile(raw: string): CustomPlaylist[] {
  return parseWithMigration(raw, { parse: (v) => playlistsFileSchema.parse(v).customPlaylists });
}

export function serializeChannelsFile(channels: IPTVChannel[]): string {
  return JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), channels }, null, 2) + "\n";
}
export function serializeCategoriesFile(categories: Category[]): string {
  return JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), categories }, null, 2) + "\n";
}
export function serializeSettingsFile(settings: Settings): string {
  return JSON.stringify(settings, null, 2) + "\n";
}
export function serializeEpgFile(sources: EpgSource[]): string {
  return JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), sources }, null, 2) + "\n";
}
export function serializePlaylistsFile(customPlaylists: CustomPlaylist[]): string {
  return JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), customPlaylists }, null, 2) + "\n";
}

/** Load all data files from local public dir (dev) — used before auth / for fixtures. */
export async function loadLocalData(base = import.meta.env.BASE_URL ?? "/"): Promise<Partial<LibraryData>> {
  const get = async (p: string) => {
    const r = await fetch(`${base}${p}`, { cache: "no-store" });
    if (!r.ok) return null;
    return r.text();
  };
  const [channels, categories, settings, epg, playlists] = await Promise.all([
    get("data/channels.json"),
    get("data/categories.json"),
    get("data/settings.json"),
    get("data/epg-sources.json"),
    get("data/playlists.json"),
  ]);
  const out: Partial<LibraryData> = {};
  try {
    if (channels) out.channels = parseChannelsFile(channels);
    if (categories) out.categories = parseCategoriesFile(categories);
    if (settings) out.settings = parseSettingsFile(settings);
    if (epg) out.epgSources = parseEpgFile(epg);
    if (playlists) out.customPlaylists = parsePlaylistsFile(playlists);
  } catch {
    /* leave missing pieces unset; caller handles */
  }
  return out;
}

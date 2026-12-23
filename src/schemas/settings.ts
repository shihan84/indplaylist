import { z } from "zod";

export const settingsSchema = z.object({
  schemaVersion: z.number().int().default(1),
  repository: z.object({
    owner: z.string().min(1),
    repo: z.string().min(1),
    branch: z.string().min(1),
    pagesBaseUrl: z.string().url().or(z.literal("")),
    /** Optional passphrase-protected publish proxy (Cloudflare Worker) endpoint. */
    publishProxyUrl: z.string().url().or(z.literal("")).default(""),
  }),
  playlist: z.object({
    sortBy: z.enum(["sortOrder", "name", "channelNumber", "category"]).default("sortOrder"),
    includeChannelNumbers: z.boolean().default(true),
    includeTvgId: z.boolean().default(true),
    includeLogos: z.boolean().default(true),
    epgUrl: z.string().default(""),
    generateCategoryPlaylists: z.boolean().default(true),
    generateLanguagePlaylists: z.boolean().default(true),
    generateCountryPlaylists: z.boolean().default(true),
  }),
  images: z.object({
    maxDimension: z.number().int().min(32).max(4096).default(512),
    quality: z.number().min(0.1).max(1).default(0.85),
    maxUploadBytes: z.number().int().min(1024).max(50 * 1024 * 1024).default(5 * 1024 * 1024),
    defaultFormat: z.enum(["webp", "png", "jpeg"]).default("webp"),
  }),
  preferences: z.object({
    theme: z.enum(["dark", "light"]).default("dark"),
    channelView: z.enum(["table", "grid"]).default("table"),
    pageSize: z.number().int().min(10).max(500).default(50),
    defaultCountry: z.string().default("India"),
    defaultLanguage: z.string().default("Hindi"),
    sessionTimeoutMinutes: z.number().int().min(5).max(720).default(60),
  }),
});

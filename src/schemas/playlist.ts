import { z } from "zod";
import { qualitySchema } from "./channel";

export const customPlaylistSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, "Name is required").max(80),
  slug: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with dashes"),
  description: z.string().max(300).optional(),
  mode: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("channels"), channelIds: z.array(z.string()).max(10000) }),
    z.object({
      kind: z.literal("filters"),
      categoryIds: z.array(z.string()).optional(),
      countries: z.array(z.string()).optional(),
      languages: z.array(z.string()).optional(),
      qualities: z.array(qualitySchema).optional(),
      featuredOnly: z.boolean().optional(),
    }),
  ]),
  enabled: z.boolean().default(true),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const playlistsFileSchema = z.object({
  schemaVersion: z.number().int(),
  updatedAt: z.string(),
  customPlaylists: z.array(customPlaylistSchema),
});

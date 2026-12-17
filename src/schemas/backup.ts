import { z } from "zod";
import { channelSchema } from "./channel";
import { categorySchema } from "./category";
import { epgSourceSchema } from "./epg";
import { customPlaylistSchema } from "./playlist";
import { settingsSchema } from "./settings";

export const backupFileSchema = z.object({
  schemaVersion: z.number().int(),
  backupVersion: z.literal(1),
  createdAt: z.string(),
  channels: z.array(channelSchema),
  categories: z.array(categorySchema),
  epgSources: z.array(epgSourceSchema),
  customPlaylists: z.array(customPlaylistSchema),
  settings: settingsSchema,
  logos: z.array(z.object({ path: z.string(), contentBase64: z.string() })).optional(),
});

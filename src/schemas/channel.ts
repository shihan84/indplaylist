import { z } from "zod";

export const qualitySchema = z.enum(["SD", "HD", "FHD", "UHD", "Unknown"]);
export const streamTypeSchema = z.enum(["HLS", "HTTP", "Other"]);

export const channelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, "Channel name is required").max(120),
  tvgId: z.string().max(120).default(""),
  tvgName: z.string().max(120).default(""),
  channelNumber: z.number().int().min(0).max(99999).optional(),
  streamUrl: z
    .string()
    .min(1, "Stream URL is required")
    .max(2048)
    .refine((v) => !/[\s]/.test(v), "Stream URL must not contain whitespace")
    .refine((v) => {
      try {
        const p = new URL(v).protocol;
        return ["http:", "https:", "rtmp:", "rtsp:"].includes(p);
      } catch {
        return false;
      }
    }, "Must be a valid http(s)/rtmp/rtsp URL")
    .refine((v) => {
      try {
        const u = new URL(v);
        return !u.username && !u.password;
      } catch {
        return false;
      }
    }, "URLs with embedded credentials are not allowed"),
  logoUrl: z.string().max(2048).optional(),
  logoPath: z.string().max(512).optional(),
  categoryId: z.string().min(1, "Category is required"),
  country: z.string().max(80).optional(),
  language: z.string().max(80).optional(),
  quality: qualitySchema.optional(),
  streamType: streamTypeSchema.optional(),
  enabled: z.boolean().default(true),
  featured: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
  epgId: z.string().max(120).optional(),
  description: z.string().max(1000).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  createdAt: z.string().datetime({ offset: true }).or(z.string().min(1)),
  updatedAt: z.string().datetime({ offset: true }).or(z.string().min(1)),
});

export const channelFormSchema = channelSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  sortOrder: true,
});

export type ChannelFormValues = z.infer<typeof channelFormSchema>;

export const channelsFileSchema = z.object({
  schemaVersion: z.number().int(),
  updatedAt: z.string(),
  channels: z.array(channelSchema),
});

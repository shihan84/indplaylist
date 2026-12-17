import { z } from "zod";

export const epgSourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, "Name is required").max(80),
  url: z.string().min(1).max(2048).refine((v) => {
    try {
      return ["http:", "https:"].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, "Must be a valid http(s) URL"),
  enabled: z.boolean().default(true),
  lastTestedAt: z.string().optional(),
  lastTestStatus: z.enum(["untested", "ok", "failed"]).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const epgFileSchema = z.object({
  schemaVersion: z.number().int(),
  updatedAt: z.string(),
  sources: z.array(epgSourceSchema),
});

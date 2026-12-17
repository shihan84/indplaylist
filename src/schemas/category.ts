import { z } from "zod";

export const categorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, "Name is required").max(80),
  slug: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase alphanumeric with dashes"),
  description: z.string().max(300).optional(),
  sortOrder: z.number().int().default(0),
  enabled: z.boolean().default(true),
  icon: z.string().max(80).optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const categoriesFileSchema = z.object({
  schemaVersion: z.number().int(),
  updatedAt: z.string(),
  categories: z.array(categorySchema),
});

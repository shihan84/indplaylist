/**
 * Validates all public data files against their Zod schemas.
 * Exit code 1 on failure — used by CI and the deploy workflow.
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { channelsFileSchema } from "../src/schemas/channel";
import { categoriesFileSchema } from "../src/schemas/category";
import { settingsSchema } from "../src/schemas/settings";
import { epgFileSchema } from "../src/schemas/epg";
import { playlistsFileSchema } from "../src/schemas/playlist";

const root = join(import.meta.dirname, "..");
const pub = join(root, "public", "data");

let failures = 0;
function check(name: string, path: string, validate: (raw: unknown) => { ok: boolean; count?: number }) {
  if (!existsSync(path)) {
    console.error(`✗ ${name}: missing file ${path}`);
    failures++;
    return;
  }
  try {
    const raw = JSON.parse(readFileSync(path, "utf-8"));
    const r = validate(raw);
    if (r.ok) console.log(`✓ ${name}${r.count != null ? ` (${r.count} items)` : ""}`);
    else { failures++; }
  } catch (e) {
    console.error(`✗ ${name}: ${(e as Error).message}`);
    failures++;
  }
}

check("channels.json", join(pub, "channels.json"), (raw) => {
  const r = channelsFileSchema.safeParse(raw);
  if (!r.success) { console.error(r.error.issues.slice(0, 10)); return { ok: false }; }
  // duplicate stream URL check (warning only)
  const urls = new Map<string, number>();
  r.data.channels.forEach((c) => urls.set(c.streamUrl, (urls.get(c.streamUrl) ?? 0) + 1));
  const dupes = [...urls.values()].filter((n) => n > 1).length;
  if (dupes) console.warn(`  ⚠ ${dupes} duplicate stream URL(s)`);
  return { ok: true, count: r.data.channels.length };
});
check("categories.json", join(pub, "categories.json"), (raw) => {
  const r = categoriesFileSchema.safeParse(raw);
  if (!r.success) { console.error(r.error.issues.slice(0, 10)); return { ok: false }; }
  return { ok: true, count: r.data.categories.length };
});
check("settings.json", join(pub, "settings.json"), (raw) => {
  const r = settingsSchema.safeParse(raw);
  if (!r.success) { console.error(r.error.issues.slice(0, 10)); return { ok: false }; }
  return { ok: true };
});
check("epg-sources.json", join(pub, "epg-sources.json"), (raw) => {
  const r = epgFileSchema.safeParse(raw);
  if (!r.success) { console.error(r.error.issues.slice(0, 10)); return { ok: false }; }
  return { ok: true, count: r.data.sources.length };
});
check("playlists.json", join(pub, "playlists.json"), (raw) => {
  const r = playlistsFileSchema.safeParse(raw);
  if (!r.success) { console.error(r.error.issues.slice(0, 10)); return { ok: false }; }
  return { ok: true, count: r.data.customPlaylists.length };
});

if (failures) {
  console.error(`\n${failures} file(s) failed validation`);
  process.exit(1);
}
console.log("\nAll data files valid");

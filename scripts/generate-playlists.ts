/**
 * Regenerates all M3U artifacts inside public/ from the data files.
 * Runs in CI/deploy so the committed playlists match the channel library.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { channelsFileSchema } from "../src/schemas/channel";
import { categoriesFileSchema } from "../src/schemas/category";
import { settingsSchema } from "../src/schemas/settings";
import { playlistsFileSchema } from "../src/schemas/playlist";
import { generateAllPlaylists } from "../src/services/playlist/generate";

const root = join(import.meta.dirname, "..");
const pub = join(root, "public");
const data = join(pub, "data");

const channels = channelsFileSchema.parse(JSON.parse(readFileSync(join(data, "channels.json"), "utf-8"))).channels;
const categories = categoriesFileSchema.parse(JSON.parse(readFileSync(join(data, "categories.json"), "utf-8"))).categories;
const settings = settingsSchema.parse(JSON.parse(readFileSync(join(data, "settings.json"), "utf-8")));
const customPlaylists = playlistsFileSchema.parse(JSON.parse(readFileSync(join(data, "playlists.json"), "utf-8"))).customPlaylists;

const { files, skipped } = generateAllPlaylists(channels, categories, customPlaylists, settings);

// Remove stale generated playlists that are no longer produced
const wanted = new Set(files.map((f) => f.path));
for (const dir of ["playlists/categories", "playlists/languages", "playlists/countries", "playlists/custom"]) {
  const abs = join(pub, dir);
  if (!existsSync(abs)) continue;
  for (const f of readdirSync(abs)) {
    const rel = `public/${dir}/${f}`;
    if (f.endsWith(".m3u") && !wanted.has(rel)) rmSync(join(abs, f));
  }
}

for (const f of files) {
  const abs = join(root, f.path);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, f.content, "utf-8");
  console.log(`wrote ${f.path.replace(/^public\//, "")} (${f.content.split("\n").length - 2} entries)`);
}
if (skipped.length) console.log(`skipped ${skipped.length} channels (disabled or invalid)`);
console.log("Done.");

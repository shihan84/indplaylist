import type { BackupFile } from "@/types";
import { backupFileSchema } from "@/schemas/backup";
import { CURRENT_SCHEMA_VERSION } from "@/schemas/migrations";

export interface BackupInput {
  channels: BackupFile["channels"];
  categories: BackupFile["categories"];
  epgSources: BackupFile["epgSources"];
  customPlaylists: BackupFile["customPlaylists"];
  settings: BackupFile["settings"];
  logos?: { path: string; contentBase64: string }[];
}

export function buildBackup(input: BackupInput): BackupFile {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    backupVersion: 1,
    createdAt: new Date().toISOString(),
    channels: input.channels,
    categories: input.categories,
    epgSources: input.epgSources,
    customPlaylists: input.customPlaylists,
    settings: input.settings,
    logos: input.logos,
  };
}

export interface BackupValidation {
  ok: boolean;
  errors: string[];
  backup?: BackupFile;
}

export function validateBackup(raw: unknown): BackupValidation {
  // Credential leak guard — scan the RAW input: backups must never contain secrets.
  const serialized = JSON.stringify(raw);
  const suspicious = [/ghp_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/, /"password"\s*:/i, /"token"\s*:/i].find((re) =>
    re.test(serialized),
  );
  if (suspicious) return { ok: false, errors: ["Backup appears to contain credentials or tokens — rejected"] };
  const parsed = backupFileSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.slice(0, 10).map((i) => `${i.path.join(".")}: ${i.message}`) };
  }
  return { ok: true, errors: [], backup: parsed.data as BackupFile };
}

export async function buildZipBackup(backup: BackupFile): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("backup.json", JSON.stringify(backup, null, 2));
  const logos = zip.folder("logos");
  for (const logo of backup.logos ?? []) {
    const name = logo.path.split("/").pop() ?? "logo";
    const bin = atob(logo.contentBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    logos?.file(name, bytes);
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}

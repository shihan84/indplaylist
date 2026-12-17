import { describe, it, expect } from "vitest";
import { buildBackup, validateBackup } from "@/services/backup/backup";
import { DEFAULT_SETTINGS } from "@/stores/contentStore";

describe("backup", () => {
  const input = { channels: [], categories: [], epgSources: [], customPlaylists: [], settings: DEFAULT_SETTINGS };

  it("round-trips through validation", () => {
    const b = buildBackup(input);
    const v = validateBackup(JSON.parse(JSON.stringify(b)));
    expect(v.ok).toBe(true);
  });

  it("rejects backups containing tokens", () => {
    const b = buildBackup(input) as unknown as Record<string, unknown>;
    (b.settings as Record<string, unknown>).token = "ghp_" + "a".repeat(36);
    const v = validateBackup(b);
    expect(v.ok).toBe(false);
    expect(v.errors[0]).toContain("credentials");
  });

  it("rejects wrong backupVersion", () => {
    const b = { ...buildBackup(input), backupVersion: 99 };
    expect(validateBackup(b).ok).toBe(false);
  });
});

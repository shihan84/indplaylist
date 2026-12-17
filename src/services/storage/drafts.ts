/**
 * Draft persistence — localStorage holds the working draft (no secrets).
 * The token is NEVER stored here.
 */
const KEY = "ind-iptv:draft:v1";

export interface DraftSnapshot {
  savedAt: string;
  baseSha: string | null;
  channels: unknown[];
  categories: unknown[];
  settings: unknown;
  epgSources: unknown[];
  customPlaylists: unknown[];
  logos: unknown[];
}

export function saveDraft(snapshot: DraftSnapshot): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    /* quota exceeded — drafts are a convenience, not critical */
  }
}

export function loadDraft(): DraftSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DraftSnapshot;
    if (!parsed || !Array.isArray(parsed.channels)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

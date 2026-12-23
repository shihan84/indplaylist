import type { PublishPlan } from "@/services/github/publish";

export interface ProxyPublishResult {
  commitSha: string;
  headSha: string;
}

export class ProxyPublishError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly conflict?: { remoteSha: string },
  ) {
    super(message);
    this.name = "ProxyPublishError";
  }
}

/**
 * Publish via the Cloudflare Worker proxy — passphrase-authenticated, no GitHub
 * token required client-side. The worker revalidates all paths server-side.
 */
export async function publishViaProxy(endpoint: string, passphrase: string, plan: PublishPlan, baseSha: string | null): Promise<ProxyPublishResult> {
  let res: Response;
  try {
    res = await fetch(new URL("/publish", endpoint).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Publish-Key": passphrase },
      body: JSON.stringify({
        files: plan.files,
        deletions: plan.deletions,
        commitMessage: plan.commitMessage,
        baseSha: baseSha ?? undefined,
      }),
    });
  } catch {
    throw new ProxyPublishError("Could not reach the publish endpoint. Check your connection.", 0);
  }
  let data: { error?: string; commitSha?: string; headSha?: string; remoteSha?: string; conflict?: boolean } = {};
  try {
    data = await res.json();
  } catch {
    /* non-JSON */
  }
  if (!res.ok) {
    throw new ProxyPublishError(data.error || `Publish endpoint error (${res.status})`, res.status, data.conflict ? { remoteSha: data.remoteSha ?? "" } : undefined);
  }
  if (!data.headSha || !data.commitSha) throw new ProxyPublishError("Unexpected response from publish endpoint.", 502);
  return { commitSha: data.commitSha, headSha: data.headSha };
}

const URL_KEY = "ind-iptv:proxy-url";

/** Persist the proxy endpoint URL locally — it is configuration, not a secret. */
export function rememberProxyUrl(url: string): void {
  try {
    localStorage.setItem(URL_KEY, url);
  } catch {
    /* ignore */
  }
}

export function getProxyUrl(settingsUrl?: string | null): string {
  try {
    const saved = localStorage.getItem(URL_KEY);
    if (saved) return saved;
  } catch {
    /* ignore */
  }
  return settingsUrl?.trim() ?? "";
}

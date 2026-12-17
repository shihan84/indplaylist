import type { StreamTestResult } from "@/types";
import { validateStreamUrl } from "@/utils/sanitize";

export interface TestOptions {
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT = 12_000;

/**
 * On-demand, single-request stream reachability probe.
 * Uses fetch with an abort timeout. Browser limitations mean results are
 * classified conservatively — a CORS rejection does NOT prove a stream is down.
 */
export async function testStream(streamUrl: string, channelId: string, opts: TestOptions = {}): Promise<StreamTestResult> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT;
  const v = validateStreamUrl(streamUrl);
  if (!v.ok) {
    return { channelId, status: "unsupported", testedAt: new Date().toISOString(), error: v.error };
  }
  if (!/^https?:/i.test(streamUrl)) {
    return { channelId, status: "unsupported", testedAt: new Date().toISOString(), error: "Only http(s) streams can be probed from the browser" };
  }
  if (location.protocol === "https:" && streamUrl.startsWith("http:")) {
    return { channelId, status: "unsupported", testedAt: new Date().toISOString(), error: "Blocked by browser mixed-content policy (HTTPS page → HTTP stream)" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const res = await fetch(streamUrl, {
      method: "GET",
      signal: controller.signal,
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      // Range request to avoid downloading the whole playlist/segment
      headers: { Range: "bytes=0-2047" },
    });
    const latencyMs = Math.round(performance.now() - started);
    if (res.status === 401 || res.status === 403) {
      return { channelId, status: "auth-required", testedAt: new Date().toISOString(), latencyMs, httpStatus: res.status, error: `HTTP ${res.status}` };
    }
    if (res.ok || res.status === 206) {
      return { channelId, status: "reachable", testedAt: new Date().toISOString(), latencyMs, httpStatus: res.status };
    }
    if (res.status === 404) {
      return { channelId, status: "network-failure", testedAt: new Date().toISOString(), latencyMs, httpStatus: 404, error: "HTTP 404 — playlist not found" };
    }
    return { channelId, status: "unknown", testedAt: new Date().toISOString(), latencyMs, httpStatus: res.status, error: `HTTP ${res.status}` };
  } catch (e) {
    const latencyMs = Math.round(performance.now() - started);
    const err = e as Error;
    if (err.name === "AbortError") {
      return { channelId, status: "network-failure", testedAt: new Date().toISOString(), latencyMs, error: `Timed out after ${timeoutMs / 1000}s` };
    }
    // TypeError: Failed to fetch — DNS/network failure OR CORS rejection; cannot distinguish in-browser.
    return {
      channelId,
      status: "cors-inconclusive",
      testedAt: new Date().toISOString(),
      latencyMs,
      error: "Request blocked or unreachable (CORS, DNS, or offline). Cannot confirm stream health from the browser.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Run probes with bounded concurrency. Returns results as they resolve. */
export async function testBatch(
  items: { channelId: string; streamUrl: string }[],
  opts: { concurrency?: number; timeoutMs?: number; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<Map<string, StreamTestResult>> {
  const concurrency = Math.max(1, Math.min(opts.concurrency ?? 3, 5));
  const results = new Map<string, StreamTestResult>();
  let idx = 0;
  let done = 0;

  async function worker() {
    while (idx < items.length) {
      if (opts.signal?.aborted) return;
      const item = items[idx++];
      const r = await testStream(item.streamUrl, item.channelId, { timeoutMs: opts.timeoutMs });
      results.set(item.channelId, r);
      done++;
      opts.onProgress?.(done, items.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

import { describe, it, expect, vi, beforeEach } from "vitest";
import { GitHubPublishService, type PublishPlan } from "@/services/github/publish";
import { GitHubRepoService, encodeBase64Utf8, decodeBase64Utf8 } from "@/services/github/repo";
import { GitHubClient } from "@/services/github/client";
import { normalizeGitHubError } from "@/services/github/errors";

const client = new GitHubClient({ token: "test-token", owner: "shihan84", repo: "indplaylist", branch: "main" });

function jsonRes(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

describe("base64 helpers", () => {
  it("round-trips unicode", () => {
    const text = "Hello • नमस्ते • {\"a\":1}";
    expect(decodeBase64Utf8(encodeBase64Utf8(text))).toBe(text);
  });
});

describe("error normalization", () => {
  it("maps status codes to kinds", () => {
    const h = new Headers();
    expect(normalizeGitHubError(401, { message: "bad" }, h).kind).toBe("unauthorized");
    expect(normalizeGitHubError(404, { message: "nf" }, h).kind).toBe("not-found");
    expect(normalizeGitHubError(422, { message: "v" }, h).kind).toBe("conflict");
    const hr = new Headers({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": "9999999" });
    expect(normalizeGitHubError(403, { message: "rate limit" }, hr).kind).toBe("rate-limited");
  });
});

describe("GitHubRepoService", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("gets head sha", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonRes({ object: { sha: "abc123" } })));
    const svc = new GitHubRepoService(client);
    expect(await svc.getHeadSha()).toBe("abc123");
  });

  it("returns null for missing file", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonRes({ message: "Not Found" }, 404)));
    const svc = new GitHubRepoService(client);
    expect(await svc.getFileText("public/data/nope.json")).toBeNull();
  });
});

describe("GitHubPublishService", () => {
  beforeEach(() => vi.restoreAllMocks());

  const plan: PublishPlan = {
    files: [{ path: "public/data/channels.json", content: "{}", encoding: "utf-8" }],
    deletions: ["public/playlists/categories/stale.m3u"],
    commitMessage: "content: test",
    managedPrefixes: ["public/"],
  };

  it("rejects unmanaged paths", async () => {
    const svc = new GitHubPublishService(client);
    await expect(
      svc.publish({ ...plan, files: [{ path: "src/secret.ts", content: "x", encoding: "utf-8" }] }, "sha"),
    ).rejects.toThrow("unmanaged");
  });

  it("rejects path traversal", async () => {
    const svc = new GitHubPublishService(client);
    await expect(
      svc.publish({ ...plan, files: [{ path: "public/../evil", content: "x", encoding: "utf-8" }] }, "sha"),
    ).rejects.toThrow();
  });

  it("publishes atomically: blob→tree→commit→ref", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.includes("/git/commits/") && init?.method === "GET") return jsonRes({ sha: "parent", tree: { sha: "basetree" } });
      if (url.includes("/git/blobs")) return jsonRes({ sha: "blobsha" });
      if (url.includes("/git/trees")) return jsonRes({ sha: "treeresha" });
      if (url.includes("/git/commits") && init?.method === "POST") return jsonRes({ sha: "newcommit", tree: { sha: "treeresha" } });
      if (url.includes("/git/refs")) return jsonRes({ object: { sha: "newcommit" } });
      return jsonRes({});
    }));
    const svc = new GitHubPublishService(client);
    const res = await svc.publish(plan, "parentsha");
    expect(res.headSha).toBe("newcommit");
    expect(calls.some((c) => c.includes("/git/blobs"))).toBe(true);
    expect(calls.some((c) => c.includes("/git/trees"))).toBe(true);
    const refCall = calls.find((c) => c.includes("/git/refs"));
    expect(refCall).toBeTruthy();
  });

  it("detects conflicts on managed paths", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string) => {
      if (url.includes("/git/ref/heads/")) return jsonRes({ object: { sha: "remote" } });
      if (url.includes("/git/trees/base")) {
        return jsonRes({ sha: "base", tree: [{ path: "public/data/channels.json", mode: "100644", type: "blob", sha: "s1" }] });
      }
      if (url.includes("/git/trees/remote")) {
        return jsonRes({ sha: "remote", tree: [{ path: "public/data/channels.json", mode: "100644", type: "blob", sha: "s2" }] });
      }
      return jsonRes({});
    }));
    const svc = new GitHubPublishService(client);
    const conflict = await svc.detectConflicts("base", ["public/"]);
    expect(conflict?.changedManagedPaths).toContain("public/data/channels.json");
  });
});

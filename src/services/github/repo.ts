import type { CommitInfo } from "@/types";
import { GitHubClient } from "./client";

interface RefResponse {
  object: { sha: string };
}
interface TreeNode {
  path: string;
  mode: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
}
interface TreeResponse {
  sha: string;
  tree: TreeNode[];
  truncated: boolean;
}
interface BlobResponse {
  content: string;
  encoding: string;
}
interface ContentResponse {
  sha: string;
  content?: string;
  encoding?: string;
}
interface CommitListItem {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name: string; date: string } };
}
interface CommitDetail extends CommitListItem {
  files?: { filename: string; status: string }[];
}
interface PagesBuild {
  status: string;
  commit?: string;
  created_at?: string;
  updated_at?: string;
  error?: { message?: string };
}
interface WorkflowRunsResponse {
  workflow_runs: { id: number; name: string; status: string; conclusion: string | null; head_sha: string; created_at: string; html_url: string }[];
}

export class GitHubRepoService {
  constructor(private client: GitHubClient) {}

  /** Current head SHA of the configured branch. */
  async getHeadSha(): Promise<string> {
    const ref = await this.client.get<RefResponse>(`/repos/${this.client.repoPath}/git/ref/heads/${encodeURIComponent(this.client.branch)}`);
    return ref.object.sha;
  }

  /** Full recursive tree of a commit (for diffing managed paths). */
  async getTree(sha: string): Promise<{ sha: string; nodes: Map<string, { sha: string; size?: number }>; truncated: boolean }> {
    const res = await this.client.get<TreeResponse>(`/repos/${this.client.repoPath}/git/trees/${sha}?recursive=1`);
    const nodes = new Map<string, { sha: string; size?: number }>();
    for (const n of res.tree) if (n.type === "blob") nodes.set(n.path, { sha: n.sha, size: n.size });
    return { sha: res.sha, nodes, truncated: res.truncated };
  }

  async getBlobText(sha: string): Promise<string> {
    const blob = await this.client.get<BlobResponse>(`/repos/${this.client.repoPath}/git/blobs/${sha}`);
    return decodeBase64Utf8(blob.content);
  }

  /** Read a file's text content at a ref. Returns null if missing. */
  async getFileText(path: string, ref?: string): Promise<{ content: string; sha: string } | null> {
    try {
      const q = ref ? `?ref=${encodeURIComponent(ref)}` : `?ref=${encodeURIComponent(this.client.branch)}`;
      const res = await this.client.get<ContentResponse>(`/repos/${this.client.repoPath}/contents/${encodeURI(path)}${q}`);
      if (!res.content) return null;
      return { content: decodeBase64Utf8(res.content), sha: res.sha };
    } catch (e) {
      if ((e as { kind?: string }).kind === "not-found") return null;
      throw e;
    }
  }

  /** Read and JSON-parse a data file. */
  async getJsonFile<T>(path: string, ref?: string): Promise<{ data: T; sha: string } | null> {
    const f = await this.getFileText(path, ref);
    if (!f) return null;
    return { data: JSON.parse(f.content) as T, sha: f.sha };
  }

  /** List files under a repo directory path. */
  async listDir(path: string): Promise<{ path: string; sha: string; size: number }[]> {
    try {
      const res = await this.client.get<{ path: string; sha: string; size: number; type: string }[] | { type: string }>(
        `/repos/${this.client.repoPath}/contents/${encodeURI(path)}?ref=${encodeURIComponent(this.client.branch)}`,
      );
      if (!Array.isArray(res)) return [];
      return res.filter((f) => f.type === "file").map((f) => ({ path: f.path, sha: f.sha, size: f.size }));
    } catch (e) {
      if ((e as { kind?: string }).kind === "not-found") return [];
      throw e;
    }
  }

  async listCommits(limit = 30): Promise<CommitInfo[]> {
    const res = await this.client.get<CommitListItem[]>(
      `/repos/${this.client.repoPath}/commits?sha=${encodeURIComponent(this.client.branch)}&per_page=${limit}`,
    );
    return res.map((c) => ({
      sha: c.sha,
      message: c.commit.message.split("\n")[0],
      author: c.commit.author.name,
      date: c.commit.author.date,
      url: c.html_url,
    }));
  }

  async getCommitFiles(sha: string): Promise<{ filename: string; status: string }[]> {
    const res = await this.client.get<CommitDetail>(`/repos/${this.client.repoPath}/commits/${sha}`);
    return (res.files ?? []).map((f) => ({ filename: f.filename, status: f.status }));
  }

  /** Latest GitHub Pages build status, if Pages is enabled. */
  async getPagesBuild(): Promise<{ status: string; commit?: string; error?: string; updatedAt?: string } | null> {
    try {
      const b = await this.client.get<PagesBuild>(`/repos/${this.client.repoPath}/pages/builds/latest`);
      return { status: b.status, commit: b.commit, error: b.error?.message, updatedAt: b.updated_at };
    } catch {
      return null; // Pages not enabled or no permission
    }
  }

  /** Latest deploy workflow run matching a commit. */
  async getLatestDeployRun(headSha?: string): Promise<{ status: string; conclusion: string | null; url: string } | null> {
    try {
      const res = await this.client.get<WorkflowRunsResponse>(
        `/repos/${this.client.repoPath}/actions/runs?per_page=5&event=push`,
      );
      const run = res.workflow_runs.find((r) => !headSha || r.head_sha === headSha) ?? res.workflow_runs[0];
      if (!run) return null;
      return { status: run.status, conclusion: run.conclusion, url: run.html_url };
    } catch {
      return null;
    }
  }
}

export function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

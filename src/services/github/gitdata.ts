import { GitHubClient } from "./client";

interface BlobCreateResponse {
  sha: string;
}
interface CommitResponse {
  sha: string;
  tree: { sha: string };
}
interface RefUpdateResponse {
  object: { sha: string };
}

export interface TreeEntryInput {
  path: string;
  mode: "100644";
  type: "blob";
  sha: string | null; // null deletes the file
}

export class GitHubGitDataService {
  constructor(private client: GitHubClient) {}

  async createBlob(content: string, encoding: "utf-8" | "base64" = "utf-8"): Promise<string> {
    const res = await this.client.post<BlobCreateResponse>(`/repos/${this.client.repoPath}/git/blobs`, {
      content,
      encoding,
    });
    return res.sha;
  }

  async createBlobBase64(base64: string): Promise<string> {
    return this.createBlob(base64, "base64");
  }

  /** Create a tree on top of an existing base tree. Entries with sha=null delete paths. */
  async createTree(baseTreeSha: string, entries: TreeEntryInput[]): Promise<string> {
    const res = await this.client.post<CommitResponse["tree"] & { sha: string }>(
      `/repos/${this.client.repoPath}/git/trees`,
      { base_tree: baseTreeSha, tree: entries },
    );
    return res.sha;
  }

  async createCommit(message: string, treeSha: string, parentSha: string): Promise<string> {
    const res = await this.client.post<CommitResponse>(`/repos/${this.client.repoPath}/git/commits`, {
      message,
      tree: treeSha,
      parents: [parentSha],
    });
    return res.sha;
  }

  async getCommit(commitSha: string): Promise<{ sha: string; treeSha: string }> {
    const res = await this.client.get<CommitResponse>(`/repos/${this.client.repoPath}/git/commits/${commitSha}`);
    return { sha: res.sha, treeSha: res.tree.sha };
  }

  /** Non-force update of the configured branch ref. */
  async updateBranchRef(newSha: string): Promise<string> {
    const res = await this.client.patch<RefUpdateResponse>(
      `/repos/${this.client.repoPath}/git/refs/heads/${encodeURIComponent(this.client.branch)}`,
      { sha: newSha, force: false },
    );
    return res.object.sha;
  }
}

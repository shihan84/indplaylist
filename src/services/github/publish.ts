import { GitHubClient } from "./client";
import { GitHubApiError } from "./errors";
import { GitHubGitDataService, type TreeEntryInput } from "./gitdata";
import { GitHubRepoService } from "./repo";
import { isSafeRepoPath } from "@/utils/sanitize";

export interface PublishFileInput {
  /** Repo-relative path (e.g. public/data/channels.json) */
  path: string;
  /** UTF-8 text content or base64 (binary). */
  content: string;
  encoding: "utf-8" | "base64";
}

export interface PublishPlan {
  files: PublishFileInput[];
  /** Paths to delete (e.g. obsolete generated playlists / removed logos). */
  deletions: string[];
  commitMessage: string;
  /** Managed path prefixes — only these are allowed to change. */
  managedPrefixes: string[];
}

export interface PublishResult {
  commitSha: string;
  headSha: string;
  filesWritten: number;
  filesDeleted: number;
}

export interface ConflictInfo {
  remoteSha: string;
  baseSha: string;
  changedManagedPaths: string[];
}

export class GitHubPublishService {
  private git: GitHubGitDataService;
  private repoSvc: GitHubRepoService;

  constructor(client: GitHubClient) {
    this.git = new GitHubGitDataService(client);
    this.repoSvc = new GitHubRepoService(client);
  }

  /**
   * Detect whether remote moved past baseSha and which managed paths changed.
   */
  async detectConflicts(baseSha: string, managedPrefixes: string[]): Promise<ConflictInfo | null> {
    const remoteSha = await this.repoSvc.getHeadSha();
    if (remoteSha === baseSha) return null;
    const [baseTree, remoteTree] = await Promise.all([
      this.repoSvc.getTree(baseSha).catch(() => null),
      this.repoSvc.getTree(remoteSha).catch(() => null),
    ]);
    if (!baseTree || !remoteTree) {
      return { remoteSha, baseSha, changedManagedPaths: ["(unable to diff — trees unavailable)"] };
    }
    const managed = (p: string) => managedPrefixes.some((pre) => p.startsWith(pre));
    const changed = new Set<string>();
    for (const [path, node] of remoteTree.nodes) {
      if (!managed(path)) continue;
      if (baseTree.nodes.get(path)?.sha !== node.sha) changed.add(path);
    }
    for (const path of baseTree.nodes.keys()) {
      if (!managed(path)) continue;
      if (!remoteTree.nodes.has(path)) changed.add(path);
    }
    return { remoteSha, baseSha, changedManagedPaths: [...changed].sort() };
  }

  /**
   * Atomic publish: blobs → tree → commit → non-force ref update.
   * Re-fetches head immediately before the ref update to reduce the race window;
   * if the ref update is rejected (remote moved), a conflict error is thrown.
   */
  async publish(plan: PublishPlan, parentSha: string): Promise<PublishResult> {
    // Validate paths — never touch unmanaged or unsafe paths.
    for (const f of plan.files) {
      if (!isSafeRepoPath(f.path)) throw new GitHubApiError("validation", `Unsafe path: ${f.path}`);
      if (!plan.managedPrefixes.some((p) => f.path.startsWith(p))) {
        throw new GitHubApiError("validation", `Refusing to write unmanaged path: ${f.path}`);
      }
    }
    for (const d of plan.deletions) {
      if (!isSafeRepoPath(d) || !plan.managedPrefixes.some((p) => d.startsWith(p))) {
        throw new GitHubApiError("validation", `Refusing to delete unmanaged path: ${d}`);
      }
    }

    const parent = await this.git.getCommit(parentSha);

    // Create blobs (logos may be large binary — base64 encoding).
    const entries: TreeEntryInput[] = [];
    for (const f of plan.files) {
      const sha = f.encoding === "base64" ? await this.git.createBlobBase64(f.content) : await this.git.createBlob(f.content, "utf-8");
      entries.push({ path: f.path, mode: "100644", type: "blob", sha });
    }
    for (const d of plan.deletions) {
      entries.push({ path: d, mode: "100644", type: "blob", sha: null });
    }

    const treeSha = await this.git.createTree(parent.treeSha, entries);
    const commitSha = await this.git.createCommit(plan.commitMessage, treeSha, parentSha);
    const headSha = await this.git.updateBranchRef(commitSha);
    return { commitSha, headSha, filesWritten: plan.files.length, filesDeleted: plan.deletions.length };
  }
}

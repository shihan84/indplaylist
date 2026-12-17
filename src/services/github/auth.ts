import type { GitHubUser, RepoConfig } from "@/types";
import { GitHubClient } from "./client";
import { GitHubApiError } from "./errors";

export interface AuthResult {
  user: GitHubUser;
  client: GitHubClient;
  scopes: string[];
  repoAccess: { canRead: boolean; canWrite: boolean; branchExists: boolean };
}

interface UserResponse {
  login: string;
  name: string | null;
  avatar_url: string;
}
interface RepoResponse {
  permissions?: { push?: boolean; pull?: boolean; admin?: boolean };
  default_branch: string;
}
interface BranchResponse {
  name: string;
}

/** Validate a fine-grained PAT and confirm repo + branch access. */
export async function validateToken(token: string, cfg: RepoConfig): Promise<AuthResult> {
  const trimmed = token.trim();
  if (!trimmed) throw new GitHubApiError("validation", "Token is empty");

  const client = new GitHubClient({ token: trimmed, owner: cfg.owner, repo: cfg.repo, branch: cfg.branch });

  // /user — works for both classic and fine-grained PATs.
  let userRes: Response;
  try {
    userRes = await fetch("https://api.github.com/user", {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${trimmed}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch {
    throw new GitHubApiError("network", "Network error contacting GitHub.");
  }
  if (userRes.status === 401) throw new GitHubApiError("unauthorized", "Token is invalid or expired.");
  if (!userRes.ok) throw new GitHubApiError("unknown", `GitHub returned ${userRes.status} validating the token.`);
  const user = (await userRes.json()) as UserResponse;
  const scopes = (userRes.headers.get("x-oauth-scopes") ?? "").split(",").map((s) => s.trim()).filter(Boolean);

  const repo = await client.get<RepoResponse>(`/repos/${client.repoPath}`);
  const branch = await client.get<BranchResponse>(`/repos/${client.repoPath}/branches/${encodeURIComponent(cfg.branch)}`).catch(() => null);

  return {
    user: { login: user.login, name: user.name, avatarUrl: user.avatar_url },
    client,
    scopes,
    repoAccess: {
      canRead: repo.permissions?.pull !== false,
      canWrite: repo.permissions?.push === true || repo.permissions?.admin === true,
      branchExists: branch?.name === cfg.branch,
    },
  };
}

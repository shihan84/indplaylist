import { GitHubApiError, normalizeGitHubError } from "./errors";

export interface GitHubClientOptions {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

const API = "https://api.github.com";

/** Minimal authenticated GitHub REST client. Token lives only in this closure. */
export class GitHubClient {
  private token: string;
  readonly owner: string;
  readonly repo: string;
  readonly branch: string;

  constructor(opts: GitHubClientOptions) {
    this.token = opts.token;
    this.owner = opts.owner;
    this.repo = opts.repo;
    this.branch = opts.branch;
  }

  get repoPath(): string {
    return `${this.owner}/${this.repo}`;
  }

  async request<T>(method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${this.token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...extraHeaders,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new GitHubApiError("network", "Network error contacting GitHub. Check your connection.");
    }
    if (!res.ok) {
      let parsed: unknown = undefined;
      try {
        parsed = await res.json();
      } catch {
        /* empty body */
      }
      throw normalizeGitHubError(res.status, parsed, res.headers);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  get<T>(path: string) {
    return this.request<T>("GET", path);
  }
  post<T>(path: string, body?: unknown) {
    return this.request<T>("POST", path, body);
  }
  patch<T>(path: string, body?: unknown) {
    return this.request<T>("PATCH", path, body);
  }
}

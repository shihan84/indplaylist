export type GitHubErrorKind =
  | "unauthorized"
  | "forbidden"
  | "not-found"
  | "rate-limited"
  | "conflict"
  | "validation"
  | "network"
  | "unknown";

export class GitHubApiError extends Error {
  kind: GitHubErrorKind;
  status?: number;
  rateLimitReset?: number;
  details?: unknown;

  constructor(kind: GitHubErrorKind, message: string, opts: { status?: number; rateLimitReset?: number; details?: unknown } = {}) {
    super(message);
    this.name = "GitHubApiError";
    this.kind = kind;
    this.status = opts.status;
    this.rateLimitReset = opts.rateLimitReset;
    this.details = opts.details;
  }
}

export function normalizeGitHubError(status: number, body: unknown, headers: Headers): GitHubApiError {
  const msg =
    (typeof body === "object" && body !== null && "message" in body && String((body as { message: unknown }).message)) ||
    `GitHub API error ${status}`;
  const remaining = headers.get("x-ratelimit-remaining");
  const reset = headers.get("x-ratelimit-reset");
  const rateLimitReset = reset ? Number(reset) * 1000 : undefined;

  if (status === 401) return new GitHubApiError("unauthorized", "Token is invalid or expired. Please sign in again.", { status, details: body });
  if (status === 403 && (remaining === "0" || /rate limit/i.test(msg))) {
    return new GitHubApiError("rate-limited", `GitHub API rate limit reached. Retry after ${rateLimitReset ? new Date(rateLimitReset).toLocaleTimeString() : "reset"}.`, { status, rateLimitReset, details: body });
  }
  if (status === 403) return new GitHubApiError("forbidden", `Access denied: ${msg}. Check token permissions (Contents: Read and write).`, { status, details: body });
  if (status === 404) return new GitHubApiError("not-found", `Not found: ${msg}. Check owner/repo/branch and token access.`, { status, details: body });
  if (status === 409 || status === 422) return new GitHubApiError("conflict", msg, { status, details: body });
  if (status >= 400 && status < 500) return new GitHubApiError("validation", msg, { status, details: body });
  return new GitHubApiError("unknown", msg, { status, details: body });
}

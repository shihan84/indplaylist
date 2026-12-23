/**
 * indplaylist-publish — Cloudflare Worker
 *
 * Stateless publish proxy: accepts a validated publish plan from the web app,
 * checks a shared passphrase, and performs an atomic Git Data API commit to
 * the repository using a secret fine-grained PAT. The PAT never leaves this
 * worker; the site stores nothing writable client-side.
 *
 * Secrets (wrangler secret put):
 *   GITHUB_TOKEN       fine-grained PAT, Contents: RW on the repo
 *   PUBLISH_PASSPHRASE shared passphrase admins type in the app
 *
 * Vars (wrangler.toml):
 *   REPO_OWNER, REPO_NAME, BRANCH, ALLOWED_ORIGIN
 */

const API = "https://api.github.com";
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_FILES = 400;
const MAX_FILE_BYTES = 6 * 1024 * 1024;

// Only playlist-management data may ever be written through this endpoint.
const PATH_ALLOWLIST = [
  /^public\/data\/(channels|categories|settings|epg-sources|playlists|publish-meta)\.json$/,
  /^public\/playlist\.m3u8?$/,
  /^public\/playlists\/(categories|countries|languages|custom)\/[a-z0-9][a-z0-9-]*\.m3u$/,
  /^public\/logos\/[a-z0-9][a-z0-9.-]*\.(png|jpe?g|webp)$/i,
];

const rateBucket = new Map(); // best-effort per-IP window; isolates are not guaranteed
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 10;

function json(body, status = 200, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...(origin ? corsHeaders(origin) : {}),
    },
  });
}

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Publish-Key",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allow = (env.ALLOWED_ORIGIN || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allow.includes(origin)) return origin;
  // Allow local dev origins regardless of deployment config.
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return null;
}

function timingSafeEqual(a, b) {
  const ba = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

function checkRate(ip) {
  const now = Date.now();
  const rec = rateBucket.get(ip) || { count: 0, reset: now + RATE_WINDOW_MS };
  if (now > rec.reset) { rec.count = 0; rec.reset = now + RATE_WINDOW_MS; }
  rec.count += 1;
  rateBucket.set(ip, rec);
  return rec.count <= RATE_MAX;
}

function validPath(path) {
  return typeof path === "string" && path.length < 300 && !path.includes("..") && PATH_ALLOWLIST.some((re) => re.test(path));
}

function validBase64(s) {
  return typeof s === "string" && /^[A-Za-z0-9+/=\r\n]+$/.test(s) && s.length <= MAX_FILE_BYTES * 1.4;
}

function validUtf8(s) {
  return typeof s === "string" && new TextEncoder().encode(s).length <= MAX_FILE_BYTES;
}

async function gh(env, method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "indplaylist-publish-worker",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const msg = data && data.message ? data.message : `GitHub API ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);

    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (url.pathname === "/health") {
      return json({ ok: true, service: "indplaylist-publish" });
    }

    if (url.pathname !== "/publish" || request.method !== "POST") {
      return json({ error: "Not found" }, 404);
    }

    if (!origin) return json({ error: "Origin not allowed" }, 403);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (!checkRate(ip)) return json({ error: "Rate limit exceeded. Try again shortly." }, 429, origin);

    const key = request.headers.get("X-Publish-Key") || "";
    if (!env.PUBLISH_PASSPHRASE || !timingSafeEqual(key, env.PUBLISH_PASSPHRASE)) {
      return json({ error: "Invalid publish passphrase." }, 401, origin);
    }

    const len = Number(request.headers.get("Content-Length") || 0);
    if (len > MAX_BODY_BYTES) return json({ error: "Payload too large." }, 413, origin);

    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "Invalid JSON body." }, 400, origin);
    }

    const { files, deletions = [], commitMessage, baseSha } = payload || {};
    if (!Array.isArray(files) || !files.length || files.length > MAX_FILES) {
      return json({ error: "files must be a non-empty array (max 400)." }, 400, origin);
    }
    if (!Array.isArray(deletions) || deletions.length > MAX_FILES) {
      return json({ error: "Invalid deletions." }, 400, origin);
    }
    if (typeof commitMessage !== "string" || !commitMessage.trim() || commitMessage.length > 300) {
      return json({ error: "Invalid commitMessage." }, 400, origin);
    }

    for (const f of files) {
      if (!f || !validPath(f.path)) return json({ error: `Disallowed path: ${String(f && f.path).slice(0, 120)}` }, 400, origin);
      if (f.encoding === "base64" ? !validBase64(f.content) : !validUtf8(f.content)) {
        return json({ error: `Invalid or oversized content: ${f.path}` }, 400, origin);
      }
    }
    for (const d of deletions) {
      if (!validPath(d)) return json({ error: `Disallowed deletion path: ${String(d).slice(0, 120)}` }, 400, origin);
    }

    try {
      const repo = `${env.REPO_OWNER}/${env.REPO_NAME}`;
      const branch = env.BRANCH || "main";
      const ref = await gh(env, "GET", `/repos/${repo}/git/ref/heads/${branch}`);
      const headSha = ref.object.sha;

      if (baseSha && baseSha !== headSha) {
        return json({ error: "Remote changed since your draft was loaded. Reload and retry.", remoteSha: headSha, conflict: true }, 409, origin);
      }

      const parent = await gh(env, "GET", `/repos/${repo}/git/commits/${headSha}`);

      const treeEntries = [];
      for (const f of files) {
        const blob = await gh(env, "POST", `/repos/${repo}/git/blobs`, {
          content: f.content,
          encoding: f.encoding === "base64" ? "base64" : "utf-8",
        });
        treeEntries.push({ path: f.path, mode: "100644", type: "blob", sha: blob.sha });
      }
      for (const d of deletions) {
        treeEntries.push({ path: d, mode: "100644", type: "blob", sha: null });
      }

      const tree = await gh(env, "POST", `/repos/${repo}/git/trees`, { base_tree: parent.tree.sha, tree: treeEntries });
      const commit = await gh(env, "POST", `/repos/${repo}/git/commits`, {
        message: commitMessage.slice(0, 300),
        tree: tree.sha,
        parents: [headSha],
      });
      await gh(env, "PATCH", `/repos/${repo}/git/refs/heads/${branch}`, { sha: commit.sha, force: false });

      return json({ commitSha: commit.sha, headSha: commit.sha }, 200, origin);
    } catch (e) {
      const status = e.status === 404 ? 502 : 500;
      return json({ error: `Publish failed: ${e.message}` }, status, origin);
    }
  },
};

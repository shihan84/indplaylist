# SECURITY.md

## Threat model

IND IPTV Manager is a **static site** (GitHub Pages) + GitHub REST API. Anyone can read the
repository contents; only a holder of a valid fine-grained token can write.

## Credential handling

- The PAT is requested at login, validated against `/user`, and kept **only in JS memory**
  (`authStore`). It is never put in localStorage/sessionStorage/cookies/URL/files/logs.
- Logout and session timeout (default 60 min idle) drop the token. Refresh = re-login.
- **Limitation**: client-side-only auth cannot protect a token from malicious scripts running
  in the same origin. Do not install untrusted browser extensions; keep the token fine-grained
  and scoped to this one repository, so a leak cannot reach other repos.
- Nothing in the app sends the token anywhere except `api.github.com` (HTTPS, `Authorization`
  header).

## Public data warning

Everything committed — channel names, stream URLs, categories, logos — is world-readable in
the public repository and on `shihan84.github.io`. Never enter streams that embed credentials,
session tokens or DRM material; the schema and URL validator **reject** URLs containing
userinfo (`https://user:pass@host`) and whitespace/newline injection.

## Input sanitization

All imported playlists, filenames, API responses are treated as untrusted:

- M3U attributes: quotes/newlines/`<>`/backticks stripped; stream text flattened.
- URLs: parsed via `new URL`, allowlist of protocols (`http(s)`, `rtmp/rtsp` for streams;
  https for EPG/logos), no userinfo.
- Filenames: traversal removed, `[a-z0-9._-]` only, 100-char cap.
- Repo paths: `isSafeRepoPath` blocks `..`, absolute paths, empty segments; publish enforces
  managed prefixes (`public/data/`, `public/logos/`, `public/playlists/`, `playlist.m3u*`).
- Backup files: schema-validated AND scanned for credential-shaped strings (rejected).
- No `dangerouslySetInnerHTML` anywhere; all text rendered as text.

## Image upload safety

- Only PNG/JPEG/WebP are decoded (canvas). **SVG is rejected** (script injection risk).
- 5 MB cap (configurable), canvas re-encode strips embedded payloads/metadata.
- Filenames sanitized + short random suffix.

## Sensitive playlist directives

Directives that may carry credentials, cookies or DRM configuration (`#EXTVLCOPT`,
`#KODIPROP`, `#EXT-X-KEY`, `#EXT-X-SESSION-KEY`, option lines containing
referrer/user-agent/authorization/cookie/drm/license keys) are **flagged and dropped** on
import — never propagated into the library.

## Dependency & platform notes

- `npm audit` findings are reviewed, never auto-forced.
- Content-Security-Policy in `index.html`: `default-src 'self'`, `connect-src` allows GitHub
  API and arbitrary http(s) (needed to probe/preview streams). `object-src 'none'`.
- HTTPS page → HTTP stream will be **mixed-content blocked** by the browser; such streams are
  reported as "unsupported", not "offline".
- GitHub Pages is static hosting — it provides no server-side authentication for the public
  files; the admin token only gates *writes* to the repo through the GitHub API.

## Remaining limitations

- Read-only mode loads bundled data; a determined user could edit client-side, but they still
  cannot publish without a valid token — GitHub enforces the actual permission.
- Rate limits: unauthenticated reads share the 60/h IP budget; authenticated calls are 5000/h.
- A token leak while a session is open is indistinguishable from the admin. Revoke the PAT in
  GitHub settings to invalidate.

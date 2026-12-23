# indplaylist-publish — publish proxy worker

A tiny Cloudflare Worker that lets the site publish playlist changes with a
**shared passphrase** instead of a GitHub personal access token. The worker
holds the PAT as a secret and only allows writes to playlist data paths —
it cannot modify code, workflow files, or secrets.

Free tier: 100,000 requests/day — far beyond anything this app needs.

## One-time setup (about 10 minutes)

### 1. Create a free Cloudflare account

Sign up at https://dash.cloudflare.com (no payment method needed for Workers free tier).

### 2. Install wrangler and log in

```bash
npm install -g wrangler
wrangler login          # opens browser to authorize
```

### 3. Create a fine-grained GitHub token for the worker

GitHub → Settings → Developer settings → Personal access tokens →
Fine-grained tokens → New token:

- Repository access: **Only select repositories → shihan84/indplaylist**
- Permissions: **Contents: Read and write** (that's it)

### 4. Set the secrets

```bash
cd worker
wrangler secret put GITHUB_TOKEN        # paste the PAT
wrangler secret put PUBLISH_PASSPHRASE  # type your chosen passphrase
```

### 5. Deploy

```bash
wrangler deploy
```

Output shows your URL, e.g. `https://indplaylist-publish.<you>.workers.dev`.
Verify: `curl https://indplaylist-publish.<you>.workers.dev/health` → `{"ok":true}`

### 6. Point the app at it

Either:
- In the app: **Settings → Repository → Publish proxy endpoint** → paste the URL
  → Save & Publish once (with your PAT) so it's baked into `settings.json`, or
- At publish time: the passphrase dialog has an endpoint field — enter it once;
  it's remembered on that device (it's configuration, not a secret).

## Security model

| Layer | Protection |
|---|---|
| Passphrase | Timing-safe compare; kept in app memory only; never written to the repo |
| Path allowlist | Only `public/data/*.json`, `public/playlist.m3u8`, `public/playlists/**`, `public/logos/**` — code/workflows/secrets can never be written |
| Non-force commits | `force: false` — history is never rewritten |
| Conflict check | Optional `baseSha` — rejects publish if the remote moved |
| Rate limit | 10 publishes/minute per IP (best effort) + payload caps |
| CORS | Locked to `https://shihan84.github.io` + localhost for dev |

If the passphrase leaks: worst case is junk channels/logos in `public/` —
recoverable by reverting the commit. Rotate it anytime with
`wrangler secret put PUBLISH_PASSPHRASE`.

## Endpoints

- `POST /publish` — headers: `X-Publish-Key`, JSON body `{files, deletions, commitMessage, baseSha?}`
- `GET /health` — liveness check

# DEPLOYMENT_GUIDE.md

## One-time GitHub Pages setup

The deploy workflow publishes `dist/` via the official GitHub Pages actions. Before the first
push to `main`, a repository admin must enable Pages:

1. Open `https://github.com/shihan84/indplaylist/settings/pages`.
2. **Source → GitHub Actions** (not "Deploy from a branch").
3. Save. No other settings needed — the workflow supplies the artifact.

Then push to `main` (or run the `Deploy to GitHub Pages` workflow manually). The site will be
available at `https://shihan84.github.io/indplaylist/`.

## Creating the admin token (fine-grained PAT)

1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens**
   → Generate new token.
2. Resource owner: `shihan84`. Repository access: **Only select repositories → indplaylist**.
3. Permissions: **Contents: Read and write** (Metadata read is implicit). Optional:
   **Actions: Read** for deployment monitoring.
4. Set an expiration you are comfortable with; store the token in a password manager.
5. Paste it into the app login screen when prompted. It stays in browser memory only.

## Verifying a deployment

- `Actions` tab → `Deploy to GitHub Pages` run should be green.
- `https://shihan84.github.io/indplaylist/` loads the app.
- `https://shihan84.github.io/indplaylist/playlist.m3u` serves the master playlist.
- The app's GitHub History page shows the last commit; the Overview shows the last publish time.

## Optional: passphrase publishing (no PAT sign-in)

The `worker/` directory contains a Cloudflare Worker publish proxy. After deploying it
(see `worker/README.md`), set its URL under **Settings → Repository → Publish proxy
endpoint** — Save & Publish then works with a shared passphrase from any device,
no GitHub token needed in the browser.

## Recovery

- **Deploy workflow red**: read the failed step in Actions. Most common: Pages source not set
  to GitHub Actions, or `npm ci`/`vite build` failure — fix and re-run.
- **App can't sign in**: token expired/insufficient → regenerate with Contents: R/W on
  `shihan84/indplaylist`.
- **Conflict on publish**: someone/something else pushed to `main` (e.g. a CI commit). Use the
  conflict dialog — reload remote (draft is auto-snapshotted locally first) or publish anyway.
- **Corrupted data files**: `npm run validate:data` locally; restore from the Backup page or
  from GitHub History (restore creates a forward commit — history is never rewritten).
- **Pages serves stale content**: Pages caches briefly; check `data/publish-meta.json` vs the
  last commit SHA shown in History.

# IND IPTV Manager

A zero-infrastructure IPTV playlist management platform. The whole application is a static
web app hosted on **GitHub Pages**; the GitHub repository itself provides persistent storage,
version control and public hosting of the generated M3U playlists. No backend server, no
database, no paid service.

- **Repository:** `github.com/shihan84/indplaylist` (branch `main`)
- **Public playlist URL (after deployment):** `https://shihan84.github.io/indplaylist/playlist.m3u`
- **Admin UI:** `https://shihan84.github.io/indplaylist/` (or `npm run dev` locally)

## What it does

- Manage live-TV channels: add / edit / duplicate / delete / enable / disable / reorder.
- Upload channel logos (PNG/JPEG/WebP, auto-resized to ≤512 px) — stored in `public/logos/`.
- Organize channels into unlimited categories, countries and languages.
- Import existing `.m3u`/`.m3u8` playlists (file, paste, or CORS-accessible URL).
- Generate IPTV-compatible M3U playlists: master, per-category, per-language, per-country,
  and custom selections — published in a **single atomic Git commit** via the Git Data API.
- Preview authorized streams in a built-in HLS.js player and run on-demand stream diagnostics.
- Configure XMLTV EPG sources (`x-tvg-url` emitted into playlists).
- Browse commit history and restore content snapshots forward (no history rewriting).
- JSON/ZIP backup & restore through a draft.

## Requirements

- Node.js ≥ 18 (developed on v24), npm.
- For administration from the deployed site: either a **fine-grained GitHub personal access token**
  scoped to `shihan84/indplaylist` with **Contents: Read and write** (Metadata is implicit;
  Actions: Read enables deployment monitoring), **or** the optional publish proxy:
  a free Cloudflare Worker that accepts a shared passphrase and commits on your behalf.
  See [`worker/README.md`](worker/README.md) for the 10-minute setup. When a proxy
  endpoint is configured (Settings → Repository), Save & Publish works without a
  GitHub sign-in — the passphrase is kept in memory only and never stored in the repo.

## Local development

```bash
npm install
npm run dev          # http://localhost:5173/indplaylist/
```

Other commands:

```bash
npm run lint          # ESLint
npm run typecheck     # strict TypeScript
npm run test          # Vitest unit + integration tests
npm run test:e2e      # Playwright end-to-end tests (builds + previews dist/)
npm run build         # production build into dist/ (regenerates playlists)
npm run preview       # serve dist/ locally
npm run validate:data # schema-validate public/data/*.json
npm run generate:playlists  # regenerate public/*.m3u artifacts
```

## GitHub Pages setup (one-time)

See `DEPLOYMENT_GUIDE.md`. In short: enable **Settings → Pages → Source: GitHub Actions** on
the repository; the `deploy.yml` workflow then publishes `dist/` on every `main` push.

## Documentation

| File | Contents |
|------|----------|
| `ARCHITECTURE.md` | Module layout, data flow, publish pipeline |
| `DEPLOYMENT_GUIDE.md` | Pages enablement, token creation, recovery |
| `USER_GUIDE.md` | Nontechnical admin guide (desktop + mobile) |
| `SECURITY.md` | Threat model and limitations |
| `IMPLEMENTATION_PLAN.md` | Milestones, decisions, acceptance status |
| `TEST_REPORT.md` | Measured test/verification results |
| `CHANGELOG.md` | Version history |

## Data model

All persistent content lives under `public/`:

```
public/
├── data/channels.json      # versioned channel library (schemaVersion envelope)
├── data/categories.json
├── data/settings.json
├── data/epg-sources.json
├── data/playlists.json     # custom playlist definitions
├── data/publish-meta.json  # last publication metadata
├── logos/                  # uploaded channel logos
├── playlists/{categories,languages,countries,custom}/*.m3u   # generated
├── playlist.m3u            # master playlist
└── playlist.m3u8           # same content, .m3u8 name
```

Only files under these managed paths are ever written by the app — never force-pushed.

## Security notes (short version)

- All committed channel URLs and metadata are **public**. Never store URLs with embedded
  credentials — the app rejects them.
- The admin token is kept in memory only and is wiped on logout/session timeout. It is never
  written to storage, files or URLs.
- Imported playlists are sanitized: directives carrying credentials/DRM/headers are rejected.
- See `SECURITY.md` for the full model and the inherent limitations of client-side-only auth.

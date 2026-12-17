# ARCHITECTURE.md

## Overview

```
Browser (static SPA on GitHub Pages / vite dev)
├── React UI (hash router)
│   ├── pages/            Overview, Channels, Add/Edit, Categories, Logos, Playlists,
│   │                     Import&Export, Monitor, EPG, History, Backup, Settings, Login
│   └── components/       ui/ (Radix-based primitives), layout/, channels/, player/, github/
├── zustand stores
│   ├── authStore         token (MEMORY ONLY), user, session timeout
│   ├── contentStore      draft library (channels/categories/settings/epg/playlists/logos),
│   │                     dirty tracking, localStorage draft snapshots
│   ├── publishStore      publish state machine (check→conflict?→commit→deploy status)
│   ├── monitorStore      stream diagnostics
│   └── uiStore, toastStore
└── services/
    ├── playlist/         generate.ts + parse.ts  (pure, shared with scripts/)
    ├── github/           client → auth / repo / gitdata / publish (Git Data API)
    ├── images/           canvas resize & validation
    ├── monitor/          on-demand stream probes
    ├── epg/              XMLTV parsing (DOMParser)
    ├── backup/           JSON/ZIP backup build & validate
    └── storage/          data-file (de)serialization, drafts

GitHub (persistent store)
└── repo shihan84/indplaylist @ main
    ├── public/data/*.json, public/logos/*, public/playlist*.m3u*, public/playlists/*
    └── .github/workflows/{ci,deploy}.yml  →  GitHub Pages
```

## Key design decisions

### GitHub as the only backend
All mutable state lives in `public/**` inside the repo. The app reads it through the GitHub
REST Contents API and writes it with the **Git Data API** (blobs → tree → commit → ref update)
so a whole "Save & Publish" lands as ONE commit. `GitHubPublishService.publish` refuses paths
outside `MANAGED_PREFIXES` and never force-pushes.

### Draft / saved / published separation
- **Draft**: `contentStore` working copy; every mutation marks `dirtySections` and snapshots
  to localStorage (crash recovery; no secrets).
- **Saved**: the commit produced by Save & Publish (`markPublished` records the new head SHA).
- **Published**: what Pages actually serves — tracked via Pages builds / workflow runs; the
  commit succeeding alone does NOT mean content is live.

`baseSha` records the remote head when the library was loaded. On publish, remote head is
re-fetched and managed paths diffed — a changed remote opens the conflict dialog
(reload remote / export draft / publish anyway as a normal merge-forward commit).

### Playlist engine
`services/playlist/generate.ts` and `parse.ts` are dependency-free pure functions used by
both the app and `scripts/generate-playlists.ts` (CI regenerates artifacts from data files).
Sorting: category `sortOrder`, then configured key (`sortOrder|name|channelNumber|category`).
Metadata fields are sanitized (quote/newline stripping); stream URLs are validated
(http/https/rtmp/rtsp, no whitespace, no embedded credentials); disabled channels and channels
in disabled categories are skipped.

### Auth & sessions
`validateToken` checks `/user`, repo accessibility and branch existence. The token is held in
a module-level closure (`getClient`) plus an in-memory zustand flag — never persisted. An
inactivity timer (`sessionTimeoutMinutes`, default 60) logs out automatically. Read-only
browse mode works without a token (local bundled data only).

### Performance
- Channel table: TanStack Table with pagination (default 50) and memoized filtering.
- Grid view capped at 200 rendered cards; logos `loading="lazy"`.
- hls.js and jszip are dynamic-imported; vendor/table/forms split via `manualChunks`.
- GitHub calls are batched (`Promise.all`) on load and avoided elsewhere.

### Error model
`GitHubApiError.kind` ∈ {unauthorized, forbidden, not-found, rate-limited, conflict,
validation, network, unknown} — UI surfaces precise causes. Playback errors are classified
(network/manifest/codec/cors/auth/mixed-content/protocol/unknown) with the caveat that
browser limits never prove a stream offline.

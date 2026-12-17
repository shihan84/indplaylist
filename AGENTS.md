# AGENTS.md — IND IPTV Manager engineering rules

## Project
GitHub-backed IPTV playlist CMS. React + TypeScript (strict) + Vite, base path `/indplaylist/`,
hash routing (`createHashRouter`). GitHub is the only persistent store (Git Data API, atomic
commits — never force-push). No backend server, no external database.

## Hard rules
- The GitHub token lives ONLY in `authStore` memory (`useAuthStore.token`, `getClient()`).
  Never persist it (no localStorage, no files, no URLs, no logs). Draft data (no secrets) may
  persist via `src/services/storage/drafts.ts`.
- Only write repo paths under `MANAGED_PREFIXES` (`src/services/storage/dataFiles.ts`).
  `GitHubPublishService.publish` enforces this — do not bypass.
- Ref updates must be non-force (`updateBranchRef` uses `force: false`).
- Everything external is untrusted: M3U text, URLs, filenames, API responses. Use
  `src/utils/sanitize.ts`. Never `dangerouslySetInnerHTML`.
- Do not add real IPTV streams: production data files stay empty; fixtures live in `tests/fixtures`.
- Do not scrape/download broadcaster logos; uploads are user-owned assets only.
- No `npm audit fix --force`. No new deps without checking necessity and license.

## Structure
- `src/schemas/` — Zod schemas + `migrations.ts` (CURRENT_SCHEMA_VERSION envelope).
- `src/services/playlist/` — pure M3U generate/parse; shared by app and `scripts/`.
- `src/services/github/` — client/auth/repo/gitdata/publish; errors normalized in `errors.ts`.
- `src/stores/` — zustand: auth, content (draft library + dirty tracking), publish, monitor, ui, toast.
- `scripts/` — tsx scripts run in CI (`validate-data`, `generate-playlists`).

## Commands
```bash
npm install
npm run dev          # dev server (base /indplaylist/)
npm run lint         # eslint, --max-warnings 0
npm run typecheck    # tsc -b --force
npm run test         # vitest unit + integration
npm run test:e2e     # playwright (builds + previews automatically)
npm run build        # tsc -b && vite build && generate-playlists
npm run preview      # serve dist/
npm run validate:data
npm run generate:playlists
```

## Conventions
- Compact code; follow existing style (2-space, double quotes, semicolons — prettier enforced).
- Design tokens are CSS vars in `src/styles/globals.css` (`.dark` class on `<html>`).
- UI primitives in `src/components/ui/` are shadcn-style (Radix + cva); prefer reusing them.
- Tests: `tests/unit`, `tests/integration` (mocked fetch), `tests/e2e` (mock api.github.com via
  Playwright route interception).

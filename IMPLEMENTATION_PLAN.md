# IMPLEMENTATION_PLAN.md — IND IPTV Manager v1.0

Repository: github.com/shihan84/indplaylist (branch `main`), Vite base `/indplaylist/`.

## Milestones and acceptance criteria

| # | Milestone | Acceptance criteria | Status |
|---|-----------|--------------------|--------|
| M1 | Foundation | `npm run dev` boots; routing/nav/theme work; strict TS clean | DONE |
| M2 | Core CMS | Channel CRUD + filters + bulk ops + categories reorder/merge/delete-guard | DONE |
| M3 | Playlist engine | M3U gen deterministic + unit-tested; import wizard w/ dup policies; exports | DONE |
| M4 | GitHub persistence | Token validation; Git Data atomic publish; conflict detection; history | DONE (mocked e2e) |
| M5 | Media | HLS preview w/ error classes; on-demand monitor; EPG config; logo pipeline | DONE |
| M6 | Admin | Settings; backup/restore draft; publish status | DONE |
| M7 | Production readiness | lint/typecheck/test/build green; CI+deploy workflows; perf & security review | DONE |
| M8 | Acceptance | e2e pass; docs complete; local commit; STOP before remote push | IN PROGRESS |

## Verified vs. pending acceptance
- Verified locally: all unit/integration tests (51), production build, data validation.
- Pending real-world acceptance (needs user token + Pages enablement): live Save & Publish,
  real stream preview, Pages deployment. See DEPLOYMENT_GUIDE.md.

## Key decisions
- HashRouter for GitHub Pages refresh-safety.
- Tailwind v3 + hand-ported shadcn-style primitives (Radix) — no CLI dependency.
- React 18 + Vite 5 + Vitest 2: mutually stable.
- Token: in-memory zustand only; session timeout = settings.preferences.sessionTimeoutMinutes.
- Publish = single git-data commit (blobs→tree→commit→non-force ref) over managed paths only.
- Drafts auto-snapshot to localStorage on every dirty mark (no secrets).
- Logo pipeline: canvas resize (≤512px default), webp/png/jpg only, SVG rejected.
- Stream monitor: on-demand only, ≤3 concurrent, results honestly classified
  (browser CORS ≠ stream down).
- hls.js and jszip code-split via dynamic import.

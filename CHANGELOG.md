# CHANGELOG

## [1.0.0] — 2026-12-17

Initial release.

- Full channel CMS: CRUD, filters, bulk ops, reorder, duplicate-URL cleanup.
- Category management with drag reorder, merge, guarded delete.
- Logo pipeline: upload/resize/reuse/library/orphan detection.
- M3U engine: deterministic generation (master/m3u8/category/language/country/custom),
  sanitizing parser, import wizard with duplicate policies, M3U/JSON/CSV exports.
- GitHub persistence: PAT auth (memory-only), Git Data API atomic publish, conflict
  detection, commit history, forward content restore.
- Media: HLS.js preview (code-split), on-demand stream diagnostics, EPG source config.
- Backup/restore (JSON + ZIP), settings, dark/light theme, responsive layout.
- CI + GitHub Pages deploy workflows; unit/integration/e2e tests.

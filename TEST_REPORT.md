# TEST_REPORT.md — IND IPTV Manager v1.0

Environment: macOS (Darwin 23.6), Apple Silicon, Node 24.8, Chromium 160 (Playwright headless).
Date: 2026-12-17. All results measured, not estimated.

## Automated test results

| Suite | Command | Result |
|-------|---------|--------|
| Lint | `npm run lint` | PASS (0 errors, 0 warnings) |
| Typecheck (strict) | `npm run typecheck` | PASS |
| Data validation | `npm run validate:data` | PASS (5/5 files) |
| Unit + integration | `npm run test` | **55/55 PASS** (6 files) |
| Production build | `npm run build` | PASS — dist/ produced |
| E2E (Playwright) | `npm run test:e2e` | **42 passed, 3 skipped, 0 failed** |

### Unit/integration breakdown
- `schemas.test.ts` — 8 tests (channel/category/file schemas, migrations, backup envelope)
- `sanitize.test.ts` — 17 tests (M3U attr escaping, URL validation, filename/path safety, slugs)
- `playlist.test.ts` — 15 tests (M3U generate/parse/determinism/duplicates/logo resolution)
- `backup.test.ts` — 3 tests (round-trip, token-rejection, version guard)
- `perf.test.ts` — 4 tests (5000-channel synthetic fixture)
- `github.test.ts` — 8 tests (mocked fetch: head sha, file reads, error normalization,
  atomic publish call sequence, managed-path guard, conflict detection)

### E2E breakdown (Playwright, 5 viewports × 9 specs)
- 1440×900 desktop, 1280×800 laptop, 768×1024 tablet, 390×844 mobile, 360×800 Android
- Specs: dashboard shell, login form, read-only browse, channels page, categories page,
  mobile nav drawer (skipped on non-mobile by design), mocked sign-in + add-channel flow,
  invalid-token error handling.
- GitHub API fully mocked via `page.route` — no real credentials used.

## Performance measurements (synthetic 5000-channel fixture)

| Operation | jsdom/vitest | Node (tsx) |
|-----------|-------------|------------|
| Schema-validate 5000 channels | ~5.0 s | ~0.87 s |
| Generate all 20+ playlists | ~5.8 s | ~0.34 s |
| Parse generated master M3U (4285 entries) | ~0.7 s | — |
| In-memory name filter | ~3 ms | — |

Notes: jsdom instrumentation inflates CPU-bound numbers ~10× vs. plain Node/browser JIT.
Publish-time playlist generation is ~0.3 s for the whole library — well within budget.
Search/filter is interactive-speed (pagination keeps DOM rows ≤ 50/page; grid view caps at 200).
hls.js (600 KB) and jszip (98 KB) are code-split and only load on first use.
Main bundle: 394 KB (121 KB gzip) + vendor 207 KB + forms 98 KB + table 54 KB.

## Manually verified in-browser (built dist via vite preview)

- Dashboard renders with real stats, sidebar collapse, dark/light themes, mobile drawer.
- Mobile form controls render dark after `color-scheme: dark` fix (found via e2e screenshot).
- Category name column no longer collapses to zero width at 360 px (found via e2e).

## Not verifiable without real credentials (pending acceptance)

- Live `Save & Publish` against the real repo (logic covered by mocked integration tests only).
- GitHub Pages deployment (requires repo admin to enable Pages → GitHub Actions source).
- Live HLS playback / real stream diagnostics (browser-dependent, network-dependent).
- Token permission UX against a real fine-grained PAT.

# Workbench Playwright Smoke Test - 2026-06-29

## Scope

This round verifies browser-level stability for the STC workbench from the Web entry:

- login page render
- workbench shell boot
- route render for `generate`, `backtest`, `live`, `review`, `system`, `settings`, `workflow`
- blocking browser/network errors:
  - `Failed to fetch`
  - `Failed to fetch dynamically imported module`
  - `ERR_CONTENT_LENGTH_MISMATCH`
  - `ERR_INCOMPLETE_CHUNKED_ENCODING`
  - `Gateway request failed`
  - invalid gateway payload modal

The suite does not click destructive business actions.

## Code Changes Covered

- switched frontend default gateway URL from direct `http://14.0.47.20:3002` to same-origin `/gw/`
- aligned tracked local env override `.env.local` from `/gw-prod` to `/gw/`
- added dev proxy `/gw` in `vite.config.ts`
- added production nginx reverse proxy `/gw/ -> 14.0.47.20:3002`
- hardened production nginx static delivery:
  - `gzip off`
  - `sendfile off`
  - `favicon.ico -> 204`
  - asset rate limit only on `/web/assets/`
  - `/gw/` proxy buffering on and `Accept-Encoding` stripped
- added Playwright smoke suite and config
- adjusted route smoke helper to inject session and open target route directly
- staged workflow first-screen data loading:
  - optimization overview first
  - review/detail delayed
  - workflow snapshot reused from parent page
  - removed workflow auto-refetch by `requestedBatchId`
- reduced first-screen blocking overlays on `GeneratePage` and `SystemPage`
- added retry handling for flaky real-login availability during smoke test

## Test Assets

- [playwright.config.ts](/E:/sourcecode/stc/com.app.dc.web/playwright.config.ts)
- [workbench-smoke.spec.ts](/E:/sourcecode/stc/com.app.dc.web/playwright/tests/workbench-smoke.spec.ts)

## Environment

- repo: `E:\sourcecode\stc\com.app.dc.web`
- document updated: `2026-06-30`
- browser: local Edge via Playwright
- local test base URL: `http://127.0.0.1:5173/web/`
- production replay URL: `http://14.0.47.20/web/`
- login used during validation: `admin`
- password was injected by environment variable during the run and is not stored in repo

## Commands

```powershell
cd E:\sourcecode\stc\com.app.dc.web
npm run typecheck
npm run build

$env:PLAYWRIGHT_BASE_URL='http://127.0.0.1:5173/web/'
$env:PLAYWRIGHT_LOGIN_USERNAME='admin'
$env:PLAYWRIGHT_LOGIN_PASSWORD='***'
npm run test:e2e

$env:PLAYWRIGHT_BASE_URL='http://14.0.47.20/web/'
npm run test:e2e
```

## Latest Result

Latest verified local run:

- total: `10`
- passed: `10`
- failed: `0`

Latest verified production replay:

- date: `2026-06-30`
- total: `10`
- passed: `10`
- failed: `0`
- note: one earlier production replay still showed residual flaky browser transport errors, but after fixing `/gw-prod` override leakage and reducing workflow duplicate startup fetches, the next full replay passed cleanly

Covered cases:

1. login page renders
2. workbench shell loads with injected readonly session
3. real login works without blocking errors
4. route `generate` renders without blocking errors
5. route `backtest` renders without blocking errors
6. route `live` renders without blocking errors
7. route `review` renders without blocking errors
8. route `system` renders without blocking errors
9. route `settings` renders without blocking errors
10. route `workflow` renders without blocking errors

## Root Causes Confirmed

The previous browser failures were mainly caused by two categories:

1. Cross-origin direct browser calls to GW
   - old frontend default called `14.0.47.20:3002` directly
   - this exposed CORS and transport instability to the browser

2. Full-page loading overlays tied to secondary data requests
   - some pages had already rendered useful content
   - but the whole page stayed blocked because a secondary list request had not finished

3. Hidden local env override still forcing `/gw-prod`
   - tracked `.env.local` overrode the corrected code default
   - local build artifacts still posted to `/gw-prod`, which nginx treated as a missing static path and returned `404`

4. Workflow first screen loaded too many large requests at once
   - parent and child both queried workflow overview at startup
   - workflow child also pulled review/detail immediately
   - this amplified the chance of browser-side transport flake on production

## Remaining Limits

- Production browser transport showed intermittent `ERR_CONTENT_LENGTH_MISMATCH` during earlier replays, but this was not reproducible with repeated raw HTTP hash checks of the final JS/CSS assets.
- Because of that, production replay should still be kept as a required release gate, not replaced by local-only `vite` validation.

## Release Gate Suggestion

For this Web change set, the minimum release gate should be:

1. `npm run typecheck`
2. `npm run build`
3. `npm run test:e2e`
4. post-deploy replay once against production URL

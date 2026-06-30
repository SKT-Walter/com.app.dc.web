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
- changed workflow detail panel to on-demand load instead of auto-query on first paint
- reduced first-screen blocking overlays on `GeneratePage` and `SystemPage`
- added retry handling for flaky real-login availability during smoke test
- split web bundle into `vendor/state/chart/workflow` chunks and disabled CSS code split to reduce cold-start asset request count
- hardened nginx static response handling with `keepalive_timeout 0`, `keepalive_requests 1`, `etag off`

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

$env:PLAYWRIGHT_BASE_URL='http://14.0.47.20/web/'
$env:PLAYWRIGHT_REPEAT_COUNT='10'
$env:PLAYWRIGHT_REPEAT_DELAY_MS='3000'
npm run test:e2e:repeat
```

## Continuous Validation

For release and post-release observation, use the repeat runner:

- script: [scripts/workbench-smoke-repeat.mjs](/E:/sourcecode/stc/com.app.dc.web/scripts/workbench-smoke-repeat.mjs)
- npm command: `npm run test:e2e:repeat`
- summary output: `playwright-report/repeat-summary.json`

Recommended production replay windows:

1. `10` cold-load repeats right after deploy
2. `10` repeats after the service has been stable for `30` to `60` minutes
3. optional scheduled replay every `6` to `12` hours during observation

Recommended gates:

- `0/10` failures for the immediate post-deploy replay
- no `Failed to fetch`, `ERR_CONTENT_LENGTH_MISMATCH`, or dynamic import failures
- if failures reappear, keep the summary JSON with timestamp and compare by route

## Latest Result

Latest verified local run:

- total: `10`
- passed: `10`
- failed: `0`

Latest verified production replay with current fixes:

- date: `2026-06-30`
- total: `10`
- best single full replay: `10/10 passed`
- repeated isolated workflow replay: `4/4 passed`
- repeated asset keep-alive stress: `20/20 passed`
- repeated cold full-suite replay: still intermittent failures remain
- note: the current production system is much better than the first failing baseline, but it is not yet fully stable under repeated fresh-page cold-load stress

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

5. Static asset delivery could be truncated under repeated cold page loads
   - confirmed by Playwright CDP and Node keep-alive reproduction
   - browser/network failures were not limited to `/gw/`
   - concrete reproduced case:
     - response `200`
     - `Content-Length` advertised `15851`
     - actual received bytes `14511`
     - asset aborted mid-stream
   - one reproducible failing asset before CSS merge was:
     - `assets/workflow-vendor-BZV40eAE.css`
   - after merging CSS into a single file and reducing workflow first-screen requests, failure frequency dropped, but cold full-suite replays can still hit residual truncation

## Remaining Limits

- Production browser transport still shows intermittent `ERR_CONTENT_LENGTH_MISMATCH` under repeated full cold-load Playwright replays, even after the current fixes.
- The residual issue is now narrowed to static asset delivery under bursty fresh-page loading, not normal GW business APIs.
- Raw single-request hash checks can pass while keep-alive / repeated browser-style loading still fails, so release validation must include browser replay rather than only `curl` or `vite build`.
- Real-user impact is likely lower than the worst-case smoke loop because ordinary usage reuses one loaded session instead of force-reloading the whole app across many fresh pages, but this is still an infra-quality gap.

## Release Gate Suggestion

For this Web change set, the minimum release gate should be:

1. `npm run typecheck`
2. `npm run build`
3. targeted route replay for `workflow`
4. post-deploy asset keep-alive stress replay
5. post-deploy full Playwright replay against production URL

## Current Conclusion

- Functional/browser baseline: passed
- Workflow first-screen over-fetch regression: fixed
- `/gw-prod` wrong-path regression: fixed
- Production static delivery robustness: improved but not fully closed
- Current status for production:
  - acceptable for continued controlled use and further observation
  - not yet strong enough to claim "cold-start browser delivery is completely stable under repeated fresh-page stress"

## 2026-06-30 Follow-up

Additional findings from the June 30 production replay:

1. `backtest` page default query empty-state was partly caused by date authority mismatch
   - browser default date was already `2026-06-30`
   - production API still returned server date `2026-06-29`
   - the page opened with a future query range and showed empty rows until manually corrected
   - this was fixed in the page code and covered by a dedicated Playwright regression

2. Public web delivery is still intermittently unstable at the transport layer
   - repeated Playwright runs against `http://14.0.47.20/web/` still reproduced:
     - `ERR_CONTENT_LENGTH_MISMATCH`
     - `page.goto ... ERR_HTTP_RESPONSE_CODE_FAILURE`
   - direct repeated fetches to public routes and static assets also reproduced intermittent low-level termination:
     - html route fetches: occasional `TypeError: fetch failed`
     - asset fetches: occasional `TypeError: terminated`
   - this means the remaining production problem is still below business-page logic

3. Container-side deploy/restart hardening was added for the next release
   - `dc-quant-deploy/compose.yaml`
     - raised `dc-web` `nofile` ulimit to `65535`
     - added `tmpfs` mounts for nginx temp/runtime dirs
     - added container healthcheck for `/healthz` and `/web/`
   - `dc-quant-deploy/restart-service.sh`
     - web restart validation now fetches `/web/` and all referenced `/web/assets/*`
     - validation runs three rounds and fails fast on incomplete reads
   - `deploy_web_image_flow.ps1`
     - post-deploy public verification now downloads the real public index and all referenced assets for multiple rounds

Current judgment after this follow-up:

- backtest page query correctness: fixed in code
- production public web delivery: still not fully closed in the currently running environment
- next required step:
  - release the compose/restart/deploy hardening
  - then rerun production Playwright and public asset replay to confirm whether the residual truncation rate drops

## 2026-06-30 Second Follow-up

Additional hardening completed after the first June 30 replay:

1. Reduced first-screen static asset concurrency again
   - removed manual vendor chunk splitting in `vite.config.ts`
   - disabled module preload generation
   - forced a single JS application bundle plus one CSS file
   - goal: lower the chance of browser cold-start transport truncation on `14.0.47.20`

2. Removed the blocking workflow full-page loading overlay
   - `WorkflowPage` now relies on inline loading states instead of a page-covering overlay
   - this avoids the route looking "stuck" while overview data is still arriving

3. Fixed `restart-service.sh` web validation cleanup
   - the new asset-validation logic worked, but the script could still end with:
     - `tmp_dir: unbound variable`
   - cleanup was hardened so the restart result is not falsely reported as failed after a successful `dc-web` recreate

Verification after these changes:

- local preview smoke on `http://127.0.0.1:4173/web/`: `11/11 passed`
- production container after manual `web` recreate:
  - `dc-web` health: `healthy`
  - `nofile` ulimit: `65535`
  - nginx runtime `ulimit -n`: `65535`
- server-local curl replay:
  - `127.0.0.1/web/`: `15/15`
  - `14.0.47.20/web/`: `15/15`
  - sampled public assets: `15/15`

At the same time, local-to-production browser replay from this workstation still reproduced intermittent cold-start transport failures, so the public-path browser issue should be considered improved but not yet conclusively eliminated until the new web bundle is deployed and replayed on production.

## 2026-06-30 Final Verification

Final root-cause confirmation on production:

1. The remaining transport failure was caused by overly aggressive nginx static-delivery settings
   - previous production config used:
     - `sendfile off`
     - `keepalive_timeout 0`
     - `keepalive_requests 1`
     - `etag off`
   - under Windows browser / Node / `curl.exe` replay, this produced reproducible truncation:
     - `curl: (18) transfer closed with ... bytes remaining to read`
     - `ERR_CONTENT_LENGTH_MISMATCH`
     - `TypeError: terminated`

2. After restoring safer delivery settings, the issue cleared
   - final effective production config:
     - `sendfile on`
     - `keepalive_timeout 65`
     - `keepalive_requests 1000`
     - `etag on`

3. Production verification after the config change
   - Windows `curl.exe`
     - `/web/`: `20/20`
     - `/web/assets/index-BJNL6ZGa.js`: `20/20`
     - `/web/assets/style-BPpshJh0.css`: `20/20`
   - Node fetch replay
     - `/web/`, `/web/generate`, `/web/backtest`, `/web/workflow`: `20/20`
     - both first-screen assets: `20/20`
   - Playwright against `http://14.0.47.20/web/`
     - full suite: `11/11 passed`

Final judgment:

- backtest date mismatch: fixed
- workflow blocking first-screen overlay: removed
- web static delivery: closed in the current production replay
- current status: production browser entry is stable enough for normal use and automated smoke replay

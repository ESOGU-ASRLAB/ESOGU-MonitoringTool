# Phase 5.1 Performance Evidence

- `reference/` — Original full-factory headed Chrome baseline runs (`3b504ee`).
- `isolation/` — Stage 1 single-change controls on baseline.
- `candidate/`, `tuned/`, `release/`, `final/` — Stage 1 iterative recovery runs (`ca28581`, `fee4ade`, `ca73af7`, `a48ddea`).
- `isolation-stage2/` — Stage 2 controlled single-change A/B isolation on `a48ddea` proving the `RectAreaLight` (`-18.0 ms` GPU), hidden server-cabinet `<pointLight>` (`-10.0 ms` GPU), and `clearcoat` (`-8.6 ms` GPU) bottlenecks.
- `stage2/` — Final Stage 2 headed Chrome benchmarks at `1920 × 1080` and `2250 × 958` (`default`/Balanced, `performance`, `quality-performance`, and `engineering` X-Ray+Wireframe+Section).
- `stage2-scenarios/` — Full 16-scenario validation (`startup`, `default`, `walking`, `controls`, `monitoring`, `inspection`, `assets`, `history`, `copilot`, `tour`, `telemetry`, `high`, `ultra`, `quality-high`, `quality-ultra`, `quality-balanced`). Raw Chrome DevTools `.trace.json.gz` dumps are generated locally via `RUNTIME_TRACE=1` and gitignored to keep repository history compact; their metrics are summarized in `trace-summary.json` and `docs/platform-phase-5.1-performance.md`.
- `stage2-extended/` — Continuous 10-minute stability session across all 12 interactive workflows (`30,879` frames, 12/12 passed, memory/resource stability).
- `stage2-screenshots/` — Visual verification PNGs across Balanced, Performance, High, Ultra, Monitoring close-up, and Engineering X-Ray.
- `recorded-reference/`, `recorded-final/`, `recorded-stage2/` — Matched 30-second Chrome tab WebM recordings (`4.46 FPS` baseline → `15.48 FPS` Stage 1 → `56.92 FPS` Stage 2).
- `client-jest.txt`, `test-results.txt`, `browser-regression.txt` — Final 134/134 automated test logs, layout/palette checks, and Desktop/Mobile/WebXR regression logs.
- `cad-tier-bounds.json`, `trace-summary.json` — Geometry tier bounds inventory and trace summary metadata.
- Full engineering report: [`docs/platform-phase-5.1-performance.md`](../../docs/platform-phase-5.1-performance.md).

## Running the Profiler

```powershell
$env:PLATFORM_PLAYWRIGHT = '<path-to-playwright>'
$env:PLATFORM_BROWSER = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:RUNTIME_TRACE = '1'
node scripts/profile-runtime.cjs client/build artifacts/platform-phase-5.1/new-run default performance
```

Defaults are two 30-second samples per profile at `1920x1080` and `2250x958`. Configure `RUNTIME_SIZES`, `RUNTIME_SECONDS`, `RUNTIME_RUNS`, `RUNTIME_VIDEO`, and `RUNTIME_ISOLATION` as needed.

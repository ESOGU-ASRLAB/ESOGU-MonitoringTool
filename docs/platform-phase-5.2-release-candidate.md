# MATISSE Phase 5.2 release candidate

Phase 5.2 starts from `56b97c1` on `platform/critical-performance-recovery`, with the Phase 5.1 implementation at `b22277c` and the History toolbar change at `af7b171`. The factory assets, animation, lighting, rendering profiles, and workflows are carried forward. The production UI change labels High and Ultra as GPU intensive in English and Turkish.

- [Release candidate validation report](../artifacts/platform-phase-5.2/validation-report.md)
- [Requirement traceability matrix](../artifacts/platform-phase-5.2/traceability-matrix.md)
- [Phase 5.1 engineering report](platform-phase-5.1-performance.md)
- [Version-controlled performance budget](../scripts/performance-budget.json)

## Run the performance checks

Build from the repository root. Set `PLATFORM_PLAYWRIGHT` to an absolute path to a local Playwright or playwright-core installation if Playwright is outside `client/node_modules`. The runner uses installed headed Chrome. Set `PLATFORM_BROWSER` if Chrome is installed at a custom path.

```powershell
# Optional setup when an existing Playwright installation is unavailable.
npm.cmd install --prefix .tmp/phase52/playwright --no-save playwright-core@1.62.1
$env:PLATFORM_PLAYWRIGHT = (Resolve-Path .tmp/phase52/playwright/node_modules/playwright-core).Path
$env:PLATFORM_BROWSER = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
```

```powershell
$env:CI = 'true'
npm.cmd --prefix client run build

node scripts/profile-runtime.cjs --preset smoke
node scripts/profile-runtime.cjs --preset desktop --require-baseline
node scripts/profile-runtime.cjs --preset engineering
node scripts/profile-runtime.cjs --preset copilot
node scripts/profile-runtime.cjs --preset extended --size 1920x1080
node scripts/profile-runtime.cjs --preset performance
```

Each command supports `--size 1920x1080` and `--size 2250x958`. Omit `--size` to run both. Smoke uses one 8-second capture per viewport and validates startup and scene limits. Desktop, Performance, and Engineering use three 30-second captures per viewport. Copilot uses three 20-second captures after the offline answer opens. Extended uses one 600-second sequence per selected viewport, including High and Ultra and the return to Balanced.

Use a foreground browser on AC power under the same display and power settings as the comparison baseline. Keep other GPU workloads idle and let the runner finish before running the deterministic browser suites. Open each capture's `regression.json` for the matched files, measured values, limits, and per-run breaches. Raw gzip captures, browser metadata and summaries go under `.tmp/phase52/` by default. `--output <new-directory>` selects a fresh evidence folder.

`--software` explicitly runs SwiftShader. Each result identifies hardware, software, or unknown rendering based on the active WebGL renderer. `--baseline <capture-directory>` uses a previously reviewed run set with `browser.json` and raw captures from the same preset, machine, and conditions. Capture known-good builds using `--build <known-good-production-directory>`. Keep baselines immutable and record their source revision, machine, power mode, and display settings. The built-in baseline points to the Phase 5.1 Intel Arc 140V artifacts. The 2250×958 Copilot and extended workflows have no recorded Phase 5.1 match.

### How a result is classified

The hardware comparison matches the Chrome version, renderer and driver, display resolution and estimated refresh rate, native DPR, viewport, normal route and animation settings, profile, scenario, and configured sample duration. New baselines also match CPU and OS metadata. Draw buffers and composer sizes can move during adaptive quality changes. The report records both dimensions and DPR and budgets peak buffer pixels for matched scenarios. The extended composer comparison requires a fresh reference capture that tracks composer changes across profiles and cameras.

A relative breach must exceed the worst matched baseline observation by its configured margin. The primary margins are 10% down for average and median FPS, 15% up for p95 frame time, and 10% up for draw calls. A breach across at least two runs and a majority of captures is a regression. One-off breaches and groups with only one candidate or baseline measurement remain provisional. The gate additionally budgets p99, shadow calls, GPU geometry and texture counts, React canvas commits, and frames over 100 ms per minute. Extended runs report the overall long-frame rate and separately gate the rate outside the scheduled High/Ultra cycle. A potential persistent increase is flagged when the lower envelopes of three post-warm-up windows rise by more than the configured limit. This is an observation over a fixed duration.

Structural limits apply on all renderers. One structural breach fails the group. An invalid capture or confirmed regression exits with code 1. `--require-baseline` also returns code 2 for provisional or unmatched groups. An unmatched capture still verifies the workflow and records all available metrics. Use `node --test scripts/performance-budget.test.cjs` to check the budget logic against the archived data.

### Browser functionality checks

Serve `client/build` as shown in the manual acceptance section. Run the browser checks in a separate shell with the Playwright and Chrome settings above.

```powershell
$env:PLATFORM_ORIGIN = 'http://127.0.0.1:4174'
$env:PLATFORM_CHECK_OUTPUT = '.tmp/phase52/browser'
$env:PLATFORM_HARDWARE = '1' # Windows D3D11
node scripts/platform-browser-check.cjs spatial phase5
node scripts/platform-browser-check.cjs mobile spatial phase5
node scripts/platform-browser-check.cjs xr spatial phase5
```

The functionality checks can also use their existing SwiftShader mode when `PLATFORM_HARDWARE` is unset. The benchmarks above provide performance evidence from the active renderer.

## Rendering complexity audit

| Area | Preserved Phase 5.1 behavior and Phase 5.2 check |
| --- | --- |
| Forward lights | The interior rig has up to five visible light objects. Ambient, hemisphere, and three directional lights include one shadow-casting key. The harness caps the count and permits zero visible PointLights, LTC RectAreaLights, and SpotLights. Emissive rack LEDs and shaft meshes carry the visual cues. |
| Shadows and workers | The key uses 1536 at 24 Hz in Balanced and 1024 at 20 Hz in Performance. The profiler budgets shadow-pass draw calls and records caster counts. Worker core silhouette parts retain shadows. Accessory shadow casters fail the harness check. |
| Materials | Robot, AGV, platform, and monitor clearcoat remain gated to High/Ultra. The default scene includes up to six clearcoat materials from existing finishes such as tinted bus glazing. The harness inventories material types and enforces the observed default clearcoat cap. |
| Dynamic textures | HallMonitor paints a 512×288 canvas on a 2,000 ms poll when visible and uploads only when displayed values change. Linear filtering skips mipmap generation. The harness checks monitor texture mipmap flags and the rate of version increments on surviving textures. Static canvas atlases can use mipmaps. |
| Batching and instancing | Fence posts, rails, and infill, ceiling services, rack interiors, and contact shadows keep their instanced draws. Cell dressing and cabinet frames/cables retain grouped geometry. Instance counts, geometry counts and complete-frame draw budgets expose expansion of these batches. |
| Skinned meshes | The opening desktop scene contains 70 visible skinned meshes, including 18 shadow-casting parts. The profiler reports both counts. Phase 5.1 limits worker shadow work to selected opaque silhouette meshes. |
| Engineering X-Ray | Overrides reuse one clone per source material, render front faces with depth writes and shadow casting disabled, and restore the original state when closed. The existing engineering effect test checks these details on standard and instanced meshes. |
| Allocations and React updates | Keep shared animation time, bounded fastening IK, memoized static geometry and scratch values on high-frequency paths. Live joint poses remain imperative. Small transient allocations still exist in interactive camera and worker paths. The profiler observes frame tails, heap behavior, and canvas commits for changes to these paths. |

Scene inventories are taken by Playwright in the benchmark harness. Production rendering contains no new instrumentation or scene traversal.

## Quality profiles

Balanced is the fresh desktop default. The user can explicitly select Performance, High, Ultra, or VR optimized. The page remembers that selection. Automatic resolution scaling adjusts Balanced's 3D raster size within its existing limits and leaves HTML at native browser resolution. The headset uses its existing VR profile.

On Phase 5.1's 60 Hz display, Balanced and Performance often submit at the same cadence. At 1920×1080 the archive records Balanced at 55.34–55.96 average FPS and 14.46–14.59 ms GPU median. Performance records 54.79–56.12 average FPS and 12.66–12.76 ms GPU median. Performance reduces the drawing buffer to 1344×756, disables the composer, and reduces shadow cost. The lower GPU time indicates more headroom even when the render loop is near the display cadence. The benchmark measures application frame intervals and timer-query GPU time. Measuring delivered frames requires compositor evidence. The visual settings remain as in Phase 5.1.

## Manual acceptance on the user's computer

Serve the verified `client/build` locally, then open `http://127.0.0.1:4174/` in ordinary Chrome with hardware acceleration enabled. Use a fresh profile or reset the stored quality selection to Balanced. Leave normal animation on. Run once at each target viewport that the display setup supports.

```powershell
python -m http.server 4174 --bind 127.0.0.1 --directory client/build
```

- [ ] Walk through the factory with WASD or arrow keys and stop near each cell.
- [ ] Rotate the camera continuously while walking, then pan and orbit from an overview.
- [ ] Watch robots animate in multiple cells, including while rotating the camera.
- [ ] Open the Bus inspection view and watch the gantry cycle. Walk up to the bus to exercise the detail transition.
- [ ] Pick a robot in the scene and find it through Asset Explorer. Check that details and camera focus respond.
- [ ] Open Engineering view. Measure two points, toggle Wireframe and X-Ray, enable a section plane, and return to the regular view.
- [ ] Open History, start the synthetic demo, scrub replay, open Analytics, and return to live mode.
- [ ] Open AI Copilot, ask about unavailable historical production data, and check the classification and cited evidence.
- [ ] Switch through Performance, Balanced, High, Ultra, and VR optimized. Return to Balanced. Note any lengthy freezes or recurring stalls separately from the brief measured transition hitch and slower High/Ultra cadence.
- [ ] Start, pause, resume, and exit Guided Tour. Resume walking and camera rotation.
- [ ] Confirm whether the original freezing recurs, and record the viewport, profile, and action if it does.

Manual acceptance remains pending until the user confirms these observations. The local static build uses the offline Copilot and synthetic History data. A live telemetry check requires an authorized API and data source.

## Rollback

Use the known-good Phase 5.1 commit `56b97c1` to rebuild and validate in a separate local worktree. The active branch and its working files stay available for comparison.

```powershell
git worktree add --detach ../ESOGU-MonitoringTool-phase51 56b97c1
Push-Location ../ESOGU-MonitoringTool-phase51
npm.cmd --prefix client ci
$env:CI = 'true'
npm.cmd --prefix client run build
python -m http.server 4175 --bind 127.0.0.1 --directory client/build
Pop-Location
```

Open `http://127.0.0.1:4175/` in a fresh browser context. Use the Phase 5.2 profiler with `--build ../ESOGU-MonitoringTool-phase51/client/build` to compare the rollback build under the same conditions.

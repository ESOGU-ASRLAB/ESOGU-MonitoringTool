# Phase 5.2 release candidate validation

Validation used the production build on Windows with the Balanced power plan on 30 November 2026. The headed runtime host exposed Intel Arc 140V through ANGLE D3D11, driver 32.0.101.8860, and Chrome 158.0.8127.37. The native display reported 1440×900 logical pixels, DPR 2 and an estimated 60 Hz refresh. The benchmark viewports were 1920×1080 and 2250×958.

## Phase 5.1 reference

| Reported measurement | Raw artifact result |
| --- | --- |
| Balanced 1920×1080, 55.96 average and 59.52 median FPS, 24.6 ms p95 | Verified in `stage2/1920x1080-default-2.json.gz`. Run 1 was 55.34 average and 59.88 median FPS with 26.0 ms p95. |
| Balanced 14.59 ms GPU median | Verified in run 2. Run 1 was 14.46 ms. |
| Balanced draw calls, 673 median, 779 mean, 957 max | Verified in run 2. Raw mean rounds from 778.69. |
| Engineering 55.62 average FPS | Verified in `stage2/1920x1080-engineering-2.json.gz`. Run 1 was 49.12 FPS with a 29.9 ms p95. The budget includes both runs. |
| Extended 51.47 average FPS | Verified in `stage2-extended/1920x1080-extended-1.json.gz`. It contains 30,879 measured intervals and 12 completed activities. |
| 134 passing automated tests | Confirmed in the archived client and script logs and rerun for Phase 5.2. |

The run-2 Balanced p99 was 30.7 ms. Run 1 had 52.4 ms p99 and four intervals over 100 ms. Run 2 had zero intervals over 100 ms. The wide 2250×958 Balanced run 1 peaked at 982 draws. The Phase 5.1 narrative quotes the run-2 value of 981. These observed variations inform gate thresholds and are retained in the references. [Phase 5.1 raw evidence index](../platform-phase-5.1/README.md)

## Phase 5.2 validation

| Check | Result |
| --- | --- |
| Existing automated tests | 134 passed. Client Jest 95, API and router 8, guide/indexer/cable-chain 27, inspection motion 4. |
| Performance budget logic | 5 tests passed. Coverage includes baseline variability, repeat breaches, renderer and display matching, structural limits, background invalidation and persistent growth. |
| Production build | `CI=true` CRA production build compiled successfully. Node reported the existing `fs.F_OK` dependency deprecation. |
| Layout | Pass. 0.41 m minimum roof-beam clearance, 3.01 m workcell clearance, and no workcell overlap. |
| Palette | Pass. All industrial palette rules held. |
| Desktop browser, `spatial phase5` | Pass. Walking, telemetry fixtures, asset selection, spatial tools, quality, History, graphics and audio, Copilot, translations, docs, and Guided Tour completed. Fence and cabinet instancing and warehouse contact shadows were verified. |
| Mobile browser, `mobile spatial phase5` | Pass at 390×844 for walking, camera, telemetry, assets, minimap, orthographic view, touch measurement in Walk, layout, i18n, History, graphics, and Copilot. |
| WebXR browser, `xr spatial phase5` | Pass. The Meta Quest 3 emulator entered and exited XR and verified engineering restoration, the headset rendering profile, and VR subsystems. |
| Headed smoke, both viewports | Pass. Balanced started on `/` with a normal continuous frame loop, default animation and viewport-sized canvas CSS. Actual buffers were 1920×1080 and 2250×958, both at canvas DPR 1. |

The candidate uses the original build entry points. Benchmarks inject profiler code through the Playwright context and have no production imports. Browser fixture checks use their existing explicit LOD, reduced motion, and XR emulation settings. Production smoke used a fresh context at the normal numeric loopback origin and verified the test XR store was absent.

The first desktop and mobile browser attempts still saw the opening camera pose after the Overview control changed. The browser harness now yields a browser frame before stepping and waits for the camera transition to appear. Both opening checks passed on rerun.

The expanded mobile run verifies the orthographic camera independently of touch measurement. The initial fixed points in the portrait orthographic view missed the model. The rerun switched back to Walk and tapped two exposed canvas points that reached the hall floor.

### Headed hardware captures

| Workflow and viewport | Average FPS | p95 and p99 frame interval | Result against archived Phase 5.1 |
| --- | --- | --- | --- |
| Desktop 1920×1080 | 53.25–53.88 | 27.7–30.5 ms p95, 35.1–41.2 ms p99 | Provisional. One p95 exceeded 29.9 ms. |
| Desktop 2250×958 | 53.76–56.15 | 22.3–26.3 ms p95, 28.9–39.4 ms p99 | Provisional. One p99 and its three intervals over 100 ms exceeded their budgets. |
| Performance 1920×1080 | 58.11–59.38 | 20.4–21.9 ms p95, 24.0–27.3 ms p99 | Passed the archived budget. The 1344×756 WebGL buffer used DPR 0.7 and the HTML canvas remained 1920×1080. Both HallMonitor textures were observed with mipmaps off and at most 0.47 uploads per second. |
| Engineering 1920×1080 | 51.15–53.56 | 20.9–21.6 ms p95, 44.9–48.1 ms p99 | Provisional. One median FPS fell below 53.89. |
| Engineering 2250×958 | 51.81–54.50 | 20.5–21.1 ms p95, 43.6–53.5 ms p99 | p99 regression against the archive. Two runs exceeded 48.48 ms. The longest intervals clustered in the first three seconds after the controls opened, where the archived runs also show an initial hitch. |
| Copilot 1920×1080 | 55.04–55.71 | 25.2–27.2 ms p95, 31.6–32.3 ms p99 | All queries completed with the expected offline answer and lazy index load. The single archived reference makes the performance result provisional. |
| Copilot 2250×958 | 51.68–54.79 | 26.9–32.6 ms p95, 36.7–47.1 ms p99 | All queries completed. There is no wide archived reference for this workflow. |
| Extended 1920×1080, 600 seconds | 51.12 | 28.1 ms p95, 98.4 ms p99 | Completed all 12 workflows and returned to Balanced. The single-session median draw count was 487 versus 425 archived, a provisional warning. Peak draws were 975. |

Average and median desktop draws remained close to Phase 5.1. The 1080p desktop runs averaged 780.90–782.95 draws with medians of 673–674. Steady desktop canvas commits were zero at both viewports.

### Desktop repeat

The strict desktop repeat passed all three runs at both viewports against the archived baseline. The 1920×1080 runs recorded 57.47–59.52 average FPS and 20.3–22.0 ms p95. The 2250×958 runs recorded 54.61–58.28 average FPS and 20.9–22.7 ms p95. The repeat had no budget breaches.

### Engineering follow-up

The initial 2250×958 p99 breach did not reproduce. An isolated production build of `56b97c1` recorded 33.2–44.3 ms p99 across three runs. Three subsequent candidate runs recorded 23.6–44.1 ms p99 and 51.68–59.52 average FPS. The repeat passed both the fresh same-host reference and the original archived reference. The original breach remains in the validation evidence.

The 1920×1080 repeat recorded 53.76 and 58.38 average FPS, with 59.88 median FPS in both runs. One p95 was 35.0 ms against the 34.39 ms budget and the other was 19.4 ms. The warning remains provisional.

### Copilot and extended run notes

An isolated Phase 5.1 build overlapped part of the initial Copilot series. A quiet follow-up at both viewports completed the query and verified lazy index loading again. The 1920×1080 capture recorded 53.88 FPS average and 22.9 ms p95 with zero budget breaches against its single archived reference. The 2250×958 capture recorded 56.40 FPS average and 22.1 ms p95. That viewport has no matched archived Copilot reference.

The extended session recorded 264 intervals over 100 ms. Of those, 21 were outside the High/Ultra cycle. The final three windows after returning to Balanced held geometry, texture, and program counts at 571, 170, and 63. Their JS heap floors rose by about 2.5 MB, below the 53.9 MB sustained-growth threshold for that run. The observed WebGL buffer peaked at 3840×2160. The first capture retained an older composer reference across profile and camera changes, so the archived extended composer resolutions do not enter the budget comparison.

A separate High transition confirmed the corrected collector followed both the WebGL drawing buffer and composer from 1920×1080 at DPR 1 to 3360×1890 at DPR 1.75.

Raw local evidence is under `.tmp/phase52/`. The initial run folders start with `final-`. Follow-up evidence is in `repeat-desktop-set/`, `fresh-phase51-engineering-set/`, `paired-engineering-set/`, `repeat-engineering-1080/`, `quiet-copilot/`, and `quality-transition/`.

## Release disposition

The local release candidate is `phase-5.2-rc.1`. The verified desktop repeat and follow-up Engineering benchmarks showed no repeated regression. The independent Copilot and extended performance observations have limited baseline samples. Validation used offline and synthetic data where applicable, and WebXR used the browser emulator.

Manual acceptance remains pending. The production build can be opened with normal Chrome settings using the documented checklist. [Manual acceptance checklist](../../docs/platform-phase-5.2-release-candidate.md#manual-acceptance-on-the-users-computer)

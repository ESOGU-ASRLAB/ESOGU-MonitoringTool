# MATISSE IFARLAB-EDIH Monitoring Tool

<img width="1914" height="943" alt="image" src="https://github.com/user-attachments/assets/e3a4dd3c-699b-4ea1-bfb1-e97f0833588b" />

Open the Verification & Validation Center at `/vv/` in the running application to explore requirements, experiments and approved evidence for specific revisions. Its synthetic telemetry tools run locally on explicit activation. / Çalışan uygulamadaki `/vv/` adresinden D&G Merkezi’ni açarak gereksinimleri, deneyleri ve onaylı kanıtları revizyon bazında inceleyebilirsiniz. Sentetik telemetri denetimleri isteğe bağlı olarak yerelde çalışır. [Phase 6 engineering report / Faz 6 mühendislik raporu](docs/platform-phase-6.md)

> [!WARNING]
> **Unauthorised use and redistribution.** Third-party models, textures and logos
> remain subject to their individual licences and confidentiality agreements.
> Extracting, copying, reusing, reselling or redistributing these assets outside
> the permitted terms requires prior permission from the relevant rights holder.
> See [asset licensing](#licensing-for-purchased-3d-assets-stl--glb) and
> [inspection cell asset sourcing](#inspection-cell-asset-sourcing).

![Factory dashboard with robot telemetry and the Walk, Guided tour and Digital Twin Assistant controls grouped on the right](docs/factory-dashboard.png)

<details>
<summary>Earlier interface screenshots</summary>

![Early workcell view](app.png)

![Factory-enabled workcell view](factory-v2.png)

</details>

A browser-based **3D digital twin** for factory workcells, including a bus-body inspection cell and a monitoring station with a Universal Robots **UR10e** and a Kawasaki **RS005L** mounted on an AGV. The monitoring pair visualizes **physical telemetry stored in MongoDB Atlas**. Separate task controllers animate the demonstration cells using the existing CAD, URDF and Gazebo layouts.

The project is a small monorepo with two independent Node projects:

| Folder | What it is |
|---|---|
| [`client/`](client) | React + Three.js single-page app — the 3D viewer and control UI |
| [`api/`](api) | Express backend that streams the latest robot joint state from MongoDB to the client over Server-Sent Events |

Monitoring, spatial engineering, replay, graphics, XR and the Industrial AI Copilot are documented in English and Turkish. [Platform engineering](docs/platform-engineering.md) · [Phase 2 spatial engineering](docs/platform-phase-2.md) · [Phase 3 replay and analytics](docs/platform-phase-3.md) · [Phase 4 graphics and XR](docs/platform-phase-4.md) · [Phase 5 Industrial AI Copilot](docs/platform-phase-5.md)

---

## Features

- **Two fully-articulated robots**, built joint-by-joint from their actual STL meshes (not primitives):
  - **UR10e** — 6 rotational joints + a 7th linear rail axis (`UR10eMount`), plus a mounted 2-finger gripper.
  - **Kawasaki RS005L** — 6 rotational joints, mounted on an **OTA AGV mobile base** (`AGVBase`) that itself rides a 7th linear floor-rail axis, plus its SCHUNK EGP-50 gripper.
- **Physical telemetry** — one `EventSource` receives the latest robot state from MongoDB Atlas. The header distinguishes connecting, live, stale, offline, and data unavailable. Live requires a valid source sample less than 10 seconds old and an open connection. The robot card shows each arm's own data status.
- **Data Center** (`/data/`) — shows all ten robots in the monitoring panel with current axis values, motion charts and virtual camera previews. Physical samples come from SSE. The table logs simulated poses when the displayed axes change, keeps up to 100 samples per robot in tab memory and supports robot filtering, pausing the view and CSV export.
- **Asset Explorer** — search or filter equipment by cell and category, open technical details, launch engineering inspection, and frame a selected asset using the factory camera.
- **Progressive factory loading** — renders the shell, floor and live monitoring station for early interaction while loading the remaining demonstration cells, inspection cell and hall scenery under independent background boundaries.
- **Interactive factory map (minimap)** — displays all six workcells, 24 registered assets, the walkway, viewing heading, guided-tour destination and optional anonymous visitor markers, synchronized with Asset Explorer and 3D scene selection.
- **Spatial engineering workspace** — session-local world-space distance measurement (`m` / `mm`, Euclidean, horizontal and vertical), asset and workcell isolation, visibility filters (scenery, workers, supporting equipment), X-Ray with opacity slider, wireframe, reversible X/Y/Z section planes (preserving existing roller-shutter clipping), world/asset coordinate frames, and near-range occlusion-checked spatial information layers.
- **Orthographic camera presets, quality profiles and diagnostics** — Isometric and orthographic top/front/side views with zoom, Walk start reset (1.75 m eye height), persisted rendering quality presets (`Performance`, `Balanced`, `High`, `Ultra`, `VR optimized`), and an optional performance diagnostics panel reporting FPS, frame times, draw calls, triangles, canvas size, resolved assets and startup marks.
- **Presentation and environment** — Choose one of five simulated lighting conditions from the Camera menu. Start presentation to use camera presets, Guided Tour, fullscreen where available, and permission-confirmed local PNG capture. Quality and diagnostics offers optional adaptive resolution. Audio and XR settings offer separate gains, a VR performance display and slower walking. / **Sunum ve ortam** — Kamera menüsünde beş simüle aydınlatma koşulu, sunum, Rehberli Tur, desteklenen tarayıcıda tam ekran ve izin onaylı yerel PNG bulunur. Uyarlanabilir çözünürlük Kalite ve tanılama menüsündedir.
- **Bilingual Industrial AI Copilot (Digital Twin Assistant)** — runs in offline deterministic mode by default with zero startup overhead (lazily fetching the allowlisted documentation index only when opened), backed by a structured knowledge graph (6 workcells, 24 assets), allowlist-only RAG (excluding `.env`, `raw-cad/`, and credentials), 13 schema-validated read-only tools, explicit data-classification cards with citations and limitations, allowlisted read-only 3D visualization actions, local Markdown/JSON engineering report generation, and an optional server-side LLM adapter (`api/copilot/`, no client-side API keys). / **İki dilli Endüstriyel AI Asistanı** — varsayılan olarak çevrimdışı deterministik modda çalışır, izin listeli doküman indeksini yalnızca açıldığında yükler, kanıt sınıflandırmalı yanıtlar, salt okunur 3B eylemler ve yerel Markdown/JSON mühendislik raporları sunar.
- **Manual simulation** — joint and rail sliders control a local preview while the physical telemetry store continues receiving samples. Leaving the preview restores the latest physical pose.
- **Replay and analytics** — open **History** in the factory toolbar to record a browser session, import a JSON recording, or load the labeled synthetic demo. Joint, rail and timing charts share a UTC cursor with the timeline and event markers. CSV and JSON exports include units and provenance. The Atlas source exposes the latest state, and a production archive remains unavailable. / **Tekrar oynatma ve analiz** — araç çubuğundaki **Geçmiş** ile oturum kaydı oluşturun, JSON içe aktarın veya sentetik gösterimi açın. Grafikler, olaylar ve zaman çizelgesi aynı UTC imlecini kullanır. Dışa aktarımlar birimleri ve veri kaynağını içerir.
- **Task simulation** — scripted robot motion and rail travel update the Three.js scene, including pick and place, screwdriving, two-sided inspection, door assembly and bus-body inspection.
- **Gazebo-accurate environment** — the floor fencing, cabinet, table, conveyor, chassis and AGV rail are the actual meshes from the original Gazebo world (`ifarlab.sdf`), positioned using the world's real coordinate frame and the robots' real spawn poses from the ROS 2 launch files, not guesswork.
- **Manual camera controls** — an on-screen rotate/zoom button cluster (top-right of the viewport) that does the same thing as left-click-drag (orbit) and scroll (zoom), for anyone who doesn't want to use the mouse gestures.
- **Bus-body inspection cell.** Two five-axis gantry robots on parallel runways inspect a bus body. The simulation shows the camera heads scanning the underbody and roof.
- **Inspection demo animation.** The gantries coordinate their axes using trapezoidal velocity profiles. Run `npm --prefix client run inspection:test-motion` to check the motion logic.
- **Responsive** — the control panel becomes a slide-in drawer on mobile, the navbar collapses to just a logo + Home link, and the layout adapts down to phone widths.

## Factory appearance

The hall uses neutral cladding and steel, satin sealed concrete, and restrained
lamp reflections. `scenePalette.js` coordinates both desktop and VR finishes,
lighting, lamp emission and postprocessing. The floor's wear map keeps a high
minimum roughness so worn areas do not become glossy. Floating cell-name
overlays are removed. The Digital Twin Assistant identifies each scenario.
Run `npm --prefix client run inspection:check-palette` to check material and colour separation.

## Digital guide and narrated tour

The Digital Twin Assistant uses the navbar's EN / TR preference. Its guided
tour starts at the live monitoring station beside the bus inspection area, visits the four
simulated use cases and the bus inspection, then returns to a wide factory view.

In a WebXR session, point a controller at **Guided tour** and press the trigger.
The headset uses the same stops and captions, with short fades between views.
Pause and close are available on the caption card. Free walking resumes when
the tour ends or is closed.

Tour clips are served with the site. The English voice uses
[Piper LJSpeech](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ljspeech/high)
and the Turkish voice uses [Zerre TTS](https://huggingface.co/erkint/zerre-tts).
Browser speech is available for topics without a prepared recording.

Only the monitoring station's UR10e and Kawasaki follow the API's MongoDB
joint and rail data. The four demonstrations run separately. Dual robot
inspection uses the same aluminium chassis model as Pick & Place.

The factory uses matte concrete with control joints, coated panel and steel
finishes, overhead working light and daylight fill. Desktop and VR share the
material palette, industrial HDR environment and AgX tone mapping. The desktop
also uses contact occlusion. See scenePalette.js.

Validation:

```sh
npm --prefix client test -- --watchAll=false --runInBand
npm --prefix client run build
```

## Tech stack

**Frontend** (`client/`)
- [React 18](https://react.dev/) (Create React App / `react-scripts`)
- [react-three-fiber](https://docs.pmnd.rs/react-three-fiber) — React renderer for [Three.js](https://threejs.org/)
- [`@react-three/drei`](https://github.com/pmndrs/drei) — `OrbitControls`, `Html` helpers
- Plain CSS, no UI framework

**Backend** (`api/`)
- Node.js + [Express](https://expressjs.com/)
- [`mongodb`](https://www.npmjs.com/package/mongodb) official driver — reads from MongoDB Atlas
- Server-Sent Events (native `res.write`, no socket library) for the live stream
- `cors`, `dotenv`

## How it works

![System architecture — live telemetry & manual control sequence diagram](system-architecture.png)

Quick-glance text version of the same flow:

```
MongoDB Atlas (joint_states collection)
        │  polled every request-interval (min 250 ms)
        ▼
api/server.js  ──HTTP GET /api/telemetry/joint-states/stream (SSE)──▶  client (EventSource)
        │                                                                     │
        │ converts raw doc → { ur10e:[6 deg], ur10eRail, kawasaki:[6 deg], agvRail }
        │                                                                     ▼
        │                                                        React state in DigitalTwin.js
        │                                                                     │
        └── api/debug.js: same Mongo read, prints to console (no HTTP)        ▼
                                                                   Three.js scene re-renders
                                                                   robots at the new joint angles
```

Each MongoDB robot array starts with a **linear rail position in metres**, followed by six **joint angles in radians**, in URDF order. The API validates the arrays and `ts`, converts the rotational values to degrees, and publishes `joint_states` events. The browser checks freshness per robot and applies the latest valid angles and rail positions to the monitoring station's Three.js joint groups.

The PlantUML source behind the diagram above is [`docs/sequence-diagram.puml`](docs/sequence-diagram.puml) — edit it and re-render with any PlantUML renderer (e.g. the PlantUML VS Code extension, or [plantuml.com](https://www.plantuml.com/plantuml)) if the flow changes.

### 3D asset sourcing

The STL meshes under `client/public/meshes/` come directly from the two robots' real ROS description packages (`Universal_Robots_ROS2_Description` for the UR10e, and the project's own `mobile_manipulator_description` for the Kawasaki + AGV + facility). Joint offsets and axes were taken from the packages' `.xacro` files, not eyeballed — see the comments at the top of `UR10eRobot.js` and `KawasakiRobot.js` for the exact joint table. The facility/environment layout in `EnvironmentElements.js` reconstructs the original `ifarlab.sdf` Gazebo world: every static prop's raw STL coordinates already encode its true position in that world's shared frame, and the robots' spawn poses were taken from `whole_ifarlab_gazebo.launch.py`, so the whole scene lines up without hand-placed guesswork. A few small furniture pieces (chassis, table, conveyor) have no matching xacro/launch entry in the source repo, so their placement is a best-effort reading of their own raw coordinates rather than a verified one — see the comments in `EnvironmentElements.js` for exactly which pieces that applies to.

### Inspection cell asset sourcing

> **Confidential industrial data.** The source engineering CAD and derived
> display meshes are subject to MATISSE confidentiality terms. Obtain prior
> approval from the relevant rights holder before sharing these assets or
> publishing recordings of the inspection cell outside authorised demonstrations.

Keep approved source STEP files in the git-ignored `raw-cad/` directory.
The offline conversion workflow uses Bash, FreeCAD 1.1+ and `npx` to produce
Draco-compressed GLBs. The viewer uses detail levels suited to desktop and VR.

After changing any placement constant, re-run the fit check, which replays the
scene's transform chain over the converted meshes and reports the margins to
the building's walls and roof:

```bash
npm --prefix client run inspection:check-layout
```

Draco decoding uses a **self-hosted** decoder in `client/public/draco/` (copied
from the `three` package) rather than the gstatic CDN, so the viewer keeps
working on a shop floor without reliable outbound internet.

### Licensing for purchased 3D assets (STL / GLB)

The factory hall uses **Warehouse** by **Zeps3D**, purchased under the Fab
Standard License. [Warehouse listing](https://www.fab.com/listings/65f86256-7368-493b-9d76-cf006c6a17f2)

The Fab Standard License allows incorporation of the asset into a project under
its terms and prohibits standalone resale or redistribution. Verify that the
license or separate permission covers any public hosting or distribution of
source Blender files or converted GLB files. [Fab Standard License](https://www.fab.com/eula)

Other third-party assets retain their own licence terms.

## Project structure

```
monitoring-tool/
├── api/                          Express + SSE backend
│   ├── server.js                 npm start — the HTTP/SSE server the client talks to
│   ├── debug.js                  npm run debug — one-off/console CLI dump of the latest Mongo doc
│   └── .env                      MONGODB_URI, DB_NAME, COLLECTION_NAME, PORT (not committed)
│
├── docs/
│   └── sequence-diagram.puml     PlantUML source for the architecture diagram
│
├── raw-cad/                      Confidential CAD and source presentations (git-ignored)
├── scripts/                      Offline asset conversion, layout checks and motion tests
│
└── client/                       React app
    ├── public/
    │   ├── assets/logo/          MATISSE logo
    │   ├── draco/                Self-hosted Draco decoder (no CDN dependency)
    │   └── meshes/               Meshes served to the browser
    │       ├── ur10e/            UR10e arm + rail carriage + gripper
    │       ├── rs005l/           Kawasaki RS005L arm + gripper
    │       ├── ota/              AGV (OTA) mobile base + wheels
    │       ├── environment/      Facility props (fencing, cabinet, ifarlab_ray rail)
    │       └── bus-inspection/   Inspection cell GLBs for desktop and VR
    └── src/
        ├── App.js / App.css      App shell: Navbar + page + Footer
        ├── components/
        │   ├── Navbar.js / Footer.js
        │   ├── Scene.js          Lighting + procedural grid-texture floor
        │   ├── UR10eRobot.js      UR10e kinematic chain + gripper
        │   ├── UR10eMount.js      UR10e's 7th-axis rail carriage
        │   ├── KawasakiRobot.js  Kawasaki kinematic chain + gripper
        │   ├── AGVBase.js         OTA mobile base + wheels
        │   ├── RailAnimator.js    Drives rail sliding during demo mode (ref-based, no re-render)
        │   ├── EnvironmentElements.js  Static workcell/facility meshes
        │   └── ControlPanel.js / .css  Sidebar UI (joints, gantry axes, toggles)
        └── pages/
            └── DigitalTwin.js / .css   Main page: layout, SSE client, camera, cell placement
```

## Getting started

### Prerequisites
- Node.js 18+ (developed on Node 24)
- A MongoDB Atlas cluster with a `joint_states` collection (see [Data model](#data-model) below)

### 1. Backend

```bash
cd api
npm install
cp .env.example .env   # if you don't already have one — see Environment variables below
npm start               # starts the SSE server on http://localhost:3001
```

You should see:
```
API listening: http://localhost:3001
MongoDB Atlas connection successful.
```

To just sanity-check the Mongo connection without the web server, use the CLI tool instead:
```bash
npm run debug        # polls and prints the latest document, Ctrl+C to stop
npm run debug:once   # prints once and exits
```

### 2. Frontend

```bash
cd client
npm install
npm start   # dev server, defaults to http://localhost:3000
```

Open the printed URL in a browser. The app talks to the backend at `http://localhost:3001/api` by default (see `REACT_APP_API_URL` below to point it elsewhere).

For a production build: `npm run build` (outputs to `client/build/`, serve with any static file server).

## Environment variables

**`api/.env`**

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `MONGODB_URI` | yes | — | Atlas connection string |
| `DB_NAME` | no | `ifarlabmatisse_db_user` | Database name |
| `COLLECTION_NAME` | no | `joint_states` | Collection name |
| `PORT` | no | `3001` | Port the SSE server listens on (Render sets this automatically) |
| `CORS_ORIGIN` | no | *(allow all)* | Comma-separated list of allowed frontend origins in production, e.g. `https://your-app.vercel.app`. Leave unset for local dev. |
| `POLL_INTERVAL_MS` | no | `1000` | `debug.js` only — how often it re-polls Mongo (min 250) |

**`client/.env`** (optional)

| Variable | Default | Purpose |
|---|---|---|
| `REACT_APP_API_URL` | `http://localhost:3001/api` | Base URL the client's `EventSource` connects to |

## Data model

Each document in the `joint_states` collection looks like:

```jsonc
{
  "_id": "latest",           // server.js/debug.js always read this one first
  "ts": "2026-08-03T11:02:48.652Z",
  "ur10e":    [/* 7 numbers, radians: [rail_axis, shoulder_pan, shoulder_lift, elbow, wrist_1, wrist_2, wrist_3] */],
  "kawasaki": [/* 7 numbers, radians: [agv_rail_axis, joint1, joint2, joint3, joint4, joint5, joint6] */]
}
```

If no document has `_id: "latest"`, both `server.js` and `debug.js` fall back to the most recent document by `ts`.

### Inspection cell animation

The inspection gantries use simulated motion. The MongoDB stream supplies joint
and rail data to the monitoring station's UR10e and Kawasaki.

## Using the app

- **Navbar** — MATISSE logo (left) and Home (right); minimal by design.
- **Telemetry badge** — the header distinguishes fresh data, stale samples, an open stream without a sample, connecting and offline.
- **Robot tabs** (top of the sidebar) — switch the control panel between UR10e and Kawasaki; each robot keeps its own joint/rail state independently.
- **Joints** — one slider per rotational joint (±360°) plus a "Rail (7th axis)" slider in metres for that robot's linear axis. Sliders are disabled while demo animation is playing, and are overwritten by live data unless animation is on.
- **Animation** — "Play demo animation" runs a safe, repeatable scan/inspect motion (ignores live/manual joint values while active); "Speed" scales how fast it runs.
- **Gripper** — one slider (0–100% opening) shared by both robots' grippers.
- **Show environment** — toggles the facility props (fencing, cabinet, table, conveyor, chassis, AGV rail) on/off, leaving just the two robots and the floor.
- **3D viewport** — left-click drag to orbit, right-click drag to pan, scroll to zoom, or use the ▲◀▶▼ / +/− button cluster in the top-right corner for the same gestures without a mouse.

## Known limitations

- A handful of environment meshes (`chassis.stl`, `alumuniumtable.stl`, `conveyorbelt.stl`) have no corresponding entry in any `.xacro` or launch file in the source repo, so their on-screen position is a best-effort reading of their own raw coordinates rather than a verified placement — see the comment block at the top of `EnvironmentElements.js`.
- The backend has no authentication — it's meant to run behind a trusted network/VPN or be fronted by your own auth layer before exposing it publicly.
- `api/.env` is git-ignored on purpose; you must supply your own Atlas credentials to run the backend.

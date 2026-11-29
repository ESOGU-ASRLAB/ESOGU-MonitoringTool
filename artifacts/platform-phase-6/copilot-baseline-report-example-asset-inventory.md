# Asset inventory report

- **Report ID:** `MATISSE-RPT-ASSET-INVENTORY-20261129-001`
- **Created At (UTC):** `2026-11-29T23:32:31.992Z`
- **Project Revision:** `2603f22`
- **Data Source:** client/src/components/assetRegistry.js + knowledgeGraph.js
- **Reporting Period:** Snapshot at 2026-11-29T23:32:31.992Z
- **Data Classification:** `DOCUMENTATION`

## Calculated Metrics

```json
{
  "workcellCount": 6,
  "registeredAssetCount": 24,
  "physicalTelemetryAssets": 3,
  "simulatedAssets": 21,
  "workcells": [
    {
      "id": "monitoring",
      "label": "Live monitoring",
      "assetCount": 4,
      "assets": [
        {
          "id": "ur10e",
          "name": "UR10e",
          "kind": "robot",
          "source": "physical"
        },
        {
          "id": "kawasaki",
          "name": "Kawasaki RS005L",
          "kind": "robot",
          "source": "physical"
        },
        {
          "id": "monitoring-agv",
          "name": "OTA AGV",
          "kind": "agv",
          "source": "physical"
        },
        {
          "id": "monitoring-conveyor",
          "name": "Conveyor",
          "kind": "conveyor",
          "source": "simulation"
        }
      ]
    },
    {
      "id": "pick-place",
      "label": "Pick & place",
      "assetCount": 5,
      "assets": [
        {
          "id": "demo-ur10e",
          "name": "UR10e · 01",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "demo-kawasaki",
          "name": "Kawasaki RS005L · 01",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "robotGripper",
          "name": "Moving gripper",
          "kind": "tool",
          "source": "simulation"
        },
        {
          "id": "robotVisionary",
          "name": "Robot-mounted SICK camera",
          "kind": "camera",
          "source": "simulation"
        },
        {
          "id": "pick-conveyor",
          "name": "Conveyor",
          "kind": "conveyor",
          "source": "simulation"
        }
      ]
    },
    {
      "id": "screwdriving",
      "label": "Screwdriving",
      "assetCount": 3,
      "assets": [
        {
          "id": "ur10e-02",
          "name": "UR10e · 02",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "kawasaki-02",
          "name": "Kawasaki RS005L · 02",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "screwdriver",
          "name": "Screwdriving tool",
          "kind": "tool",
          "source": "simulation"
        }
      ]
    },
    {
      "id": "dual-inspection",
      "label": "Two-sided inspection",
      "assetCount": 4,
      "assets": [
        {
          "id": "ur10e-03",
          "name": "UR10e · 03",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "kawasaki-03",
          "name": "Kawasaki RS005L · 03",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "inspectionTool",
          "name": "UR10e inspection camera",
          "kind": "camera",
          "source": "simulation"
        },
        {
          "id": "inspectionOtherTool",
          "name": "Kawasaki inspection camera",
          "kind": "camera",
          "source": "simulation"
        }
      ]
    },
    {
      "id": "door-assembly",
      "label": "Door assembly",
      "assetCount": 4,
      "assets": [
        {
          "id": "ur10e-04",
          "name": "UR10e · 04",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "kawasaki-04",
          "name": "Kawasaki RS005L · 04",
          "kind": "robot",
          "source": "simulation"
        },
        {
          "id": "assemblyTool",
          "name": "Assembly tool",
          "kind": "tool",
          "source": "simulation"
        },
        {
          "id": "assemblyOtherTool",
          "name": "Kawasaki assembly inspection",
          "kind": "camera",
          "source": "simulation"
        }
      ]
    },
    {
      "id": "bus-inspection",
      "label": "Bus inspection",
      "assetCount": 4,
      "assets": [
        {
          "id": "robot1",
          "name": "Gantry R1",
          "kind": "gantry",
          "source": "simulation"
        },
        {
          "id": "robot2",
          "name": "Gantry R2",
          "kind": "gantry",
          "source": "simulation"
        },
        {
          "id": "r1-camera",
          "name": "R1 camera head",
          "kind": "camera",
          "source": "simulation"
        },
        {
          "id": "r2-camera",
          "name": "R2 camera head",
          "kind": "camera",
          "source": "simulation"
        }
      ]
    }
  ]
}
```

## Supporting Evidence

- `client/src/components/assetRegistry.js` — 6 workcells, 24 registered assets
- `docs/platform-engineering.md` — Phase 1 baseline & registry inventory

## Known Research Limitations

- MongoDB Atlas currently exposes only one latest-state document for the monitoring robots.
- Four observed read-only database checks in Phase 3 returned an unchanged source timestamp.
- Production historical-data integration remains blocked pending an authorized time-series archive.
- Physical robot telemetry synchronization and live motion fidelity have not been independently validated on site.
- Physical TCP calibration has not been completed; displayed TCP trajectories are model-derived from URDF/scene transforms.
- Physical Meta Quest / VR headset hardware testing remains pending; WebXR verification uses the Meta Quest 3 IWER emulator.
- Hardware GPU benchmarks reflect one Intel Arc 140V Windows laptop; headless D3D11 rendering timing caps near 30 Hz.
- Offline static-mesh collision screening reported 16 virtual axis1_carriage vs axis1_chain contacts at a1=0..8000 mm because offline BVH does not run the GPU vertex-shader chain fold; runtime-versus-offline geometry correlation remains an open follow-up.

> Generated locally only; no automatic upload or transmission occurs. Do not share confidential CAD or restricted project views without authorization.

# Verification summary

REPORT-VERIFICATION-664dd74e

Git `664dd74ebfd2fe7c40b7e98c0cdc48ac57528b5f`

## Scope

MATISSE verification records and explicitly marked validation dependencies.

## Methods

Versioned case mappings, explicit evidence classes and revision matching.

## Inputs

Approved registry and artifact metadata.

## Results

```json
{
  "requirements": 12,
  "mapped": 12,
  "executed": 8,
  "passed": 5,
  "validationApplicable": 6,
  "sufficientlyValidated": 0,
  "awaitingPhysical": 3
}
```

## Evidence

```json
[
  {
    "id": "EV-BASE-REPORT",
    "sha256": "cdb42d5a2831dcf29a80982169bba7fc1520a7941fad78ac8fc202734dbd90fd",
    "revision": "REV-PHASE52",
    "classification": "browser"
  },
  {
    "id": "EV-BASE-BROWSER",
    "sha256": "cdb42d5a2831dcf29a80982169bba7fc1520a7941fad78ac8fc202734dbd90fd",
    "revision": "REV-PHASE52",
    "classification": "browser"
  },
  {
    "id": "EV-BASE-GPU",
    "sha256": "fedfcf58753553a129b6c72c237610d5ce7e0a7ab9f0321f4f16216fa39d0eb7",
    "revision": "REV-PHASE52",
    "classification": "gpu"
  },
  {
    "id": "EV-CAD-ARCHIVE",
    "sha256": "8a5ff5259f15504b92a4b5477665fa2e5978e2b4055261cdb48fa755b986262e",
    "revision": "REV-PHASE4",
    "classification": "cad"
  },
  {
    "id": "EV-CHAIN-ARCHIVE",
    "sha256": "720154922027d9a4fd38204ac13466eff17d348047e5742da21953049925e0d7",
    "revision": "REV-PHASE4",
    "classification": "cad"
  },
  {
    "id": "EV-HISTORY",
    "sha256": "1cdb503aef622109c5c86892d239718b436dfa21f57b72dea3272fd48a03230c",
    "revision": "REV-PHASE3",
    "classification": "browser"
  },
  {
    "id": "EV-COPILOT",
    "sha256": "26b68c3e5e1a43d03f65d377b187aa6199ad4ba495f7f7650d8f68913d952517",
    "revision": "REV-PHASE5",
    "classification": "software"
  },
  {
    "id": "EV-XR",
    "sha256": "3b5d3cc0837a220b0a51a468191aeb0104f462694f016c35c0e47f9037f0de79",
    "revision": "REV-PHASE5",
    "classification": "xr-emulator"
  },
  {
    "id": "EV-FAULT",
    "sha256": "cdf83139d47c4c9d0064a4a0da9c8539c7b6e7fd633c9eb4d05294cc6e664f93",
    "revision": "REV-PHASE6",
    "classification": "synthetic"
  },
  {
    "id": "EV-TCP",
    "sha256": "1058da442d07dd857ed8630052ea97ed2473f026dabd149804c20992f54cab2e",
    "revision": "REV-PHASE6",
    "classification": "model"
  },
  {
    "id": "EV-CAD",
    "sha256": "e77165c0860bfcfc046afe3369ec07936625995d8df68d7ef22313a10b07c650",
    "revision": "REV-PHASE6",
    "classification": "cad"
  },
  {
    "id": "EV-CHAIN",
    "sha256": "adf1317629eb29a587314b43f02bb8500ffb65e20a3e47a8be8b956f5e93ca0e",
    "revision": "REV-PHASE6-INITIAL",
    "classification": "model"
  },
  {
    "id": "EV-TESTS-06",
    "sha256": "7a1774ce03f5461c39c24cd4b814149d91b41c49dfd1e9c13ab2c884b0291a1b",
    "revision": "REV-PHASE6",
    "classification": "software"
  },
  {
    "id": "EV-GPU-06",
    "sha256": "22cbd8c8d51f54d7f22279a9e497bc09007a8c2826e8bedde95805b35ecac468",
    "revision": "REV-PHASE6",
    "classification": "gpu"
  },
  {
    "id": "EV-CHAIN-GLSL",
    "sha256": "dd3086fdd8d3220b54e14b6f095d54be18304ac6efe973445eece413704c01c3",
    "revision": "REV-PHASE6",
    "classification": "model"
  }
]
```

## Environment

```json
[
  {
    "id": "RUN-ARCH-ASSET",
    "os": "Windows",
    "build": "CRA production"
  },
  {
    "id": "RUN-ARCH-CAMERA",
    "os": "Windows",
    "build": "CRA production"
  },
  {
    "id": "RUN-ARCH-ENGINEERING",
    "os": "Windows",
    "build": "CRA production"
  },
  {
    "id": "RUN-ARCH-QUALITY",
    "os": "Windows",
    "build": "CRA production"
  },
  {
    "id": "RUN-ARCH-HISTORY",
    "os": "Windows",
    "build": "CRA production"
  },
  {
    "id": "RUN-06-FAULT",
    "os": "win32",
    "build": "offline Node.js v24.17.0"
  },
  {
    "id": "RUN-06-TCP",
    "os": "win32",
    "build": "offline Node.js v24.17.0"
  },
  {
    "id": "RUN-06-CAD",
    "os": "win32",
    "build": "offline Node.js v24.17.0"
  },
  {
    "id": "RUN-06-CHAIN",
    "os": "win32",
    "build": "offline Node.js v24.17.0"
  },
  {
    "id": "RUN-06-INTEGRITY",
    "os": "win32",
    "node": "v24.17.0",
    "build": "CI test"
  },
  {
    "id": "RUN-06-COPILOT",
    "os": "win32",
    "node": "v24.17.0",
    "build": "CI test"
  },
  {
    "id": "RUN-06-ACTIONS",
    "os": "win32",
    "node": "v24.17.0",
    "build": "CI test"
  },
  {
    "id": "RUN-06-GPU",
    "os": "Windows",
    "build": "CRA production / headed Chrome"
  },
  {
    "id": "RUN-06-CHAIN-GLSL",
    "os": "win32",
    "build": "offline Node.js and headless Chrome",
    "renderer": "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"
  }
]
```

## Uncertainty

Results have the scope of their recorded inputs. No statistical significance is inferred.

## Limitations

```json
[
  {
    "id": "LIM-HISTORY",
    "status": "BLOCKED",
    "description": "Only the latest telemetry document was observed. Production history was unavailable."
  },
  {
    "id": "LIM-ROBOT",
    "status": "BLOCKED",
    "description": "Independent robot telemetry observations are missing."
  },
  {
    "id": "LIM-TCP",
    "status": "BLOCKED",
    "description": "Physical TCP calibration remains pending."
  },
  {
    "id": "LIM-XR",
    "status": "BLOCKED",
    "description": "Physical Meta Quest observations are pending."
  },
  {
    "id": "LIM-LLM",
    "status": "BLOCKED",
    "description": "Real external LLM inference was not verified."
  },
  {
    "id": "LIM-GPU",
    "status": "INCONCLUSIVE",
    "description": "Hardware performance applies to the tested machine and renderer."
  },
  {
    "id": "LIM-MANUAL",
    "status": "NOT_RUN",
    "description": "The user has not confirmed Phase 5.2 manual acceptance."
  },
  {
    "id": "LIM-ENGINEERING",
    "status": "INCONCLUSIVE",
    "description": "Engineering tail warnings were provisional in the Phase 5.2 report."
  },
  {
    "id": "LIM-MODEL",
    "status": "BLOCKED",
    "description": "Model-derived dimensions and TCP positions are not certified physical measurements."
  },
  {
    "id": "LIM-CAD",
    "status": "BLOCKED",
    "description": "An authorized source-to-display CAD pairing is unavailable for this assessment."
  }
]
```

## Conclusion

Software and model checks support their declared scope. Physical and manual evidence is pending.

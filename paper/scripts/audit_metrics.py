import json
import os

ROOT = r"c:\Users\burak\Desktop\esogu\ESOGU-MonitoringTool"
os.makedirs(os.path.join(ROOT, "paper", "figures"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "paper", "scripts"), exist_ok=True)


def load(rel):
    p = os.path.join(ROOT, rel)
    with open(p, encoding="utf-8") as f:
        return json.load(f)


summary = {}
tr = load("artifacts/platform-phase-6/traceability.json")
summary["phase6_traceability"] = tr["coverage"]
summary["phase6_req_statuses"] = [
    {
        "id": r["id"],
        "title_en": r["title"]["en"],
        "title_tr": r["title"]["tr"],
        "ver": r["verificationStatus"],
        "val": r["validationStatus"],
        "cases": [(c["caseId"], c["classification"], c["status"]) for c in r["cases"]],
    }
    for r in tr["requirements"]
]

kin = load("artifacts/platform-phase-6/kinematics.json")
summary["kinematics"] = [
    {
        "id": r["id"],
        "poses": len(r["runs"]),
        "chainNodes": r["chainNodes"],
        "maxErrMm": r["maximumErrorMm"],
        "axes": r["axes"],
    }
    for r in kin["robots"]
]

mf = load("artifacts/platform-phase-6/mesh-fidelity.json")
summary["mesh_fidelity"] = []
for p in mf["pairs"]:
    der = p["derived"]
    r2d = p["referenceToDerived"]
    d2r = p["derivedToReference"]
    summary["mesh_fidelity"].append(
        {
            "ref": p["reference"]["identity"],
            "der": der["identity"],
            "ref_tris": p["reference"]["triangles"],
            "der_tris": der["triangles"],
            "r2d_max_mm": r2d["maximumMm"],
            "r2d_mean_mm": r2d["meanMm"],
            "d2r_max_mm": d2r["maximumMm"],
            "d2r_mean_mm": d2r["meanMm"],
        }
    )

di = load("client/public/assets/copilot/docs-index.json")
summary["docs_index_current"] = {
    "documentCount": di.get("documentCount"),
    "chunkCount": len(di.get("chunks", [])),
    "revision": di.get("revision"),
    "documents": list(dict.fromkeys(c["sourcePath"] for c in di.get("chunks", []))),
}

cc_hw = load("artifacts/platform-phase-6/cable-chain-hardware.json")
cc_sw = load("artifacts/platform-phase-6/cable-chain-classified.json")
summary["cable_chain"] = {
    "hw_status": cc_hw.get("status"),
    "hw_shader": cc_hw.get("shaderEquivalence"),
    "sw_shader": cc_sw.get("shaderEquivalence"),
    "static_count": cc_hw.get("staticBelowThreshold"),
    "folded_count": cc_hw.get("foldedBelowThreshold"),
}

syn = load("artifacts/platform-phase-6/synthetic-telemetry.json")
summary["synthetic_telemetry"] = {
    "total": len(syn["cases"]),
    "passed": sum(1 for c in syn["cases"] if c["status"] == "PASSED"),
    "case_ids": [c["caseId"] for c in syn["cases"]],
}

summary["phase61_automated"] = load("artifacts/platform-phase-6.1/automated-results.json")
summary["phase5_eval"] = load("artifacts/platform-phase-5/evaluation-results.json")
summary["phase61_measurements"] = load("artifacts/platform-phase-6.1/measurements.json")
summary["phase61_trace"] = load("artifacts/platform-phase-6.1/trace-summary.json")
summary["phase51_trace"] = load("artifacts/platform-phase-5.1/trace-summary.json")
summary["phase4_bench"] = load("artifacts/platform-phase-4/benchmark-summary.json")
summary["phase5_bench"] = load("artifacts/platform-phase-5/benchmark-summary.json")
summary["cad_inventory"] = load("artifacts/platform-phase-4/cad-visualization-inventory.json")

out = os.path.join(ROOT, "paper", "verified_metrics.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2, ensure_ascii=False)

print("Wrote paper/verified_metrics.json")
print("--- Kinematics ---")
for k in summary["kinematics"]:
    print(" ", k)
print("--- Mesh Fidelity ---")
for m in summary["mesh_fidelity"]:
    print(
        f"  {m['ref']} ({m['ref_tris']:,}) -> {m['der']} ({m['der_tris']:,}): "
        f"r2d max={m['r2d_max_mm']:.2f} mean={m['r2d_mean_mm']:.2f} | "
        f"d2r max={m['d2r_max_mm']:.2f} mean={m['d2r_mean_mm']:.2f}"
    )
print("--- Current docs-index.json ---")
print(" ", summary["docs_index_current"])
print("--- Cable Chain ---")
print(json.dumps(summary["cable_chain"], indent=2))
print("--- Synthetic Telemetry ---")
print(summary["synthetic_telemetry"])
print("--- Phase 5 Copilot Eval ---")
ev = summary["phase5_eval"]
print("  indexMeta:", ev["indexMeta"])
print("  knowledgeGraph:", ev["knowledgeGraph"])
print("  deterministicEvaluation:", ev["deterministicEvaluation"])
print("--- Phase 6.1 Automated ---")
au = summary["phase61_automated"]
print("  status:", au["status"], "testCount:", au["testCount"], "failed:", au["failed"])
for g in au["results"]:
    print(f"    {g['group']}: {g['passed']} ({g['status']})")
print("--- Phase 6 Reqs ---")
for r in summary["phase6_req_statuses"]:
    print(f"  {r['id']:16s} ver={str(r['ver']):12s} val={str(r['val']):10s} cases={r['cases']}")

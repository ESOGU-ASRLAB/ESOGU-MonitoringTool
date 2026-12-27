import json
import os
import re
from docx import Document

ROOT = r"c:\Users\burak\Desktop\esogu\ESOGU-MonitoringTool"
METRICS = json.load(open(os.path.join(ROOT, "paper", "verified_metrics.json"), encoding="utf-8"))


def audit_docx(rel_path, expected_figs, expected_tables, expected_refs, must_contain):
    p = os.path.join(ROOT, rel_path)
    doc = Document(p)
    all_text = "\n".join(par.text for par in doc.paragraphs)
    tbl_text = "\n".join(
        cell.text for tbl in doc.tables for row in tbl.rows for cell in row.cells
    )
    full = all_text + "\n" + tbl_text
    words = len(re.findall(r"\S+", full))
    images = len(doc.inline_shapes)
    # Count data tables (exclude 1-row masthead tables and 1-col algorithm boxes)
    data_tables = [t for t in doc.tables if len(t.rows) > 1 and len(t.columns) > 1]
    eq_paras = [par for par in doc.paragraphs if re.search(r"\t\(\d+\)$", par.text)]
    alg_tables = [t for t in doc.tables if len(t.rows) == 2 and len(t.columns) == 1 and "Algorithm" in t.rows[0].cells[0].text]
    sections = len(doc.sections)

    print(f"=== AUDIT: {rel_path} ===")
    print(f"  Size: {os.path.getsize(p)//1024} KB | Words: {words:,} | Sections: {sections}")
    print(f"  Inline Images: {images} (expected {expected_figs}) | Data Tables: {len(data_tables)} (expected {expected_tables}) | Equations: {len(eq_paras)} | Algorithms: {len(alg_tables)}")

    # Check inline markdown leftovers like **word** or `code` (ignore glob raw-cad/** and node_modules/**)
    cleaned = full.replace("raw-cad/**", "raw-cad").replace("node_modules/**", "node_modules")
    bad_md = re.findall(r"\*\*[^*\n]+\*\*|`[^`\n]+`", cleaned)
    print(f"  Unrendered markdown tokens (** or `): {len(bad_md)}", bad_md[:5] if bad_md else "")

    # Check reference numbering continuity
    ref_nums = [int(m) for m in re.findall(r"^\[(\d+)\]\s", all_text, flags=re.M)]
    expected_seq = list(range(1, expected_refs + 1))
    print(f"  References numbered 1..{expected_refs}: {'OK' if ref_nums == expected_seq else f'MISMATCH {ref_nums}'}")

    # Check required verified numerical facts
    missing = [s for s in must_contain if s not in full]
    print(f"  Required verified facts present ({len(must_contain)-len(missing)}/{len(must_contain)}): {'ALL OK' if not missing else f'MISSING {missing}'}")
    return bad_md, missing


bad1, miss1 = audit_docx(
    "paper/MATISSE_MonitoringTool_IEEE_Access.docx",
    expected_figs=10,
    expected_tables=11,
    expected_refs=30,
    must_contain=[
        "55.96", "59.52", "4.93", "703.7", "24.6", "55.62", "673", "1,704",
        "47.25", "51.24", "56.89", "155", "14/14", "26/26", "0.26 ms",
        "5.09×10⁻¹³", "5.44×10⁻¹³", "156.90 mm", "0.00812 mm", "0.05513 mm",
        "101140216", "f47b1df", "15,247 mm", "84", "225", "114", "React #185",
    ],
)

bad2, miss2 = audit_docx(
    "paper/MATISSE_MonitoringTool_IEEE_Bildiri_TR.docx",
    expected_figs=5,
    expected_tables=4,
    expected_refs=20,
    must_contain=[
        "55,96", "59,52", "4,93", "703,7", "24,6", "55,62", "673", "1.704",
        "47,25", "51,24", "56,89", "155/155", "14/14", "26/26", "0,26 ms",
        "5,09×10⁻¹³", "5,44×10⁻¹³", "156,90 mm", "0,00812 mm", "0,05513 mm",
        "101140216", "f47b1df", "15.247 mm", "84", "225", "114", "React #185",
    ],
)

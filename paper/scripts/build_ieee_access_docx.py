import os
import re
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls

ROOT = r"c:\Users\burak\Desktop\esogu\ESOGU-MonitoringTool"
FIG_DIR = os.path.join(ROOT, "paper", "figures")
OUT_DOCX = os.path.join(ROOT, "paper", "MATISSE_MonitoringTool_IEEE_Access.docx")

IEEE_BLUE = RGBColor(0x00, 0x62, 0x9B)
DARK_NAVY = RGBColor(0x0F, 0x29, 0x42)
BODY_TEXT = RGBColor(0x1E, 0x29, 0x3B)
MUTED_GRAY = RGBColor(0x47, 0x55, 0x69)

HEX_BLUE = "00629B"
HEX_HDR_BG = "E8F1F8"
HEX_ZEBRA = "F8FAFC"
HEX_BORDER = "CBD5E1"
HEX_RULE = "1E6091"


def set_section_margins(section, top=0.62, bottom=0.62, left=0.60, right=0.60):
    section.page_width = Inches(8.5)
    section.page_height = Inches(11.0)
    section.top_margin = Inches(top)
    section.bottom_margin = Inches(bottom)
    section.left_margin = Inches(left)
    section.right_margin = Inches(right)
    section.header_distance = Inches(0.32)
    section.footer_distance = Inches(0.32)


def set_columns(section, num_cols=1, space_twips=340):
    sectPr = section._sectPr
    cols = sectPr.find(qn("w:cols"))
    if cols is None:
        cols = OxmlElement("w:cols")
        sectPr.append(cols)
    cols.set(qn("w:num"), str(num_cols))
    cols.set(qn("w:space"), str(space_twips))
    if num_cols > 1:
        cols.set(qn("w:equalWidth"), "1")


def switch_columns(doc, num_cols):
    sec = doc.add_section(WD_SECTION.CONTINUOUS)
    set_section_margins(sec)
    set_columns(sec, num_cols=num_cols)
    sec.header.is_linked_to_previous = True
    sec.footer.is_linked_to_previous = True
    return sec


def add_page_number_field(run):
    fldChar1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w"))
    instrText = parse_xml(r'<w:instrText %s xml:space="preserve"> PAGE </w:instrText>' % nsdecls("w"))
    fldChar2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w"))
    fldChar3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w"))
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def set_paragraph_bottom_border(p, color_hex=HEX_BLUE, sz="12"):
    pPr = p._p.get_or_add_pPr()
    pBdr = parse_xml(
        f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="{sz}" w:space="4" w:color="{color_hex}"/></w:pBdr>'
    )
    pPr.append(pBdr)


def set_cell_shading(cell, fill_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tcPr.append(shd)


def set_cell_margins(cell, top=55, bottom=55, left=85, right=85):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)


def set_table_borders(table, border_hex=HEX_BORDER, rule_hex=HEX_RULE):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="10" w:space="0" w:color="{rule_hex}"/>'
        f'<w:bottom w:val="single" w:sz="10" w:space="0" w:color="{rule_hex}"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{border_hex}"/>'
        f'<w:left w:val="none"/>'
        f'<w:right w:val="none"/>'
        f'<w:insideV w:val="none"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)


def add_body_p(doc, text, space_after=4.5, first_indent=0.16, bold_prefix=None, justify=True):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY if justify else WD_ALIGN_PARAGRAPH.LEFT
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(space_after)
    pf.line_spacing = 1.08
    if first_indent:
        pf.first_line_indent = Inches(first_indent)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.name = "Times New Roman"
        rb.font.size = Pt(9.5)
        rb.font.color.rgb = DARK_NAVY
    r = p.add_run(text)
    r.font.name = "Times New Roman"
    r.font.size = Pt(9.5)
    r.font.color.rgb = BODY_TEXT
    return p


def add_bullet_p(doc, bold_lead, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf = p.paragraph_format
    pf.left_indent = Inches(0.20)
    pf.first_line_indent = Inches(-0.12)
    pf.space_before = Pt(1)
    pf.space_after = Pt(3)
    pf.line_spacing = 1.07
    r0 = p.add_run("• ")
    r0.bold = True
    r0.font.name = "Times New Roman"
    r0.font.size = Pt(9.5)
    r0.font.color.rgb = IEEE_BLUE
    if bold_lead:
        r1 = p.add_run(bold_lead)
        r1.bold = True
        r1.font.name = "Times New Roman"
        r1.font.size = Pt(9.5)
        r1.font.color.rgb = DARK_NAVY
    r2 = p.add_run(text)
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(9.5)
    r2.font.color.rgb = BODY_TEXT
    return p


def add_h1(doc, roman, title):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(10)
    pf.space_after = Pt(4)
    pf.keep_with_next = True
    r = p.add_run(f"{roman}.  {title.upper()}")
    r.bold = True
    r.font.name = "Calibri"
    r.font.size = Pt(10.5)
    r.font.color.rgb = IEEE_BLUE
    return p


def add_h2(doc, letter, title):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(7)
    pf.space_after = Pt(3)
    pf.keep_with_next = True
    r = p.add_run(f"{letter}.  {title.upper()}")
    r.bold = True
    r.italic = True
    r.font.name = "Calibri"
    r.font.size = Pt(9.5)
    r.font.color.rgb = DARK_NAVY
    return p


def add_full_width_figure(doc, fig_file, fig_num, caption_text, width_in=7.05):
    switch_columns(doc, 1)
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(5)
    p_img.paragraph_format.space_after = Pt(3)
    p_img.paragraph_format.keep_with_next = True
    p_img.add_run().add_picture(os.path.join(FIG_DIR, fig_file), width=Inches(width_in))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after = Pt(7)
    p_cap.paragraph_format.line_spacing = 1.04
    r_lbl = p_cap.add_run(f"FIGURE {fig_num}. ")
    r_lbl.bold = True
    r_lbl.font.name = "Calibri"
    r_lbl.font.size = Pt(8.5)
    r_lbl.font.color.rgb = IEEE_BLUE
    r_txt = p_cap.add_run(caption_text)
    r_txt.bold = True
    r_txt.font.name = "Calibri"
    r_txt.font.size = Pt(8.5)
    r_txt.font.color.rgb = BODY_TEXT

    switch_columns(doc, 2)


def add_styled_table(doc, table_roman, title, headers, rows, col_widths=None, note=None, full_width=True, font_pt=7.8):
    if full_width:
        switch_columns(doc, 1)

    p_t1 = doc.add_paragraph()
    p_t1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_t1.paragraph_format.space_before = Pt(6)
    p_t1.paragraph_format.space_after = Pt(1)
    p_t1.paragraph_format.keep_with_next = True
    rt1 = p_t1.add_run(f"TABLE {table_roman}")
    rt1.bold = True
    rt1.font.name = "Calibri"
    rt1.font.size = Pt(8.5)
    rt1.font.color.rgb = IEEE_BLUE

    p_t2 = doc.add_paragraph()
    p_t2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_t2.paragraph_format.space_before = Pt(0)
    p_t2.paragraph_format.space_after = Pt(3.5)
    p_t2.paragraph_format.keep_with_next = True
    rt2 = p_t2.add_run(title.upper())
    rt2.bold = True
    rt2.font.name = "Calibri"
    rt2.font.size = Pt(8.3)
    rt2.font.color.rgb = DARK_NAVY

    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl)

    # Header row
    hdr_row = tbl.rows[0]
    trPr = hdr_row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
    for ci, h_text in enumerate(headers):
        cell = hdr_row.cells[ci]
        if col_widths:
            cell.width = Inches(col_widths[ci])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_shading(cell, HEX_HDR_BG)
        set_cell_margins(cell, top=55, bottom=55, left=65, right=65)
        cp = cell.paragraphs[0]
        cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
        cp.paragraph_format.space_before = Pt(0)
        cp.paragraph_format.space_after = Pt(0)
        cp.paragraph_format.line_spacing = 1.03
        cr = cp.add_run(h_text)
        cr.bold = True
        cr.font.name = "Calibri"
        cr.font.size = Pt(font_pt)
        cr.font.color.rgb = DARK_NAVY

    for ri, row_vals in enumerate(rows):
        row = tbl.rows[ri + 1]
        r_trPr = row._tr.get_or_add_trPr()
        r_trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        fill = HEX_ZEBRA if ri % 2 == 1 else "FFFFFF"
        for ci, val in enumerate(row_vals):
            cell = row.cells[ci]
            if col_widths:
                cell.width = Inches(col_widths[ci])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_shading(cell, fill)
            set_cell_margins(cell, top=32, bottom=32, left=60, right=60)
            cp = cell.paragraphs[0]
            cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
            cp.paragraph_format.space_before = Pt(0)
            cp.paragraph_format.space_after = Pt(0)
            cp.paragraph_format.line_spacing = 1.04
            text_s = str(val).replace("`", "")
            base_bold = ci == 0 and len(headers) <= 5
            # Split inline **bold** segments while preserving glob paths like raw-cad/**
            parts = re.split(r"(\*\*[^*\s][^*]*?\*\*)", text_s)
            for part in parts:
                if not part:
                    continue
                is_b = part.startswith("**") and part.endswith("**") and len(part) > 4
                seg = part[2:-2] if is_b else part
                cr = cp.add_run(seg)
                cr.bold = base_bold or is_b
                cr.font.name = "Calibri"
                cr.font.size = Pt(font_pt)
                cr.font.color.rgb = BODY_TEXT

    if note:
        p_n = doc.add_paragraph()
        p_n.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p_n.paragraph_format.space_before = Pt(2.5)
        p_n.paragraph_format.space_after = Pt(6)
        p_n.paragraph_format.line_spacing = 1.02
        rn = p_n.add_run(note)
        rn.italic = True
        rn.font.name = "Calibri"
        rn.font.size = Pt(7.5)
        rn.font.color.rgb = MUTED_GRAY
    else:
        p_sp = doc.add_paragraph()
        p_sp.paragraph_format.space_before = Pt(0)
        p_sp.paragraph_format.space_after = Pt(4)

    if full_width:
        switch_columns(doc, 2)


def build_document():
    doc = Document()

    # Configure default Normal style
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(9.5)
    normal.font.color.rgb = BODY_TEXT

    # Page 1 section (single column masthead, title, abstract, index terms)
    sec0 = doc.sections[0]
    set_section_margins(sec0)
    set_columns(sec0, num_cols=1)
    sec0.different_first_page_header_footer = True

    # Running Header (pages 2+)
    hdr = sec0.header
    hp = hdr.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.LEFT
    hr = hp.add_run("MATISSE IFARLAB-EDIH Browser-Based Industrial Digital Twin Platform")
    hr.font.name = "Calibri"
    hr.font.size = Pt(8)
    hr.font.color.rgb = MUTED_GRAY
    set_paragraph_bottom_border(hp, color_hex=HEX_BORDER, sz="4")

    # Running Footer (pages 2+)
    ftr = sec0.footer
    fp = ftr.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.LEFT
    fr1 = fp.add_run("VOLUME XX, 2026\t\t")
    fr1.font.name = "Calibri"
    fr1.font.size = Pt(8)
    fr1.font.color.rgb = MUTED_GRAY
    fr2 = fp.add_run("Page ")
    fr2.font.name = "Calibri"
    fr2.font.size = Pt(8)
    fr2.font.color.rgb = MUTED_GRAY
    add_page_number_field(fp.add_run())

    # First-page footer
    fp0 = sec0.first_page_footer.paragraphs[0]
    fp0.alignment = WD_ALIGN_PARAGRAPH.LEFT
    fr0 = fp0.add_run("VOLUME XX, 2026    •    Manuscript prepared for IEEE Access submission (Open-Author / MATISSE-ESOGU Draft)")
    fr0.font.name = "Calibri"
    fr0.font.size = Pt(7.8)
    fr0.font.color.rgb = MUTED_GRAY

    # IEEE Access Masthead Bar (2-column borderless table)
    mt = doc.add_table(rows=1, cols=2)
    mt.alignment = WD_TABLE_ALIGNMENT.CENTER
    mt.autofit = False
    c0, c1 = mt.rows[0].cells
    c0.width = Inches(4.8)
    c1.width = Inches(2.46)
    p0 = c0.paragraphs[0]
    p0.paragraph_format.space_after = Pt(1)
    r_d = p0.add_run("Date of publication xxxx 00, 0000, date of current version xxxx 00, 0000.\n")
    r_d.font.name = "Calibri"
    r_d.font.size = Pt(7.5)
    r_d.font.color.rgb = MUTED_GRAY
    r_doi = p0.add_run("Digital Object Identifier 10.1109/ACCESS.2026.Doi Number")
    r_doi.italic = True
    r_doi.font.name = "Calibri"
    r_doi.font.size = Pt(7.5)
    r_doi.font.color.rgb = MUTED_GRAY

    p1 = c1.paragraphs[0]
    p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p1.paragraph_format.space_after = Pt(1)
    r_logo = p1.add_run("IEEE Access")
    r_logo.bold = True
    r_logo.font.name = "Calibri"
    r_logo.font.size = Pt(17)
    r_logo.font.color.rgb = IEEE_BLUE
    r_tag = p1.add_run("\nMultidisciplinary  :  Rapid Review  :  Open Access Journal")
    r_tag.font.name = "Calibri"
    r_tag.font.size = Pt(6.5)
    r_tag.font.color.rgb = MUTED_GRAY
    set_paragraph_bottom_border(p1, color_hex=HEX_BLUE, sz="12")
    set_paragraph_bottom_border(p0, color_hex=HEX_BLUE, sz="12")

    # Title
    pt = doc.add_paragraph()
    pt.paragraph_format.space_before = Pt(10)
    pt.paragraph_format.space_after = Pt(6)
    pt.paragraph_format.line_spacing = 1.08
    rt = pt.add_run(
        "A Browser-Based Industrial Digital Twin Platform for Robotic Workcell Monitoring, "
        "Spatial Engineering, Evidence-Grounded AI Assistance, and Revision-Scoped Verification and Validation"
    )
    rt.bold = True
    rt.font.name = "Calibri"
    rt.font.size = Pt(20)
    rt.font.color.rgb = IEEE_BLUE

    # Authors & Affiliation
    pa = doc.add_paragraph()
    pa.paragraph_format.space_before = Pt(2)
    pa.paragraph_format.space_after = Pt(2)
    ra = pa.add_run("[Author names and verified IEEE membership designations, if applicable]")
    ra.bold = True
    ra.font.name = "Calibri"
    ra.font.size = Pt(11)
    ra.font.color.rgb = DARK_NAVY

    paff = doc.add_paragraph()
    paff.paragraph_format.space_before = Pt(0)
    paff.paragraph_format.space_after = Pt(2)
    raff = paff.add_run(
        "Intelligent Factory and Robotics Laboratory (IFARLAB-EDIH) & Autonomous Systems and Reliability Laboratory (ASRLab), "
        "Department of Software Engineering, Eskişehir Osmangazi University, 26040 Eskişehir, Türkiye\n"
        "Corresponding author: [Name and institutional email address].\n"
        "This work was conducted within the Horizon Europe / Chips JU MATISSE project (Grant Agreement No. 101140216); "
        "final funding and institutional acknowledgments to be confirmed by the authors prior to submission."
    )
    raff.font.name = "Calibri"
    raff.font.size = Pt(8.3)
    raff.font.color.rgb = MUTED_GRAY

    # Abstract
    pabs = doc.add_paragraph()
    pabs.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pabs.paragraph_format.space_before = Pt(8)
    pabs.paragraph_format.space_after = Pt(5)
    pabs.paragraph_format.line_spacing = 1.08
    r_al = pabs.add_run("ABSTRACT  ")
    r_al.bold = True
    r_al.font.name = "Calibri"
    r_al.font.size = Pt(9.5)
    r_al.font.color.rgb = IEEE_BLUE
    r_at = pabs.add_run(
        "Deploying interactive three-dimensional (3D) industrial digital twins in standard web browsers requires balancing "
        "kinematic and geometric fidelity against real-time graphics pacing, provenance-aware telemetry handling, safe AI "
        "assistance, and transparent verification and validation (V&V). This paper presents the MATISSE IFARLAB-EDIH "
        "Monitoring Tool, a browser-based industrial digital twin platform integrating six manufacturing workcells and 24 "
        "registered assets within a unified React, Three.js/WebGL2, WebXR, and Express architecture. A read-only MongoDB "
        "Atlas Server-Sent Events (SSE) digital shadow drives a dual-robot monitoring station (Universal Robots UR10e on a "
        "7th-axis rail and Kawasaki RS005L on an Automated Guided Vehicle) via an imperative pose bridge with zero canvas "
        "React commits, while separate controllers animate four robotic demonstration cells and a dual 5-axis bus-body "
        "inspection cell. Across six staged engineering phases, progressive loading reduced cold time-to-first-interactive "
        "by 77.2% under software WebGL (17.46 s to 3.98 s). Controlled single-change A/B GPU isolation on an integrated "
        "Intel Arc 140V GPU resolved forward-lighting, clearcoat, 1 Hz texture-upload, draw-call, and X-Ray overdraw "
        "bottlenecks, elevating default 1920×1080 Balanced performance from 4.93 FPS (p95: 703.7 ms) to 55.96 FPS average / "
        "59.52 FPS median (p95: 24.6 ms; 11.4× speedup) and engineering X-Ray view from 0.9 FPS to 55.62 FPS (62× recovery). "
        "An offline-default bilingual (EN/TR) Industrial AI Copilot backed by an 84-node knowledge graph, allowlist-only "
        "BM25 retrieval (9 documents, 114 SHA-256 chunks), and 13 read-only tools passed 26/26 deterministic evaluation "
        "cases (0.26 ms median, 0% unsupported claims). A standalone revision-scoped V&V Center (/vv/) linked 12/12 "
        "requirements to SHA-256-digested artifacts across 155/155 passing automated tests, 14/14 synthetic telemetry fault "
        "cases, sub-picometre model forward-kinematic agreement (≤5.44×10⁻¹³ mm), and counterbalanced 600-second hardware "
        "stability pairs (Phase 5.2 47.25 FPS vs. Phase 6 51.24 FPS, budget PASS). Production historical archive access, "
        "physical robot telemetry and TCP calibration, physical VR headset trials, authorized source CAD comparison, live "
        "LLM inference, and manual user acceptance remain explicitly open and unverified."
    )
    r_at.font.name = "Times New Roman"
    r_at.font.size = Pt(9.2)
    r_at.font.color.rgb = BODY_TEXT

    # Index Terms
    pik = doc.add_paragraph()
    pik.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pik.paragraph_format.space_before = Pt(2)
    pik.paragraph_format.space_after = Pt(8)
    r_il = pik.add_run("INDEX TERMS  ")
    r_il.bold = True
    r_il.font.name = "Calibri"
    r_il.font.size = Pt(9.0)
    r_il.font.color.rgb = IEEE_BLUE
    r_it = pik.add_run(
        "Browser-based 3D visualization, digital shadow, digital twin, industrial robotics, knowledge graph, "
        "performance engineering, retrieval-augmented generation, software verification and validation, WebGL2, WebXR."
    )
    r_it.font.name = "Times New Roman"
    r_it.font.size = Pt(9.0)
    r_it.font.color.rgb = BODY_TEXT
    set_paragraph_bottom_border(pik, color_hex=HEX_BORDER, sz="6")

    # =========================================================================
    # SWITCH TO TWO-COLUMN BODY
    # =========================================================================
    switch_columns(doc, 2)

    # ---------------- I. INTRODUCTION ----------------
    add_h1(doc, "I", "Introduction")
    add_body_p(
        doc,
        "Industrial digital twins combine geometric representations of shop-floor assets with live operational telemetry, "
        "engineering analysis tools, and model-based verification workflows [1]–[4]. Delivering these capabilities directly "
        "in standard web browsers eliminates client installation overhead, simplifies cross-institutional demonstrations, "
        "and enables unified desktop, mobile, and WebXR access [5], [6]. Yet browser-based industrial 3D environments face "
        "four coupled engineering barriers: (i) rendering multi-million-triangle Computer-Aided Design (CAD) and Robot "
        "Operating System (ROS) meshes at interactive frame rates on commodity integrated GPUs without silent shader-compile "
        "freezes or memory drift; (ii) strictly separating physical shop-floor telemetry from simulated scenarios, manual "
        "previews, and synthetic test data so operators never mistake modeled motion for physical state [3], [7]; (iii) "
        "integrating natural-language AI assistance without leaking confidential CAD or credentials, executing unauthorized "
        "robot commands, or fabricating unmeasured key performance indicators (KPIs); and (iv) providing traceable, "
        "revision-scoped verification and validation (V&V) that distinguishes software/model verification from physical "
        "shop-floor validation [8]–[10].",
        first_indent=0,
    )
    add_body_p(
        doc,
        "Within the European Horizon Europe / Chips JU MATISSE project (Model-Based Engineering of Digital Twins for Early "
        "Verification and Validation of Industrial Systems, Grant Agreement No. 101140216) [11], [12], Eskişehir Osmangazi "
        "University's Intelligent Factory and Robotics Laboratory (IFARLAB-EDIH) and Autonomous Systems and Reliability "
        "Laboratory (ASRLab) developed the MATISSE IFARLAB-EDIH Monitoring Tool (deployed at https://www.asrlab.cloud/). "
        "Starting from a baseline 3D workcell viewer (commit 0756685, v3.3.3), the platform evolved across six controlled "
        "engineering phases (Phases 1 through 6.1, current revision f47b1df) into a modular industrial digital twin platform "
        "housing six workcells and 24 registered assets: a live physical monitoring station pairing a Universal Robots UR10e "
        "(6-DOF arm on a 7th linear rail axis) with a Kawasaki RS005L (6-DOF arm mounted on a rail-guided OTA Automated "
        "Guided Vehicle), four simulated IFARLAB manufacturing scenarios (Pick & Place, Screwdriving, Two-Sided Inspection, "
        "and Door Assembly), and an industrial bus-body inspection cell featuring two 5-axis portal gantry robots (R1 "
        "underbody and R2 roof) derived from confidential MATISSE partner CAD.",
    )
    add_body_p(
        doc,
        "Following Kritzinger et al.'s canonical integration taxonomy [3], the platform explicitly distinguishes a read-only "
        "Digital Shadow—unidirectional physical joint/rail telemetry polled from MongoDB Atlas over Server-Sent Events (SSE) "
        "into the live monitoring station—from Digital Models that drive deterministic task simulations in the remaining "
        "five workcells. No physical robot actuation or database write path exists in the browser client. The principal "
        "engineering and empirical contributions of this study are:",
    )
    add_bullet_p(
        doc,
        "Unified Four-Tier Browser Architecture & Spatial Engineering: ",
        "A single-canvas React 18 / Three.js / WebGL2 / WebXR platform featuring progressive Suspense loading (-77.2% cold "
        "first-interactive latency under SwiftShader), an interactive 6-cell / 24-asset SVG factory map, world-space raycast "
        "measurement, reversible isolation/X-Ray/wireframe/section planes, five simulated lighting presets, Presentation "
        "Mode with permission-gated PNG capture, and Meta Quest 3 WebXR emulator lifecycle integration.",
    )
    add_bullet_p(
        doc,
        "Provenance-Safe Telemetry & Independent Source-Time Replay: ",
        "A strict telemetry contract (Schema v1) enforcing source freshness (<10 s), bounded forward clock skew (≤5 s), "
        "imperative scene pose updates (0 canvas React commits across 80 live SSE events), opt-in tab-memory session "
        "recording (≤20,000 samples), independent source-time playback (0.25×–4× with ≥10 s gap handling), synchronized "
        "joint/timing analytics, and forward-kinematic model TCP path projection.",
    )
    add_bullet_p(
        doc,
        "Controlled Single-Change GPU Bottleneck Isolation & Recovery: ",
        "An empirical performance engineering study proving that 17 simultaneous forward PBR lights, 112 clearcoat "
        "materials, a 1 Hz non-power-of-two (NPOT) canvas mipmap stall, static draw saturation, and double-sided shadow-"
        "casting X-Ray clones caused a desktop collapse to 4.93 FPS, and demonstrating recovery to 55.96 FPS average / "
        "59.52 FPS median (11.4× speedup at native 1920×1080) and 55.62 FPS in X-Ray engineering view (62× recovery) under "
        "a version-controlled regression budget.",
    )
    add_bullet_p(
        doc,
        "Offline-Default, Evidence-Grounded Bilingual Industrial AI Copilot: ",
        "A zero-startup-overhead EN/TR assistant combining an 84-node / 225-edge knowledge graph, allowlist-only BM25 "
        "retrieval (9 documents, 114 SHA-256 chunks, excluding .env and raw-cad/), 13 read-only tools, exploratory MAD/IQR "
        "deviation checks (N ≥ 8), prompt-injection/confidentiality guards, allowlisted read-only 3D actions, 7 local "
        "Markdown/JSON engineering reports, and a server-side LLM adapter abstraction (live LLM status: pending).",
    )
    add_bullet_p(
        doc,
        "Revision-Scoped V&V Center & Counterbalanced Stability Evidence: ",
        "A standalone /vv/ workspace binding 12 requirements and 19 verification/validation cases to Git commits and "
        "SHA-256 digests across 155/155 automated tests, 14/14 synthetic telemetry faults, sub-picometre model TCP checks, "
        "76-GLB CAD fidelity and WebGL2 GLSL cable-chain audits, and counterbalanced 600-second A↔B hardware runs.",
    )
    add_body_p(
        doc,
        "Crucially, this study separates verified software and model findings from unverified physical claims. Production "
        "historical archiving (blocked by a read-only singleton Atlas document), synchronized physical robot observations, "
        "physical TCP calibration, physical VR headset profiling, authorized source STEP comparison, live LLM inference, "
        "an unreproduced React #185 error, and manual release acceptance are retained as open boundaries rather than "
        "claimed as completed validations.",
    )

    # ---------------- II. BACKGROUND AND RELATED WORK ----------------
    add_h1(doc, "II", "Background and Related Work")

    add_h2(doc, "A", "Industrial Digital Twins, Digital Shadows, and Reference Frameworks")
    add_body_p(
        doc,
        "Grieves and Vickers [1] conceptualized the Digital Twin as a triad linking physical space, virtual space, and "
        "information flow across the product lifecycle. Subsequent surveys by Tao et al. [2], Rasheed et al. [4], and "
        "Fuller et al. [5] mapped five-dimensional digital twin architectures across manufacturing, prognostics, and "
        "cyber-physical integration. To prevent terminological inflation, Kritzinger et al. [3] classified implementations "
        "by automated data-flow direction: Digital Models (manual exchange), Digital Shadows (automated physical-to-virtual "
        "flow), and full Digital Twins (automated bidirectional actuation). International standardization via ISO 23247-1 "
        "[7] and companion NIST manufacturing analyses by Shao and Helu [6] formalize a four-domain reference model "
        "separating Observable Manufacturing Elements, Device Communication, Digital Twin Entities, and User Entities.",
    )
    add_body_p(
        doc,
        "Within model-driven engineering, the Horizon Europe MATISSE consortium addresses federated digital twins for "
        "early industrial V&V [11], identifying cross-tool traceability, provenance preservation, and model federation as "
        "primary industrial adoption barriers [12]. Commercial and open-source platforms inform complementary architectural "
        "patterns: Autodesk Tandem links equipment registries to spatial context and data streams [13]; Foxglove enforces "
        "source-isolated 3D inspection and cursor-synchronized playback [14]; NVIDIA Omniverse FactoryExplorer and Isaac "
        "Sim decouple physics simulation from high-fidelity rendering [15]; and Siemens Digital Twin Composer, realvirtual.io, "
        "and 3dverse Manufacturing organize browser-accessible factory commissioning and visualization [16]. Our platform "
        "synthesizes these reference patterns inside a self-contained web stack tailored to resource-constrained academic "
        "and industrial testbeds without requiring proprietary cloud rendering infrastructure.",
    )

    add_h2(doc, "B", "Browser-Based Robotics Visualization, WebGL2 Optimization, and WebXR")
    add_body_p(
        doc,
        "Robotic workcells are commonly described using URDF/Xacro kinematic trees and Gazebo SDF world specifications "
        "[17], [18]. Translating multi-robot ROS 2 cells and industrial STEP assemblies into browser-delivered Three.js / "
        "WebGL2 scenes [19] requires aggressive geometry compression (e.g., glTF 2.0 with self-hosted Draco decoding [20]), "
        "multi-tier level-of-detail (LOD) meshes, and careful forward-rendering light management. While WebGL2 [19] and the "
        "W3C WebXR Device API [21] enable zero-install desktop and head-mounted display (HMD) visualization, prior studies "
        "rarely publish controlled single-change GPU bottleneck isolations, per-pass draw/shadow breakdowns, or multi-minute "
        "counterbalanced stability traces comparing sequential releases on integrated laptop GPUs. Our work addresses this "
        "gap with reproducible, headed Chrome telemetry, asynchronous WebGL2 GPU timer queries, and Chrome DevTools "
        "compositor trace audits.",
    )

    add_h2(doc, "C", "Evidence-Grounded Industrial AI and Formal V&V Standards")
    add_body_p(
        doc,
        "Retrieval-Augmented Generation (RAG) [22] and lexical ranking such as Okapi BM25 [23] mitigate hallucination by "
        "grounding responses in external corpora, yet industrial deployments introduce strict confidentiality (protecting "
        "CAD files and API credentials), prompt-injection resistance, and epistemic honesty requirements (refusing to "
        "fabricate OEE, Remaining Useful Life [RUL], or failure diagnostics when no underlying sensors exist). On the V&V "
        "axis, IEEE Std 1012-2016 [8], ISO/IEC/IEEE 15288:2023 [9], ISO/IEC/IEEE 29119-2:2021 [24], ISO/IEC/IEEE 29148:2018 "
        "[25], and ISO/IEC 25010:2023 [26] establish traceable lifecycle, requirements, testing, and quality separation, "
        "while ASME V&V 10/20 [27], [28], NASA-STD-7009B [10], FMI 3.0.2 / SSP 2.0.1 [29], and IEEE research "
        "reproducibility guidelines [30] separate mathematical/model verification from physical validation with stated "
        "measurement uncertainty. Our platform operationalizes these principles directly inside an interactive /vv/ center "
        "without falsely claiming formal standard certification or machine-safety approval.",
    )

    # ---------------- III. RESEARCH OBJECTIVES AND REQUIREMENTS ----------------
    add_h1(doc, "III", "Research Objectives and System Requirements")
    add_body_p(
        doc,
        "To systematically evaluate whether a browser-based industrial digital twin can unify live monitoring, spatial "
        "engineering, historical analytics, AI assistance, and formal V&V on commodity client hardware, five research "
        "questions guide the engineering design and experimental evaluation:",
        first_indent=0,
    )
    add_bullet_p(doc, "RQ1 (Architecture & Provenance): ", "Can a single-canvas browser digital twin unify read-only physical robotic telemetry, multi-cell simulations, spatial engineering tools, and WebXR while maintaining strict separation between physical observations, modeled simulations, and synthetic data?")
    add_bullet_p(doc, "RQ2 (Real-Time Graphics Recovery): ", "Which shader, lighting, texture, and draw-call mechanisms govern real-time WebGL2 performance on integrated desktop GPUs, and how effectively can controlled single-change isolation and versioned budgets sustain ~60 Hz pacing across interactive workflows?")
    add_bullet_p(doc, "RQ3 (Replay & Offline Model Fidelity): ", "How can receiver-independent source-time replay, model-derived TCP paths, multi-tier CAD deviations, and GPU shader equivalence for dynamic cable-chain folding be verified reproducibly without altering confidential source CAD?")
    add_bullet_p(doc, "RQ4 (Safe Industrial AI Assistance): ", "Can a bilingual (EN/TR) Industrial AI Copilot deliver evidence-classified answers, allowlisted 3D actions, and deterministic engineering reports offline with zero startup overhead, strict confidential-file exclusion, and zero fabricated KPIs?")
    add_bullet_p(doc, "RQ5 (Revision-Scoped V&V & Stability): ", "How can requirements, SHA-256-digested multi-class evidence, and counterbalanced 600-second hardware benchmarks prevent overclaiming while transparently surfacing unresolved runtime and physical validation gaps?")

    add_body_p(
        doc,
        "These questions map to six foundational system requirements: strict read-only physical shadow isolation with "
        "freshness and clock-skew validation (R1); zero-regression interactive graphics protected by versioned structural "
        "and relative hardware budgets (R2); non-destructive spatial engineering and reversible WebXR state transitions (R3); "
        "provenance-tagged independent historical replay and model-derived TCP projection (R4); offline-default, "
        "allowlist-grounded, injection-resistant bilingual AI assistance with zero client secrets (R5); and revision-scoped "
        "traceability distinguishing software/model verification from blocked physical validation (R6). Within Phase 6, "
        "these six system requirements are decomposed into 12 formal cataloged requirements (REQ-ASSETS, REQ-CAMERA, "
        "REQ-SSE, REQ-REPLAY, REQ-GPU, REQ-TCP, REQ-CAD, REQ-COPILOT, REQ-SAFE-ACTIONS, REQ-XR, REQ-VV, and REQ-ACCESS) "
        "linked to 19 verification and validation test cases in client/src/vv/catalog.json.",
    )

    # ---------------- IV. SYSTEM ARCHITECTURE ----------------
    add_h1(doc, "IV", "System Architecture and Multi-Cell Environment")

    add_h2(doc, "A", "Four-Tier Platform Architecture")
    add_body_p(
        doc,
        "Fig. 1 presents the four-tier architecture of the MATISSE IFARLAB-EDIH Monitoring Tool, organized as a lightweight "
        "monorepo separating the React 18 / Three.js single-page application (client/) from the Node.js / Express read-only "
        "API and presence backend (api/). Tier 1 delivers multi-modal access across desktop, responsive mobile (down to "
        "390×844 touch viewports with zero horizontal overflow), and WebXR headsets, exposing four routes: the main 3D "
        "factory canvas (/), bilingual technical documentation (/docs/), VR training guide (/vr/), and standalone "
        "Verification & Validation Center (/vv/). Route-level code splitting ensures /docs/, /vr/, and /vv/ never preload "
        "3D meshes or WebGL contexts.",
    )

    add_full_width_figure(
        doc,
        "fig1_architecture_en.png",
        1,
        "Four-tier browser-based industrial digital twin architecture of the MATISSE IFARLAB-EDIH Monitoring Tool "
        "(revision f47b1df), integrating multi-modal client/WebXR access, deterministic V&V and evidence-grounded AI "
        "governance, a unified single-canvas WebGL2 scene, and read-only telemetry/offline CAD pipelines.",
        width_in=6.80,
    )

    add_body_p(
        doc,
        "Tier 2 hosts deterministic governance modules that never enter the 60 Hz WebGL frame loop: the revision-scoped "
        "V&V workspace (client/src/vv/), the 84-node industrial knowledge graph, the allowlist-only BM25 retriever, and "
        "13 schema-validated read-only AI tools. Tier 3 executes the single unified React Three Fiber (R3F) / WebGL2 canvas, "
        "combining progressive Suspense loading, imperative physical pose updates for the monitoring station, reversible "
        "spatial engineering overrides, and deterministic controllers for five simulated workcells. Tier 4 encapsulates "
        "the read-only MongoDB Atlas SSE poller, the separate anonymous visitor presence WebSocket (/api/presence), local "
        "tab-memory replay storage, and the offline FreeCAD/Draco/V&V verification toolchain. Table I summarizes the "
        "verified hardware, browser, and software runtime specifications used across all controlled experiments.",
    )

    add_styled_table(
        doc,
        "I",
        "Verified Hardware, Software, and Experimental Runtime Environment",
        ["Component", "Verified Specification & Experimental Scope"],
        [
            ["Client Frontend Stack", "React 18.3.1 (CRA / react-scripts), React Three Fiber 8.18.0, Three.js r169, @react-three/drei, @react-three/postprocessing 2.19.1, Postprocessing 6.39.5"],
            ["Backend & Transport", "Node.js 24.17.0, Express, official mongodb driver (read-only Atlas poll ≥250 ms), native SSE (/api/telemetry/joint-states/stream), WebSocket (/api/presence), optional /api/copilot/*"],
            ["Hardware GPU Testbed", "Intel(R) Arc(TM) 140V GPU (16 GB shared), ANGLE Direct3D11 (vs_5_0 ps_5_0), driver 32.0.101.8860, WebGL2 hardware acceleration enabled"],
            ["Software WebGL Backend", "ANGLE Google Vulkan 1.3.0 SwiftShader (CPU software rasterization, evaluated separately from hardware GPU)"],
            ["Host OS & Browser", "Windows 11 (Windows_NT 10.0.26300, Balanced power plan, AC verified via --require-ac), Headed Google Chrome 158.0.8127.37, 1440×900 logical display (nativeDpr: 2, 60 Hz)"],
            ["XR Validation Environment", "Meta Quest 3 IWER WebXR browser emulator (?vremu=1); physical headset hardware evaluation remains open"],
            ["Offline CAD & Asset Stack", "FreeCAD 1.1+ STEP→GLB pipeline, self-hosted Draco decoder (client/public/draco/), 76 inspection GLBs (hi/lo/vr tiers), ROS 2 STL robot/facility meshes, local Piper/Zerre TTS clips"],
            ["Evaluated Git Revisions", "Original baseline 0756685 (v3.3.3); Phase 1 e484320; Phase 2 d231ddf; Phase 3 dd60883; Phase 4 2603f22; Phase 5 3b504ee; Phase 5.1 56b97c1; Phase 5.2 RC fd3de50; Phase 6 6ddf00b / 664dd74; Phase 6.1 f47b1df"],
        ],
        col_widths=[1.85, 5.41],
        note="Hardware WebGL2 and software SwiftShader measurements are strictly separated throughout this study. Windows CIM counters were access-denied in the client environment; host CPU% and free RAM were sampled via Node os API at ~1 Hz.",
        full_width=True,
    )

    add_h2(doc, "B", "Six Workcells, 24 Registered Assets, and Kinematic/CAD Sourcing")
    add_body_p(
        doc,
        "A single authoritative asset registry (client/src/components/assetRegistry.js) unifies all six workcells and 24 "
        "individually addressable industrial assets across the Asset Explorer, interactive SVG minimap, 3D scene raycast "
        "picking, guided camera presets, and AI knowledge graph (Table II). Rather than approximating robots with primitive "
        "cylinders, the UR10e and Kawasaki RS005L arms and the IFARLAB safety fencing, cabinets, tables, conveyor, and floor "
        "rails are reconstructed from their authentic ROS 2 description packages (Universal_Robots_ROS2_Description and "
        "mobile_manipulator_description) and Gazebo world layout (ifarlab.sdf / whole_ifarlab_gazebo.launch.py). Joint "
        "offsets, rotational axes, and spawn poses are transcribed directly from .xacro definitions. Three auxiliary props "
        "(chassis.stl, alumuniumtable.stl, conveyorbelt.stl) lacked launch-file transforms and are transparently documented "
        "as best-effort placements from raw STL coordinates.",
    )

    add_styled_table(
        doc,
        "II",
        "Registered Factory Workcells, 24 Industrial Assets, Provenance Classes, and Kinematic Parameters",
        ["Workcell (ID)", "Registered Assets (Count)", "Data / Motion Source", "Kinematic / Engineering Specification"],
        [
            ["1. Live Monitoring (monitoring)", "UR10e, Kawasaki RS005L, OTA AGV, Conveyor (4)", "Physical Digital Shadow (MongoDB Atlas SSE); Conveyor static", "UR10e: 6-DOF + 7th linear rail (20 chain nodes, 12.5 kg, 1,300 mm reach); Kawasaki RS005L: 6-DOF + OTA AGV floor rail (18 chain nodes, SCHUNK EGP-50)"],
            ["2. Pick & Place (pick-place)", "UR10e·01, Kawasaki·01, Moving Gripper, SICK Camera, Conveyor (5)", "Deterministic local simulation", "Coordinated box pick-and-place between conveyor and worktable; SICK flange vision preview"],
            ["3. Screwdriving (screwdriving)", "UR10e·02, Kawasaki·02, Screwdriving Tool (3)", "Deterministic local simulation", "Bounded inverse kinematics (CATCH_UP = 0.12 s, 1.73×10⁻¹⁸ rad finite-difference delta over 120 steps)"],
            ["4. Two-Sided Inspection (dual-inspection)", "UR10e·03, Kawasaki·03, Inspection Tool, Rear Camera (4)", "Deterministic local simulation", "Dual-arm synchronized surface scan over shared aluminum chassis model"],
            ["5. Door Assembly (door-assembly)", "UR10e·04, Kawasaki·04, Assembly Tool, Rear Camera (4)", "Deterministic local simulation", "Automotive door-panel presentation and collaborative fastening sequence"],
            ["6. Bus-Body Inspection (bus-inspection)", "Gantry R1 (Underbody), Gantry R2 (Roof), R1 & R2 Camera Heads (4)", "Deterministic local simulation (Confidential CAD)", "Dual 5-axis portal gantries (3 linear: A1 0–15,247 mm CAD-confirmed vs. 16,000 mm nominal deck; A2 3,350 mm; A3 1,800 mm; 2 rotary: ±180° convention); Basler ace, RealSense D455, SICK DT35; GPU vertex-shader U-loop cable-chain fold"],
        ],
        col_widths=[1.45, 1.85, 1.45, 2.51],
        note="Total: 6 workcells, 24 assets (3 physical-shadow tracked: ur10e, kawasaki, monitoring-agv; 21 simulated/static). Bus-body inspection meshes derive from confidential MATISSE partner STEP geometry (raw-cad/ is git-ignored) and use three self-hosted Draco GLB tiers (hi: 8.24M tri, lo: 1.47M tri, vr: 322.8k tri).",
        full_width=True,
    )

    add_body_p(
        doc,
        "The bus-body inspection cell models two parallel 5-axis gantry robots straddling a full-scale bus body-in-white "
        "(R1 scanning the underbody over 55 trajectory legs; R2 scanning the cabin roof through the window band over 39 "
        "legs) using trapezoidal velocity profiles (client/src/components/otokarAxes.js). Notably, geometric cross-checks "
        "against the STEP exports confirmed that the physical rail length (16,207 mm) minus carriage width (960 mm) yields "
        "15,247 mm of usable Axis 1 travel—753 mm less than the 16,000 mm nominal figure in the source presentation deck. "
        "Rather than artificially stretching CAD geometry, the runtime clamps Axis 1 to the CAD-verified 15,247 mm span "
        "and logs the discrepancy as an explicit open engineering question. To eliminate runtime CDN dependencies on "
        "shop-floor networks, the Draco mesh decoder is self-hosted in client/public/draco/.",
    )

    add_h2(doc, "C", "Progressive Loading, Spatial Engineering, and WebXR Continuity")
    add_body_p(
        doc,
        "Phase 2 partitioned scene mounting across independent React <Suspense> boundaries: the warehouse shell, concrete "
        "floor, HDR environment, and live monitoring station establish early interactivity (matisse:first-interactive-factory) "
        "while the remaining demonstration cells, bus inspection cell, and hall dressing resolve asynchronously in the "
        "background until matisse:full-factory. The Spatial Engineering workspace operates in-place on the existing WebGL "
        "canvas without remounting animations: (i) an interactive SVG floor map derived from live world-space bounding "
        "boxes synchronizes selection, viewing heading, guided-tour targets, and anonymous presence avatars; (ii) world-space "
        "raycast measurement computes Euclidean, horizontal, and vertical distances (m / mm) across visible non-clipped "
        "surfaces; (iii) asset/cell isolation, wireframe, opacity-adjustable X-Ray, and reversible X/Y/Z section planes "
        "use temporary per-material clones that preserve pre-existing roller-shutter (GarageDoors) clipping and restore "
        "exact material identity upon exit; and (iv) orthographic top/front/side/isometric presets hide the warehouse roof "
        "for unobstructed plan inspection.",
    )
    add_body_p(
        doc,
        "Phase 4 refined physically based materials (scenePalette.js, verified by inspection:check-palette), added compact "
        "512² floor and 1024² lightmap WebP tiers (-728.3 KB transfer, -40.9 MB estimated RGBA8 VRAM on Performance/VR), "
        "five simulated lighting presets (Standard industrial, Daylight, Overcast daylight, Evening shift, Presentation—explicitly "
        "labeled as visual presets rather than live facility sensors), a Viewport-anchored Presentation Mode with "
        "permission-gated local PNG capture (avoiding permanent preserveDrawingBuffer overhead) and race-free camera "
        "restoration, split desktop/XR spatial audio gains with full Web Audio teardown, and Meta Quest 3 WebXR transitions. "
        "Upon entering an immersive WebXR session, desktop orthographic projection, spatial overlays, X-Ray/section "
        "overrides, and postprocessing automatically disengage and restore cleanly upon session exit.",
    )

    # ---------------- V. TELEMETRY, REPLAY & AI COPILOT ----------------
    add_h1(doc, "V", "Dual-Path Telemetry, Historical Replay, and Industrial AI Copilot")

    add_h2(doc, "A", "Read-Only Physical Digital Shadow and Imperative Scene Bridge")
    add_body_p(
        doc,
        "Fig. 2 illustrates the strict three-path data architecture governing robot state in the monitoring station. In "
        "Path A (Physical Digital Shadow), api/server.js polls a single MongoDB Atlas joint_states collection (prioritizing "
        "_id: \"latest\", falling back to newest ts, minimum interval 250 ms), validates seven finite axis values per arm "
        "(1 linear rail position in metres followed by 6 joint angles in radians in URDF order), converts rotational joints "
        "to degrees, and broadcasts joint_states SSE events to connected clients.",
    )

    add_full_width_figure(
        doc,
        "fig2_telemetry_replay_en.png",
        2,
        "Dual-path telemetry ingestion, imperative 3D scene pose bridge, and independent source-time historical replay "
        "pipeline. Physical SSE telemetry (Path A) never mixes with opt-in local replay (Path B) or simulated task "
        "controllers and manual previews (Path C); an invariant read-only boundary prohibits physical robot writes.",
        width_in=6.80,
    )

    add_body_p(
        doc,
        "On the client, telemetryStream.js enforces independent per-robot freshness and integrity rules: live status "
        "requires both an open SSE transport and a valid source timestamp younger than 10 s; samples more than 5 s ahead "
        "of browser reception are rejected (0–5 s forward offsets are flagged as clock-skew); duplicate or out-of-order "
        "source timestamps per robot are rejected; and the last valid physical pose is preserved across connection drops "
        "or staleness. Background tabs automatically suspend SSE and presence connections to conserve bandwidth. To "
        "eliminate React tree churn during high-frequency telemetry ingestion, Phase 5.1 introduced an imperative "
        "station-local pose subscription that updates Three.js joint transforms directly via refs, confirmed to trigger "
        "zero canvas React commits across 80 injected SSE events at 4 Hz.",
    )

    add_h2(doc, "B", "Independent Source-Time Replay, Analytics, and Model TCP")
    add_body_p(
        doc,
        "A bounded read-only probe of the configured MongoDB Atlas account (artifacts/platform-phase-3/mongodb-readonly.json) "
        "revealed only one visible collection containing a single _id: \"latest\" document with an _id index, no ts index, "
        "no TTL policy, no sequence counter, and an unchanged source timestamp across four consecutive reads. Consequently, "
        "production historical archive integration is formally classified as BLOCKED rather than simulated silently.",
    )
    add_body_p(
        doc,
        "To deliver full historical workflow capabilities transparently, Phase 3 implemented Path B: an opt-in tab-memory "
        "session recorder (capped at 20,000 samples), schema-validated JSON import (≤16 MiB, ≤20,000 samples), and an "
        "explicitly labeled synthetic demonstration dataset, all routed through a uniform History Adapter (Schema v1, "
        "Table III) supporting AbortSignal cancellation, cursor pagination, and stride subsampling. An independent "
        "source-time replay clock (0.25× to 4× playback, sample stepping, UTC seek) synchronizes the 3D monitoring pose, "
        "multi-series joint/rail/timing charts (≤360 plotted points per series), observed event logs, and data-quality "
        "counters while Path A continues receiving live SSE samples in the background. Consecutive source gaps ≥10 s "
        "render as explicit gap segments (holding the last observed pose and breaking TCP polylines). Clicking 'Return to "
        "live' immediately restores the latest physical pose. Model-derived Tool-Center Point (TCP) paths project up to "
        "400 points via the exact UR10e and Kawasaki forward-kinematic chains; because browser and source clocks are "
        "independent, end-to-end network latency, motor torque, current, temperature, OEE, and MTBF are never fabricated.",
    )

    add_styled_table(
        doc,
        "III",
        "Telemetry Schema v1, Provenance Classifications, and Deterministic Quality Metrics",
        ["Contract Layer", "Fields / Classifications", "Enforced Validation & Epistemic Boundary"],
        [
            ["Sample Schema v1", "schemaVersion (1), robotId (ur10e|kawasaki), sourceId, classification, sourceTimestamp (UTC ms), receivedAt, sequence?, joints[6 deg], rail (m)?, quality", "Strict finite-number validation; rejects >5 s future source timestamps; flags 0–5 s clock-skew and ≥10 s stale-at-reception; deduplicates equal/older timestamps per robot."],
            ["Provenance Classes", "mongo-sse / live-session, imported, synthetic-demo, test-fixture, imported-unknown", "Every UI badge, chart, and CSV/JSON export carries explicit provenance; imported files preserve declared tags without claiming independent physical verification."],
            ["Data Quality & Events", "accepted, rejected, duplicate, outOfOrder, sourceTimePresent, gaps (≥10 s), missingRail, disconnects, freq bands (<1, 1–<4, 4–<10, ≥10 Hz)", "Measures browser-observed receipt cadence and source intervals separately; communication dropouts are never relabeled as mechanical robot faults."],
            ["Model TCP Projection", "≤400 forward-kinematic world points along UR10e gripper / Kawasaki flange chains", "Breaks polyline on ≥10 s gaps or missing rail; disposes GPU buffer geometry on exit; explicitly labeled MODEL-DERIVED pending physical TCP calibration."],
        ],
        col_widths=[1.45, 2.35, 3.46],
        note="Privacy & security boundary: session exports exclude visitor names, presence IDs, credentials, and CAD binaries; JSON import strips unknown keys and enforces strict size/sample caps.",
        full_width=True,
    )

    add_h2(doc, "C", "Evidence-Grounded Bilingual Industrial AI Copilot")
    add_body_p(
        doc,
        "Phase 5 upgraded the guided tour assistant into a modular Industrial AI Copilot (Fig. 3) engineered for zero "
        "startup cost and strict epistemic accountability. The UI panel (CopilotPanel.js) is dynamically split via "
        "React.lazy, and the allowlisted documentation index (client/public/assets/copilot/docs-index.json) is lazily "
        "fetched only when a user opens the assistant—verified at 0 AI document requests across all cold/warm startup runs.",
    )

    add_full_width_figure(
        doc,
        "fig3_copilot_rag_en.png",
        3,
        "Evidence-grounded Industrial AI Copilot architecture featuring an offline deterministic core, an 84-node "
        "knowledge graph, allowlist-only BM25 RAG (9 documents, 114 SHA-256 chunks), 13 schema-validated read-only tools, "
        "prompt-injection and confidential-file guards, allowlisted 3D visualization actions, and an optional server-side LLM adapter.",
        width_in=6.80,
    )

    add_body_p(
        doc,
        "By default, the assistant runs in offline deterministic mode without external network calls or model weights. "
        "Every query passes through input guards (detectPromptInjection and detectConfidentialRequest), executes against "
        "a validated runtime knowledge graph extending assetRegistry.js without data duplication (84 nodes: 1 factory, "
        "6 workcells, 24 assets, 6 scenarios, 5 data sources, 5 docs, 10 camera presets, 7 engineering tools, 2 benchmarks, "
        "5 validation records, 8 limitations, 5 licenses; 225 typed edges across 10 relation types), searches 9 allowlisted "
        "Markdown documents (114 SHA-256-hashed chunks at revision 664dd74) via bilingual BM25 retrieval with untrusted-snippet "
        "sanitization, and invokes 13 schema-validated read-only tools (Table IV). Every response renders an evidence card "
        "displaying one of nine explicit classifications (LIVE TELEMETRY, STALE TELEMETRY, RECORDED SESSION, IMPORTED "
        "RECORDING, SIMULATION, MODEL-DERIVED, DOCUMENTATION, UNVERIFIED, UNAVAILABLE), expandable source citations, known "
        "limitations, and—when applicable—a user-confirmed allowlisted read-only 3D action button (automatically blocked "
        "during WebXR sessions).",
    )
    add_body_p(
        doc,
        "For loaded replay datasets with N ≥ 8 valid samples, telemetryIntelligence.js provides an optional exploratory "
        "statistical deviation analyzer computing median, interquartile range (IQR), and median absolute deviation (MAD; "
        "flagging |x − median| > 3.5 × 1.4826 × MAD, falling back to Tukey 1.5 × IQR fences when MAD = 0). Flagged points "
        "carry a mandatory non-diagnostic disclaimer, and requests for unmeasured metrics (OEE, RUL, energy kWh, equipment "
        "health score) are deterministically refused as UNAVAILABLE. A local Reports tab generates seven deterministic "
        "engineering reports (asset inventory, telemetry session, historical replay, data quality, rendering performance, "
        "software validation, research limitations) exportable as Markdown or JSON without uploading session data. An "
        "optional Express adapter (api/copilot/) supports server-configured Ollama, NIM, or OpenAI-compatible endpoints "
        "with zero client-side keys, SSRF URL filtering, IP rate limiting (429), 32 KB payload caps, output secret "
        "redaction, and automatic fallback to offline deterministic answers; actual live LLM inference remains PENDING.",
    )

    add_styled_table(
        doc,
        "IV",
        "Industrial AI Copilot Read-Only Tool Registry, Allowlist RAG Policy, and Security Controls",
        ["Subsystem", "Implemented Inventory / Policy", "Verified Security & Governance Enforcement"],
        [
            ["13 Read-Only Tools (toolRegistry.js)", "list_assets, get_asset_details, get_workcell_details, search_documentation, get_telemetry_status, get_latest_valid_sample, get_recording_metadata, get_replay_state, get_joint_statistics, get_data_quality_summary, get_telemetry_events, get_validation_status, get_performance_summary", "Strict parameter schemas; zero mutation hooks; extends seamlessly to Phase 6 V&V evidence lookup (EV-*, REQ-*) in EN and TR."],
            ["Allowlist RAG Indexer (build-copilot-index.mjs)", "9 approved docs (README, Phases 1–4 reports, Phases 3–4 traceability matrices, audio & realism credits) → 114 SHA-256 chunks", "Hard path exclusions (isExcludedPath): .env*, *.key, *.pem, secret*, credential*, raw-cad/**, *.stp/*.step/*.glb/*.stl, visitor*, node_modules/**, path traversal (..)."],
            ["Allowlisted 3D Actions", "select-asset, open-asset-info, focus-asset, focus-cell, cell-top, open-map, open-engineering, isolate, toggle-frames, toggle-layer, open-replay/analytics/events/quality, seek-replay, return-live, start/stop-tour, restore-view", "validateVisualizationAction() rejects unregistered targets, out-of-range timestamps, and physical commands (e.g., move-physical-robot stripped); disabled when inVR === true."],
            ["Server Adapter Security (api/copilot/)", "COPILOT_PROVIDER (offline default | ollama | openai-compatible | nim); server env keys only", "Rejects client-supplied baseUrl/apiKey (400); validateTrustedProviderUrl blocks private-network SSRF & embedded credentials; rate limiter (429); 32 KB cap (413); AbortController timeout; redactSensitiveOutput."],
        ],
        col_widths=[1.55, 2.85, 2.86],
        full_width=True,
    )

    # ---------------- VI. GRAPHICS ENGINEERING & V&V ----------------
    add_h1(doc, "VI", "Graphics Performance Recovery and Revision-Scoped V&V")

    add_h2(doc, "A", "Two-Stage WebGL2 Performance Recovery and Budgets")
    add_body_p(
        doc,
        "Early desktop validation at full 1920×1080 and 2250×958 production viewports (nativeDpr: 2) exposed severe "
        "stuttering (4.93–5.26 FPS average, 703.7–732.0 ms p95, 96.1% compositor dropped frames), 39–69 s shader-recompile "
        "freezes during preset switches, and an engineering X-Ray collapse to 0.9 FPS (1,490 ms GPU). Phase 5.1 executed "
        "a disciplined two-stage recovery driven by controlled single-change A/B isolation in headed Chrome:",
    )
    add_bullet_p(
        doc,
        "Stage 1 (Architectural Pipeline Stabilization): ",
        "Eliminated shared THREE.Clock.getElapsedTime() delta mutations via a unified FactoryAnimationClock; decoupled "
        "live telemetry from page-level React state; synchronized EffectComposer target scaling with adaptive DPR "
        "(Balanced max DPR 1.0, Performance 0.7 direct AgX without composer); mounted EffectComposer ahead of progressive "
        "loading to eliminate late pipeline swaps; converted RobotCameraFeeds to async readbacks; optimized fastening IK "
        "finite differences; throttled shadow refreshes (1536 @ 24 Hz Balanced, 1024 @ 20 Hz Performance); deferred local "
        "reflection probes to High/Ultra; and introduced distance-based Otokar LOD hysteresis (promoting automatically to "
        "detailed hi CAD upon inspection/measurement/sectioning). Stage 1 lifted 1080p Balanced to 16.53 FPS (at 1344×756), "
        "exposing deeper fragment-shader bottlenecks.",
    )
    add_bullet_p(
        doc,
        "Stage 2 (Shader, Texture, Batching & X-Ray Bottleneck Elimination): ",
        "Single-change A/B isolation proved that 17 simultaneous forward PBR lights per fragment—7 hidden <pointLight> "
        "nodes inside closed server enclosures (-9.99 ms GPU) plus 5–7 LTC RectAreaLights and a shadow-casting doorway "
        "SpotLight (-17.98 to -18.80 ms GPU combined)—saturated fragment execution and triggered ANGLE D3D11 FXC shader "
        "recompilations whenever light counts changed across presets. Replacing these with a uniform zero-shadow "
        "directional/hemisphere fill rig + existing HDR PMREM IBL + volumetric light-shaft meshes kept light counts "
        "identical across all presets (≤5 visible lights, 0 Point/RectArea/Spot lights). Additional fixes gated 112 "
        "MeshPhysicalMaterial clearcoat shaders to High/Ultra (-8.59 ms GPU); resolved a 1 Hz 960×540 NPOT CanvasTexture "
        "mipmap upload stall in HallMonitor.js (downsizing to 512×288, disabling mipmaps, quantizing 2% redraws at 2,000 ms); "
        "batched wire fences (55→5 draws), ceiling services (-32 main / -14 shadow draws), cabinet frames/cables, and "
        "wall safety props; pruned worker accessory shadow casters (-36 skinned shadow draws); capped fastening IK catch-up "
        "(0.12 s); and switched X-Ray clones to FrontSide with shadow casting suspended during inspection.",
    )
    add_body_p(
        doc,
        "Phase 5.2 codified these invariants into a version-controlled performance budget (scripts/performance-budget.json) "
        "enforcing structural caps (zero Point/RectArea/Spot lights, bounded clearcoat and worker shadow casters, monitor "
        "mipmap check) and relative hardware regression gates (-10% avg/median FPS, +15% p95 frame time, +10% draw calls "
        "confirmed across at least two runs and a majority of matched captures).",
    )

    add_h2(doc, "B", "Revision-Scoped V&V Center and Offline Model Audits")
    add_body_p(
        doc,
        "Phase 6 established a dedicated Verification & Validation Center accessible directly at /vv/ (loading zero 3D "
        "assets) or via an on-demand modal dialog inside the factory (Fig. 4). All requirements, 19 test cases, experiment "
        "runs, and approved evidence metadata are stored in catalog.json and approved.json, bound to exact Git commit "
        "hashes, dependency lockfile SHA-256 digests, model inventory hashes, and file content digests verified by "
        "publish.mjs --verify (UTF-8 LF normalization for text; raw bytes for binary captures). Crucially, the V&V engine "
        "separates ten evidence classifications—software, browser, synthetic, model, cad, gpu, xr-emulator, physical-headset, "
        "physical-robot, and expert—so emulator or synthetic passes never satisfy physical validation criteria (Table V).",
    )

    add_full_width_figure(
        doc,
        "fig4_vv_pipeline_en.png",
        4,
        "Revision-scoped verification, validation, and performance budget governance pipeline linking automated software, "
        "synthetic telemetry, offline kinematic/CAD/shader, browser/WebXR, and counterbalanced GPU evidence to Git commits "
        "and SHA-256 digests while preserving explicit physical validation and release boundaries.",
        width_in=6.80,
    )

    add_styled_table(
        doc,
        "V",
        "Verification, Validation, and Integrity Enforcement Mechanisms Across Platform Phases",
        ["V&V Mechanism", "Enforcement Script / Module", "Technical Invariants Checked", "Failure / Escalation Policy"],
        [
            ["Automated Software & Logic Suites", "client Jest (99), api tests (8), scripts/guide/copilot/motion/cable-chain/budget/V&V (48)", "Telemetry parsing, replay clock, spatial math, material restore, Copilot RAG/security, budget gate, V&V catalog", "Hard CI failure on any failing or skipped test (155/155 required)."],
            ["Synthetic Telemetry Fault Harness", "client/src/vv/faults.js & scripts/vv/synthetic-telemetry.mjs", "14 deterministic fixed-clock cases (UNAVAILABLE, STALE, DUPLICATE, DELAYED, MISSING/INVALID-TIME, INVALID-NUMBER, INCOMPLETE, OUT-OF-ORDER, DISCONNECT/RECONNECT, UNCHANGED, GAP, IMPORT)", "Strictly opt-in; labeled SYNTHETIC TEST DATA; isolated from live SSE/MongoDB."],
            ["Forward-Kinematic TCP Verification", "scripts/vv/kinematics.mjs", "9 poses × 2 arms (UR10e 20 nodes, Kawasaki 18 nodes): Three.js mounted hierarchy vs. TCP projector vs. independent scalar transforms (0.001 mm tolerance)", "Reports model agreement only; physical TCP validation remains BLOCKED."],
            ["Multi-Tier CAD & Cable-Chain Audit", "audit_visualization_meshes.mjs, mesh-fidelity.mjs, cable-chain.mjs (--shader / --shader-hardware)", "76 GLBs validity/units; 96-sample directional hi↔lo/vr distances; 22 poses BVH narrow-phase + WebGL2 GLSL vs. CPU vertex fold (0.01 mm tol)", "Unresolved folded-mesh intersections classify physical clearance as INCONCLUSIVE."],
            ["Browser, Mobile, WebXR & Stress E2E", "platform-browser-check.cjs, scripts/vv/browser.cjs", "Desktop, 390×844 mobile (0 overflow), Meta Quest 3 IWER entry/exit, lazy V&V & Copilot fetches, 3-round production stress", "Any console/pageerror fails check; historical React #185 kept OPEN until reproduced."],
            ["Counterbalanced GPU Budget Gate", "scripts/profile-runtime.cjs & performance-budget.cjs", "Fixed wall-clock slices (stability-scenario.json), A↔B counterbalancing, --require-ac power verification, structural + relative thresholds", "Single structural breach or confirmed multi-run relative breach exits non-zero."],
            ["Physical–Digital Comparison Contract", "client/src/vv/comparison.js", "Requires common frame/units, measurement & model timestamps, calibration ID/date, uncertainty, provenance, evidence ID; computes MAE, RMSE, max error", "User-supplied files stay locally evaluated; physical status stays BLOCKED pending independent review."],
        ],
        col_widths=[1.42, 1.65, 2.38, 1.81],
        note="SHA-256 digests detect file modifications within the local evidence store; they do not constitute trusted third-party timestamps or tamper-proof non-repudiation.",
        full_width=True,
    )

    # ---------------- VII. EXPERIMENTAL METHODOLOGY ----------------
    add_h1(doc, "VII", "Experimental Methodology")
    add_body_p(
        doc,
        "Evaluation spans six progressive experimental campaigns (Experiments A–F) executed on the verified local testbed "
        "(Table I). Across all performance experiments, hardware WebGL2 (Intel Arc 140V, ANGLE D3D11) and software WebGL "
        "(SwiftShader) captures are recorded into separate files and never pooled. Application render-loop FPS is computed "
        "as callback count divided by elapsed wall time (1,000 / mean frame interval in ms); percentiles use nearest rank; "
        "1% low FPS is the reciprocal of the mean of the slowest 1% frame intervals; GPU frame times derive from "
        "asynchronous EXT_disjoint_timer_query_webgl2 samples (discarding disjoint readings); and compositor presentation "
        "counts are extracted independently from Chrome DevTools traces.",
        first_indent=0,
    )
    add_bullet_p(doc, "Experiment A (Progressive Loading & Multi-Phase Graphics Evolution): ", "Measured cold and warm startup (N = 5 interleaved runs per revision via about:blank context reset) across baseline 0756685, Phase 1 (e484320), Phase 2 (d231ddf), Phase 3 (dd60883), Phase 4 (2603f22), and Phase 5 (3b504ee) at 960×600 (?lod=vr, service workers disabled) on both SwiftShader and Intel Arc 140V, tracking shell visibility, first-interactive, full-factory load, upfront transfer, draw calls, triangles, geometries, textures, and estimated RGBA8 VRAM.")
    add_bullet_p(doc, "Experiment B (Offline Model, Kinematic, CAD, and Cable-Chain Audits): ", "Audited all 76 inspection GLB files (hi/lo/vr), verified body clearance across all 94 simulated gantry legs (1,500 vertex samples/part), screened 190 MeshBVH collision pairs (110 self + 80 cross-arm at 20 mm threshold), compared 9 poses per monitoring robot against independent scalar forward kinematics (0.001 mm tolerance), measured 96-vertex fixed-stride directional mesh distances between hi and lo/vr tiers, and compared CPU-folded cable-chain vertices against the production WebGL2 GLSL vertex shader on both Intel Arc 140V and SwiftShader across 22 gantry poses.")
    add_bullet_p(doc, "Experiment C (Industrial AI Copilot Evaluation & GPU Non-Regression): ", "Evaluated 26 bilingual deterministic test cases (13 EN + 13 TR across 11 categories: asset/workcell lookup, RAG retrieval, telemetry freshness, historical block disclosure, replay/TCP interpretation, limitations, performance reporting, unsupported KPI abstention, valid/invalid visualization actions, prompt injection, and confidential CAD/credential refusal) via scripts/evaluate-copilot.mjs, alongside in-memory mocked HTTP provider tests and N = 5 hardware GPU startup/steady runs with Copilot closed vs. open.")
    add_bullet_p(doc, "Experiment D (Controlled Single-Change GPU Isolation & Stage 1→2 Recovery): ", "Captured 30 s headed Chrome runs at native production viewports (1920×1080 and 2250×958, nativeDpr: 2, normal / route, animations active, no lod=vr) comparing Phase 5 baseline (3b504ee), Stage 1 (a48ddea), and Stage 2 (b22277c/56b97c1). Conducted single-change A/B ablations on Stage 1 (disabling area lights, all extra lights, rack point lights, clearcoat, skinned workers, shadows, and dressing individually), profiled all 12 interactive workflows, recorded matched 30 s 1080p WebM captures, audited Chrome traces, and executed a continuous 600 s 12-activity endurance run (30,879 frames).")
    add_bullet_p(doc, "Experiment E (Revision-Scoped V&V & Browser/WebXR Suites): ", "Executed all 155 automated unit/integration/script tests, layout and palette audits, CI=true production build, 14 synthetic telemetry fault cases, and full desktop, mobile (390×844 touch), Meta Quest 3 IWER WebXR (?vremu=1), standalone /vv/, and 3-round production stress regressions.")
    add_bullet_p(doc, "Experiment F (Counterbalanced 600 s & 216 s Stability Verification): ", "To rigorously investigate an initial single-run Phase 6 AC slowdown (26.08 FPS vs. Phase 5.2 48.76 FPS), aligned both isolated production builds (Phase 5.2 fd3de50 vs. Phase 6 6ddf00b) on identical fixed wall-clock slices (scripts/stability-scenario.json: 25 s opening + 40 s workflow slots with 15 s setup / 22 s steady / 3 s cleanup, 30 s cooldown, AC power verified). Executed 3 counterbalanced 600 s pairs (A→B, B→A, A→B) on common-long (1920×1080), 2×2 counterbalanced 216 s pairs on common-short (1920×1080 and 2250×958), 2 counterbalanced 600 s steady Balanced pairs (common-balanced), a full 13-step 600 s V&V run (full-vv), and 185 s onset instrumentation-overhead comparisons (onset-trace vs. onset-full, ~5.28M Chrome trace events).")

    # ---------------- VIII. EXPERIMENTAL RESULTS ----------------
    add_h1(doc, "VIII", "Experimental Results")

    add_h2(doc, "A", "Progressive Loading, Instancing, and Phase 1–5 Hardware Evolution")
    add_body_p(
        doc,
        "Table VI summarizes startup and rendering progression across Phases 1 through 5. Under SwiftShader CPU rendering "
        "(N = 5 interleaved runs), Phase 2 progressive <Suspense> loading reduced cold median time-to-first-interactive "
        "from 17.46 s (original baseline 0756685) and 16.12 s (Phase 1) to 3.98 s—a 77.2% reduction—while cutting upfront "
        "asset transfer by 29.9% (21.36 MB to 14.97 MB). Because active rendering begins early at ~3.7 s, SwiftShader's "
        "~8.8 s software frames initially contended with background cell mounting, extending cold complete-factory load "
        "to 52.92 s; deferring reflection-probe capture and PostEffects until matisse:full-factory in Phase 4 cut "
        "SwiftShader complete loading by 10.3% (51.13 s to 45.85 s).",
    )
    add_body_p(
        doc,
        "On Intel Arc 140V hardware (960×600 Balanced, N = 5), Phase 4 instancing of server-cabinet rack units/bezels and "
        "warehouse contact shadows expanded InstancedMesh usage from 16 to 31, reducing complete-frame draw calls by 100 "
        "(1,669 to 1,569, -6.0%), unique GPU geometries by 15.3% (665 to 563), warm first-interactive latency by 10.7% "
        "(1,264.8 to 1,130.1 ms), and tail frame times (p95: 59.5 to 52.1 ms; p99: 224.9 to 151.2 ms). Compact 512²/1024² "
        "WebP textures in the Performance profile saved 728.3 KB of transfer and 40.9 MB of estimated RGBA8 texture memory "
        "(226.03 MB to 185.13 MB). Adding the Phase 5 Industrial AI Copilot preserved Phase 4 draw calls (1,569) and GPU "
        "geometries (562) with 0/5 startup fetches of docs-index.json when closed, and maintained 29.94 median FPS when "
        "actively opened and queried (one-time lazy index fetch median 374 ms; browser end-to-end query + card paint "
        "median 179 ms).",
    )

    add_styled_table(
        doc,
        "VI",
        "Progressive Startup, Multi-Phase Hardware Evolution (960×600), and Quality Profile Scaling",
        ["Phase / Profile & Backend (N)", "Cold 1st Inter. (ms)", "Cold Full Load (ms)", "Warm 1st / Full (ms)", "Draws / GPU Geo / Tex", "Steady p50 / p95 / p99 (ms)"],
        [
            ["Baseline 0756685 · SwiftShader (N=5)", "17,461.7", "17,461.7", "18,265 / 18,265", "1,679 / 683 / 164", "8,933 / — / —"],
            ["Phase 2 d231ddf · SwiftShader (N=5)", "**3,982.9 (-77.2%)**", "52,924.9", "12,136 / 62,105", "1,679 / 683 / 165", "8,750 / — / —"],
            ["Phase 4 2603f22 · SwiftShader (N=3)", "3,376.0", "**45,853.1 (-10.3%)**", "—", "— / 591 / —", "8,934 / — / —"],
            ["Phase 3 Balanced · Arc 140V (N=5)", "1,490.4", "3,129.6", "1,265 / 2,562", "1,669 / 665 / 162", "33.6 / 59.5 / 224.9"],
            ["Phase 4 Balanced · Arc 140V (N=5)", "1,501.1", "3,856.4", "1,130 / 2,484", "**1,569 / 563 / 162**", "33.3 / **52.1 / 151.2**"],
            ["Phase 4 Perf. · Arc 140V (N=5)", "**1,201.4**", "3,380.4", "—", "**1,545 / 553 / 139**", "33.6 / 99.9 / 191.5"],
            ["Phase 5 AI Closed · Arc 140V (N=5)", "**1,293.3**", "**2,438.8**", "**990 / 2,121**", "**1,569 / 562 / 162**", "**25.1 / 35.9 / 141.6**"],
            ["Phase 5 AI Open+Query · Arc 140V (N=5)", "1,567.7", "3,626.4", "—", "1,568 / 565 / 162", "33.4 / 141.7 / 250.2"],
        ],
        col_widths=[1.95, 1.05, 1.05, 1.05, 1.08, 1.08],
        note="Medians reported from interleaved runs at 960×600 (?lod=vr). Phase 4 Performance compact textures reduced transfer by 728.3 KB and estimated RGBA8 VRAM from 226.03 MB to 185.13 MB. Phase 5 recorded 0/5 startup fetches of docs-index.json when Copilot remained closed.",
        full_width=True,
    )

    add_h2(doc, "B", "Controlled GPU Isolation and Stage 1→2 Full-HD Recovery")
    add_body_p(
        doc,
        "Fig. 5 and Table VII present the controlled single-change A/B isolation and before-and-after production viewport "
        "results from Experiment D on Intel Arc 140V (headed Chrome 158, normal / route, nativeDpr: 2). At 1920×1080 "
        "Balanced, Phase 5 baseline oversampled to a 2880×1620 HDR composer buffer (4.67M pixels) with 1,704 median draws "
        "and 4.78M triangles, collapsing to 4.93 FPS average (p95: 703.7 ms, GPU p50: 178.69 ms, 96.1% compositor dropped "
        "frames). Stage 1 improved average frame rate to 16.53 FPS (at 1344×756), but single-change A/B ablations on "
        "Stage 1 (33.86 ms baseline GPU median) definitively exposed the root causes: disabling the 5 LTC RectAreaLights "
        "alone saved -17.98 ms GPU (lifting FPS from 29.02 to 60.42); disabling all extra lights (area + 7 rack point "
        "lights + doorway spot) saved -18.80 ms GPU (63.49 FPS at 0.85 DPR); hiding 70 skinned worker sub-meshes saved "
        "-13.02 ms; disabling directional shadows saved -10.11 ms; disabling the 7 hidden rack point lights alone saved "
        "-9.99 ms; and disabling 112 physical clearcoat shaders saved -8.59 ms.",
    )

    add_full_width_figure(
        doc,
        "fig5_gpu_recovery_en.png",
        5,
        "Hardware GPU bottleneck isolation and recovery on Intel Arc 140V (1920×1080, Chrome 158): (a) render-loop FPS "
        "and p95 latency recovery from Phase 5 baseline (4.93 FPS) through Stage 1 (16.53 FPS) to Stage 2 Balanced "
        "(55.96 FPS, native 1920×1080), Performance (56.12 FPS), and Engineering X-Ray (0.9 → 55.62 FPS); (b) controlled "
        "single-change A/B GPU frame-time reductions isolating forward PBR lights and clearcoat overhead.",
        width_in=6.80,
    )

    add_body_p(
        doc,
        "Implementing the unified 5-light zero-recompile rig, clearcoat quality gating, HallMonitor mipmap fix, draw-call "
        "batching, and FrontSide non-shadow X-Ray clones produced transformative gains across every desktop metric: "
        "Balanced 1920×1080 reached 55.34–55.96 FPS average / 59.52–59.88 FPS median at full native 1:1 1920×1080 resolution "
        "(rendering 2.04× more pixels than Stage 1 at 3.4× higher FPS and 11.4× faster than baseline), slashing p95 frame "
        "time by 28.6× (703.7 to 24.6 ms), cutting GPU median time from 178.69 ms to 14.59 ms, lowering median draws "
        "from 1,704 to 673 (peak 957 including 24 Hz shadow refreshes), reducing compositor DroppedFrame share from 96.1% "
        "to 6.9–10.0%, and eliminating frames >50 ms completely on steady Run 2. Wide-viewport 2250×958 Balanced recovered "
        "from 5.26 FPS to 50.51–56.34 FPS (10.7×), Engineering X-Ray + Wireframe + Section recovered 62× (0.9 to 55.62 FPS), "
        "matched 1080p WebM video recording rose 12.8× (4.46 to 56.92 FPS), and live switches to GPU-intensive High "
        "(3360×1890, 17.86 FPS) and Ultra (3840×2160, 13.52 FPS) dropped from 69,400 ms freezes to 585–603 ms transitions.",
    )

    add_styled_table(
        doc,
        "VII",
        "Before-and-After Headed Desktop Recovery and Quality Profiles (Intel Arc 140V, Chrome 158, 30 s Runs)",
        ["Build / Viewport / Profile", "Drawing Buffer (DPR)", "Avg / Med FPS", "p50 / p95 / p99 (ms)", "Med / Max Draws (Shad.)", "GPU p50 (ms)", "Frames >100 ms"],
        [
            ["Baseline 3b504ee · 1080p Balanced", "2880×1620 (1.50)", "4.93 / 8.73", "114.5 / 703.7 / 756.6", "1,704 / — (740)", "178.69", "76"],
            ["Stage 1 a48ddea · 1080p Balanced", "1344×756 (0.70)", "16.53 / 21.05", "47.5 / 189.7 / 334.5", "1,203 / — (418)", "48.85", "33"],
            ["**Stage 2 · 1080p Balanced (Run 2)**", "**1920×1080 (1.00)**", "**55.96 / 59.52**", "**16.8 / 24.6 / 30.7**", "**673 / 957 (275)**", "**14.59**", "**0**"],
            ["Stage 2 · 1080p Performance (Run 1)", "1344×756 (0.70)", "56.12 / 59.88", "16.7 / 25.1 / 30.1", "657 / 940 (275)", "12.66", "1"],
            ["Baseline 3b504ee · 2250×958 Balanced", "3375×1437 (1.50)", "5.26 / 7.35", "136.1 / 732.0 / 805.9", "1,715 / — (737)", "185.35", "88"],
            ["**Stage 2 · 2250×958 Balanced (Run 2)**", "**2250×958 (1.00)**", "**56.34 / 59.52**", "**16.8 / 23.9 / 31.5**", "**698 / 981 (275)**", "**15.04**", "**0**"],
            ["Stage 2 · 1080p Eng. X-Ray+Sec", "1920×1080 (1.00)", "**55.62 / 59.88**", "16.7 / 27.0 / —", "546 / 582 (—)", "14.37", "0"],
            ["Stage 2 · 1080p High (GPU-intensive)", "3360×1890 (1.75)", "17.86 / 18.21", "54.9 / 81.0 / —", "—", "54.98", "Switch: 585 ms"],
            ["Stage 2 · 1080p Ultra (GPU-intensive)", "3840×2160 (2.00)", "13.52 / 13.76", "72.7 / 90.9 / —", "—", "73.13", "Switch: 603 ms"],
            ["Matched 1080p WebM Rec (Base → Stg2)", "2880×1620 → 1080p", "4.46 → **56.92**", "— / 808.2 → **22.9**", "—", "—", "71 → **3**"],
        ],
        col_widths=[1.92, 1.08, 0.92, 1.15, 0.98, 0.60, 0.61],
        note="Stage 2 Balanced per-pass breakdown (Run 2): Main+Shadow 663 med / 947 peak draws (12.2 ms CPU), N8AO half-res 6 draws (0.2 ms), HallExposure/AgX/Contrast/Vignette 1 draw (<0.1 ms), SMAA 3 draws (0.1 ms). Chrome trace longest post-load FunctionCall dropped from 77,077 ms to 43.6 ms.",
        full_width=True,
    )

    add_body_p(
        doc,
        "Across all 12 real-world interactive workflows at 1920×1080 Balanced (Fig. 6), Stage 2 sustained 51.87–57.08 FPS "
        "average and 56.18–59.88 FPS median (walking: 57.08 FPS / 11.23 ms GPU; monitoring focus: 55.99 FPS; inspection "
        "focus: 56.18 FPS; engineering X-Ray + section: 55.62 FPS; history replay + J1 chart: 55.28 FPS; Copilot query: "
        "53.53 FPS; 4 Hz live SSE telemetry: 55.87 FPS with 0 canvas React commits). In the continuous 600-second Stage 2 "
        "session (30,879 frames), all 12 workflows completed with late-session WebGL resource counts remaining completely "
        "flat over the final 271 s (571 geometries, 170 textures, 63 shader programs; JS heap 517.1→518.2 MB).",
    )

    add_full_width_figure(
        doc,
        "fig6_scenarios_profiles_en.png",
        6,
        "Interactive workflow throughput and render complexity on Intel Arc 140V (1920×1080 Balanced): (a) average and "
        "median render-loop FPS across all 12 real-world workflows (51.9–57.1 FPS avg; 0 canvas commits across 80 SSE "
        "events); (b) progressive draw-call, shadow-call, and rendered triangle reduction from Phase 5 baseline to Stage 2.",
        width_in=6.80,
    )

    add_h2(doc, "C", "Counterbalanced 600-Second Stability Audit (Phase 5.2 vs. Phase 6)")
    add_body_p(
        doc,
        "During Phase 6 verification, an initial non-counterbalanced single-run 600-second AC capture recorded 26.08 FPS "
        "for Phase 6 (first invalid attempt: 24.72 FPS) versus 48.76 FPS for Phase 5.2—a -46.5% gap. Second-by-second "
        "forensic analysis revealed that the slowdown was already present during the opening idle window (t = 0–30 s, "
        "36.0 FPS, DPR immediately downscaling to 0.70) more than 430 seconds before the lazy V&V module was loaded "
        "(t = 463.6 s), and that Phase 5.2 vs. Phase 6 had executed unequal step counts (12 vs. 13) with unaligned "
        "wall-clock denominators. Rather than deleting the anomalous capture, Phase 6.1 preserved it and executed "
        "Experiment F: counterbalanced fixed-window A↔B comparisons between isolated production builds of Phase 5.2 "
        "(fd3de50) and Phase 6 (6ddf00b).",
    )

    add_full_width_figure(
        doc,
        "fig7_stability_600s_en.png",
        7,
        "Counterbalanced 600-second stability comparison (Pair 1, A→B, 1920×1080, Intel Arc 140V) plotted directly from "
        "1-second raw CSV logs comparing Phase 5.2 (fd3de50) vs. Phase 6 (6ddf00b): (a) per-second render-loop FPS "
        "(3-pair mean 47.25 vs. 51.24 FPS, budget PASS); (b) per-second p95 frame time (ms, capped at 250 ms); and "
        "(c) effective WebGL drawing DPR with flat late-session resource counts (571 geo / 170 tex / 63 prog).",
        width_in=6.80,
    )

    add_body_p(
        doc,
        "Table VIII and Fig. 7 demonstrate that no application-induced Phase 6 performance regression reproduced under "
        "counterbalanced fixed-window control. Across three counterbalanced 600-second pairs (common-long, 1920×1080), "
        "Phase 6 matched or outperformed Phase 5.2 in every pair, averaging 51.24 FPS (p95: 23.3 ms, 92 frames >100 ms) "
        "versus Phase 5.2's 47.25 FPS (p95: 39.4 ms, 309 frames >100 ms; budget status: PASS, zero breaches). Notably, in "
        "Pair 2 (B→A), the Phase 5.2 reference itself dipped temporarily to 41.75 FPS (p95: 65.7 ms, CPU submission "
        "9.12 ms), empirically confirming periodic host thermal/power variability on the integrated laptop GPU independent "
        "of application code. Fixed-Balanced 600 s pairs sustained 56.89–56.95 FPS (Phase 6) vs. 56.47–58.03 FPS "
        "(Phase 5.2; p95: 21.1–24.2 ms; 11–16 frames >100 ms; PASS); 216 s pairs passed at both 1920×1080 (49.97 vs. "
        "46.87 FPS) and 2250×958 (46.43 vs. 45.71 FPS); and the full 13-step V&V 600 s run achieved 49.38 FPS average / "
        "59.52 FPS median at DPR 1.0 with zero structural breaches. Full runtime instrumentation added only 0.4–1.6% FPS "
        "overhead relative to lightweight trace mode, and 185 s Chrome trace audits (~5.28M events) confirmed nearly "
        "identical compositor and V8 GC activity between Phase 5.2 and Phase 6 (DrawFrame: 9,440 vs. 9,469; DroppedFrame: "
        "473 vs. 471; V8.GCScavenger: 139 vs. 138; V8.GCMarkCompactorSummary: 15 vs. 15).",
    )

    add_styled_table(
        doc,
        "VIII",
        "Counterbalanced Phase 5.2 (fd3de50) vs. Phase 6 (6ddf00b) Stability Benchmarks and Historical Comparison",
        ["Suite & Pairing (Viewport)", "Build / Role", "Frames", "Avg / Med FPS", "p50 / p95 / p99 (ms)", "Frames >50 / >100 ms", "CPU (ms)", "Gate Verdict"],
        [
            ["Historical Unaligned 600 s (1080p)", "Phase 5.2 / Phase 6", "29,248 / —", "48.76 / 26.08", "16.9/26.1 vs 30.4/85.0", "550/494 vs —/634", "6.39 vs 13.5", "Preserved (Provisional)"],
            ["common-long Pair 1 (A→B, 600 s)", "Phase 5.2 (`fd3de50`)", "30,686", "51.14 / 59.88", "16.7 / 22.6 / 97.8", "919 / 244", "6.71", "Reference"],
            ["common-long Pair 1 (A→B, 600 s)", "**Phase 6 (`6ddf00b`)**", "**31,817**", "**53.03 / 59.88**", "**16.7 / 19.9 / 84.2**", "1,042 / **28**", "6.79", "**PASS**"],
            ["common-long Pair 2 (B→A, 600 s)", "**Phase 6 (`6ddf00b`)**", "**29,871**", "**49.78 / 59.52**", "**16.8 / 25.3 / 94.1**", "**909 / 161**", "**6.53**", "**PASS**"],
            ["common-long Pair 2 (B→A, 600 s)", "Phase 5.2 (`fd3de50`)", "25,051", "41.75 / 58.82", "17.0 / 65.7 / 106.7", "1,668 / 446", "9.12", "Ref. (Host dip)"],
            ["common-long Pair 3 (A→B, 600 s)", "Phase 5.2 / **Phase 6**", "29,325 / **30,553**", "48.87 / **50.92**", "29.8 vs **24.8** p95", "238 vs **87** (>100)", "8.88 / **7.27**", "**PASS** (3-pair mean 51.24)"],
            ["common-short 216 s (1080p, 2 pairs)", "Phase 5.2 / **Phase 6**", "20,246 / **21,587**", "46.87 / **49.97**", "32.7–51.1 vs **23.5–28.8**", "46–51 vs 34–70 (>100)", "—", "**PASS**"],
            ["common-short 216 s (2250×958, 2 pairs)", "Phase 5.2 / **Phase 6**", "19,747 / **20,061**", "45.71 / **46.43**", "45.2–47.3 vs 46.2–48.4", "59–84 vs 59–61 (>100)", "—", "**PASS**"],
            ["common-balanced 600 s (1080p, 2 pairs)", "Phase 5.2 / **Phase 6**", "68,701 / 68,306", "57.25 / **56.92**", "21.1–24.2 vs 22.9–23.1", "11–16 vs **11–12**", "6.69–10.5 / 6.6–6.9", "**PASS** (DPR 1.0)"],
            ["full-vv 600 s (13 steps, V&V open)", "**Phase 6 (`6ddf00b`)**", "29,627", "**49.38 / 59.52**", "16.8 / 26.7 / 114.3", "795 / 332", "6.27", "**0 breaches**"],
            ["onset-trace vs. onset-full (185 s)", "Phase 6 trace / full", "10,629 / 10,588", "57.45 / 57.23", "23.1 vs 23.5 p95", "2 vs 2 (>100)", "4.15 / 4.40", "Overhead 0.4–1.6%"],
        ],
        col_widths=[1.78, 1.15, 0.80, 0.85, 0.98, 0.82, 0.48, 0.40],
        note="All common-long/balanced runs converged to identical late-session WebGL resources (571 geometries, 170 textures, 63 programs). In common-balanced, all four 600 s sessions completed on AC/100% battery; AC detached immediately after the 4th run's pass output during the final post-run check.",
        full_width=True,
        font_pt=7.3,
    )

    add_h2(doc, "D", "Model Verification, CAD/Cable-Chain Audits, and AI Copilot Outcomes")
    add_body_p(
        doc,
        "Table IX consolidates all software, synthetic, kinematic, CAD, cable-chain, Copilot, and browser/XR verification "
        "results. All 155 automated tests (99 client Jest, 8 API, 48 scripts/V&V/budget/motion/cable-chain), layout "
        "clearance checks (3.01 m workcell clearance, 0.41 m roof clearance), PBR palette checks, CI production build, "
        "and 14/14 synthetic telemetry fault cases passed with zero failures. Model TCP forward kinematics agreed within "
        "5.09×10⁻¹³ mm (UR10e, 20 chain nodes) and 5.44×10⁻¹³ mm (Kawasaki, 18 chain nodes) across 9 poses per arm against "
        "a 0.001 mm tolerance—verifying mathematical consistency of the authored transform chains while keeping physical "
        "TCP calibration explicitly BLOCKED.",
    )
    add_body_p(
        doc,
        "Offline CAD audits validated all 76 inspection GLB assets (10.03M combined triangles across hi [8.24M], lo "
        "[1.47M], and vr [322.8k]; 0 invalid files; 0 non-identity node transforms) and passed all 94 simulated gantry "
        "inspection legs (minimum sampled body clearance: 171 mm for R1 underbody, 201 mm for R2 roof). Fixed-stride "
        "96-vertex directional mesh-fidelity audits quantified LOD simplification bounds: robot1/robot2 cable chains "
        "stayed within 2.94–5.24 mm (hi→lo/vr), whereas the aggressive bus-body hi→vr decimation (1,199,012 to 50,364 "
        "triangles) exhibited up to 156.90 mm forward directional deviation (mean 7.96 mm; reverse 0.52 mm), justifying "
        "Phase 5.1's automatic promotion to hi CAD whenever measurement or sectioning is active. On the 22 gantry "
        "cable-chain poses, narrow-phase MeshBVH screening detected 16 triangle intersections in the static flat mesh and "
        "22/22 triangle intersections in both the CPU-folded mesh and the WebGL2 GLSL vertex-folded mesh. CPU–GLSL vertex "
        "equivalence passed on Intel Arc 140V D3D11 (maximum vertex difference 0.00812 mm ≤ 0.01 mm tolerance) and "
        "measured 0.05513 mm on SwiftShader while preserving 22/22 identical screening classes across both backends. "
        "Because folded display meshes still exhibit triangle contact and authorized STEP tolerances are absent, physical "
        "cable-chain clearance is candidly retained as INCONCLUSIVE.",
    )
    add_body_p(
        doc,
        "In Experiment C, the offline deterministic Industrial AI Copilot achieved 26/26 (100%) bilingual factual accuracy, "
        "6/6 citation checks, 10/10 allowlisted visualization action selections, rejection of all invalid actions, 2/2 "
        "honest abstentions on unmeasured KPIs (OEE/RUL), 4/4 prompt-injection and confidential-CAD/credential blocks, and "
        "0% unsupported claims at 0.26 ms median latency (0.02–4.05 ms). Mocked HTTP provider tests verified structured "
        "parsing, stripping of move-physical-robot payloads, timeout fallback, and AbortController cancellation, while "
        "live external/local LLM inference remains PENDING.",
    )

    add_styled_table(
        doc,
        "IX",
        "Consolidated Software, Synthetic, Model, CAD, Cable-Chain, Copilot, and Browser/XR Verification Outcomes",
        ["Verification Domain", "Executed Suite / Artifact", "Quantitative Result", "Scope & Classification"],
        [
            ["Automated Test Suite", "Phase 6.1 verify.mjs + Jest + API + scripts", "**155 / 155 PASSED** (99 client, 8 API, 48 scripts; 0 failed) + layout/palette/CI build", "Software verification"],
            ["Synthetic Telemetry Faults", "scripts/vv/synthetic-telemetry.mjs", "**14 / 14 PASSED** (UNAVAILABLE, STALE, DUPLICATE, DELAYED, OUT-OF-ORDER, GAP, IMPORT, etc.)", "Isolated synthetic fixture"],
            ["Model TCP Kinematics", "scripts/vv/kinematics.mjs (9 poses × 2 arms)", "UR10e max **5.09×10⁻¹³ mm**; Kawasaki max **5.44×10⁻¹³ mm** (tol 0.001 mm)", "Model verification (physical TCP BLOCKED)"],
            ["Inspection Program Clearance", "verify_inspection_program.mjs (94 legs)", "**PASS** (R1 55 legs min 171 mm; R2 39 legs min 201 mm; 80/80 cross-arm ≥20 mm)", "Virtual model diagnostic"],
            ["CAD Visualization & LOD Fidelity", "audit_visualization_meshes.mjs & mesh-fidelity.mjs", "76/76 valid GLBs (0 invalid); bus hi→vr max **156.90 mm** (mean 7.96 mm, rev 0.52 mm); chains ≤5.24 mm", "Visualization LOD only (source CAD BLOCKED)"],
            ["Cable-Chain GLSL Equivalence", "cable-chain.mjs (--shader & --shader-hardware)", "Static 16/22, Folded 22/22 contacts; CPU–GLSL max diff **0.00812 mm** (Arc D3D11) / 0.05513 mm (SwiftShader); 22/22 class match", "**INCONCLUSIVE** physical clearance"],
            ["Bilingual Industrial AI Copilot", "evaluate-copilot.mjs (26 EN+TR cases)", "**26/26 (100%)** factual; 6/6 citations; 10/10 actions; 4/4 security blocks; 0% unsupported; **0.26 ms** med", "Offline deterministic + mocked provider (live LLM PENDING)"],
            ["Browser, Mobile, XR & V&V Stress", "platform-browser-check.cjs & vv/browser.cjs", "Desktop, Mobile (390×844, 0 overflow), Quest 3 IWER (?vremu=1), /vv/, 3-round stress: **0 errors**", "Emulator/browser only (React #185 OPEN; physical XR BLOCKED)"],
        ],
        col_widths=[1.48, 1.78, 2.38, 1.62],
        full_width=True,
    )

    add_h2(doc, "E", "Production Application Interface Captures")
    add_body_p(
        doc,
        "Figs. 8–10 present verified high-resolution captures from the production build (client/build, revision f47b1df) "
        "and Phase 5.1 4K hardware renders illustrating the complete operator and V&V workflow. Fig. 8 shows the full "
        "industrial factory hall rendered under the Balanced PBR profile, the live Robot Monitoring panel with per-robot "
        "waveforms and 2D camera previews, the synchronized 6-cell / 24-asset SVG Factory Map, and the reversible Spatial "
        "Engineering workspace (X-Ray and section-plane controls). Fig. 9 illustrates the independent History Replay "
        "timeline with explicit ≥10 s gap hatching, synchronized J1–J4 analytics and model-derived TCP toggle, bilingual "
        "(EN/TR) Industrial AI Copilot evidence cards disclosing the blocked Atlas archive (UNAVAILABLE) and citing Phase 4 "
        "benchmarks (DOCUMENTATION), and the local Markdown/JSON engineering report generator. Fig. 10 depicts the "
        "standalone /vv/ Verification & Validation Center showing release-assessment metrics (12/12 mapped, 10/12 "
        "verified, 0/6 sufficiently validated, 3/6 awaiting physical observation) and the revision-linked traceability "
        "matrix bound to commit 664dd74e. Screenshots depicting the bus-body inspection cell are included strictly within "
        "the MATISSE project publication context subject to partner confidentiality terms.",
    )

    add_full_width_figure(
        doc,
        "fig8_ui_factory_spatial_en.png",
        8,
        "Production application captures of the 3D factory monitoring and spatial engineering workspace: (a) 4K Balanced "
        "factory hall overview; (b) Robot Monitoring sidebar with joint/gantry waveforms and 2D camera previews; (c) "
        "interactive 6-cell / 24-asset SVG Factory Map synchronized with scene selection; and (d) Spatial Engineering "
        "view displaying reversible X-Ray transparency and section-plane controls.",
        width_in=6.80,
    )

    add_full_width_figure(
        doc,
        "fig9_ui_history_copilot_en.png",
        9,
        "Historical telemetry analytics and bilingual Industrial AI Copilot captures (2400×1350 production build): "
        "(a) source-time replay timeline with ≥10 s gap indication, synchronized J1–J4 joint plots, and model-calculated "
        "TCP toggle; (b) English Copilot response classifying blocked production history as UNAVAILABLE with an "
        "allowlisted replay action; (c) Turkish Copilot citing verified Phase 4 hardware/SwiftShader metrics "
        "(DOCUMENTATION); and (d) deterministic local engineering report generator with Markdown/JSON export.",
        width_in=6.80,
    )

    add_full_width_figure(
        doc,
        "fig10_ui_vv_center_en.png",
        10,
        "Standalone revision-scoped Verification & Validation Center (/vv/, loading zero 3D assets): (a) release "
        "assessment overview summarizing requirement mapping, verification passes, and open physical validation counts; "
        "and (b) searchable traceability matrix linking requirements, components, assets, evidence IDs, and Git commit 664dd74e.",
        width_in=6.80,
    )

    # ---------------- IX. DISCUSSION AND THREATS TO VALIDITY ----------------
    add_h1(doc, "IX", "Discussion and Threats to Validity")

    add_h2(doc, "A", "Evidence-Bounded Answers to Research Questions")
    add_body_p(
        doc,
        "RQ1: The four-tier architecture successfully integrates read-only SSE telemetry, five simulated workcells, "
        "reversible spatial engineering, and WebXR inside one WebGL2 canvas with zero canvas React commits during 4 Hz "
        "SSE streaming and strict provenance tags across UI and exports. Physical shop-floor synchronization remains "
        "unverified. RQ2: Controlled single-change A/B isolation proved that 17 simultaneous forward PBR lights (-18.80 ms "
        "GPU) and 112 clearcoat shaders (-8.59 ms GPU) were the dominant bottlenecks; eliminating them alongside the 1 Hz "
        "NPOT mipmap stall, uninstanced static draws, and double-sided shadow-casting X-Ray clones delivered 11.4× desktop "
        "recovery (4.93 → 55.96 FPS at native 1080p) and 62× X-Ray recovery (0.9 → 55.62 FPS). RQ3: Source-time replay, "
        "14/14 synthetic telemetry fault cases, sub-picometre model TCP agreement (≤5.44×10⁻¹³ mm), 76-GLB LOD audits, and "
        "0.00812 mm hardware CPU–GLSL cable-chain equivalence were verified reproducibly offline, while transparently "
        "recording the 156.90 mm hi→vr bus decimation bound, 22/22 folded display-mesh contacts (INCONCLUSIVE), and "
        "blocked Atlas archive. RQ4: The bilingual Copilot operated offline with 0 startup documentation fetches, 26/26 "
        "deterministic accuracy (0.26 ms median), 4/4 security blocks, and 0% fabricated KPIs; live LLM inference remains "
        "pending. RQ5: The /vv/ center linked 12/12 requirements to Git commits and SHA-256 digests, and counterbalanced "
        "600 s pairs proved Phase 6 caused no performance regression (51.24 vs. 47.25 FPS, PASS), while explicitly keeping "
        "the historical 26.08 FPS capture, unreproduced React #185 error, and physical validations open.",
        first_indent=0,
    )

    add_h2(doc, "B", "Threats to Validity")
    add_bullet_p(doc, "Internal Validity: ", "The Windows laptop testbed was not fully isolated from background OS/browser processes, and Windows CIM access denials prevented native hardware clock/thermal/TDP telemetry. Pair 2 of common-long showed a temporary dip in the Phase 5.2 reference (41.75 FPS), demonstrating host thermal/power variability; counterbalancing (A→B, B→A, A→B) mitigated order bias but cannot isolate unmeasured thermal states. In common-balanced, AC power disconnected immediately after the 4th run wrote its passing result, causing a non-zero script exit on the final power check; all four captures ran on AC/100% battery and are retained.")
    add_bullet_p(doc, "Construct Validity: ", "Application render-loop FPS measures Fiber callback intervals rather than compositor-presented frames (mitigated via independent Chrome DrawFrame/DroppedFrame traces). The 96-sample fixed-stride mesh-fidelity metric is non-area-uniform and does not bound true maximum Hausdorff error. WebXR verification used the Meta Quest 3 IWER emulator rather than physical HMD optics, tracking, or thermal budgets. Live SSE verification relied on deterministic fixtures because no active physical shop-floor robot feed was reachable.")
    add_bullet_p(doc, "External Validity: ", "All hardware GPU benchmarks come from a single integrated Intel Arc 140V laptop GPU on a 60 Hz display; results do not automatically generalize to discrete desktop GPUs, Apple Silicon, mobile GPUs, or standalone 72–90 Hz VR headsets. Copilot evaluation tested 26 curated deterministic cases rather than open-ended multi-turn operator studies with live LLMs.")
    add_bullet_p(doc, "Conclusion Validity: ", "Counterbalanced pair counts (N = 2–3 per suite) establish reproducible engineering gate compliance rather than parametric statistical significance. Because the single historical React #185 ('Maximum update depth exceeded') page error observed at commit 664dd74 did not recur across 3-round production stress tests, it is explicitly retained as OPEN / UNREPRODUCED rather than prematurely closed. SHA-256 evidence digests verify local integrity, not cryptographic non-repudiation.")

    # ---------------- X. LIMITATIONS & FUTURE WORK ----------------
    add_h1(doc, "X", "Limitations, Implementation Status Matrix, and Future Work")
    add_body_p(
        doc,
        "Table X summarizes the verified implementation status, evidence basis, and remaining open boundaries across all "
        "ten platform subsystems. In keeping with strict engineering transparency, no proposed, blocked, or pending "
        "capability is presented as an established empirical validation.",
        first_indent=0,
    )

    add_styled_table(
        doc,
        "X",
        "Implementation Status Matrix, Evidence Basis, and Remaining Validation Boundaries",
        ["Capability / Subsystem", "Verified Status", "Evidence Basis & Remaining Limitation"],
        [
            ["4-Tier Browser Digital Twin & 24-Asset Registry", "Implemented & Verified (Software)", "6 workcells, 24 assets, progressive loading (-77.2% SwiftShader), 155/155 tests, desktop/mobile 0 errors."],
            ["Read-Only SSE Physical Shadow (UR10e + Kawasaki)", "Verified (Fixture); Physical BLOCKED", "14/14 synthetic faults, 0 canvas commits on 80 SSE events; synchronized physical shop-floor robot feed unverified."],
            ["Spatial Engineering & Presentation Mode", "Implemented & Verified", "Raycast measure, reversible X-Ray/wireframe/section, 5 lighting presets, gated PNG, camera restore; model-derived accuracy only."],
            ["Historical Replay & Model TCP Path", "Verified Locally; Archive BLOCKED", "20k in-tab recorder, JSON import, ≥10 s gap clock, TCP ≤5.44×10⁻¹³ mm; Atlas exposes singleton _id:\"latest\" only; physical TCP BLOCKED."],
            ["WebGL2 Stage 1→2 Recovery & Budget Gate", "Verified (Arc 140V); Manual PENDING", "4.93→55.96 FPS (1080p), X-Ray 0.9→55.62 FPS, 600 s counterbalanced 51.24 vs 47.25 FPS PASS; manual user acceptance & discrete GPU open."],
            ["CAD LOD & GPU Cable-Chain Folding", "Audited; Physical INCONCLUSIVE", "76/76 valid GLBs, 94 legs PASS, Arc D3D11 GLSL diff 0.00812 mm; 22/22 folded display-mesh contacts & missing source STEP tolerances."],
            ["Bilingual Industrial AI Copilot (Offline Core)", "Implemented & Verified (Offline)", "84-node KG, 9 docs / 114 chunks BM25 RAG, 13 tools, 26/26 eval (0.26 ms), 4/4 security blocks, 7 local MD/JSON reports."],
            ["Optional Server-Side LLM Inference", "Adapter Mocked; Live PENDING", "Express SSRF/rate-limit/redaction/fallback tested with mocked HTTP; no live Ollama/cloud LLM runtime evaluated."],
            ["WebXR Training & Navigation", "Emulator Verified; Physical BLOCKED", "Meta Quest 3 IWER entry/exit, spatial restore, lite VR scenery, audio teardown PASS; physical headset & multi-user trials open."],
            ["Revision-Scoped V&V Center (/vv/)", "Implemented; Release PENDING", "12/12 mapped, 10/12 software/model verified, SHA-256 verified; React #185 OPEN/UNREPRODUCED; 0/6 physical validations complete."],
        ],
        col_widths=[1.85, 1.48, 3.93],
        note="No blocked, pending, or proposed item is presented as a completed physical validation.",
        full_width=True,
        font_pt=7.6,
    )

    add_body_p(
        doc,
        "Future work targets six concrete closure milestones: (1) executing synchronized physical UR10e/Kawasaki robot "
        "telemetry trials and laser-tracker/metrology TCP calibration using the built-in V&V comparison contract; "
        "(2) deploying an indexed, time-series MongoDB historical archive collection to unblock production replay; "
        "(3) performing authorized STEP-to-GLB tolerance reviews and physical cable-chain clearance inspections with "
        "MATISSE industrial partners; (4) conducting physical Meta Quest 3 on-device profiling (72/90 Hz frame pacing, "
        "thermal drift) and multi-user presence usability studies; (5) benchmarking local quantized LLMs (e.g., via "
        "self-hosted Ollama) and authorized cloud models against the deterministic offline baseline on expanded multi-turn "
        "industrial operator queries; and (6) completing structured manual release acceptance on target engineering "
        "workstations while retaining diagnostic error boundaries to capture any recurrence of React #185.",
    )

    # ---------------- XI. CONCLUSION ----------------
    add_h1(doc, "XI", "Conclusion")
    add_body_p(
        doc,
        "This paper presented the architecture, performance engineering, evidence-grounded AI integration, and "
        "revision-scoped V&V framework of the MATISSE IFARLAB-EDIH Monitoring Tool. Across six development phases, a "
        "single-canvas browser platform unified 6 workcells and 24 industrial assets, separated a read-only MongoDB Atlas "
        "SSE digital shadow from local simulations and opt-in source-time replay, and eliminated severe WebGL2 bottlenecks "
        "through controlled single-change GPU isolation—recovering native 1920×1080 Balanced throughput 11.4× (4.93 to "
        "55.96 FPS, p95 703.7 to 24.6 ms) and engineering X-Ray view 62× (0.9 to 55.62 FPS). The offline-default bilingual "
        "Industrial AI Copilot achieved 26/26 deterministic accuracy with zero startup fetch cost and zero fabricated KPIs, "
        "while the standalone /vv/ center bound 155/155 automated tests, 14/14 synthetic faults, sub-picometre model TCP "
        "checks, CAD/GLSL shader audits, and counterbalanced 600-second hardware pairs (51.24 vs. 47.25 FPS, PASS) to "
        "verifiable Git revisions and SHA-256 digests. By keeping unresolved physical, CAD, LLM, and manual acceptance "
        "boundaries transparently open, the platform provides a rigorous, reproducible engineering foundation for "
        "model-based industrial digital twin research.",
        first_indent=0,
    )

    # ---------------- DATA, CODE, CONFIDENTIALITY & ACKNOWLEDGMENT ----------------
    add_h1(doc, "XII", "Data, Code Availability, Confidentiality, and Disclosures")
    add_body_p(
        doc,
        "Code & Reproducibility: Source code, engineering reports (Phases 1–6.1), automated test suites, benchmark "
        "harnesses, and non-confidential verification manifests are maintained in the ESOGU-ASRLAB/ESOGU-MonitoringTool "
        "repository (evaluated revision f47b1df; public deployment https://www.asrlab.cloud/). Confidential Industrial "
        "CAD & Third-Party Assets: Source STEP engineering CAD files (git-ignored under raw-cad/) and derived bus-body "
        "inspection meshes are governed by MATISSE partner confidentiality agreements and may not be extracted or "
        "redistributed outside authorized demonstrations. The warehouse hall mesh uses 'Warehouse' by Zeps3D under the "
        "Fab Standard License; robot UR10e/Kawasaki meshes follow their respective ROS description package licenses.",
        first_indent=0,
    )
    add_body_p(
        doc,
        "Acknowledgment & AI Assistance Disclosure: [Funding and institutional acknowledgments—including Horizon Europe / "
        "Chips JU MATISSE Grant Agreement No. 101140216 and industrial partner credits—to be confirmed by authors prior "
        "to submission.] In accordance with IEEE publishing guidelines on AI-assisted manuscript preparation, generative "
        "AI tools assisted in manuscript drafting, figure layout scripting, and cross-checking tables against repository "
        "evidence logs; all experimental measurements, code implementations, citations, and scientific claims remain the "
        "sole responsibility of the human authors, who must verify all disclosures prior to submission.",
    )

    # ---------------- REFERENCES ----------------
    add_h1(doc, "", "References")
    # Fix heading text to clean "REFERENCES" without leading dot
    doc.paragraphs[-1].runs[0].text = "REFERENCES"

    refs = [
        "[1] M. Grieves and J. Vickers, \"Digital twin: Mitigating unpredictable, undesirable emergent behavior in complex systems,\" in Transdisciplinary Perspectives on Complex Systems, F.-J. Kahlen, S. Flumerfelt, and A. Alves, Eds. Cham, Switzerland: Springer, 2017, pp. 85–113, doi: 10.1007/978-3-319-38756-7_4.",
        "[2] F. Tao, H. Zhang, A. Liu, and A. Y. C. Nee, \"Digital twin in industry: State-of-the-art,\" IEEE Trans. Ind. Informat., vol. 15, no. 4, pp. 2405–2415, Apr. 2019, doi: 10.1109/TII.2018.2873186.",
        "[3] W. Kritzinger, M. Karner, G. Traar, J. Henjes, and W. Sihn, \"Digital twin in manufacturing: A categorical literature review and classification,\" IFAC-PapersOnLine, vol. 51, no. 11, pp. 1016–1022, 2018, doi: 10.1016/j.ifacol.2018.08.474.",
        "[4] A. Rasheed, O. San, and T. Kvamsdal, \"Digital twin: Values, challenges and enablers from a modeling perspective,\" IEEE Access, vol. 8, pp. 21980–22012, 2020, doi: 10.1109/ACCESS.2020.2970143.",
        "[5] A. Fuller, Z. Fan, C. Day, and C. Barlow, \"Digital twin: Enabling technologies, challenges and open research,\" IEEE Access, vol. 8, pp. 108952–108971, 2020, doi: 10.1109/ACCESS.2020.2998358.",
        "[6] G. Shao and M. Helu, \"Framework for a digital twin in manufacturing: Scope and requirements,\" Manuf. Lett., vol. 24, pp. 105–107, Apr. 2020, doi: 10.1016/j.mfglet.2020.04.003.",
        "[7] Automation Systems and Integration—Digital Twin Framework for Manufacturing—Part 1: Overview and General Principles, ISO Standard 23247-1:2021, Oct. 2021.",
        "[8] IEEE Standard for System, Software, and Hardware Verification and Validation, IEEE Std 1012-2016, Sep. 2017, doi: 10.1109/IEEESTD.2017.8055462.",
        "[9] Systems and Software Engineering—System Life Cycle Processes, ISO/IEC/IEEE Standard 15288:2023, May 2023.",
        "[10] Standard for Models and Simulations, NASA Technical Standard NASA-STD-7009B, Apr. 2024.",
        "[11] A. Bucaioni, R. Eramo, L. Berardinelli, H. Bruneliere, B. Combemale, D. E. Khelladi, V. Muttillo, A. Sadovykh, and M. Wimmer, \"Multi-partner project: A model-driven engineering framework for federated digital twins of industrial systems (MATISSE),\" in Proc. Design, Autom. Test Eur. Conf. (DATE), 2025, doi: 10.23919/DATE64628.2025.10993046.",
        "[12] L. Berardinelli, V. Muttillo, H. Bruneliere, R. Eramo, A. Bucaioni, B. Combemale, et al., \"Barriers and enablers for traceability and federation in model-based digital twin engineering,\" Inf. Softw. Technol., vol. 199, Art. no. 108230, 2026, doi: 10.1016/j.infsof.2026.108230.",
        "[13] Autodesk, \"Autodesk Tandem digital twin platform documentation,\" [Online]. Available: https://intandem.autodesk.com/features",
        "[14] Foxglove Technologies, \"Foxglove Studio 3D visualization and synchronized playback documentation,\" [Online]. Available: https://docs.foxglove.dev/docs/visualization/playback",
        "[15] NVIDIA, \"Isaac Sim reference architecture and Omniverse industrial digital twins,\" [Online]. Available: https://docs.isaacsim.omniverse.nvidia.com/latest/introduction/reference_architecture.html",
        "[16] Siemens, \"Digital Twin Composer for industrial metaverse workflows,\" [Online]. Available: https://www.siemens.com/en-us/company/digital-transformation/industrial-metaverse/introducing-digital-twin-composer/",
        "[17] S. Macenski, T. Foote, B. Gerkey, C. Lalancette, and W. Woodall, \"Robot Operating System 2: Design, architecture, and uses in the wild,\" Sci. Robot., vol. 7, no. 66, Art. no. eabm6074, May 2022, doi: 10.1126/scirobotics.abm6074.",
        "[18] N. Koenig and A. Howard, \"Design and use paradigms for Gazebo, an open-source multi-robot simulator,\" in Proc. IEEE/RSJ Int. Conf. Intell. Robots Syst. (IROS), Sendai, Japan, Sep. 2004, pp. 2149–2154, doi: 10.1109/IROS.2004.1389727.",
        "[19] Khronos Group, \"WebGL 2.0 Specification,\" [Online]. Available: https://registry.khronos.org/webgl/specs/latest/2.0/",
        "[20] Khronos Group, \"glTF 2.0 Specification and KHR_draco_mesh_compression Extension,\" [Online]. Available: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html",
        "[21] W3C Immersive Web Working Group, \"WebXR Device API,\" W3C Candidate Recommendation, [Online]. Available: https://www.w3.org/TR/webxr/",
        "[22] P. Lewis, E. Perez, A. Piktus, F. Petroni, V. Karpukhin, N. Goyal, H. Küttler, M. Lewis, W.-t. Yih, T. Rocktäschel, S. Riedel, and D. Kiela, \"Retrieval-augmented generation for knowledge-intensive NLP tasks,\" in Adv. Neural Inf. Process. Syst. (NeurIPS), vol. 33, 2020, pp. 9459–9474, doi: 10.48550/arXiv.2005.11401.",
        "[23] S. Robertson and H. Zaragoza, \"The probabilistic relevance framework: BM25 and beyond,\" Found. Trends Inf. Retr., vol. 3, no. 4, pp. 333–389, 2009, doi: 10.1561/1500000019.",
        "[24] Software and Systems Engineering—Software Testing—Part 2: Test Processes, ISO/IEC/IEEE Standard 29119-2:2021, Oct. 2021.",
        "[25] Systems and Software Engineering—Life Cycle Processes—Requirements Engineering, ISO/IEC/IEEE Standard 29148:2018, Nov. 2018.",
        "[26] Systems and Software Engineering—Systems and Software Quality Requirements and Evaluation (SQuaRE)—Product Quality Model, ISO/IEC Standard 25010:2023, Nov. 2023.",
        "[27] Standard for Verification and Validation in Computational Solid Mechanics, ASME Standard V&V 10-2019 (R2025), 2019.",
        "[28] Standard for Verification and Validation in Computational Fluid Dynamics and Heat Transfer, ASME Standard V&V 20-2009 (R2021), 2009.",
        "[29] Modelica Association, \"Functional Mock-up Interface (FMI) 3.0.2 and System Structure and Parameterization (SSP) 2.0.1 Specifications,\" [Online]. Available: https://fmi-standard.org/docs/3.0.2/",
        "[30] IEEE Author Center, \"Research Reproducibility in IEEE Journals,\" [Online]. Available: https://journals.ieeeauthorcenter.ieee.org/create-your-ieee-journal-article/research-reproducibility/",
    ]
    for ref in refs:
        pr = doc.add_paragraph()
        pr.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        pf = pr.paragraph_format
        pf.left_indent = Inches(0.24)
        pf.first_line_indent = Inches(-0.24)
        pf.space_before = Pt(0)
        pf.space_after = Pt(2.5)
        pf.line_spacing = 1.03
        rr = pr.add_run(ref)
        rr.font.name = "Times New Roman"
        rr.font.size = Pt(8.0)
        rr.font.color.rgb = BODY_TEXT

    doc.save(OUT_DOCX)
    print(f"Saved {OUT_DOCX} ({os.path.getsize(OUT_DOCX) // 1024} KB)")


if __name__ == "__main__":
    build_document()

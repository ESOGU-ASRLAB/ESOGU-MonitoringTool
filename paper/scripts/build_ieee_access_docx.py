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

# Pure Monochrome IEEE Engineering Print Palette (Zero decorative color)
INK_BLACK = RGBColor(0x00, 0x00, 0x00)
INK_BODY = RGBColor(0x11, 0x11, 0x11)
INK_MUTED = RGBColor(0x44, 0x44, 0x44)

HEX_BLACK = "000000"
HEX_MID_RULE = "222222"
HEX_THIN_RULE = "CCCCCC"


def set_section_margins(section, top=0.62, bottom=0.62, left=0.60, right=0.60):
    section.page_width = Inches(8.5)
    section.page_height = Inches(11.0)
    section.top_margin = Inches(top)
    section.bottom_margin = Inches(bottom)
    section.left_margin = Inches(left)
    section.right_margin = Inches(right)
    section.header_distance = Inches(0.30)
    section.footer_distance = Inches(0.30)


def set_columns(section, num_cols=1, space_twips=330):
    sectPr = section._sectPr
    cols = sectPr.find(qn("w:cols"))
    if cols is None:
        cols = OxmlElement("w:cols")
        sectPr.append(cols)
    cols.set(qn("w:num"), str(num_cols))
    cols.set(qn("w:space"), str(space_twips))
    if num_cols > 1:
        cols.set(qn("w:equalWidth"), "1")


def ensure_columns(doc, num_cols):
    if getattr(doc, "_active_cols", 1) == num_cols:
        return doc.sections[-1]
    sec = doc.add_section(WD_SECTION.CONTINUOUS)
    set_section_margins(sec)
    set_columns(sec, num_cols=num_cols)
    sec.header.is_linked_to_previous = True
    sec.footer.is_linked_to_previous = True
    doc._active_cols = num_cols
    return sec


def add_page_number_field(run):
    run.font.name = "Times New Roman"
    run.font.size = Pt(8)
    run.font.color.rgb = INK_MUTED
    fldChar1 = parse_xml(r'<w:fldChar %s w:fldCharType="begin"/>' % nsdecls("w"))
    instrText = parse_xml(r'<w:instrText %s xml:space="preserve"> PAGE </w:instrText>' % nsdecls("w"))
    fldChar2 = parse_xml(r'<w:fldChar %s w:fldCharType="separate"/>' % nsdecls("w"))
    fldChar3 = parse_xml(r'<w:fldChar %s w:fldCharType="end"/>' % nsdecls("w"))
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def set_right_tab_stop(paragraph, pos_twips=10512):
    pPr = paragraph._p.get_or_add_pPr()
    tabs = parse_xml(f'<w:tabs {nsdecls("w")}><w:tab w:val="right" w:pos="{pos_twips}"/></w:tabs>')
    pPr.append(tabs)


def set_paragraph_bottom_border(p, color_hex=HEX_BLACK, sz="8"):
    pPr = p._p.get_or_add_pPr()
    pPr.append(
        parse_xml(
            f'<w:pBdr {nsdecls("w")}><w:bottom w:val="single" w:sz="{sz}" w:space="4" w:color="{color_hex}"/></w:pBdr>'
        )
    )


def set_cell_margins(cell, top=34, bottom=34, left=60, right=60):
    tcPr = cell._tc.get_or_add_tcPr()
    tcPr.append(
        parse_xml(
            f'<w:tcMar {nsdecls("w")}>'
            f'<w:top w:w="{top}" w:type="dxa"/>'
            f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
            f'<w:left w:w="{left}" w:type="dxa"/>'
            f'<w:right w:w="{right}" w:type="dxa"/>'
            f'</w:tcMar>'
        )
    )


def set_cell_bottom_border(cell, color_hex=HEX_BLACK, sz="6"):
    tcPr = cell._tc.get_or_add_tcPr()
    tcPr.append(
        parse_xml(
            f'<w:tcBorders {nsdecls("w")}>'
            f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color_hex}"/>'
            f'</w:tcBorders>'
        )
    )


def set_ieee_booktabs_borders(table):
    """Pure colorless monochrome IEEE LaTeX booktabs styling: black top/bottom, hairline insideH, zero fill."""
    tblPr = table._tbl.tblPr
    tblPr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'<w:top w:val="single" w:sz="10" w:space="0" w:color="{HEX_BLACK}"/>'
            f'<w:bottom w:val="single" w:sz="10" w:space="0" w:color="{HEX_BLACK}"/>'
            f'<w:insideH w:val="single" w:sz="3" w:space="0" w:color="{HEX_THIN_RULE}"/>'
            f'<w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>'
            f'</w:tblBorders>'
        )
    )


def set_borderless_table(table):
    tblPr = table._tbl.tblPr
    tblPr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'<w:top w:val="none"/><w:bottom w:val="none"/><w:left w:val="none"/>'
            f'<w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>'
            f'</w:tblBorders>'
        )
    )


def add_body_p(doc, text, space_after=4.0, first_indent=0.16, bold_prefix=None, justify=True):
    ensure_columns(doc, 2)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY if justify else WD_ALIGN_PARAGRAPH.LEFT
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(space_after)
    pf.line_spacing = 1.07
    if first_indent:
        pf.first_line_indent = Inches(first_indent)
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.name = "Times New Roman"
        rb.font.size = Pt(9.5)
        rb.font.color.rgb = INK_BLACK
    r = p.add_run(text)
    r.font.name = "Times New Roman"
    r.font.size = Pt(9.5)
    r.font.color.rgb = INK_BODY
    return p


def add_bullet_p(doc, bold_lead, text):
    ensure_columns(doc, 2)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf = p.paragraph_format
    pf.left_indent = Inches(0.20)
    pf.first_line_indent = Inches(-0.12)
    pf.space_before = Pt(1)
    pf.space_after = Pt(2.8)
    pf.line_spacing = 1.06
    r0 = p.add_run("• ")
    r0.bold = True
    r0.font.name = "Times New Roman"
    r0.font.size = Pt(9.5)
    r0.font.color.rgb = INK_BLACK
    if bold_lead:
        r1 = p.add_run(bold_lead)
        r1.bold = True
        r1.font.name = "Times New Roman"
        r1.font.size = Pt(9.5)
        r1.font.color.rgb = INK_BLACK
    r2 = p.add_run(text)
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(9.5)
    r2.font.color.rgb = INK_BODY
    return p


def _add_math_runs(paragraph, text, font_pt=8.3, base_italic=True, base_bold=False, color=INK_BLACK):
    """Render clean Times New Roman math with true Word subscripts (_{...}) and superscripts (^{...})."""
    for tok in re.split(r"(_\{[^}]+\}|\^\{[^}]+\})", text):
        if not tok:
            continue
        if tok.startswith("_{") and tok.endswith("}"):
            r = paragraph.add_run(tok[2:-1])
            r.font.subscript = True
            r.italic = False
        elif tok.startswith("^{") and tok.endswith("}"):
            r = paragraph.add_run(tok[2:-1])
            r.font.superscript = True
            r.italic = False
        else:
            r = paragraph.add_run(tok)
            r.italic = base_italic
        r.bold = base_bold
        r.font.name = "Times New Roman"
        r.font.size = Pt(font_pt)
        r.font.color.rgb = color


def add_equation(doc, eq_lines, eq_num):
    """Crisp IEEE numbered display equation using tab stops and true Word sub/superscripts (zero font glitches)."""
    ensure_columns(doc, 2)
    if isinstance(eq_lines, str):
        eq_lines = [eq_lines]
    for idx, line in enumerate(eq_lines):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        pf = p.paragraph_format
        pf.left_indent = Inches(0.06)
        pf.space_before = Pt(3.0 if idx == 0 else 0.5)
        pf.space_after = Pt(3.5 if idx == len(eq_lines) - 1 else 0.5)
        pf.line_spacing = 1.06
        pf.keep_with_next = idx < len(eq_lines) - 1
        # Exact right tab stop at column width (3.48 in = 5011 twips)
        pPr = p._p.get_or_add_pPr()
        pPr.append(parse_xml(f'<w:tabs {nsdecls("w")}><w:tab w:val="right" w:pos="5011"/></w:tabs>'))
        _add_math_runs(p, line, font_pt=8.2, base_italic=True, color=INK_BLACK)
        if idx == len(eq_lines) - 1:
            r1 = p.add_run(f"\t({eq_num})")
            r1.font.name = "Times New Roman"
            r1.font.size = Pt(8.6)
            r1.font.color.rgb = INK_BLACK


def add_algorithm_box(doc, alg_num, title, lines):
    """Full-width colorless IEEE monochrome algorithm box (never splits header from body)."""
    ensure_columns(doc, 1)
    tbl = doc.add_table(rows=2, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    tblPr = tbl._tbl.tblPr
    tblPr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'<w:top w:val="single" w:sz="10" w:space="0" w:color="{HEX_BLACK}"/>'
            f'<w:bottom w:val="single" w:sz="10" w:space="0" w:color="{HEX_BLACK}"/>'
            f'<w:insideH w:val="single" w:sz="6" w:space="0" w:color="{HEX_BLACK}"/>'
            f'<w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>'
            f'</w:tblBorders>'
        )
    )
    c_hdr = tbl.rows[0].cells[0]
    c_body = tbl.rows[1].cells[0]
    c_hdr.width = Inches(7.30)
    c_body.width = Inches(7.30)
    tbl.rows[0]._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
    tbl.rows[1]._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
    set_cell_margins(c_hdr, top=36, bottom=36, left=60, right=60)
    set_cell_margins(c_body, top=42, bottom=42, left=60, right=60)

    ph = c_hdr.paragraphs[0]
    ph.paragraph_format.space_before = Pt(0)
    ph.paragraph_format.space_after = Pt(0)
    ph.paragraph_format.keep_with_next = True
    rh1 = ph.add_run(f"Algorithm {alg_num}  ")
    rh1.bold = True
    rh1.font.name = "Times New Roman"
    rh1.font.size = Pt(8.8)
    rh1.font.color.rgb = INK_BLACK
    rh2 = ph.add_run(title)
    rh2.font.name = "Times New Roman"
    rh2.font.size = Pt(8.8)
    rh2.font.color.rgb = INK_BLACK

    for idx, line in enumerate(lines):
        pb = c_body.paragraphs[0] if idx == 0 else c_body.add_paragraph()
        pb.paragraph_format.space_before = Pt(0)
        pb.paragraph_format.space_after = Pt(1.4)
        pb.paragraph_format.line_spacing = 1.04
        pb.paragraph_format.keep_with_next = idx < len(lines) - 1
        parts = re.split(r"(\*\*[^*]+?\*\*)", line)
        for part in parts:
            if not part:
                continue
            is_b = part.startswith("**") and part.endswith("**")
            seg = part[2:-2] if is_b else part
            _add_math_runs(pb, seg, font_pt=8.3, base_italic=False, base_bold=is_b, color=INK_BODY)

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(3.5)


def add_h1(doc, roman, title):
    ensure_columns(doc, 2)
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(9.5)
    pf.space_after = Pt(3.5)
    pf.keep_with_next = True
    lbl = f"{roman}.  {title.upper()}" if roman else title.upper()
    r = p.add_run(lbl)
    r.bold = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(10.0)
    r.font.color.rgb = INK_BLACK
    return p


def add_h2(doc, letter, title):
    ensure_columns(doc, 2)
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(6.5)
    pf.space_after = Pt(2.5)
    pf.keep_with_next = True
    r = p.add_run(f"{letter}.  {title.upper()}")
    r.bold = True
    r.italic = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(9.2)
    r.font.color.rgb = INK_BLACK
    return p


def add_full_width_figure(doc, fig_file, fig_num, caption_text, width_in=6.80):
    ensure_columns(doc, 1)
    p_img = doc.add_paragraph()
    p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_img.paragraph_format.space_before = Pt(4)
    p_img.paragraph_format.space_after = Pt(2.5)
    p_img.paragraph_format.keep_with_next = True
    p_img.add_run().add_picture(os.path.join(FIG_DIR, fig_file), width=Inches(width_in))

    p_cap = doc.add_paragraph()
    p_cap.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p_cap.paragraph_format.space_before = Pt(0)
    p_cap.paragraph_format.space_after = Pt(6.0)
    p_cap.paragraph_format.line_spacing = 1.03
    r_lbl = p_cap.add_run(f"FIGURE {fig_num}. ")
    r_lbl.bold = True
    r_lbl.font.name = "Times New Roman"
    r_lbl.font.size = Pt(8.4)
    r_lbl.font.color.rgb = INK_BLACK
    r_txt = p_cap.add_run(caption_text)
    r_txt.font.name = "Times New Roman"
    r_txt.font.size = Pt(8.4)
    r_txt.font.color.rgb = INK_BODY


def add_styled_table(doc, table_roman, title, headers, rows, col_widths=None, note=None, full_width=True, font_pt=7.7):
    if full_width:
        ensure_columns(doc, 1)

    p_t1 = doc.add_paragraph()
    p_t1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_t1.paragraph_format.space_before = Pt(5.5)
    p_t1.paragraph_format.space_after = Pt(1)
    p_t1.paragraph_format.keep_with_next = True
    rt1 = p_t1.add_run(f"TABLE {table_roman}")
    rt1.bold = True
    rt1.font.name = "Times New Roman"
    rt1.font.size = Pt(8.5)
    rt1.font.color.rgb = INK_BLACK

    p_t2 = doc.add_paragraph()
    p_t2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_t2.paragraph_format.space_before = Pt(0)
    p_t2.paragraph_format.space_after = Pt(3.0)
    p_t2.paragraph_format.keep_with_next = True
    rt2 = p_t2.add_run(title.upper())
    rt2.bold = True
    rt2.font.name = "Times New Roman"
    rt2.font.size = Pt(8.2)
    rt2.font.color.rgb = INK_BLACK

    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_ieee_booktabs_borders(tbl)

    # Pure Monochrome Header Row (white background, bold black text, solid black bottom rule)
    hdr_row = tbl.rows[0]
    trPr = hdr_row._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
    for ci, h_text in enumerate(headers):
        cell = hdr_row.cells[ci]
        if col_widths:
            cell.width = Inches(col_widths[ci])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_bottom_border(cell, color_hex=HEX_BLACK, sz="6")
        set_cell_margins(cell, top=42, bottom=42, left=55, right=55)
        cp = cell.paragraphs[0]
        cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
        cp.paragraph_format.space_before = Pt(0)
        cp.paragraph_format.space_after = Pt(0)
        cp.paragraph_format.line_spacing = 1.02
        cr = cp.add_run(h_text)
        cr.bold = True
        cr.font.name = "Times New Roman"
        cr.font.size = Pt(font_pt)
        cr.font.color.rgb = INK_BLACK

    for ri, row_vals in enumerate(rows):
        row = tbl.rows[ri + 1]
        row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        for ci, val in enumerate(row_vals):
            cell = row.cells[ci]
            if col_widths:
                cell.width = Inches(col_widths[ci])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell, top=30, bottom=30, left=55, right=55)
            cp = cell.paragraphs[0]
            cp.alignment = WD_ALIGN_PARAGRAPH.LEFT
            cp.paragraph_format.space_before = Pt(0)
            cp.paragraph_format.space_after = Pt(0)
            cp.paragraph_format.line_spacing = 1.03
            text_s = str(val).replace("`", "")
            base_bold = ci == 0 and len(headers) <= 5
            parts = re.split(r"(\*\*[^*\s][^*]*?\*\*)", text_s)
            for part in parts:
                if not part:
                    continue
                is_b = part.startswith("**") and part.endswith("**") and len(part) > 4
                seg = part[2:-2] if is_b else part
                cr = cp.add_run(seg)
                cr.bold = base_bold or is_b
                cr.font.name = "Times New Roman"
                cr.font.size = Pt(font_pt)
                cr.font.color.rgb = INK_BODY

    if note:
        p_n = doc.add_paragraph()
        p_n.alignment = WD_ALIGN_PARAGRAPH.LEFT
        p_n.paragraph_format.space_before = Pt(2.0)
        p_n.paragraph_format.space_after = Pt(5.5)
        p_n.paragraph_format.line_spacing = 1.02
        rn = p_n.add_run(note)
        rn.italic = True
        rn.font.name = "Times New Roman"
        rn.font.size = Pt(7.4)
        rn.font.color.rgb = INK_MUTED
    else:
        p_sp = doc.add_paragraph()
        p_sp.paragraph_format.space_before = Pt(0)
        p_sp.paragraph_format.space_after = Pt(4)


def build_document():
    doc = Document()
    doc._active_cols = 1

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(9.5)
    normal.font.color.rgb = INK_BODY

    sec0 = doc.sections[0]
    set_section_margins(sec0)
    set_columns(sec0, num_cols=1)
    sec0.different_first_page_header_footer = True

    # Monochrome Running Header (pages 2+)
    hdr = sec0.header
    hp = hdr.paragraphs[0]
    hp.alignment = WD_ALIGN_PARAGRAPH.LEFT
    hr = hp.add_run("MATISSE IFARLAB-EDIH Browser-Based Industrial Digital Twin Platform")
    hr.font.name = "Times New Roman"
    hr.font.size = Pt(8)
    hr.font.color.rgb = INK_MUTED
    set_paragraph_bottom_border(hp, color_hex=HEX_THIN_RULE, sz="4")

    # Monochrome Running Footer (pages 2+, crisp 2-col borderless table for flush-right Page N)
    ftr = sec0.footer
    ftbl = ftr.add_table(rows=1, cols=2, width=Inches(7.30))
    ftbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    ftbl.autofit = False
    set_borderless_table(ftbl)
    fc0, fc1 = ftbl.rows[0].cells
    fc0.width = Inches(4.80)
    fc1.width = Inches(2.50)
    fpL = fc0.paragraphs[0]
    fpL.alignment = WD_ALIGN_PARAGRAPH.LEFT
    fpL.paragraph_format.space_before = Pt(0)
    fpL.paragraph_format.space_after = Pt(0)
    fr1 = fpL.add_run("VOLUME XX, 2026")
    fr1.font.name = "Times New Roman"
    fr1.font.size = Pt(8)
    fr1.font.color.rgb = INK_MUTED
    fpR = fc1.paragraphs[0]
    fpR.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    fpR.paragraph_format.space_before = Pt(0)
    fpR.paragraph_format.space_after = Pt(0)
    fr2 = fpR.add_run("Page ")
    fr2.font.name = "Times New Roman"
    fr2.font.size = Pt(8)
    fr2.font.color.rgb = INK_MUTED
    add_page_number_field(fpR.add_run())
    # Remove default empty paragraph above footer table if unused
    ftr.paragraphs[0].paragraph_format.space_after = Pt(0)
    ftr.paragraphs[0].paragraph_format.space_before = Pt(0)

    # First-page footer
    fp0 = sec0.first_page_footer.paragraphs[0]
    fp0.alignment = WD_ALIGN_PARAGRAPH.LEFT
    fr0 = fp0.add_run("VOLUME XX, 2026    |    Manuscript prepared for IEEE Access submission (Open-Author / MATISSE-ESOGU Draft)")
    fr0.font.name = "Times New Roman"
    fr0.font.size = Pt(7.8)
    fr0.font.color.rgb = INK_MUTED

    # Monochrome IEEE Access Masthead Bar
    mt = doc.add_table(rows=1, cols=2)
    mt.alignment = WD_TABLE_ALIGNMENT.CENTER
    mt.autofit = False
    set_borderless_table(mt)
    c0, c1 = mt.rows[0].cells
    c0.width = Inches(4.80)
    c1.width = Inches(2.50)
    p0 = c0.paragraphs[0]
    p0.paragraph_format.space_after = Pt(1)
    r_d = p0.add_run("Date of publication xxxx 00, 0000, date of current version xxxx 00, 0000.\n")
    r_d.font.name = "Times New Roman"
    r_d.font.size = Pt(7.5)
    r_d.font.color.rgb = INK_MUTED
    r_doi = p0.add_run("Digital Object Identifier 10.1109/ACCESS.2026.Doi Number")
    r_doi.italic = True
    r_doi.font.name = "Times New Roman"
    r_doi.font.size = Pt(7.5)
    r_doi.font.color.rgb = INK_MUTED

    p1 = c1.paragraphs[0]
    p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p1.paragraph_format.space_after = Pt(1)
    r_logo = p1.add_run("IEEE Access")
    r_logo.bold = True
    r_logo.font.name = "Times New Roman"
    r_logo.font.size = Pt(16.5)
    r_logo.font.color.rgb = INK_BLACK
    r_tag = p1.add_run("\nMultidisciplinary  :  Rapid Review  :  Open Access Journal")
    r_tag.font.name = "Times New Roman"
    r_tag.font.size = Pt(6.5)
    r_tag.font.color.rgb = INK_MUTED
    set_paragraph_bottom_border(p0, color_hex=HEX_BLACK, sz="10")
    set_paragraph_bottom_border(p1, color_hex=HEX_BLACK, sz="10")

    # Title (Classic Monochrome IEEE Engineering Typography)
    pt = doc.add_paragraph()
    pt.paragraph_format.space_before = Pt(9)
    pt.paragraph_format.space_after = Pt(5)
    pt.paragraph_format.line_spacing = 1.07
    rt = pt.add_run(
        "A Browser-Based Industrial Digital Twin Platform for Robotic Workcell Monitoring, "
        "Spatial Engineering, Evidence-Grounded AI Assistance, and Revision-Scoped Verification and Validation"
    )
    rt.bold = True
    rt.font.name = "Times New Roman"
    rt.font.size = Pt(19.5)
    rt.font.color.rgb = INK_BLACK

    # Authors & Affiliation
    pa = doc.add_paragraph()
    pa.paragraph_format.space_before = Pt(2)
    pa.paragraph_format.space_after = Pt(2)
    ra = pa.add_run("[Author names and verified IEEE membership designations, if applicable]")
    ra.bold = True
    ra.font.name = "Times New Roman"
    ra.font.size = Pt(10.5)
    ra.font.color.rgb = INK_BLACK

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
    raff.font.name = "Times New Roman"
    raff.font.size = Pt(8.2)
    raff.font.color.rgb = INK_MUTED

    # Abstract
    pabs = doc.add_paragraph()
    pabs.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pabs.paragraph_format.space_before = Pt(7)
    pabs.paragraph_format.space_after = Pt(4.5)
    pabs.paragraph_format.line_spacing = 1.07
    r_al = pabs.add_run("ABSTRACT  ")
    r_al.bold = True
    r_al.font.name = "Times New Roman"
    r_al.font.size = Pt(9.2)
    r_al.font.color.rgb = INK_BLACK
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
    r_at.font.size = Pt(9.0)
    r_at.font.color.rgb = INK_BODY

    # Index Terms
    pik = doc.add_paragraph()
    pik.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pik.paragraph_format.space_before = Pt(2)
    pik.paragraph_format.space_after = Pt(7)
    r_il = pik.add_run("INDEX TERMS  ")
    r_il.bold = True
    r_il.font.name = "Times New Roman"
    r_il.font.size = Pt(8.8)
    r_il.font.color.rgb = INK_BLACK
    r_it = pik.add_run(
        "Browser-based 3D visualization, digital shadow, digital twin, industrial robotics, knowledge graph, "
        "performance engineering, retrieval-augmented generation, software verification and validation, WebGL2, WebXR."
    )
    r_it.font.name = "Times New Roman"
    r_it.font.size = Pt(8.8)
    r_it.font.color.rgb = INK_BODY
    set_paragraph_bottom_border(pik, color_hex=HEX_BLACK, sz="6")

    # =========================================================================
    # SWITCH TO TWO-COLUMN BODY
    # =========================================================================
    ensure_columns(doc, 2)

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
        "A formal telemetry contract (Schema v1) enforcing source freshness (<10 s), bounded forward clock skew (≤5 s), "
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
        "and 3dverse Manufacturing organize browser-accessible factory commissioning and visualization [16]. Table I "
        "contrasts our platform against representative conceptual, standardized, open-source, and commercial baselines "
        "across eight architectural and verification axes.",
    )

    # NEW TABLE I: Comparative Related Work Matrix (IEEE Access reviewer standard!)
    add_styled_table(
        doc,
        "I",
        "Architectural and Verification Comparison of Representative Industrial Digital Twin Frameworks and Platforms",
        ["Platform / Framework", "Browser WebGL2", "WebXR Support", "Multi-Cell URDF/CAD", "Shadow vs. Model Sep.", "Source-Time Replay/TCP", "Offline Grounded AI", "Revision V&V + GPU A/B"],
        [
            ["Grieves [1] / Tao [2] / Kritzinger [3]", "Conceptual", "Conceptual", "Taxonomy", "Defined (DM/DS/DT)", "Not specified", "Not specified", "Not specified"],
            ["ISO 23247-1 [7] / Shao & Helu [6]", "Standard", "Optional", "Domain model", "Entity separation", "Data-stream spec", "Not specified", "Compliance framework"],
            ["MATISSE Consortium [11], [12]", "Federated", "Use-case dep.", "Multi-model MDE", "Model federation", "Co-sim / FMI", "External tools", "Traceability focus"],
            ["Autodesk Tandem [13]", "Yes (Cloud)", "Limited", "BIM / Facility", "Asset streams", "Time-series streams", "No offline core", "No open V&V / GPU A/B"],
            ["Foxglove Studio [14]", "Yes (Web/Desk)", "No", "ROS / URDF", "Explicit topics", "Yes (MCAP/Bag)", "No", "No V&V / WebXR"],
            ["NVIDIA Omniverse / Isaac Sim [15]", "Streamed/Desk", "Desktop XR", "USD / Physics", "Sim & render split", "Simulation logs", "Cloud / NIM", "Workstation GPU req."],
            ["Siemens DT Composer / 3dverse [16]", "Cloud-rendered", "Enterprise XR", "CAD / PLM", "Enterprise twin", "Cloud streams", "Proprietary", "Proprietary / Closed"],
            ["**MATISSE IFARLAB-EDIH (Ours)**", "**Yes (Native)**", "**Yes (IWER)**", "**6 cells, 24 assets**", "**Strict (Schema v1)**", "**Yes (≤400 pt TCP)**", "**Yes (26/26, 0.26ms)**", "**Yes (/vv/ + 600s A↔B)**"],
        ],
        col_widths=[1.62, 0.72, 0.72, 0.85, 0.88, 0.86, 0.82, 0.83],
        note="Comparisons reflect publicly documented capabilities of reference platforms examined solely as architectural benchmarks; no proprietary assets or source code were copied, and no unverified runtime equivalence is claimed.",
        full_width=True,
        font_pt=7.2,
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
        "these six system requirements are decomposed into 12 formal cataloged requirements (REQ-ASSETS through REQ-ACCESS) "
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
        "tab-memory replay storage, and the offline FreeCAD/Draco/V&V verification toolchain. Table II summarizes the "
        "verified hardware, browser, and software runtime specifications used across all controlled experiments.",
    )

    add_styled_table(
        doc,
        "II",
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
        col_widths=[1.85, 5.45],
        note="Hardware WebGL2 and software SwiftShader measurements are strictly separated throughout this study. Windows CIM counters were access-denied in the client environment; host CPU% and free RAM were sampled via Node os API at ~1 Hz.",
        full_width=True,
    )

    add_h2(doc, "B", "Six Workcells, 24 Registered Assets, and Kinematic/CAD Sourcing")
    add_body_p(
        doc,
        "A single authoritative asset registry (client/src/components/assetRegistry.js) unifies all six workcells and 24 "
        "individually addressable industrial assets across the Asset Explorer, interactive SVG minimap, 3D scene raycast "
        "picking, guided camera presets, and AI knowledge graph (Table III). Rather than approximating robots with primitive "
        "cylinders, the UR10e and Kawasaki RS005L arms and the IFARLAB safety fencing, cabinets, tables, conveyor, and floor "
        "rails are reconstructed from their authentic ROS 2 description packages (Universal_Robots_ROS2_Description and "
        "mobile_manipulator_description) and Gazebo world layout (ifarlab.sdf / whole_ifarlab_gazebo.launch.py). Joint "
        "offsets, rotational axes, and spawn poses are transcribed directly from .xacro definitions. For each monitored "
        "arm with six rotational joint angles q = (q₁, …, q₆) and linear rail displacement r, the world-space forward-"
        "kinematic Tool-Center Point (TCP) transform and verification consistency residual are formulated in (1):",
    )
    add_equation(
        doc,
        [
            "T_{TCP}(q, r) = T_{world←base}(r) · ∏_{i=1..6} T_{i}(q_{i}) · T_{flange←tool}",
            "e_{TCP} = ‖p_{scene} − p_{scalar}‖_{2} ≤ 10^{−3} mm",
        ],
        1,
    )

    add_styled_table(
        doc,
        "III",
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
        col_widths=[1.45, 1.85, 1.45, 2.55],
        note="Total: 6 workcells, 24 assets (3 physical-shadow tracked: ur10e, kawasaki, monitoring-agv; 21 simulated/static). Three auxiliary props (chassis.stl, alumuniumtable.stl, conveyorbelt.stl) use documented best-effort raw STL placements. Bus-body inspection meshes derive from confidential MATISSE partner STEP geometry (raw-cad/ is git-ignored) across three Draco GLB tiers (hi: 8.24M tri, lo: 1.47M tri, vr: 322.8k tri).",
        full_width=True,
    )

    add_body_p(
        doc,
        "The bus-body inspection cell models two parallel 5-axis gantry robots straddling a full-scale bus body-in-white "
        "(R1 scanning the underbody over 55 trajectory legs; R2 scanning the cabin roof through the window band over 39 "
        "legs) using trapezoidal velocity profiles (otokarAxes.js). Geometric cross-checks against the STEP exports "
        "confirmed that the physical rail length (16,207 mm) minus carriage width (960 mm) yields 15,247 mm of usable "
        "Axis 1 travel—753 mm less than the 16,000 mm nominal figure in the partner deck. Rather than artificially "
        "stretching CAD geometry, the runtime clamps Axis 1 to the CAD-verified 15,247 mm span and logs the discrepancy "
        "as an explicit open engineering question. To eliminate CDN dependencies on shop-floor networks, the Draco mesh "
        "decoder is self-hosted in client/public/draco/.",
    )

    add_h2(doc, "C", "Progressive Loading, Spatial Engineering, and WebXR Continuity")
    add_body_p(
        doc,
        "Phase 2 partitioned scene mounting across independent React <Suspense> boundaries: the warehouse shell, concrete "
        "floor, HDR environment, and live monitoring station establish early interactivity (matisse:first-interactive-factory) "
        "while the remaining demonstration cells, bus inspection cell, and hall dressing resolve asynchronously until "
        "matisse:full-factory. The Spatial Engineering workspace operates in-place on the existing WebGL canvas without "
        "remounting animations: (i) an interactive SVG floor map derived from live world-space bounding boxes synchronizes "
        "selection, viewing heading, guided-tour targets, and anonymous presence avatars; (ii) world-space raycast "
        "measurement computes Euclidean, horizontal, and vertical distances (m / mm) across visible non-clipped surfaces; "
        "(iii) asset/cell isolation, wireframe, opacity-adjustable X-Ray, and reversible X/Y/Z section planes use "
        "temporary per-material clones that preserve pre-existing roller-shutter (GarageDoors) clipping and restore exact "
        "material identity upon exit; and (iv) orthographic top/front/side/isometric presets hide the warehouse roof for "
        "unobstructed plan inspection.",
    )
    add_body_p(
        doc,
        "Phase 4 refined physically based materials (scenePalette.js, verified by inspection:check-palette), added compact "
        "512² floor and 1024² lightmap WebP tiers (-728.3 KB transfer, -40.9 MB estimated RGBA8 VRAM on Performance/VR), "
        "five simulated lighting presets (Standard industrial, Daylight, Overcast daylight, Evening shift, Presentation—"
        "explicitly labeled as visual presets rather than live facility sensors), a Viewport-anchored Presentation Mode "
        "with permission-gated local PNG capture and race-free camera restoration, split desktop/XR spatial audio gains "
        "with full Web Audio teardown, and Meta Quest 3 WebXR lifecycle transitions.",
    )

    # ---------------- V. TELEMETRY, REPLAY & AI COPILOT ----------------
    add_h1(doc, "V", "Dual-Path Telemetry, Historical Replay, and Industrial AI Copilot")

    add_h2(doc, "A", "Read-Only Physical Digital Shadow and Imperative Scene Bridge")
    add_body_p(
        doc,
        "Fig. 2 illustrates the three-path data architecture governing robot state in the monitoring station. In Path A "
        "(Physical Digital Shadow), api/server.js polls a single MongoDB Atlas joint_states collection (prioritizing "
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
        "On the client, telemetryStream.js enforces independent per-robot freshness, skew, monotonicity, and gap rules "
        "defined in (2), where t_src and t_rx denote the UTC source timestamp and browser receipt time of sample k:",
    )
    add_equation(
        doc,
        [
            "Accept(k) ⇔ t_{k}^{src} > t_{k−1}^{src} ∧ (t_{k}^{src} − t_{k}^{rx} ≤ 5 s)",
            "Live ⇔ max(0, t_{now} − t_{k}^{src}) < 10 s;  Gap ⇔ Δt_{k} ≥ 10 s",
        ],
        2,
    )
    add_body_p(
        doc,
        "Samples arriving with forward clock offsets in (0, 5] s are tagged clock-skew, samples already ≥10 s old at "
        "reception are tagged stale-at-reception, duplicate or out-of-order timestamps per robot are rejected, and the "
        "last valid physical pose persists across connection drops. Background tabs automatically close SSE and presence "
        "streams. To decouple high-frequency telemetry from React reconciliation, Phase 5.1 introduced an imperative "
        "station-local pose bridge that writes joint angles directly to Three.js refs (Algorithm 1), verified to trigger "
        "zero canvas React commits across 80 injected 4 Hz SSE payloads.",
    )

    add_algorithm_box(
        doc,
        1,
        "Dual-Path Telemetry Gate, Imperative Pose Bridge, and Read-Only Copilot Policy Enforcement",
        [
            "**Input:** SSE payload P_{k}, transport state τ, active mode m ∈ {Live, Replay, Preview}, optional user query Q.",
            "**Output:** Updated 3D joint refs (0 canvas commits) and/or evidence-classified response card R.",
            "1: **if** P_{k} received **then** validate finite 7-axis vector & UTC t_{k}^{src} via (2)",
            "2:   **if** invalid ∨ t_{k}^{src} > t_{k}^{rx} + 5 s ∨ t_{k}^{src} ≤ t_{k−1}^{src} **then** increment reject/dup counter; **return**",
            "3:   store normalized Schema v1 sample into liveStore[robotId] (never mutated by Replay)",
            "4:   **if** optInRecorder.active ∧ |buffer| < 20,000 **then** append sample to in-tab recorder",
            "5:   **if** m = Live **then** apply refs directly to UR10e/Kawasaki Three.js joint groups",
            "6: **if** m = Replay **then** evaluate source-time cursor t_{c}; mark Gap if Δt ≥ 10 s; render held/observed pose & model TCP",
            "7: **if** query Q submitted **then** run detectPromptInjection(Q) & detectConfidentialRequest(Q)",
            "8:   **if** policy violation ∨ unsupported KPI (OEE/RUL/energy/health) **then** return UNAVAILABLE / blocked card (no action)",
            "9:   resolve entities via 84-node Knowledge Graph, 13 read-only tools & allowlist BM25 (3); sanitize retrieved snippets",
            "10:  validate proposed 3D action against allowlist (block if inVR = true); return classified card R with citations & limitations",
        ],
    )

    add_h2(doc, "B", "Independent Source-Time Replay, Analytics, and Model TCP")
    add_body_p(
        doc,
        "A bounded read-only probe of the configured MongoDB Atlas account (mongodb-readonly.json) revealed only one "
        "visible collection containing a single _id: \"latest\" document with an _id index, no ts index, no TTL policy, "
        "no sequence counter, and an unchanged source timestamp across four consecutive reads. Consequently, production "
        "historical archive integration is formally classified as BLOCKED rather than simulated silently.",
    )
    add_body_p(
        doc,
        "Phase 3 implemented Path B: an opt-in tab-memory session recorder (≤20,000 samples), schema-validated JSON "
        "import (≤16 MiB, ≤20,000 samples), and an explicitly labeled synthetic demonstration dataset routed through a "
        "uniform History Adapter (Schema v1, Table IV) supporting AbortSignal cancellation, cursor pagination, and stride "
        "subsampling. An independent source-time replay clock (0.25× to 4× playback, sample stepping, UTC seek) "
        "synchronizes the 3D monitoring pose, multi-series joint/rail/timing charts (≤360 plotted points/series), "
        "observed event logs, and data-quality counters while Path A continues receiving live SSE samples. Consecutive "
        "gaps ≥10 s render as explicit gap segments and break the 400-point model-derived TCP polyline.",
    )

    add_styled_table(
        doc,
        "IV",
        "Telemetry Schema v1, Provenance Classifications, and Deterministic Quality Metrics",
        ["Contract Layer", "Fields / Classifications", "Enforced Validation & Epistemic Boundary"],
        [
            ["Sample Schema v1", "schemaVersion (1), robotId (ur10e|kawasaki), sourceId, classification, sourceTimestamp (UTC ms), receivedAt, sequence?, joints[6 deg], rail (m)?, quality", "Strict finite-number validation; rejects >5 s future source timestamps; flags 0–5 s clock-skew and ≥10 s stale-at-reception; deduplicates equal/older timestamps per robot."],
            ["Provenance Classes", "mongo-sse / live-session, imported, synthetic-demo, test-fixture, imported-unknown", "Every UI badge, chart, and CSV/JSON export carries explicit provenance; imported files preserve declared tags without claiming independent physical verification."],
            ["Data Quality & Events", "accepted, rejected, duplicate, outOfOrder, sourceTimePresent, gaps (≥10 s), missingRail, disconnects, freq bands (<1, 1–<4, 4–<10, ≥10 Hz)", "Measures browser-observed receipt cadence and source intervals separately; communication dropouts are never relabeled as mechanical robot faults."],
            ["Model TCP Projection", "≤400 forward-kinematic world points along UR10e gripper / Kawasaki flange chains via (1)", "Breaks polyline on ≥10 s gaps or missing rail; disposes GPU buffer geometry on exit; explicitly labeled MODEL-DERIVED pending physical TCP calibration."],
        ],
        col_widths=[1.45, 2.35, 3.50],
        note="Privacy & security boundary: session exports exclude visitor names, presence IDs, credentials, and CAD binaries; JSON import strips unknown keys and enforces strict size/sample caps.",
        full_width=True,
    )

    add_h2(doc, "C", "Evidence-Grounded Bilingual Industrial AI Copilot")
    add_body_p(
        doc,
        "Phase 5 upgraded the guided tour assistant into a modular Industrial AI Copilot (Fig. 3) engineered for zero "
        "startup cost and strict epistemic accountability. CopilotPanel.js is dynamically split via React.lazy, and the "
        "allowlisted documentation index (docs-index.json) is lazily fetched only when opened—verified at 0 AI document "
        "requests across all startup benchmarks. Bilingual lexical document retrieval uses Okapi BM25 [23] over 9 "
        "allowlisted Markdown documents (114 SHA-256 chunks at revision 664dd74) as formulated in (3):",
    )
    add_equation(
        doc,
        [
            "BM25(Q, d) = ∑_{w ∈ Q} IDF(w) · [f(w,d)·(k_{1} + 1)]",
            "                  / [f(w,d) + k_{1}·(1 − b + b·|d|/avgdl)]",
        ],
        3,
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
        "Every query runs offline by default against the 84-node / 225-edge runtime knowledge graph (extending "
        "assetRegistry.js without data duplication) and 13 schema-validated read-only tools (Table V), returning one of "
        "nine explicit data classifications, sanitized citations, known limitations, and user-confirmed allowlisted 3D "
        "actions (blocked when inVR = true). For loaded replay series with N ≥ 8 valid samples, telemetryIntelligence.js "
        "computes exploratory robust deviations via the scaled Median Absolute Deviation (MAD) and Tukey IQR fallback in (4):",
    )
    add_equation(
        doc,
        [
            "Flag(x_{i}) ⇔ |x_{i} − x̃| > 3.5·(1.4826·MAD)  [MAD > 0]",
            "   else x_{i} ∉ [Q_{1} − 1.5·IQR, Q_{3} + 1.5·IQR],  N ≥ 8",
        ],
        4,
    )
    add_body_p(
        doc,
        "Flagged points carry a mandatory non-diagnostic disclaimer, and requests for unmeasured metrics (OEE, RUL, "
        "energy kWh, health scores) are deterministically refused as UNAVAILABLE. A local Reports tab generates seven "
        "deterministic Markdown/JSON reports without uploading data, while an optional Express adapter (api/copilot/) "
        "supports server-side Ollama, NIM, or OpenAI-compatible endpoints with SSRF protection, IP rate limiting (429), "
        "32 KB payload caps, secret redaction, and offline fallback (live LLM inference status: PENDING).",
    )

    add_styled_table(
        doc,
        "V",
        "Industrial AI Copilot Read-Only Tool Registry, Allowlist RAG Policy, and Security Controls",
        ["Subsystem", "Implemented Inventory / Policy", "Verified Security & Governance Enforcement"],
        [
            ["13 Read-Only Tools (toolRegistry.js)", "list_assets, get_asset_details, get_workcell_details, search_documentation, get_telemetry_status, get_latest_valid_sample, get_recording_metadata, get_replay_state, get_joint_statistics, get_data_quality_summary, get_telemetry_events, get_validation_status, get_performance_summary", "Strict parameter schemas; zero mutation hooks; extends seamlessly to Phase 6 V&V evidence lookup (EV-*, REQ-*) in EN and TR."],
            ["Allowlist RAG Indexer (build-copilot-index.mjs)", "9 approved docs (README, Phases 1–4 reports, Phases 3–4 traceability matrices, audio & realism credits) → 114 SHA-256 chunks", "Hard path exclusions (isExcludedPath): .env*, *.key, *.pem, secret*, credential*, raw-cad/**, *.stp/*.step/*.glb/*.stl, visitor*, node_modules/**, path traversal (..)."],
            ["Allowlisted 3D Actions", "select-asset, open-asset-info, focus-asset, focus-cell, cell-top, open-map, open-engineering, isolate, toggle-frames, toggle-layer, open-replay/analytics/events/quality, seek-replay, return-live, start/stop-tour, restore-view", "validateVisualizationAction() rejects unregistered targets, out-of-range timestamps, and physical commands (e.g., move-physical-robot stripped); disabled when inVR === true."],
            ["Server Adapter Security (api/copilot/)", "COPILOT_PROVIDER (offline default | ollama | openai-compatible | nim); server env keys only", "Rejects client-supplied baseUrl/apiKey (400); validateTrustedProviderUrl blocks private-network SSRF & embedded credentials; rate limiter (429); 32 KB cap (413); AbortController timeout; redactSensitiveOutput."],
        ],
        col_widths=[1.55, 2.85, 2.90],
        full_width=True,
    )

    # ---------------- VI. GRAPHICS ENGINEERING & V&V ----------------
    add_h1(doc, "VI", "Graphics Performance Recovery and Revision-Scoped V&V")

    add_h2(doc, "A", "Two-Stage WebGL2 Performance Recovery and Budgets")
    add_body_p(
        doc,
        "Desktop validation at full 1920×1080 and 2250×958 production viewports (nativeDpr: 2) initially exposed severe "
        "stuttering (4.93–5.26 FPS average, 703.7–732.0 ms p95, 96.1% compositor dropped frames), 39–69 s shader-recompile "
        "freezes during preset switches, and an engineering X-Ray collapse to 0.9 FPS (1,490 ms GPU). Phase 5.1 executed "
        "a disciplined two-stage recovery driven by controlled single-change A/B isolation in headed Chrome:",
    )
    add_bullet_p(
        doc,
        "Stage 1 (Architectural Pipeline Stabilization): ",
        "Eliminated shared THREE.Clock.getElapsedTime() delta mutations via FactoryAnimationClock; decoupled live "
        "telemetry from page-level React state; synchronized EffectComposer target scaling with adaptive DPR (Balanced "
        "max DPR 1.0, Performance 0.7 direct AgX without composer); mounted EffectComposer ahead of progressive loading; "
        "converted RobotCameraFeeds to async readbacks; optimized fastening IK finite differences; throttled shadow "
        "refreshes (1536 @ 24 Hz Balanced, 1024 @ 20 Hz Performance); deferred local reflection probes to High/Ultra; and "
        "introduced Otokar LOD hysteresis (promoting automatically to detailed hi CAD during inspection/measurement/"
        "sectioning). Stage 1 lifted 1080p Balanced to 16.53 FPS (at 1344×756), exposing fragment-shader bottlenecks.",
    )
    add_bullet_p(
        doc,
        "Stage 2 (Shader, Texture, Batching & X-Ray Bottleneck Elimination): ",
        "Single-change A/B isolation proved that 17 simultaneous forward PBR lights per fragment—7 hidden <pointLight> "
        "nodes inside closed server enclosures (-9.99 ms GPU) plus 5–7 LTC RectAreaLights and a shadow-casting doorway "
        "SpotLight (-17.98 to -18.80 ms GPU combined)—saturated fragment shading and triggered ANGLE D3D11 FXC shader "
        "recompilations across presets. Replacing these with a uniform zero-shadow directional/hemisphere fill rig + "
        "existing HDR PMREM IBL + volumetric light-shaft meshes kept light counts identical across all presets (≤5 "
        "visible lights, 0 Point/RectArea/Spot lights). Additional fixes gated 112 MeshPhysicalMaterial clearcoat shaders "
        "to High/Ultra (-8.59 ms GPU); resolved a 1 Hz 960×540 NPOT CanvasTexture mipmap stall in HallMonitor.js "
        "(512×288, mipmaps disabled, 2% quantized updates at 2,000 ms); batched wire fences (55→5 draws), ceiling "
        "services (-32 main / -14 shadow draws), cabinet frames/cables, and wall safety props; pruned worker accessory "
        "shadow casters (-36 skinned shadow draws); capped fastening IK catch-up (0.12 s); and switched X-Ray clones to "
        "FrontSide with shadow casting suspended during inspection.",
    )
    add_body_p(
        doc,
        "Phase 5.2 codified these invariants into a versioned performance budget (scripts/performance-budget.json). Time-"
        "weighted average FPS, 1%-low FPS, and relative hardware regression breaches (requiring confirmation across ≥2 "
        "runs and a majority of matched captures) are formally defined in (5):",
    )
    add_equation(
        doc,
        [
            "FPS_{avg} = N_{f} / ΔT_{wall};  Breach ⇔ (FPS_{c} < 0.90·FPS_{r}^{min})",
            "   ∨ (p95_{c} > 1.15·p95_{r}^{max}) ∨ (D_{c} > 1.10·D_{r}^{max})",
        ],
        5,
    )

    add_h2(doc, "B", "Revision-Scoped V&V Center and Offline Model Audits")
    add_body_p(
        doc,
        "Phase 6 established a dedicated Verification & Validation Center accessible directly at /vv/ (loading zero 3D "
        "assets) or via an on-demand modal dialog inside the factory (Fig. 4). All 12 requirements, 19 test cases, "
        "experiment runs, and approved evidence metadata reside in catalog.json and approved.json, bound to exact Git "
        "commit hashes, dependency lockfile digests, model inventory hashes, and file content SHA-256 digests verified by "
        "publish.mjs --verify. Ten evidence classes—software, browser, synthetic, model, cad, gpu, xr-emulator, "
        "physical-headset, physical-robot, and expert—prevent emulator or synthetic passes from satisfying physical "
        "validation criteria (Table VI). For future physical–digital comparisons, comparison.js evaluates paired "
        "frame-aligned observations via (6):",
    )
    add_equation(
        doc,
        [
            "MAE = (1/N_{m})∑|e_{i}|,   RMSE = √((1/N_{m})∑ e_{i}^{2})",
            "c = N_{m} / N_{exp}   (physical status = BLOCKED)",
        ],
        6,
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
        "VI",
        "Verification, Validation, and Integrity Enforcement Mechanisms Across Platform Phases",
        ["V&V Mechanism", "Enforcement Script / Module", "Technical Invariants Checked", "Failure / Escalation Policy"],
        [
            ["Automated Software & Logic Suites", "client Jest (99), api tests (8), scripts/guide/copilot/motion/cable-chain/budget/V&V (48)", "Telemetry parsing, replay clock, spatial math, material restore, Copilot RAG/security, budget gate, V&V catalog", "Hard CI failure on any failing or skipped test (155/155 required)."],
            ["Synthetic Telemetry Fault Harness", "client/src/vv/faults.js & scripts/vv/synthetic-telemetry.mjs", "14 deterministic fixed-clock cases (UNAVAILABLE, STALE, DUPLICATE, DELAYED, MISSING/INVALID-TIME, INVALID-NUMBER, INCOMPLETE, OUT-OF-ORDER, DISCONNECT/RECONNECT, UNCHANGED, GAP, IMPORT)", "Strictly opt-in; labeled SYNTHETIC TEST DATA; isolated from live SSE/MongoDB."],
            ["Forward-Kinematic TCP Verification", "scripts/vv/kinematics.mjs", "9 poses × 2 arms (UR10e 20 nodes, Kawasaki 18 nodes): Three.js mounted hierarchy vs. TCP projector vs. independent scalar transforms via (1) (0.001 mm tol)", "Reports model agreement only; physical TCP validation remains BLOCKED."],
            ["Multi-Tier CAD & Cable-Chain Audit", "audit_visualization_meshes.mjs, mesh-fidelity.mjs, cable-chain.mjs (--shader / --shader-hardware)", "76 GLBs validity/units; 96-sample directional hi↔lo/vr distances; 22 poses BVH narrow-phase + WebGL2 GLSL vs. CPU vertex fold (0.01 mm tol)", "Unresolved folded-mesh intersections classify physical clearance as INCONCLUSIVE."],
            ["Browser, Mobile, WebXR & Stress E2E", "platform-browser-check.cjs, scripts/vv/browser.cjs", "Desktop, 390×844 mobile (0 overflow), Meta Quest 3 IWER entry/exit, lazy V&V & Copilot fetches, 3-round production stress", "Any console/pageerror fails check; historical React #185 kept OPEN until reproduced."],
            ["Counterbalanced GPU Budget Gate", "scripts/profile-runtime.cjs & performance-budget.cjs", "Fixed wall-clock slices (stability-scenario.json), A↔B counterbalancing, --require-ac power verification, structural + relative gates (5)", "Single structural breach or confirmed multi-run relative breach exits non-zero."],
            ["Physical–Digital Comparison Contract", "client/src/vv/comparison.js", "Requires common frame/units, measurement & model timestamps, calibration ID/date, uncertainty, provenance, evidence ID; computes (6)", "User-supplied files stay locally evaluated; physical status stays BLOCKED pending independent review."],
        ],
        col_widths=[1.42, 1.65, 2.40, 1.83],
        note="SHA-256 digests detect file modifications within the local evidence store; they do not constitute trusted third-party timestamps or tamper-proof non-repudiation.",
        full_width=True,
    )

    # ---------------- VII. EXPERIMENTAL METHODOLOGY ----------------
    add_h1(doc, "VII", "Experimental Methodology")
    add_body_p(
        doc,
        "Evaluation spans six progressive experimental campaigns (Experiments A–F) executed on the verified local testbed "
        "(Table II). Hardware WebGL2 (Intel Arc 140V, ANGLE D3D11) and software WebGL (SwiftShader) captures are always "
        "stored separately. Percentiles use nearest rank; GPU frame times derive from asynchronous "
        "EXT_disjoint_timer_query_webgl2 samples (discarding disjoint readings); and compositor presentation counts come "
        "independently from Chrome DevTools traces.",
        first_indent=0,
    )
    add_bullet_p(doc, "Experiment A (Progressive Loading & Multi-Phase Graphics Evolution): ", "Measured cold and warm startup (N = 5 interleaved runs/revision via about:blank context reset) across baseline 0756685 and Phases 1–5 at 960×600 (?lod=vr, service workers disabled) on both SwiftShader and Intel Arc 140V.")
    add_bullet_p(doc, "Experiment B (Offline Model, Kinematic, CAD, and Cable-Chain Audits): ", "Audited all 76 inspection GLBs (hi/lo/vr), verified body clearance across 94 simulated gantry legs (1,500 vertex samples/part), screened 190 MeshBVH collision pairs (20 mm threshold), evaluated 9-pose forward-kinematic TCP consistency per arm via (1), measured 96-sample directional hi↔lo/vr mesh distances, and compared CPU vs. WebGL2 GLSL vertex-shader cable-chain folding across 22 gantry poses on both Intel Arc 140V and SwiftShader.")
    add_bullet_p(doc, "Experiment C (Industrial AI Copilot Evaluation & GPU Non-Regression): ", "Evaluated 26 bilingual deterministic test cases (13 EN + 13 TR across 11 categories) via scripts/evaluate-copilot.mjs, alongside in-memory mocked HTTP provider tests and N = 5 hardware GPU runs with Copilot closed vs. open.")
    add_bullet_p(doc, "Experiment D (Controlled Single-Change GPU Isolation & Stage 1→2 Recovery): ", "Captured 30 s headed Chrome runs at native production viewports (1920×1080 and 2250×958, nativeDpr: 2, normal / route, animations active) comparing Phase 5 baseline (3b504ee), Stage 1 (a48ddea), and Stage 2 (56b97c1); executed seven single-change A/B GPU ablations on Stage 1, 12 real-world interactive workflow profiles, matched 30 s 1080p WebM recordings, Chrome traces, and a 600 s 12-activity endurance run (30,879 frames).")
    add_bullet_p(doc, "Experiment E (Revision-Scoped V&V & Browser/WebXR Suites): ", "Executed all 155 automated tests, layout/palette checks, CI production build, 14 synthetic telemetry fault cases, and full desktop, mobile (390×844 touch), Meta Quest 3 IWER WebXR (?vremu=1), standalone /vv/, and 3-round production stress regressions.")
    add_bullet_p(doc, "Experiment F (Counterbalanced 600 s & 216 s Stability Verification): ", "To rigorously investigate an initial single-run Phase 6 AC slowdown (26.08 FPS vs. Phase 5.2 48.76 FPS), aligned isolated builds of Phase 5.2 (fd3de50) and Phase 6 (6ddf00b) on identical fixed wall-clock slices (stability-scenario.json, 30 s cooldown, AC power verified). Executed 3 counterbalanced 600 s pairs (A→B, B→A, A→B) on common-long (1920×1080), 2×2 counterbalanced 216 s pairs on common-short (1920×1080 and 2250×958), 2 steady Balanced 600 s pairs (common-balanced), a full 13-step 600 s V&V run (full-vv), and 185 s onset instrumentation-overhead comparisons (~5.28M Chrome trace events).")

    # ---------------- VIII. EXPERIMENTAL RESULTS ----------------
    add_h1(doc, "VIII", "Experimental Results")

    add_h2(doc, "A", "Progressive Loading, Instancing, and Phase 1–5 Hardware Evolution")
    add_body_p(
        doc,
        "Table VII summarizes startup and rendering progression across Phases 1 through 5. Under SwiftShader CPU rendering "
        "(N = 5 interleaved runs), Phase 2 progressive <Suspense> loading reduced cold median time-to-first-interactive "
        "from 17.46 s (baseline 0756685) and 16.12 s (Phase 1) to 3.98 s (-77.2%) while cutting upfront transfer by 29.9% "
        "(21.36 MB to 14.97 MB). Deferring reflection-probe capture and PostEffects until matisse:full-factory in Phase 4 "
        "cut SwiftShader complete loading by 10.3% (51.13 s to 45.85 s). On Intel Arc 140V (960×600 Balanced, N = 5), "
        "Phase 4 instancing expanded InstancedMesh usage from 16 to 31, reducing draws by 100 (1,669 to 1,569, -6.0%), "
        "GPU geometries by 15.3% (665 to 563), warm first-interactive latency by 10.7% (1,264.8 to 1,130.1 ms), and tail "
        "frame times (p95: 59.5→52.1 ms; p99: 224.9→151.2 ms). Compact 512²/1024² textures in Performance saved 728.3 KB "
        "transfer and 40.9 MB estimated RGBA8 VRAM (226.03→185.13 MB). Phase 5 preserved Phase 4 draw calls (1,569) and "
        "GPU geometries (562) with 0/5 startup fetches of docs-index.json when closed, maintaining 29.94 median FPS when "
        "opened and queried (lazy index fetch median 374 ms; browser end-to-end query paint median 179 ms).",
    )

    add_styled_table(
        doc,
        "VII",
        "Progressive Startup, Multi-Phase Hardware Evolution (960×600), and Quality Profile Scaling",
        ["Phase / Profile & Backend (N)", "Cold 1st Inter. (ms)", "Cold Full Load (ms)", "Warm 1st / Full (ms)", "Draws / GPU Geo / Tex", "Steady p50 / p95 / p99 (ms)"],
        [
            ["Baseline 0756685 | SwiftShader (N=5)", "17,461.7", "17,461.7", "18,265 / 18,265", "1,679 / 683 / 164", "8,933 / — / —"],
            ["Phase 2 d231ddf | SwiftShader (N=5)", "**3,982.9 (-77.2%)**", "52,924.9", "12,136 / 62,105", "1,679 / 683 / 165", "8,750 / — / —"],
            ["Phase 4 2603f22 | SwiftShader (N=3)", "3,376.0", "**45,853.1 (-10.3%)**", "—", "— / 591 / —", "8,934 / — / —"],
            ["Phase 3 Balanced | Arc 140V (N=5)", "1,490.4", "3,129.6", "1,265 / 2,562", "1,669 / 665 / 162", "33.6 / 59.5 / 224.9"],
            ["Phase 4 Balanced | Arc 140V (N=5)", "1,501.1", "3,856.4", "1,130 / 2,484", "**1,569 / 563 / 162**", "33.3 / **52.1 / 151.2**"],
            ["Phase 4 Perf. | Arc 140V (N=5)", "**1,201.4**", "3,380.4", "—", "**1,545 / 553 / 139**", "33.6 / 99.9 / 191.5"],
            ["Phase 5 AI Closed | Arc 140V (N=5)", "**1,293.3**", "**2,438.8**", "**990 / 2,121**", "**1,569 / 562 / 162**", "**25.1 / 35.9 / 141.6**"],
            ["Phase 5 AI Open+Query | Arc 140V (N=5)", "1,567.7", "3,626.4", "—", "1,568 / 565 / 162", "33.4 / 141.7 / 250.2"],
        ],
        col_widths=[1.95, 1.06, 1.06, 1.06, 1.08, 1.09],
        note="Medians reported from interleaved runs at 960×600 (?lod=vr). Phase 4 Performance compact textures reduced transfer by 728.3 KB and estimated RGBA8 VRAM from 226.03 MB to 185.13 MB. Phase 5 recorded 0/5 startup fetches of docs-index.json when Copilot remained closed.",
        full_width=True,
    )

    add_h2(doc, "B", "Controlled GPU Isolation and Stage 1→2 Full-HD Recovery")
    add_body_p(
        doc,
        "Fig. 5 and Table VIII present the controlled single-change A/B isolation and before-and-after production viewport "
        "results from Experiment D on Intel Arc 140V (headed Chrome 158, normal / route, nativeDpr: 2). At 1920×1080 "
        "Balanced, Phase 5 baseline oversampled to a 2880×1620 HDR composer buffer (4.67M pixels) with 1,704 median draws "
        "and 4.78M triangles, collapsing to 4.93 FPS average (p95: 703.7 ms, GPU p50: 178.69 ms, 96.1% compositor dropped "
        "frames). Single-change A/B ablations on Stage 1 (33.86 ms baseline GPU median) proved that disabling the 5 LTC "
        "RectAreaLights alone saved -17.98 ms GPU (60.42 FPS); disabling all extra lights saved -18.80 ms (63.49 FPS at "
        "0.85 DPR); hiding 70 skinned workers saved -13.02 ms; disabling directional shadows saved -10.11 ms; disabling "
        "7 hidden rack point lights saved -9.99 ms; and disabling 112 clearcoat shaders saved -8.59 ms.",
    )

    add_full_width_figure(
        doc,
        "fig5_gpu_recovery_en.png",
        5,
        "Hardware GPU bottleneck isolation and recovery on Intel Arc 140V (1920×1080, Chrome 158): (a) render-loop FPS "
        "and p95 latency recovery from Phase 5 baseline (4.93 FPS) through Stage 1 (16.53 FPS) to Stage 2 Balanced "
        "(55.96 FPS, native 1920×1080), Performance (56.12 FPS), and Engineering X-Ray (0.9 → 55.62 FPS); (b) controlled "
        "single-change A/B GPU frame-time reductions isolating forward PBR lights and clearcoat overhead.",
        width_in=6.75,
    )

    add_body_p(
        doc,
        "Implementing the unified 5-light zero-recompile rig, clearcoat gating, HallMonitor mipmap fix, static batching, "
        "and FrontSide non-shadow X-Ray clones lifted Balanced 1920×1080 to 55.34–55.96 FPS average / 59.52–59.88 FPS "
        "median at full native 1:1 1920×1080 resolution (rendering 2.04× more pixels than Stage 1 at 3.4× higher FPS and "
        "11.4× faster than baseline), slashing p95 latency 28.6× (703.7 to 24.6 ms), cutting GPU median time from "
        "178.69 ms to 14.59 ms, lowering draws from 1,704 to 673 (peak 957), cutting compositor DroppedFrame share from "
        "96.1% to 6.9–10.0%, and eliminating >50 ms frames on steady Run 2. Wide 2250×958 Balanced recovered 10.7× "
        "(5.26→56.34 FPS), Engineering X-Ray recovered 62× (0.9→55.62 FPS), matched 1080p WebM video recording rose 12.8× "
        "(4.46→56.92 FPS), and live switches to GPU-intensive High (17.86 FPS) and Ultra (13.52 FPS) dropped from "
        "69,400 ms freezes to 585–603 ms transitions.",
    )

    add_styled_table(
        doc,
        "VIII",
        "Before-and-After Headed Desktop Recovery and Quality Profiles (Intel Arc 140V, Chrome 158, 30 s Runs)",
        ["Build / Viewport / Profile", "Drawing Buffer (DPR)", "Avg / Med FPS", "p50 / p95 / p99 (ms)", "Med / Max Draws (Shad.)", "GPU p50 (ms)", "Frames >100 ms"],
        [
            ["Baseline 3b504ee | 1080p Balanced", "2880×1620 (1.50)", "4.93 / 8.73", "114.5 / 703.7 / 756.6", "1,704 / — (740)", "178.69", "76"],
            ["Stage 1 a48ddea | 1080p Balanced", "1344×756 (0.70)", "16.53 / 21.05", "47.5 / 189.7 / 334.5", "1,203 / — (418)", "48.85", "33"],
            ["**Stage 2 | 1080p Balanced (Run 2)**", "**1920×1080 (1.00)**", "**55.96 / 59.52**", "**16.8 / 24.6 / 30.7**", "**673 / 957 (275)**", "**14.59**", "**0**"],
            ["Stage 2 | 1080p Performance (Run 1)", "1344×756 (0.70)", "56.12 / 59.88", "16.7 / 25.1 / 30.1", "657 / 940 (275)", "12.66", "1"],
            ["Baseline 3b504ee | 2250×958 Balanced", "3375×1437 (1.50)", "5.26 / 7.35", "136.1 / 732.0 / 805.9", "1,715 / — (737)", "185.35", "88"],
            ["**Stage 2 | 2250×958 Balanced (Run 2)**", "**2250×958 (1.00)**", "**56.34 / 59.52**", "**16.8 / 23.9 / 31.5**", "**698 / 981 (275)**", "**15.04**", "**0**"],
            ["Stage 2 | 1080p Eng. X-Ray+Sec", "1920×1080 (1.00)", "**55.62 / 59.88**", "16.7 / 27.0 / —", "546 / 582 (—)", "14.37", "0"],
            ["Stage 2 | 1080p High (GPU-intensive)", "3360×1890 (1.75)", "17.86 / 18.21", "54.9 / 81.0 / —", "—", "54.98", "Switch: 585 ms"],
            ["Stage 2 | 1080p Ultra (GPU-intensive)", "3840×2160 (2.00)", "13.52 / 13.76", "72.7 / 90.9 / —", "—", "73.13", "Switch: 603 ms"],
            ["Matched 1080p WebM Rec (Base → Stg2)", "2880×1620 → 1080p", "4.46 → **56.92**", "— / 808.2 → **22.9**", "—", "—", "71 → **3**"],
        ],
        col_widths=[1.92, 1.08, 0.92, 1.15, 1.00, 0.61, 0.62],
        note="Stage 2 Balanced per-pass breakdown (Run 2): Main+Shadow 663 med / 947 peak draws (12.2 ms CPU), N8AO half-res 6 draws (0.2 ms), HallExposure/AgX/Contrast/Vignette 1 draw (<0.1 ms), SMAA 3 draws (0.1 ms). Longest post-load FunctionCall dropped from 77,077 ms to 43.6 ms.",
        full_width=True,
    )

    add_body_p(
        doc,
        "Across all 12 real-world interactive workflows at 1920×1080 Balanced (Fig. 6), Stage 2 sustained 51.87–57.08 FPS "
        "average and 56.18–59.88 FPS median (walking: 57.08 FPS / 11.23 ms GPU; monitoring focus: 55.99 FPS; inspection "
        "focus: 56.18 FPS; engineering X-Ray + section: 55.62 FPS; history replay + J1 chart: 55.28 FPS; Copilot query: "
        "53.53 FPS; 4 Hz live SSE telemetry: 55.87 FPS with 0 canvas React commits). In the continuous 600-second Stage 2 "
        "session (30,879 frames), all 12 workflows completed with flat late-session WebGL resources over the final 271 s "
        "(571 geometries, 170 textures, 63 shader programs; JS heap 517.1→518.2 MB).",
    )

    add_full_width_figure(
        doc,
        "fig6_scenarios_profiles_en.png",
        6,
        "Interactive workflow throughput and render complexity on Intel Arc 140V (1920×1080 Balanced): (a) average and "
        "median render-loop FPS across all 12 real-world workflows (51.9–57.1 FPS avg; 0 canvas commits across 80 SSE "
        "events); (b) progressive draw-call, shadow-call, and rendered triangle reduction from Phase 5 baseline to Stage 2.",
        width_in=6.75,
    )

    add_h2(doc, "C", "Counterbalanced 600-Second Stability Audit (Phase 5.2 vs. Phase 6)")
    add_body_p(
        doc,
        "During Phase 6 verification, an initial non-counterbalanced single-run 600-second AC capture recorded 26.08 FPS "
        "for Phase 6 (first invalid attempt: 24.72 FPS) versus 48.76 FPS for Phase 5.2 (-46.5%). Forensic analysis showed "
        "the slowdown already began during opening idle (t = 0–30 s, 36.0 FPS, DPR immediately dropping to 0.70) more "
        "than 430 s before the lazy V&V module loaded (t = 463.6 s), and step counts had differed (12 vs. 13). Preserving "
        "the anomalous capture intact, Phase 6.1 executed Experiment F: counterbalanced fixed-window A↔B pairs between "
        "isolated production builds of Phase 5.2 (fd3de50) and Phase 6 (6ddf00b).",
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
        "Table IX and Fig. 7 demonstrate that no application-induced Phase 6 performance regression reproduced under "
        "counterbalanced control. Across three 600 s pairs (common-long, 1920×1080), Phase 6 averaged 51.24 FPS (p95: "
        "23.3 ms, 92 frames >100 ms) versus Phase 5.2's 47.25 FPS (p95: 39.4 ms, 309 frames >100 ms; budget PASS, 0 "
        "breaches). In Pair 2 (B→A), the Phase 5.2 reference itself dipped temporarily to 41.75 FPS (p95: 65.7 ms), "
        "confirming periodic host thermal/power variability independent of application code. Steady Balanced 600 s pairs "
        "sustained 56.89–56.95 FPS (Phase 6) vs. 56.47–58.03 FPS (Phase 5.2; PASS); 216 s pairs passed at 1920×1080 "
        "(49.97 vs. 46.87 FPS) and 2250×958 (46.43 vs. 45.71 FPS); and the 13-step V&V 600 s run achieved 49.38 FPS "
        "average / 59.52 FPS median at DPR 1.0. Full instrumentation added only 0.4–1.6% FPS overhead, and 185 s Chrome "
        "traces (~5.28M events) confirmed matching compositor and GC counts (DrawFrame: 9,440 vs. 9,469; DroppedFrame: "
        "473 vs. 471; V8.GCScavenger: 139 vs. 138; V8.GCMarkCompactorSummary: 15 vs. 15).",
    )

    add_styled_table(
        doc,
        "IX",
        "Counterbalanced Phase 5.2 (fd3de50) vs. Phase 6 (6ddf00b) Stability Benchmarks and Historical Comparison",
        ["Suite & Pairing (Viewport)", "Build / Role", "Frames", "Avg / Med FPS", "p50 / p95 / p99 (ms)", "Frames >50 / >100 ms", "CPU (ms)", "Gate Verdict"],
        [
            ["Historical Unaligned 600 s (1080p)", "Phase 5.2 / Phase 6", "29,248 / —", "48.76 / 26.08", "16.9/26.1 vs 30.4/85.0", "550/494 vs —/634", "6.39 vs 13.5", "Preserved (Provisional)"],
            ["common-long Pair 1 (A→B, 600 s)", "Phase 5.2 (fd3de50)", "30,686", "51.14 / 59.88", "16.7 / 22.6 / 97.8", "919 / 244", "6.71", "Reference"],
            ["common-long Pair 1 (A→B, 600 s)", "**Phase 6 (6ddf00b)**", "**31,817**", "**53.03 / 59.88**", "**16.7 / 19.9 / 84.2**", "1,042 / **28**", "6.79", "**PASS**"],
            ["common-long Pair 2 (B→A, 600 s)", "**Phase 6 (6ddf00b)**", "**29,871**", "**49.78 / 59.52**", "**16.8 / 25.3 / 94.1**", "**909 / 161**", "**6.53**", "**PASS**"],
            ["common-long Pair 2 (B→A, 600 s)", "Phase 5.2 (fd3de50)", "25,051", "41.75 / 58.82", "17.0 / 65.7 / 106.7", "1,668 / 446", "9.12", "Ref. (Host dip)"],
            ["common-long Pair 3 (A→B, 600 s)", "Phase 5.2 / **Phase 6**", "29,325 / **30,553**", "48.87 / **50.92**", "29.8 vs **24.8** p95", "238 vs **87** (>100)", "8.88 / **7.27**", "**PASS** (mean 51.24)"],
            ["common-short 216 s (1080p, 2 pairs)", "Phase 5.2 / **Phase 6**", "20,246 / **21,587**", "46.87 / **49.97**", "32.7–51.1 vs **23.5–28.8**", "46–51 vs 34–70 (>100)", "—", "**PASS**"],
            ["common-short 216 s (2250×958, 2 pairs)", "Phase 5.2 / **Phase 6**", "19,747 / **20,061**", "45.71 / **46.43**", "45.2–47.3 vs 46.2–48.4", "59–84 vs 59–61 (>100)", "—", "**PASS**"],
            ["common-balanced 600 s (1080p, 2 pairs)", "Phase 5.2 / **Phase 6**", "68,701 / 68,306", "57.25 / **56.92**", "21.1–24.2 vs 22.9–23.1", "11–16 vs **11–12**", "6.69–10.5 / 6.6–6.9", "**PASS** (DPR 1.0)"],
            ["full-vv 600 s (13 steps, V&V open)", "**Phase 6 (6ddf00b)**", "29,627", "**49.38 / 59.52**", "16.8 / 26.7 / 114.3", "795 / 332", "6.27", "**0 breaches**"],
            ["onset-trace vs. onset-full (185 s)", "Phase 6 trace / full", "10,629 / 10,588", "57.45 / 57.23", "23.1 vs 23.5 p95", "2 vs 2 (>100)", "4.15 / 4.40", "Overhead 0.4–1.6%"],
        ],
        col_widths=[1.75, 1.15, 0.80, 0.85, 0.98, 0.82, 0.49, 0.46],
        note="All common-long/balanced runs converged to identical late-session WebGL resources (571 geometries, 170 textures, 63 programs). In common-balanced, all four 600 s sessions completed on AC/100% battery; AC detached immediately after the 4th run's pass output during the final post-run check.",
        full_width=True,
        font_pt=7.2,
    )

    add_h2(doc, "D", "Model Verification, CAD/Cable-Chain Audits, and AI Copilot Outcomes")
    add_body_p(
        doc,
        "Table X consolidates all software, synthetic, kinematic, CAD, cable-chain, Copilot, and browser/XR verification "
        "results. All 155 automated tests (99 client Jest, 8 API, 48 scripts/V&V/budget/motion/cable-chain), layout "
        "clearances (3.01 m workcell, 0.41 m roof), PBR palette rules, CI build, and 14/14 synthetic telemetry fault "
        "cases passed with zero failures. Model TCP forward kinematics (1) agreed within 5.09×10⁻¹³ mm (UR10e) and "
        "5.44×10⁻¹³ mm (Kawasaki) across 9 poses per arm against a 0.001 mm tolerance while keeping physical TCP "
        "calibration BLOCKED.",
    )
    add_body_p(
        doc,
        "Offline CAD audits validated all 76 inspection GLBs (10.03M triangles across hi/lo/vr; 0 invalid) and passed "
        "all 94 gantry legs (min clearance: 171 mm R1, 201 mm R2). Fixed-stride 96-vertex directional mesh-fidelity "
        "audits showed cable chains stayed within 2.94–5.24 mm (hi→lo/vr), while aggressive bus-body hi→vr decimation "
        "(1,199,012 to 50,364 triangles) exhibited 156.90 mm max forward deviation (mean 7.96 mm; reverse 0.52 mm), "
        "justifying automatic promotion to hi CAD during measurement and sectioning. Narrow-phase MeshBVH screening "
        "detected 16/22 static and 22/22 folded display-mesh intersections across both CPU-folded and WebGL2 GLSL "
        "vertex-folded chains; CPU–GLSL equivalence passed on Intel Arc D3D11 (0.00812 mm ≤ 0.01 mm) and measured "
        "0.05513 mm on SwiftShader (22/22 class match), leaving physical clearance candidly INCONCLUSIVE. The offline "
        "bilingual Copilot passed 26/26 factual checks, 6/6 citations, 10/10 allowlisted actions, 2/2 KPI abstentions, "
        "4/4 security blocks, and 0% unsupported claims (0.26 ms median); live LLM inference remains PENDING.",
    )

    add_styled_table(
        doc,
        "X",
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
        col_widths=[1.48, 1.78, 2.40, 1.64],
        full_width=True,
    )

    add_h2(doc, "E", "Multi-Angle Production Digital Twin and Governance Captures")
    add_body_p(
        doc,
        "Figs. 8–10 present verified high-resolution multi-angle captures from the production build (client/build, "
        "revision f47b1df) illustrating every robotic workcell, spatial inspection tool, telemetry analytics mode, and "
        "governance module without repetitive viewpoints. Fig. 8 showcases four distinct 3D Digital Twin perspectives: "
        "(a) a direct close-up of the Live Monitoring Station (UR10e + Kawasaki RS005L on OTA AGV) receiving live SSE "
        "telemetry (green Live status, 0.1 s sample age, 2.8 Hz cadence, real-time joint waveforms, and 2D camera preview); "
        "(b) an unobstructed close-up of the dual 5-axis Bus-Body Inspection Cell (Gantries R1 and R2 straddling the bus "
        "body-in-white alongside hall monitors and industrial props); (c) a close-up of the collaborative simulated "
        "manufacturing cells (Door Assembly, Pick & Place, and Screwdriving); and (d) the elevated Isometric architectural "
        "layout exposing all six workcells and 24 registered assets with the hall roof hidden. Fig. 9 details the Spatial "
        "Engineering workspace (reversible X-Ray and section-plane controls), Live Performance Diagnostics (reporting "
        "live FPS, p50/p95/p99, draw calls, 24 resolved assets, 2.8 Hz telemetry cadence, and startup marks), the "
        "source-time History Replay timeline overlaid with the 3D model-derived TCP trajectory curve around the UR10e "
        "end-effector, and synchronized multi-joint analytics (J1–J4) with ≥10 s gap hatching. Fig. 10 documents the "
        "bilingual (EN/TR) Industrial AI Copilot (disclosing blocked Atlas history as UNAVAILABLE with an allowlisted "
        "action and citing Phase 4 benchmarks under DOCUMENTATION) alongside the standalone /vv/ Verification & "
        "Validation Center overview and revision-linked traceability matrix (664dd74e). Bus-body inspection cell imagery "
        "is included strictly within the authorized MATISSE publication scope.",
    )

    add_full_width_figure(
        doc,
        "fig8_ui_factory_spatial_en.png",
        8,
        "Multi-angle production captures of the 3D Digital Twin workcells (revision f47b1df, 2400×1350): (a) Live "
        "Monitoring Station (UR10e + Kawasaki RS005L on OTA AGV) with active SSE telemetry (Live badge, 0.1 s age, 2.8 Hz "
        "waveforms); (b) Bus-Body Inspection Cell close-up (dual 5-axis gantries R1 and R2); (c) collaborative simulated "
        "workcells (Door Assembly and Pick & Place); and (d) Isometric full-factory layout exposing all 6 workcells and 24 assets.",
        width_in=6.80,
    )

    add_full_width_figure(
        doc,
        "fig9_ui_history_copilot_en.png",
        9,
        "Spatial engineering, live diagnostics, and source-time historical analytics captures: (a) Spatial Engineering "
        "view displaying reversible X-Ray transparency and section-plane controls; (b) Live Performance Diagnostics "
        "(FPS, p50/p95/p99, draws, triangles, 24 assets, 2.8 Hz SSE, startup marks); (c) Source-Time Replay Timeline "
        "with visible 3D model-derived TCP trajectory above the UR10e arm; and (d) Synchronized J1–J4 analytics with ≥10 s gap hatching.",
        width_in=6.80,
    )

    add_full_width_figure(
        doc,
        "fig10_ui_vv_center_en.png",
        10,
        "Evidence-grounded bilingual Industrial AI Copilot and standalone Verification & Validation Center (/vv/): "
        "(a) English Copilot classifying blocked Atlas history as UNAVAILABLE with allowlisted replay action; (b) Turkish "
        "Copilot citing Phase 4 hardware/SwiftShader evidence (DOCUMENTATION); (c) /vv/ Release Assessment Overview "
        "(12/12 mapped, 10/12 verified, 0/6 physically validated); and (d) Revision-linked Traceability Matrix (664dd74e).",
        width_in=6.80,
    )

    # ---------------- IX. DISCUSSION AND THREATS TO VALIDITY ----------------
    add_h1(doc, "IX", "Discussion and Threats to Validity")

    add_h2(doc, "A", "Evidence-Bounded Answers to Research Questions")
    add_body_p(
        doc,
        "RQ1: The four-tier architecture unifies read-only SSE telemetry, five simulated workcells, reversible spatial "
        "engineering, and WebXR inside one WebGL2 canvas with zero canvas React commits across 4 Hz SSE streaming and "
        "strict provenance tags across UI and exports, while keeping physical synchronization explicitly unverified. "
        "RQ2: Controlled single-change A/B isolation proved 17 forward PBR lights (-18.80 ms GPU) and 112 clearcoat "
        "materials (-8.59 ms GPU) were the dominant bottlenecks; eliminating them alongside the 1 Hz NPOT mipmap stall, "
        "uninstanced static draws, and double-sided shadow-casting X-Ray clones delivered 11.4× desktop recovery "
        "(4.93→55.96 FPS at native 1080p) and 62× X-Ray recovery (0.9→55.62 FPS). RQ3: Source-time replay, 14/14 "
        "synthetic telemetry faults, sub-picometre model TCP agreement (≤5.44×10⁻¹³ mm), 76-GLB LOD audits, and "
        "0.00812 mm hardware CPU–GLSL cable-chain equivalence were verified reproducibly offline, transparently recording "
        "the 156.90 mm hi→vr bus decimation bound, 22/22 folded contacts (INCONCLUSIVE), and blocked Atlas archive. "
        "RQ4: The bilingual Copilot operated offline with 0 startup fetches, 26/26 deterministic accuracy (0.26 ms "
        "median), 4/4 security blocks, and 0% fabricated KPIs; live LLM inference remains pending. RQ5: The /vv/ center "
        "linked 12/12 requirements to Git commits and SHA-256 digests, and counterbalanced 600 s pairs proved Phase 6 "
        "introduced no regression (51.24 vs. 47.25 FPS, PASS), while preserving the historical 26.08 FPS capture, "
        "unreproduced React #185 error, and physical validations as open items.",
        first_indent=0,
    )

    add_h2(doc, "B", "Threats to Validity")
    add_bullet_p(doc, "Internal Validity: ", "The Windows laptop testbed was not completely isolated from background processes, and Windows CIM access denials prevented native clock/thermal/TDP logging. Pair 2 of common-long exhibited a temporary dip in the Phase 5.2 reference (41.75 FPS), demonstrating host thermal/power variability; counterbalancing (A→B, B→A, A→B) mitigated order bias but cannot isolate unmeasured thermal states. In common-balanced, AC power disconnected immediately after the 4th run wrote its passing result; all four sessions completed on AC/100% battery and are retained.")
    add_bullet_p(doc, "Construct Validity: ", "Render-loop FPS measures Fiber callback intervals rather than compositor-presented frames (mitigated via independent Chrome DrawFrame/DroppedFrame traces). The 96-sample fixed-stride mesh-fidelity metric is non-area-uniform and does not bound true maximum Hausdorff error. WebXR verification relied on the Meta Quest 3 IWER emulator rather than physical HMD optics, tracking, or thermal budgets. Live SSE verification used deterministic fixtures because no active physical shop-floor feed was reachable.")
    add_bullet_p(doc, "External Validity: ", "All hardware GPU benchmarks derive from one integrated Intel Arc 140V laptop GPU on a 60 Hz display; results do not automatically generalize to discrete desktop GPUs, Apple Silicon, mobile GPUs, or standalone 72–90 Hz VR headsets. Copilot evaluation tested 26 curated deterministic cases rather than open-ended multi-turn operator studies with live LLMs.")
    add_bullet_p(doc, "Conclusion Validity: ", "Counterbalanced pair counts (N = 2–3 per suite) establish reproducible engineering gate compliance rather than parametric significance. Because the single historical React #185 error observed at commit 664dd74 did not recur across 3-round stress tests, it remains OPEN / UNREPRODUCED. SHA-256 evidence digests verify local file integrity rather than third-party non-repudiation.")

    # ---------------- X. LIMITATIONS & FUTURE WORK ----------------
    add_h1(doc, "X", "Limitations, Implementation Status Matrix, and Future Work")
    add_body_p(
        doc,
        "Table XI summarizes the verified implementation status, evidence basis, and remaining open boundaries across "
        "all ten platform subsystems. In keeping with strict engineering transparency, no blocked, pending, or proposed "
        "capability is presented as an established physical validation.",
        first_indent=0,
    )

    add_styled_table(
        doc,
        "XI",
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
        col_widths=[1.88, 1.48, 3.94],
        note="No blocked, pending, or proposed item is presented as a completed physical validation.",
        full_width=True,
        font_pt=7.5,
    )

    add_body_p(
        doc,
        "Future work targets six concrete closure milestones: (1) executing synchronized physical UR10e/Kawasaki robot "
        "telemetry trials and laser-tracker/metrology TCP calibration via the V&V comparison contract (6); (2) deploying "
        "an indexed, time-series MongoDB historical archive collection to unblock production replay; (3) performing "
        "authorized STEP-to-GLB tolerance reviews and physical cable-chain clearance inspections with MATISSE partners; "
        "(4) conducting physical Meta Quest 3 on-device profiling (72/90 Hz pacing, thermal drift) and multi-user "
        "presence studies; (5) benchmarking self-hosted quantized LLMs (e.g., Ollama) and authorized cloud models against "
        "the deterministic offline baseline on expanded multi-turn queries; and (6) completing structured manual release "
        "acceptance while retaining diagnostic error boundaries to capture any recurrence of React #185.",
    )

    # ---------------- XI. CONCLUSION ----------------
    add_h1(doc, "XI", "Conclusion")
    add_body_p(
        doc,
        "This paper presented the architecture, formal provenance contracts, performance engineering, evidence-grounded "
        "AI integration, and revision-scoped V&V framework of the MATISSE IFARLAB-EDIH Monitoring Tool. Across six "
        "engineering phases, a single-canvas browser platform unified 6 workcells and 24 industrial assets, separated a "
        "read-only MongoDB Atlas SSE digital shadow from local simulations and opt-in source-time replay, and eliminated "
        "severe WebGL2 bottlenecks through controlled single-change GPU isolation—recovering native 1920×1080 Balanced "
        "throughput 11.4× (4.93 to 55.96 FPS, p95 703.7 to 24.6 ms) and engineering X-Ray view 62× (0.9 to 55.62 FPS). "
        "The offline-default bilingual Industrial AI Copilot achieved 26/26 deterministic accuracy with zero startup fetch "
        "cost and zero fabricated KPIs, while the standalone /vv/ center bound 155/155 automated tests, 14/14 synthetic "
        "faults, sub-picometre model TCP checks, CAD/GLSL shader audits, and counterbalanced 600-second hardware pairs "
        "(51.24 vs. 47.25 FPS, PASS) to verifiable Git revisions and SHA-256 digests. By keeping unresolved physical, "
        "CAD, LLM, and manual acceptance boundaries transparently open, the platform provides a rigorous, reproducible "
        "engineering foundation for model-based industrial digital twin research.",
        first_indent=0,
    )

    # ---------------- XII. DATA, CODE & DISCLOSURES ----------------
    add_h1(doc, "XII", "Data, Code Availability, Confidentiality, and Disclosures")
    add_body_p(
        doc,
        "Code & Reproducibility: Source code, engineering reports (Phases 1–6.1), automated test suites, benchmark "
        "harnesses, and non-confidential verification manifests are maintained in ESOGU-ASRLAB/ESOGU-MonitoringTool "
        "(evaluated revision f47b1df; deployment https://www.asrlab.cloud/). Confidential Industrial CAD & Third-Party "
        "Assets: Source STEP engineering CAD files (git-ignored under raw-cad/) and derived bus-body inspection meshes "
        "are governed by MATISSE partner confidentiality agreements and may not be extracted or redistributed outside "
        "authorized demonstrations. The warehouse hall mesh uses 'Warehouse' by Zeps3D under the Fab Standard License; "
        "UR10e/Kawasaki meshes follow their respective ROS description package licenses.",
        first_indent=0,
    )
    add_body_p(
        doc,
        "Acknowledgment & AI Assistance Disclosure: [Funding and institutional acknowledgments—including Horizon Europe / "
        "Chips JU MATISSE Grant Agreement No. 101140216 and industrial partner credits—to be confirmed by authors prior "
        "to submission.] In accordance with IEEE publishing guidelines on AI-assisted manuscript preparation, generative "
        "AI tools assisted in manuscript drafting, figure scripting, and cross-checking tables against repository "
        "evidence logs; all experimental measurements, code implementations, citations, and scientific claims remain the "
        "sole responsibility of the human authors, who must verify all disclosures prior to submission.",
    )

    # ---------------- REFERENCES ----------------
    add_h1(doc, "", "References")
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
        pf.space_after = Pt(2.2)
        pf.line_spacing = 1.02
        rr = pr.add_run(ref)
        rr.font.name = "Times New Roman"
        rr.font.size = Pt(7.9)
        rr.font.color.rgb = INK_BODY

    # IEEE Access Author Biographies Placeholder
    add_h1(doc, "", "Author Biographies")
    add_body_p(
        doc,
        "[FIRST A. AUTHOR (Member, IEEE) biography placeholder: academic degrees, current affiliation with IFARLAB-EDIH / "
        "ASRLab at Eskişehir Osmangazi University, research interests in industrial digital twins, robotics, software "
        "verification and validation, and model-based engineering. Headshot photo and verified ORCID to be inserted "
        "prior to final IEEE Access submission.]",
        first_indent=0,
        space_after=4,
    )
    add_body_p(
        doc,
        "[CO-AUTHOR(S) biography placeholder: degrees, affiliations, MATISSE project roles, and research interests to "
        "be completed by the authors prior to final submission.]",
        first_indent=0,
        space_after=4,
    )

    doc.save(OUT_DOCX)
    print(f"Saved MONOCHROME IEEE ACCESS {OUT_DOCX} ({os.path.getsize(OUT_DOCX) // 1024} KB)")


if __name__ == "__main__":
    build_document()

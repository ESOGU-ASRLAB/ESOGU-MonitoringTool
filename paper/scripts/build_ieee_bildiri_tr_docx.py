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
OUT_DOCX = os.path.join(ROOT, "paper", "MATISSE_MonitoringTool_IEEE_Bildiri_TR.docx")

DARK_NAVY = RGBColor(0x0F, 0x29, 0x42)
IEEE_BLUE = RGBColor(0x15, 0x4C, 0x79)
BODY_TEXT = RGBColor(0x11, 0x18, 0x27)
MUTED_GRAY = RGBColor(0x47, 0x55, 0x69)

HEX_HDR_BG = "EBF2F8"
HEX_ZEBRA = "F8FAFC"
HEX_BORDER = "CBD5E1"
HEX_RULE = "154C79"


def set_section_margins(section, top=0.54, bottom=0.54, left=0.56, right=0.56):
    section.page_width = Inches(8.27)   # A4
    section.page_height = Inches(11.69) # A4
    section.top_margin = Inches(top)
    section.bottom_margin = Inches(bottom)
    section.left_margin = Inches(left)
    section.right_margin = Inches(right)
    section.header_distance = Inches(0.30)
    section.footer_distance = Inches(0.30)


def set_columns(section, num_cols=1, space_twips=300):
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


def set_cell_shading(cell, fill_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>'))


def set_cell_margins(cell, top=42, bottom=42, left=55, right=55):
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


def set_table_borders(table):
    tblPr = table._tbl.tblPr
    tblPr.append(
        parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'<w:top w:val="single" w:sz="8" w:space="0" w:color="{HEX_RULE}"/>'
            f'<w:bottom w:val="single" w:sz="8" w:space="0" w:color="{HEX_RULE}"/>'
            f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{HEX_BORDER}"/>'
            f'<w:left w:val="none"/><w:right w:val="none"/><w:insideV w:val="none"/>'
            f'</w:tblBorders>'
        )
    )


def add_p(doc, text, first_indent=0.14, space_after=2.6, bold_lead=None, italic_lead=None, size_pt=8.6, bold_body=False):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pf = p.paragraph_format
    pf.space_before = Pt(0)
    pf.space_after = Pt(space_after)
    pf.line_spacing = 1.02
    if first_indent:
        pf.first_line_indent = Inches(first_indent)
    if italic_lead:
        rl = p.add_run(italic_lead)
        rl.bold = True
        rl.italic = True
        rl.font.name = "Times New Roman"
        rl.font.size = Pt(size_pt)
        rl.font.color.rgb = DARK_NAVY
    if bold_lead:
        rb = p.add_run(bold_lead)
        rb.bold = True
        rb.font.name = "Times New Roman"
        rb.font.size = Pt(size_pt)
        rb.font.color.rgb = DARK_NAVY
    r = p.add_run(text)
    r.bold = bold_body
    r.font.name = "Times New Roman"
    r.font.size = Pt(size_pt)
    r.font.color.rgb = BODY_TEXT
    return p


def add_h1(doc, roman, title):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pf = p.paragraph_format
    pf.space_before = Pt(8)
    pf.space_after = Pt(3)
    pf.keep_with_next = True
    lbl = f"{roman}.  {title.upper()}" if roman else title.upper()
    r = p.add_run(lbl)
    r.bold = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(9.5)
    r.font.color.rgb = DARK_NAVY
    return p


def add_h2(doc, letter, title):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pf = p.paragraph_format
    pf.space_before = Pt(5.5)
    pf.space_after = Pt(2)
    pf.keep_with_next = True
    r = p.add_run(f"{letter}.  {title}")
    r.italic = True
    r.bold = True
    r.font.name = "Times New Roman"
    r.font.size = Pt(9.0)
    r.font.color.rgb = IEEE_BLUE
    return p


def add_full_figure(doc, filename, fig_num, caption_text, width_in=6.45):
    switch_columns(doc, 1)
    pi = doc.add_paragraph()
    pi.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pi.paragraph_format.space_before = Pt(2.5)
    pi.paragraph_format.space_after = Pt(1.5)
    pi.paragraph_format.keep_with_next = True
    pi.add_run().add_picture(os.path.join(FIG_DIR, filename), width=Inches(width_in))

    pc = doc.add_paragraph()
    pc.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    pc.paragraph_format.space_before = Pt(0)
    pc.paragraph_format.space_after = Pt(3.5)
    pc.paragraph_format.line_spacing = 1.03
    r1 = pc.add_run(f"Şekil {fig_num}. ")
    r1.bold = True
    r1.font.name = "Times New Roman"
    r1.font.size = Pt(8.2)
    r1.font.color.rgb = DARK_NAVY
    r2 = pc.add_run(caption_text)
    r2.font.name = "Times New Roman"
    r2.font.size = Pt(8.2)
    r2.font.color.rgb = BODY_TEXT
    switch_columns(doc, 2)


def add_table(doc, roman, title, headers, rows, col_widths, note=None, font_pt=7.5):
    switch_columns(doc, 1)
    pt1 = doc.add_paragraph()
    pt1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pt1.paragraph_format.space_before = Pt(5)
    pt1.paragraph_format.space_after = Pt(2.5)
    pt1.paragraph_format.keep_with_next = True
    r1 = pt1.add_run(f"TABLO {roman}.  {title.upper()}")
    r1.bold = True
    r1.font.name = "Times New Roman"
    r1.font.size = Pt(8.2)
    r1.font.color.rgb = DARK_NAVY

    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl)

    hr = tbl.rows[0]
    trPr = hr._tr.get_or_add_trPr()
    trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
    trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
    for ci, h in enumerate(headers):
        cell = hr.cells[ci]
        cell.width = Inches(col_widths[ci])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_shading(cell, HEX_HDR_BG)
        set_cell_margins(cell)
        cp = cell.paragraphs[0]
        cp.paragraph_format.space_before = Pt(0)
        cp.paragraph_format.space_after = Pt(0)
        cp.paragraph_format.line_spacing = 1.02
        cr = cp.add_run(h)
        cr.bold = True
        cr.font.name = "Times New Roman"
        cr.font.size = Pt(font_pt)
        cr.font.color.rgb = DARK_NAVY

    for ri, rvals in enumerate(rows):
        row = tbl.rows[ri + 1]
        row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        fill = HEX_ZEBRA if ri % 2 == 1 else "FFFFFF"
        for ci, val in enumerate(rvals):
            cell = row.cells[ci]
            cell.width = Inches(col_widths[ci])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_shading(cell, fill)
            set_cell_margins(cell, top=26, bottom=26, left=50, right=50)
            cp = cell.paragraphs[0]
            cp.paragraph_format.space_before = Pt(0)
            cp.paragraph_format.space_after = Pt(0)
            cp.paragraph_format.line_spacing = 1.02
            s = str(val).replace("`", "")
            base_b = ci == 0 and len(headers) <= 4
            parts = re.split(r"(\*\*[^*\s][^*]*?\*\*)", s)
            for part in parts:
                if not part:
                    continue
                is_b = part.startswith("**") and part.endswith("**") and len(part) > 4
                seg = part[2:-2] if is_b else part
                cr = cp.add_run(seg)
                cr.bold = base_b or is_b
                cr.font.name = "Times New Roman"
                cr.font.size = Pt(font_pt)
                cr.font.color.rgb = BODY_TEXT

    if note:
        pn = doc.add_paragraph()
        pn.alignment = WD_ALIGN_PARAGRAPH.LEFT
        pn.paragraph_format.space_before = Pt(2)
        pn.paragraph_format.space_after = Pt(5)
        rn = pn.add_run(note)
        rn.italic = True
        rn.font.name = "Times New Roman"
        rn.font.size = Pt(7.3)
        rn.font.color.rgb = MUTED_GRAY
    else:
        ps = doc.add_paragraph()
        ps.paragraph_format.space_after = Pt(3)
    switch_columns(doc, 2)


def build_document():
    doc = Document()
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(9.0)
    normal.font.color.rgb = BODY_TEXT

    sec0 = doc.sections[0]
    set_section_margins(sec0)
    set_columns(sec0, num_cols=1)

    # Turkish Title + English Subtitle + Author Block (IEEE Conference format)
    pt = doc.add_paragraph()
    pt.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pt.paragraph_format.space_before = Pt(2)
    pt.paragraph_format.space_after = Pt(4)
    pt.paragraph_format.line_spacing = 1.06
    rt = pt.add_run(
        "Robotik Çalışma Hücreleri İçin Tarayıcı Tabanlı 3B Endüstriyel Dijital İkiz, "
        "Kanıt Temelli Yapay Zekâ Asistanı ve Revizyon Bağlı Doğrulama Platformu"
    )
    rt.bold = True
    rt.font.name = "Times New Roman"
    rt.font.size = Pt(16.5)
    rt.font.color.rgb = DARK_NAVY

    pst = doc.add_paragraph()
    pst.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pst.paragraph_format.space_before = Pt(0)
    pst.paragraph_format.space_after = Pt(6)
    rst = pst.add_run(
        "A Browser-Based 3D Industrial Digital Twin Platform with Evidence-Grounded AI Assistance "
        "and Revision-Scoped Verification and Validation for Robotic Workcells"
    )
    rst.font.name = "Times New Roman"
    rst.font.size = Pt(11.5)
    rst.font.color.rgb = BODY_TEXT

    pau = doc.add_paragraph()
    pau.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pau.paragraph_format.space_before = Pt(0)
    pau.paragraph_format.space_after = Pt(8)
    rau = pau.add_run(
        "[Yazar Adları ve Kurum Bilgileri — ESOGÜ IFARLAB-EDIH & ASRLab, Yazılım Mühendisliği Bölümü, Eskişehir, Türkiye]\n"
        "[e-posta@ogu.edu.tr]  •  Ufuk Avrupa / Chips JU MATISSE Projesi (Hibe Anlaşması No: 101140216)"
    )
    rau.italic = True
    rau.font.name = "Times New Roman"
    rau.font.size = Pt(8.8)
    rau.font.color.rgb = MUTED_GRAY

    # Switch to 2-column IEEE Conference body
    switch_columns(doc, 2)

    # Özetçe + Anahtar Kelimeler + Abstract + Keywords
    add_p(
        doc,
        "Endüstriyel robotik çalışma hücrelerinin standart web tarayıcılarında 3B dijital ikiz olarak izlenmesi; "
        "gerçek zamanlı WebGL2 kare hızı kararlılığı, fiziksel telemetri ile simülasyon verisinin kesin ayrımı, "
        "güvenli yapay zekâ destekli sorgulama ve revizyona bağlı doğrulama ve geçerleme (D&G) gereksinimlerini "
        "birlikte zorlamaktadır. Bu bildiride, Ufuk Avrupa MATISSE projesi kapsamında geliştirilen MATISSE IFARLAB-EDIH "
        "İzleme Aracı (https://www.asrlab.cloud/) sunulmaktadır. Önerilen dört katmanlı React 18, Three.js/WebGL2, "
        "WebXR ve Express mimarisi; altı üretim hücresini ve 24 kayıtlı varlığı tek 3B tuvalde bütünleştirmektedir. "
        "Salt okunur MongoDB Atlas SSE dijital gölgesi, UR10e (6+1 ray) ve AGV üstü Kawasaki RS005L izleme istasyonunu "
        "sıfır tuval React yeniden çizimiyle (0 canvas commit) sürerken; beş ayrı simülasyon hücresi dört IFARLAB "
        "senaryosunu ve iki adet 5 eksenli otobüs gövdesi muayene portal robotunu (R1/R2) yürütmektedir. Altı "
        "mühendislik fazında; kademeli yükleme soğuk ilk etkileşimi yazılımsal WebGL'de %77,2 kısaltmış (17,46→3,98 sn), "
        "Intel Arc 140V donanımında tek-değişkenli A/B GPU izolasyonu ile 1920×1080 Dengeli başarımı 4,93 FPS'ten "
        "55,96 FPS ortalamaya / 59,52 FPS medyana (11,4× hızlanma; p95: 703,7→24,6 ms) ve X-Ray mühendislik görünümü "
        "0,9 FPS'ten 55,62 FPS'e (62×) çıkarılmıştır. Çevrimdışı varsayılan iki dilli (TR/EN) Endüstriyel AI Asistanı "
        "(84 düğümlü bilgi grafiği, 9 belgeli/114 parçalı izin listeli BM25 RAG, 13 salt okunur araç) 26/26 değerlendirme "
        "vakasında %100 olgusal doğruluk (0,26 ms medyan; %0 uydurma metrik) sağlamıştır. Bağımsız /vv/ D&G Merkezi "
        "155/155 otomatik testi, 14/14 sentetik telemetri hatasını, model TCP tutarlılığını (≤5,44×10⁻¹³ mm) ve 600 sn "
        "karşı-dengeli kararlılık çiftlerini (Faz 5.2: 47,25 vs. Faz 6: 51,24 FPS; GEÇTİ) SHA-256 özetleriyle revizyona "
        "bağlamış; fiziksel robot/TCP/VR geçerlemeleri, tekil Atlas geçmiş engeli ve canlı LLM çıkarımı açık sınır "
        "olarak korunmuştur.",
        first_indent=0.14,
        italic_lead="Özetçe—",
        size_pt=8.4,
        bold_body=True,
    )
    add_p(
        doc,
        "Dijital ikiz; dijital gölge; endüstriyel robotik; WebGL2 performans mühendisliği; WebXR; kanıt temelli yapay "
        "zekâ asistanı; doğrulama ve geçerleme; MATISSE.",
        first_indent=0.14,
        italic_lead="Anahtar Kelimeler—",
        size_pt=8.4,
        space_after=5,
    )
    add_p(
        doc,
        "Delivering 3D industrial digital twins in standard web browsers requires reconciling geometric fidelity with "
        "real-time WebGL2 frame pacing, strict separation of physical telemetry from simulation, safe AI assistance, "
        "and revision-scoped verification and validation (V&V). This paper presents the MATISSE IFARLAB-EDIH Monitoring "
        "Tool, a four-tier browser-based platform unifying six workcells and 24 registered assets (including a live "
        "MongoDB Atlas SSE digital shadow for UR10e and AGV-mounted Kawasaki RS005L arms alongside five simulated cells "
        "and dual 5-axis bus-body inspection gantries). Progressive loading reduced cold SwiftShader first-interactive "
        "time by 77.2% (17.46 to 3.98 s), while controlled single-change A/B GPU isolation on an Intel Arc 140V lifted "
        "native 1920×1080 Balanced throughput from 4.93 to 55.96 FPS average (59.52 median, 11.4× speedup, p95 703.7 to "
        "24.6 ms) and X-Ray view from 0.9 to 55.62 FPS (62×). An offline-default bilingual Industrial AI Copilot backed "
        "by an 84-node knowledge graph, allowlist BM25 RAG (9 docs, 114 chunks), and 13 read-only tools achieved 26/26 "
        "evaluation accuracy (0.26 ms median). A standalone /vv/ V&V Center links 155/155 automated tests, 14/14 "
        "synthetic telemetry faults, sub-picometre model TCP consistency (≤5.44×10⁻¹³ mm), CAD/GLSL audits, and "
        "counterbalanced 600 s stability pairs (51.24 vs. 47.25 FPS, PASS) via SHA-256 digests, while transparently "
        "preserving open physical validation, archive, and live LLM boundaries.",
        first_indent=0.14,
        italic_lead="Abstract—",
        size_pt=8.4,
        bold_body=True,
    )
    add_p(
        doc,
        "Digital twin; digital shadow; industrial robotics; WebGL2 optimization; WebXR; evidence-grounded AI copilot; "
        "verification and validation; MATISSE.",
        first_indent=0.14,
        italic_lead="Keywords—",
        size_pt=8.4,
        space_after=6,
    )

    # ---------------- I. GİRİŞ ----------------
    add_h1(doc, "I", "Giriş")
    add_p(
        doc,
        "Endüstriyel dijital ikizler, fiziksel üretim hücrelerinin 3B geometrik temsillerini canlı telemetri akışları, "
        "uzamsal analiz araçları ve erken doğrulama ve geçerleme (D&G) süreçleriyle birleştirerek tasarım ve işletme "
        "risklerini azaltmaktadır [1]–[4]. Bu sistemlerin kurulum gerektirmeyen standart web tarayıcıları (WebGL2/WebXR) "
        "üzerinden sunulması çok paydaşlı erişimi kolaylaştırsa da uygulamada dört temel mühendislik engeli ortaya "
        "çıkmaktadır: (i) çok milyon üçgenli CAD ve ROS robot ağlarının entegre masaüstü GPU'larda yüksek kare hızında "
        "çizilememesi ve gölgelendirici derleme donmaları; (ii) canlı fiziksel telemetri ile simülasyon, el ile önizleme "
        "ve sentetik test verilerinin arayüzde karışması [3], [5]; (iii) yapay zekâ asistanlarının gizli CAD veya ortam "
        "anahtarlarını sızdırma, fiziksel robot komutu önerme ya da ölçülmemiş OEE/RUL metrikleri uydurma riski; ve "
        "(iv) yazılım/model doğrulaması ile saha fiziksel geçerlemesi arasındaki sınırın belirsizleşmesi [6]–[8].",
        first_indent=0.14,
    )
    add_p(
        doc,
        "Bu bildiride, Ufuk Avrupa / Chips JU MATISSE projesi (Hibe Anlaşması No: 101140216) [9], [10] kapsamında "
        "Eskişehir Osmangazi Üniversitesi IFARLAB-EDIH ve ASRLab bünyesinde geliştirilen MATISSE IFARLAB-EDIH İzleme "
        "Aracı (https://www.asrlab.cloud/) sunulmaktadır. Başlangıç sürümünden (0756685, v3.3.3) Faz 6.1'e (f47b1df) "
        "uzanan altı mühendislik aşamasında platform; salt okunur MongoDB Atlas SSE fiziksel dijital gölgesi, altı "
        "çalışma hücresi (24 kayıtlı varlık), uzamsal mühendislik araçları, kaynak zamanlı tekrar oynatma, çevrimdışı "
        "belirlenimci iki dilli AI Asistanı, tek-değişkenli A/B GPU kurtarması ve revizyon bağlı /vv/ D&G Merkezi ile "
        "bütünleştirilmiştir. Çalışmada doğrulanmış yazılım/model bulguları ile açık fiziksel geçerleme ve sürüm kabul "
        "sınırları keskin biçimde ayrıştırılmaktadır.",
    )

    # ---------------- II. İLGİLİ ÇALIŞMALAR ----------------
    add_h1(doc, "II", "İlgili Çalışmalar")
    add_p(
        doc,
        "Grieves ve Vickers [1] dijital ikizi fiziksel alan, sanal alan ve veri bağlantısı üçlüsüyle tanımlamış; Tao "
        "vd. [2] ile Rasheed vd. [4] endüstriyel beş boyutlu mimarileri ve modelleme zorluklarını incelemiştir. "
        "Kritzinger vd. [3] veri akış yönüne göre Dijital Model, Dijital Gölge (tek yönlü fiziksel→sanal) ve tam "
        "Dijital İkiz ayrımını ortaya koymuştur. ISO 23247-1 [5] ve Shao ile Helu [11] üretim dijital ikizlerini "
        "gözlemlenebilir öğe, iletişim, dijital ikiz ve kullanıcı katmanlarına ayırmaktadır. MATISSE konsorsiyumu "
        "federatif dijital ikizlerde izlenebilirlik ve köken eksikliğini temel engel olarak belirlemiştir [9], [10].",
    )
    add_p(
        doc,
        "Robotik görselleştirmede ROS 2 [12] ve Gazebo [13] URDF/SDF modelleri endüstriyel standarttır; Autodesk Tandem, "
        "Foxglove ve NVIDIA Omniverse ise varlık kaydı, imleç eşzamanlı tekrar oynatma ve çoklu hücre incelemesi için "
        "referans desenler sunar [14], [15]. Yapay zekâ tarafında RAG [16] ve BM25 [17] kanıta dayalı getirmeyi "
        "desteklerken; D&G tarafında IEEE Std 1012-2016 [6], ISO/IEC/IEEE 15288 [7], 29119-2, 29148, 25010, ASME V&V "
        "10/20 [18] ve NASA-STD-7009B [8] model doğrulaması ile fiziksel geçerlemeyi birbirinden ayırmaktadır. Önerilen "
        "platform bu birikimi tek bir kurulumsuz WebGL2/WebXR yığınında, donanım GPU A/B izolasyonu ve revizyon bağlı "
        "kanıt özetleriyle birleştirmektedir.",
    )

    # ---------------- III. MİMARİ VE ÇOK HÜCRELİ ORTAM ----------------
    add_h1(doc, "III", "Önerilen Mimari ve Çok Hücreli Endüstriyel Ortam")
    add_h2(doc, "A", "Dört Katmanlı Tarayıcı Tabanlı Dijital İkiz Mimarisi")
    add_p(
        doc,
        "Şekil 1'de gösterilen ve Tablo I'de deneysel ortamı özetlenen mimari, istemci (client/) ve salt okunur arka uç "
        "(api/) projelerini dört katmanda ayırır. Katman 1, masaüstü, mobil (390×844 taşmasız) ve WebXR erişimini dört "
        "rota (/, /docs/, /vr/, /vv/) üzerinden sunar; rota tabanlı tembel yükleme sayesinde /docs/, /vr/ ve /vv/ 3B "
        "ağları indirmez. Katman 2, 60 Hz çizim döngüsüne girmeyen /vv/ D&G Merkezini, 84 düğümlü bilgi grafiğini, "
        "izin listeli BM25 RAG motorunu ve 13 salt okunur AI aracını barındırır. Katman 3, tek React Three Fiber / WebGL2 "
        "tuvali içinde kademeli <Suspense> yüklemeyi, canlı izleme istasyonunu, uzamsal mühendislik katmanlarını ve beş "
        "simülasyon hücresini yürütür. Katman 4 ise MongoDB Atlas SSE okuyucusunu, anonim ziyaretçi WebSocket kanalını "
        "(/api/presence), yerel tekrar deposunu ve çevrimdışı FreeCAD/Draco/D&G betiklerini kapsar.",
    )

    add_full_figure(
        doc,
        "tr_fig1_architecture.png",
        1,
        "MATISSE IFARLAB-EDIH İzleme Aracı dört katmanlı mimarisi (revizyon f47b1df): çok kipli istemci/WebXR arayüzü, "
        "belirlenimci D&G ve AI yönetişimi, birleşik tek tuval 3B yürütme ve salt okunur telemetri/çevrimdışı CAD hattı.",
        width_in=6.40,
    )

    add_table(
        doc,
        "I",
        "Doğrulanmış Donanım, Yazılım ve Deneysel Yürütme Ortamı",
        ["Bileşen", "Doğrulanmış Yapılandırma ve Deneysel Kapsam"],
        [
            ["İstemci / 3B Yığını", "React 18.3.1, React Three Fiber 8.18.0, Three.js r169, Postprocessing 6.39.5, self-hosted Draco çözücü"],
            ["Arka Uç ve İletim", "Node.js 24.17.0, Express, resmi MongoDB sürücüsü (salt okunur SSE ≥250 ms), /api/presence WS, /api/copilot/*"],
            ["Donanım GPU Testi", "Intel Arc 140V (16 GB), ANGLE Direct3D11 (sürücü 32.0.101.8860), Headed Chrome 158.0.8127.37, 60 Hz, AC güç"],
            ["Yazılımsal WebGL / XR", "ANGLE Vulkan SwiftShader (GPU'dan ayrı ölçülür); WebXR için Meta Quest 3 IWER emülatörü (?vremu=1)"],
            ["Değerlendirilen Sürümler", "Temel 0756685 (v3.3.3) → Faz 1–5 (3b504ee) → Faz 5.1 (56b97c1) → Faz 5.2 (fd3de50) → Faz 6/6.1 (6ddf00b / f47b1df)"],
        ],
        col_widths=[1.55, 5.55],
        note="Donanım WebGL2 ve yazılımsal SwiftShader sonuçları ayrı tutulmuştur; fiziksel VR başlık ve fiziksel saha robotu ölçümü kapsam dışıdır.",
    )

    add_h2(doc, "B", "Altı Çalışma Hücresi, 24 Varlık ve Kinematik/CAD Kaynaklandırma")
    add_p(
        doc,
        "Merkezi varlık kayıt defteri (assetRegistry.js), Tablo II'de özetlenen altı çalışma hücresini ve 24 varlığı "
        "Varlık Gezgini, SVG fabrika haritası, 3B sahne seçimi ve AI bilgi grafiğinde tek kimlikle eşler. İzleme "
        "istasyonundaki UR10e (6 dönel eklem + 7. doğrusal ray) ve OTA AGV tabanlı Kawasaki RS005L ile çit, kabin ve "
        "zemin rayları doğrudan ROS 2 .xacro ve Gazebo ifarlab.sdf koordinatlarından kurulmuştur. Otobüs gövdesi "
        "muayene hücresi gizli MATISSE ortak STEP verilerinden türetilen 76 Draco GLB (hi: 8,24M, lo: 1,47M, vr: 322,8k "
        "üçgen) ile iki 5 eksenli portal robotunu (R1 alt gövde 55 bacak; R2 tavan 39 bacak) modeller. STEP denetiminde "
        "Eksen 1 fiziksel kullanılabilir stroku 15.247 mm olarak doğrulanmış (sunum belgesindeki nominal 16.000 mm'den "
        "753 mm kısa) ve model yapay olarak uzatılmadan fiziksel sınıra kelepçelenmiştir.",
    )

    add_table(
        doc,
        "II",
        "Kayıtlı Altı Çalışma Hücresi, 24 Varlık ve Veri Kaynağı Sınıflandırması",
        ["Çalışma Hücresi", "Kayıtlı Varlıklar (Adet)", "Veri / Hareket Kaynağı", "Temel Mühendislik Özelliği"],
        [
            ["1. Canlı İzleme", "UR10e, Kawasaki RS005L, OTA AGV, Konveyör (4)", "Fiziksel Dijital Gölge (Atlas SSE)", "UR10e (20 düğüm, 12,5 kg) + Kawasaki/AGV (18 düğüm); 0 canvas commit"],
            ["2. Al ve Yerleştir", "UR10e·01, Kawasaki·01, Tutucu, SICK Kamera, Konveyör (5)", "Yerel belirlenimci simülasyon", "Konveyör–masa koordineli aktarım ve 2B sahne kamera önizlemesi"],
            ["3. Vidalama", "UR10e·02, Kawasaki·02, Vidalama Takımı (3)", "Yerel belirlenimci simülasyon", "Sınırlı IK (CATCH_UP = 0,12 s; 120 adımda 1,73×10⁻¹⁸ rad fark)"],
            ["4. Çift Taraflı Kontrol", "UR10e·03, Kawasaki·03, 2 Kontrol Kamerası (4)", "Yerel belirlenimci simülasyon", "Alüminyum şasi üzerinde eşzamanlı çift kol yüzey taraması"],
            ["5. Kapı Montajı", "UR10e·04, Kawasaki·04, Montaj Takımı, Kamera (4)", "Yerel belirlenimci simülasyon", "Otomotiv kapı paneli sunumu ve işbirlikçi montaj dizisi"],
            ["6. Otobüs Muayenesi", "Portal R1 (Alt), Portal R2 (Tavan), R1/R2 Kamera Başlığı (4)", "Yerel simülasyon (Gizli CAD)", "5 eksenli (A1 0–15.247 mm) trapez profil + GPU kablo zinciri katlama"],
        ],
        col_widths=[1.25, 1.85, 1.50, 2.50],
        note="Toplam 24 varlık (3 fiziksel gölge takipli, 21 simülasyon/statik). Otobüs muayene ağı gizli MATISSE CAD hükümlerine tabidir.",
    )

    # ---------------- IV. TELEMETRİ, UZAMSAL, TEKRAR & AI ----------------
    add_h1(doc, "IV", "Telemetri, Uzamsal Mühendislik, Tekrar Oynatma ve AI Asistanı")
    add_h2(doc, "A", "Çift Yollu Telemetri ve Bağımsız Kaynak Zamanlı Tekrar Oynatma")
    add_p(
        doc,
        "Şekil 2'de gösterilen Yol A'da api/server.js, MongoDB Atlas'taki tekil _id:\"latest\" belgesini okuyup radyan "
        "eklemleri dereceye çevirerek SSE üzerinden yayınlar. İstemci (telemetryStream.js) canlı durum için açık akış ve "
        "<10 s kaynak yaşı arar, >5 s ileri saat farklarını ve yinelenen/sıra dışı örnekleri reddeder, kesintide son "
        "geçerli pozu korur. İmperatif poz köprüsü Three.js eklemlerini doğrudan ref üzerinden güncelleyerek 4 Hz'lik "
        "80 SSE örneğinde sıfır tuval React yeniden çizimi (0 canvas commit) sağlamıştır.",
    )
    add_p(
        doc,
        "Salt okunur Atlas incelemesinde yalnızca tekil _id:\"latest\" belgesi görüldüğü ve dört ardışık okumada zaman "
        "damgasının değişmediği saptandığından üretim geçmiş arşivi ENGELLİ (BLOCKED) olarak işaretlenmiştir. Yol B'de "
        "kullanıcı onayıyla çalışan sekme belleği kaydedicisi (≤20.000 örnek), şema doğrulamalı JSON içe aktarımı "
        "(≤16 MiB) ve etiketli sentetik gösterim, Şema v1 geçmiş adaptörüyle 0,25×–4× kaynak zamanlı oynatma saati, "
        "≥10 s boşluk işaretleme, ortak UTC imleçli J1–J6/ray/kalite grafikleri ve ≤400 noktalı model ileri kinematik "
        "TCP izi sunar. Tekrar oynatma sırasında canlı depo arka planda çalışmayı sürdürür ve asla üzerine yazılmaz.",
    )

    add_full_figure(
        doc,
        "tr_fig2_telemetry_copilot.png",
        2,
        "Çift yollu telemetri alımı (Yol A), bağımsız kaynak zamanlı tekrar oynatma/analitik (Yol B) ve çevrimdışı "
        "belirlenimci Endüstriyel AI Asistanı (Yol C) akışı ile değişmez salt okunur güvenlik sınırı.",
        width_in=6.40,
    )

    add_h2(doc, "B", "Uzamsal Mühendislik, WebXR ve Kanıt Temelli AI Asistanı")
    add_p(
        doc,
        "Kademeli <Suspense> açılışı depo kabuğu, zemin ve canlı izleme istasyonunu öne alarak etkileşim süresini "
        "kısaltır. Uzamsal çalışma alanı aynı tuvalde SVG fabrika haritası, görünür yüzeyler arası dünya koordinatlı "
        "mesafe ölçümü (m/mm), geri alınabilir izolasyon/X-Ray/tel kafes/kesit düzlemleri (mevcut garaj kapısı kesitini "
        "koruyarak), ortografik kameralar, beş simüle aydınlatma ön ayarı, izin onaylı yerel PNG yakalamalı Sunum Modu "
        "ve ayrılmış masaüstü/XR ses kazançları sunar. WebXR oturumuna girildiğinde masaüstü projeksiyonu, X-Ray ve "
        "son işlem otomatik kapatılıp çıkışta geri yüklenir (Meta Quest 3 IWER emülatöründe doğrulandı).",
    )
    add_p(
        doc,
        "Faz 5'te geliştirilen iki dilli (TR/EN) Endüstriyel AI Asistanı (Yol C) varsayılan olarak çevrimdışı "
        "belirlenimci kipte çalışır ve panel açılana kadar docs-index.json dosyasını indirmez (açılışta 0 istek). "
        "84 düğüm ve 225 ilişkili bilgi grafiği, 9 onaylı belgeden üretilen 114 SHA-256 parçalı izin listeli BM25 RAG "
        "(.env, *.key ve raw-cad/ kesin hariç) ve 13 salt okunur araçla her yanıtı dokuz açık veri sınıfından biriyle "
        "(LIVE TELEMETRY, DOCUMENTATION, UNAVAILABLE vb.), kaynak alıntısı ve kısıtlarla sunar. Yüklü kayıtlarda "
        "(N ≥ 8) keşifsel MAD/IQR sapma hesabı yapılır; ölçülmemiş OEE, RUL, enerji veya sağlık puanları kesinlikle "
        "üretilmez. Prompt-injection ve gizli veri istekleri engellenir; salt okunur 3B eylemler XR oturumunda "
        "kısıtlanır; Raporlar sekmesi 7 kategoride yerel Markdown/JSON mühendislik raporu üretir. İsteğe bağlı sunucu "
        "LLM adaptörü (api/copilot/) istemci anahtarı olmadan SSRF, hız sınırı ve gizli bilgi maskeleme uygular; "
        "canlı yerel/bulut LLM çıkarımı beklemededir (PENDING).",
    )

    # ---------------- V. PERFORMANS KURTARMA VE D&G ----------------
    add_h1(doc, "V", "Performans Kurtarma ve Revizyon Bağlı D&G")
    add_h2(doc, "A", "İki Aşamalı WebGL2 Performans Kurtarma")
    add_p(
        doc,
        "1920×1080 masaüstü üretim kullanımında gözlenen 4,93 FPS çöküşü (p95: 703,7 ms, %96,1 düşürülen kare) ve "
        "0,9 FPS X-Ray donması iki aşamada çözüldü. Aşama 1'de paylaşılan Clock.getElapsedTime() hatası giderildi, "
        "uyarlanabilir EffectComposer DPR ölçekleme, 24 Hz gölge yenileme, asenkron kamera önizlemesi ve mesafe tabanlı "
        "Otokar LOD histerezisi eklendi (16,53 FPS). Aşama 2'de tek-değişkenli A/B GPU izolasyonu ile asıl darboğazlar "
        "kanıtlandı: kapalı sunucu kabinlerindeki 7 gizli PointLight (-9,99 ms GPU), 5–7 LTC RectAreaLight ve kapı "
        "SpotLight'ı (-18,80 ms GPU; preset geçişlerinde 39–69 sn FXC gölgelendirici derleme donması), 112 Clearcoat "
        "malzemesi (-8,59 ms GPU), HallMonitor 1 Hz 960×540 NPOT mipmap yükleme takılması, toplulaştırılmamış çit/tavan "
        "çizimleri ve çift yüzlü gölge atan X-Ray kopyaları. Birleşik 5 ışıklı sabit düzen, Clearcoat kalite kapısı, "
        "512×288 mipmapsız monitör dokusu, toplu instancing (çizim çağrısı 1.704→673) ve FrontSide gölgesiz X-Ray ile "
        "tüm darboğazlar giderildi; Faz 5.2 bu sınırları performance-budget.json kapısına bağladı.",
    )

    add_h2(doc, "B", "Revizyon Bağlı D&G Merkezi (/vv/) ve Çevrimdışı Denetimler")
    add_p(
        doc,
        "Şekil 3'te gösterilen Faz 6 D&G hattı; 12 gereksinim ve 19 vakayı (catalog.json) kesin Git revizyonu, kilit "
        "dosyası ve SHA-256 içerik özetleriyle (approved.json, publish.mjs --verify) birbirine bağlar. On ayrı kanıt "
        "sınıfı (yazılım, tarayıcı, sentetik, model, CAD, GPU, XR emülatörü, fiziksel başlık, fiziksel robot, uzman) "
        "ayrı değerlendirilerek emülatör veya sentetik sonuçların fiziksel geçerleme yerine geçmesi engellenir. Çevrimdışı "
        "betikler; 14 sentetik telemetri hata senaryosunu, UR10e/Kawasaki 9'ar pozluk ileri kinematik TCP tutarlılığını, "
        "76 GLB ağ sadakatini ve iki gantry robotunun 22 pozda CPU vs. WebGL2 GLSL kablo zinciri katlama eşdeğerliğini "
        "denetler.",
    )

    add_full_figure(
        doc,
        "tr_fig3_vv_pipeline.png",
        3,
        "Revizyona bağlı doğrulama, geçerleme (D&G) ve performans bütçe kapısı hattı: kanıt üreticileri, SHA-256 "
        "bütünlük yayını ve açık fiziksel geçerleme / sürüm kabul sınırları.",
        width_in=6.40,
    )

    # ---------------- VI. DENEYSEL DEĞERLENDİRME ----------------
    add_h1(doc, "VI", "Deneysel Değerlendirme ve Bulgular")
    add_h2(doc, "A", "Kademeli Açılış, GPU Kurtarma ve Arayüz Kanıtları")
    add_p(
        doc,
        "SwiftShader altında (N = 5 ardışık soğuk koşu) kademeli yükleme ilk etkileşim medyanını 17,46 sn'den 3,98 sn'ye "
        "(-%77,2), ilk aktarımı %29,9 düşürmüş; Faz 4 ertelenmiş yansıma/son işlem ile tam fabrika yüklemesi 51,13 sn'den "
        "45,85 sn'ye (-%10,3), kompakt 512²/1024² dokular ise tahminî VRAM'i 40,9 MB (226,03→185,13 MB) azaltmıştır. "
        "Tablo III ve Şekil 5(a–b), Intel Arc 140V donanımında (Chrome 158, 1920×1080 ve 2250×958) elde edilen kurtarmayı "
        "sunmaktadır: Aşama 2 Dengeli profili tam yerel 1920×1080 çözünürlükte (Aşama 1'in 2,04× pikseliyle) 55,96 FPS "
        "ortalama / 59,52 FPS medyana (11,4× hızlanma), p95 24,6 ms'ye (28,6× düşüş), GPU 14,59 ms'ye ve 673 medyan çizim "
        "çağrısına ulaşmış; düşürülen kompozitör kare oranı %96,1'den %6,9–10,0'a, en uzun ana iş parçacığı çağrısı "
        "77.077 ms'den 43,6 ms'ye inmiştir. Mühendislik X-Ray 62× (0,9→55,62 FPS), 1080p WebM video kaydı 12,8× "
        "(4,46→56,92 FPS), Yüksek/Ultra geçiş donmaları 69,4 sn'den 585–603 ms'ye iyileşmiştir. 12 gerçekçi etkileşimli "
        "iş akışının tamamı 51,9–57,1 FPS ortalamada çalışmıştır. Şekil 4, üretim derlemesinden (f47b1df) alınan gerçek "
        "3B fabrika, uzamsal mühendislik, Türkçe AI Asistanı ve /vv/ D&G ekran görüntülerini sunmaktadır.",
    )

    add_table(
        doc,
        "III",
        "Masaüstü GPU Performans Kurtarma ve Kalite Profilleri (Intel Arc 140V, 30 s Koşular)",
        ["Sürüm / Görünüm / Profil", "Çizim Tamponu (DPR)", "Ort. / Med. FPS", "p50 / p95 (ms)", "Çizim (Gölge)", "GPU p50", ">100 ms"],
        [
            ["Temel 3b504ee · 1080p Dengeli", "2880×1620 (1,50)", "4,93 / 8,73", "114,5 / 703,7", "1.704 (740)", "178,7 ms", "76"],
            ["Aşama 1 a48ddea · 1080p Dengeli", "1344×756 (0,70)", "16,53 / 21,05", "47,5 / 189,7", "1.203 (418)", "48,9 ms", "33"],
            ["**Aşama 2 · 1080p Dengeli (Koşu 2)**", "**1920×1080 (1,00)**", "**55,96 / 59,52**", "**16,8 / 24,6**", "**673 (275)**", "**14,6 ms**", "**0**"],
            ["Aşama 2 · 1080p Performans", "1344×756 (0,70)", "56,12 / 59,88", "16,7 / 25,1", "657 (275)", "12,7 ms", "1"],
            ["Aşama 2 · 2250×958 Dengeli (5,26→)", "2250×958 (1,00)", "**56,34 / 59,52**", "16,8 / 23,9", "698 (275)", "15,0 ms", "**0**"],
            ["Aşama 2 · 1080p X-Ray+Kesit (0,9→)", "1920×1080 (1,00)", "**55,62 / 59,88**", "16,7 / 27,0", "546 (—)", "14,4 ms", "0"],
            ["Aşama 2 · Yüksek / Ultra (GPU yoğun)", "3360×1890 / 4K", "17,86 / 13,52", "54,9 / 72,7 p50", "—", "55 / 73 ms", "Geçiş ≤603 ms"],
            ["Eşli 1080p WebM Kayıt (Temel→Aş.2)", "2880×1620→1080p", "4,46 → **56,92**", "p95: 808→**22,9**", "—", "—", "71 → **3**"],
        ],
        col_widths=[1.85, 1.05, 0.96, 0.96, 0.85, 0.72, 0.71],
        note="Tek-değişken GPU izolasyonu (Aşama 1 temel 33,86 ms): Tüm ek ışıklar kapalı −18,80 ms (63,5 FPS), 5 LTC RectAreaLight −17,98 ms, 70 işçi iskeleti −13,02 ms, yönlü gölge −10,11 ms, 7 kabin PointLight −9,99 ms, 112 Clearcoat −8,59 ms.",
    )

    add_full_figure(
        doc,
        "tr_fig4_ui_captures.png",
        4,
        "MATISSE IFARLAB-EDIH İzleme Aracı gerçek uygulama ekran görüntüleri (revizyon f47b1df): (a) 4K Dengeli fabrika "
        "salonu ve izleme istasyonu; (b) uzamsal mühendislik X-Ray ve kesit düzlemi; (c) Türkçe Dijital İkiz Asistanı ve "
        "kanıt kartı; (d) revizyon bağlı /vv/ D&G Merkezi izlenebilirlik matrisi (otobüs hücresi görüntüleri MATISSE "
        "gizlilik kapsamındadır).",
        width_in=6.40,
    )

    add_h2(doc, "B", "600 Saniyelik Karşı-Dengeli Kararlılık ve D&G Sonuçları")
    add_p(
        doc,
        "Faz 6'da tek koşulu bir 600 sn ölçümünde gözlenen 26,08 FPS düşüşü silinmeden korunmuş; kök-neden analizinde "
        "yavaşlamanın D&G modülü yüklenmeden 430 sn önce (t = 0–30 sn) başladığı görülmüştür. Faz 6.1'de sabit duvar-saati "
        "dilimleri ve karşı-dengeli A↔B sıralamasıyla (Tablo IV, Şekil 5(c–d)) Faz 5.2 (fd3de50) ile Faz 6 (6ddf00b) "
        "karşılaştırılmıştır. Üç 600 sn çiftte (common-long) Faz 6 ortalama 51,24 FPS (p95: 23,3 ms) ile Faz 5.2'yi "
        "(47,25 FPS, p95: 39,4 ms) yakalamış veya geçmiş (bütçe GEÇTİ; Çift 2'de referansın 41,75 FPS'e düşmesi entegre "
        "dizüstü ısıl/güç değişkenliğini göstermiştir). Sabit Dengeli 600 sn çiftleri 56,89–56,95 FPS vermiş, son 271 sn'de "
        "WebGL kaynakları (571 geometri, 170 doku, 63 program) tamamen sabit kalmıştır. 185 sn Chrome iz denetimi (~5,28M "
        "olay) Faz 5.2 ile Faz 6'nın birebir örtüştüğünü (DrawFrame: 9.440 vs. 9.469; DroppedFrame: 473 vs. 471; izleme "
        "ek yükü %0,4–1,6) doğrulamıştır.",
    )
    add_p(
        doc,
        "Konsolide D&G sonuçlarında (Tablo IV) 155/155 otomatik test, 14/14 sentetik telemetri hatası, masaüstü/mobil/IWER "
        "XR regresyonları ve 3 turlu üretim stresi 0 hatayla geçmiştir. Model TCP farkları UR10e için 5,09×10⁻¹³ mm, "
        "Kawasaki için 5,44×10⁻¹³ mm (tolerans 0,001 mm) bulunmuştur. 76/76 GLB geçerli ve 94 muayene bacağı gövdeden "
        "≥171 mm (R1) / ≥201 mm (R2) uzaklıkta geçmiş; ancak otobüs gövdesi hi→vr kademesinde 156,90 mm (ters 0,52 mm) "
        "yönlü sapma kaydedilmiştir. Kablo zinciri dar-faz BVH denetimi 22 pozun tamamında katlı ağ kesişimi saptamış; "
        "CPU–GLSL köşe farkı Intel Arc'ta 0,00812 mm (≤0,01 mm), SwiftShader'da 0,05513 mm ölçülerek 22/22 sınıf uyumu "
        "sağlanmış ancak fiziksel açıklık dürüstçe INCONCLUSIVE olarak bırakılmıştır. AI Asistanı 26/26 iki dilli vakada "
        "%100 olgusal eşleşme, 6/6 alıntı, 10/10 izinli eylem, 4/4 güvenlik engeli ve 0,26 ms medyan gecikme elde etmiştir.",
    )

    add_table(
        doc,
        "IV",
        "Karşı-Dengeli Faz 6.1 Kararlılık Ölçümleri ve Konsolide D&G Sonuçları",
        ["Değerlendirme Alanı / Senaryo", "Ölçülen Nicel Sonuç", "Karar / Kapsam Sınırı"],
        [
            ["Ortak 600 s (3 Çift A↔B, 1080p)", "Faz 5.2: 47,25 FPS (p95 39,4 ms) vs **Faz 6: 51,24 FPS (p95 23,3 ms)**", "**GEÇTİ** (Özgün 26,08 FPS korundu)"],
            ["Ortak 216 s (1080p / 2250×958)", "1080p: 46,87→**49,97 FPS**; 2250×958: 45,71→**46,43 FPS**", "**GEÇTİ** (2×2 karşı-dengeli çift)"],
            ["Sabit Dengeli 600 s & Tam D&G 600 s", "Dengeli: **56,89–56,95 FPS** (>100 ms: 11–12); 13 adım D&G: **49,38 FPS**", "**GEÇTİ** (571 geo/170 doku sabit)"],
            ["Otomatik Testler & Sentetik Telemetri", "**155/155** test (99 Jest, 8 API, 48 betik) + **14/14** sentetik hata", "**GEÇTİ** (Fiziksel robot ENGELLİ)"],
            ["Model TCP & 76 GLB / Kablo Zinciri", "TCP ≤**5,44×10⁻¹³ mm**; otobüs hi→vr 156,90 mm; GLSL **0,00812 mm**", "TCP GEÇTİ; Kablo **INCONCLUSIVE**"],
            ["İki Dilli AI Asistanı (26 Vaka)", "**26/26** olgusal, 4/4 güvenlik engeli, %0 uydurma, **0,26 ms** medyan", "Çevrimdışı GEÇTİ; Canlı LLM **BEKLİYOR**"],
            ["D&G Kapsamı & Tarayıcı / WebXR", "12/12 eşlendi, **10/12** doğrulama geçti; Masaüstü/Mobil/IWER 0 hata", "React #185 **AÇIK**; El ile kabul **BEKLİYOR**"],
        ],
        col_widths=[1.95, 3.15, 2.00],
    )

    add_full_figure(
        doc,
        "tr_fig5_perf_stability.png",
        5,
        "Intel Arc 140V donanımında GPU kurtarma ve 600 sn karşı-dengeli kararlılık bulguları: (a) Aşama 1→2 FPS ve "
        "p95 kurtarma; (b) tek-değişken A/B GPU izolasyonu; (c) 600 sn Faz 5.2 vs. Faz 6 ham CSV FPS zaman serisi; "
        "(d) 600 sn p95 kare süresi ve geç oturum kaynak sabitliği.",
        width_in=5.85,
    )

    # ---------------- VII. TARTIŞMA VE KISITLAMALAR ----------------
    add_h1(doc, "VII", "Tartışma ve Kısıtlamalar")
    add_p(
        doc,
        "Bulgular, entegre dizüstü GPU'larda dahi karmaşık çok hücreli 3B endüstriyel dijital ikizlerin ışık sayısı, "
        "Clearcoat maliyeti, dinamik doku mipmap üretimi ve çizim çağrıları sistematik olarak izole edildiğinde 60 Hz "
        "ekran hızına yakın (~56–60 FPS) çalışabildiğini göstermektedir. Ancak geçerlilik sınırları açıkça belirtilmelidir: "
        "(1) tüm donanım GPU ölçümleri tek bir Intel Arc 140V dizüstü bilgisayarında alınmış, Windows CIM sayaç erişimi "
        "olmadığından donanım saat/sıcaklık doğrudan kaydedilememiştir; (2) Atlas hesabı tekil _id:\"latest\" sunduğu "
        "için üretim geçmiş arşivi engellidir; (3) fiziksel UR10e/Kawasaki canlı saat eşzamanlaması, fiziksel TCP "
        "kalibrasyonu, yetkili STEP CAD tolerans eşleştirmesi ve fiziksel Meta Quest başlık ölçümleri henüz yapılmamıştır "
        "(mevcut XR kanıtı IWER emülatörüdür); (4) AI Asistanında canlı yerel/bulut LLM çıkarımı beklemededir; (5) "
        "664dd74 revizyonunda bir kez kaydedilen React #185 hatası 3 turlu üretim stresinde yeniden üretilemediği için "
        "açık bırakılmış; ve (6) son kullanıcı cihazında el ile sürüm kabulü henüz tamamlanmamıştır.",
    )

    # ---------------- VIII. SONUÇ VE GELECEK ÇALIŞMALAR ----------------
    add_h1(doc, "VIII", "Sonuç ve Gelecek Çalışmalar")
    add_p(
        doc,
        "Bu bildiride, robotik çalışma hücreleri için tarayıcı tabanlı 3B izleme, uzamsal mühendislik, kaynak zamanlı "
        "tekrar oynatma, çevrimdışı belirlenimci AI asistanı ve revizyona bağlı D&G yeteneklerini birleştiren MATISSE "
        "IFARLAB-EDIH İzleme Aracı sunulmuştur. Tek-değişkenli A/B GPU izolasyonu ile elde edilen 11,4× masaüstü ve "
        "62× X-Ray kurtarması, 155/155 otomatik test, 26/26 AI değerlendirme başarısı ve 600 sn karşı-dengeli bütçe "
        "onayı (51,24 vs. 47,25 FPS), açık fiziksel doğrulama sınırlarıyla birlikte tekrarlanabilir kanıta bağlanmıştır. "
        "Gelecek çalışmalar; saha robot telemetri ve lazer TCP kalibrasyonunu, zaman serisi MongoDB arşiv entegrasyonunu, "
        "yetkili STEP–GLB kablo zinciri incelemesini, fiziksel Meta Quest 3 oturum ölçümlerini, yerel Ollama/bulut LLM "
        "A/B kıyaslamasını ve el ile sürüm kabulünü kapsamaktadır.",
    )

    # ---------------- BİLGİLENDİRME ----------------
    add_h1(doc, "", "Bilgilendirme")
    add_p(
        doc,
        "[Ufuk Avrupa / Chips JU MATISSE Projesi (Hibe Anlaşması No: 101140216) ve kurumsal/endüstriyel ortak "
        "destek bildirimleri gönderim öncesi yazarlarca kesinleştirilecektir.] Otobüs gövdesi muayene hücresi kaynak "
        "CAD dosyaları ve türetilmiş ağları gizlilik anlaşmasına, depo kabuğu ise Fab Standart Lisansına tabidir. "
        "Yapay Zekâ Beyanı: IEEE yayın ilkeleri uyarınca metin taslağı, şekil betikleme ve kanıt çapraz doğrulamasında "
        "üretken yapay zekâ araçlarından yararlanılmış olup tüm deneysel ölçümler, kodlar, kaynaklar ve bilimsel "
        "sorumluluk insan yazarlara aittir.",
        first_indent=0.14,
        size_pt=8.3,
    )

    # ---------------- KAYNAKLAR ----------------
    add_h1(doc, "", "Kaynaklar")
    refs = [
        "[1] M. Grieves ve J. Vickers, \"Digital twin: Mitigating unpredictable, undesirable emergent behavior in complex systems,\" Transdisciplinary Perspectives on Complex Systems, Springer, 2017, ss. 85–113, doi: 10.1007/978-3-319-38756-7_4.",
        "[2] F. Tao, H. Zhang, A. Liu ve A. Y. C. Nee, \"Digital twin in industry: State-of-the-art,\" IEEE Trans. Ind. Informat., c. 15, s. 4, ss. 2405–2415, Nis. 2019, doi: 10.1109/TII.2018.2873186.",
        "[3] W. Kritzinger, M. Karner, G. Traar, J. Henjes ve W. Sihn, \"Digital twin in manufacturing: A categorical literature review and classification,\" IFAC-PapersOnLine, c. 51, s. 11, ss. 1016–1022, 2018, doi: 10.1016/j.ifacol.2018.08.474.",
        "[4] A. Rasheed, O. San ve T. Kvamsdal, \"Digital twin: Values, challenges and enablers from a modeling perspective,\" IEEE Access, c. 8, ss. 21980–22012, 2020, doi: 10.1109/ACCESS.2020.2970143.",
        "[5] Automation Systems and Integration—Digital Twin Framework for Manufacturing—Part 1, ISO Standard 23247-1:2021, Eki. 2021.",
        "[6] IEEE Standard for System, Software, and Hardware Verification and Validation, IEEE Std 1012-2016, Eyl. 2017, doi: 10.1109/IEEESTD.2017.8055462.",
        "[7] Systems and Software Engineering—System Life Cycle Processes, ISO/IEC/IEEE Standard 15288:2023, May. 2023.",
        "[8] Standard for Models and Simulations, NASA Technical Standard NASA-STD-7009B, Nis. 2024.",
        "[9] A. Bucaioni, R. Eramo, L. Berardinelli, H. Bruneliere, B. Combemale, D. E. Khelladi, V. Muttillo, A. Sadovykh ve M. Wimmer, \"Multi-partner project: A model-driven engineering framework for federated digital twins of industrial systems (MATISSE),\" Proc. DATE, 2025, doi: 10.23919/DATE64628.2025.10993046.",
        "[10] L. Berardinelli, V. Muttillo, H. Bruneliere, R. Eramo, A. Bucaioni, B. Combemale vd., \"Barriers and enablers for traceability and federation in model-based digital twin engineering,\" Inf. Softw. Technol., c. 199, 108230, 2026, doi: 10.1016/j.infsof.2026.108230.",
        "[11] G. Shao ve M. Helu, \"Framework for a digital twin in manufacturing: Scope and requirements,\" Manuf. Lett., c. 24, ss. 105–107, 2020, doi: 10.1016/j.mfglet.2020.04.003.",
        "[12] S. Macenski, T. Foote, B. Gerkey, C. Lalancette ve W. Woodall, \"Robot Operating System 2: Design, architecture, and uses in the wild,\" Sci. Robot., c. 7, s. 66, eabm6074, 2022, doi: 10.1126/scirobotics.abm6074.",
        "[13] N. Koenig ve A. Howard, \"Design and use paradigms for Gazebo, an open-source multi-robot simulator,\" Proc. IEEE/RSJ IROS, 2004, ss. 2149–2154, doi: 10.1109/IROS.2004.1389727.",
        "[14] A. Fuller, Z. Fan, C. Day ve C. Barlow, \"Digital twin: Enabling technologies, challenges and open research,\" IEEE Access, c. 8, ss. 108952–108971, 2020, doi: 10.1109/ACCESS.2020.2998358.",
        "[15] Foxglove Technologies, \"Foxglove 3D visualization and playback documentation,\" [Çevrimiçi]. Erişim: https://docs.foxglove.dev/docs/visualization/playback",
        "[16] P. Lewis vd., \"Retrieval-augmented generation for knowledge-intensive NLP tasks,\" Adv. Neural Inf. Process. Syst. (NeurIPS), c. 33, ss. 9459–9474, 2020, doi: 10.48550/arXiv.2005.11401.",
        "[17] S. Robertson ve H. Zaragoza, \"The probabilistic relevance framework: BM25 and beyond,\" Found. Trends Inf. Retr., c. 3, s. 4, ss. 333–389, 2009, doi: 10.1561/1500000019.",
        "[18] Standard for Verification and Validation in Computational Solid Mechanics, ASME V&V 10-2019 (R2025); ASME V&V 20-2009 (R2021).",
        "[19] Khronos Group, \"WebGL 2.0 & glTF 2.0 / KHR_draco_mesh_compression Specifications,\" [Çevrimiçi]. Erişim: https://registry.khronos.org/",
        "[20] W3C Immersive Web Working Group, \"WebXR Device API,\" [Çevrimiçi]. Erişim: https://www.w3.org/TR/webxr/",
    ]
    for ref in refs:
        pr = doc.add_paragraph()
        pr.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        pf = pr.paragraph_format
        pf.left_indent = Inches(0.22)
        pf.first_line_indent = Inches(-0.22)
        pf.space_before = Pt(0)
        pf.space_after = Pt(0.8)
        pf.line_spacing = 0.98
        rr = pr.add_run(ref)
        rr.font.name = "Times New Roman"
        rr.font.size = Pt(7.0)
        rr.font.color.rgb = BODY_TEXT

    doc.save(OUT_DOCX)
    print(f"Saved {OUT_DOCX} ({os.path.getsize(OUT_DOCX) // 1024} KB)")


if __name__ == "__main__":
    build_document()

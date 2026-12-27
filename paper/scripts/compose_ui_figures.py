import os
from PIL import Image, ImageDraw, ImageFont

ROOT = r"c:\Users\burak\Desktop\esogu\ESOGU-MonitoringTool"
RAW = os.path.join(ROOT, "paper", "figures", "raw")
STAGE2 = os.path.join(ROOT, "artifacts", "platform-phase-5.1", "stage2-screenshots")
OUT = os.path.join(ROOT, "paper", "figures")
os.makedirs(OUT, exist_ok=True)


def get_font(size, bold=False):
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\calibrib.ttf" if bold else r"C:\Windows\Fonts\calibri.ttf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_cover(im, target_w, target_h):
    # Preserve full image via high-quality Lanczos resize fitting exact aspect or slight clean pad
    src_ratio = im.width / im.height
    dst_ratio = target_w / target_h
    if abs(src_ratio - dst_ratio) < 0.03:
        return im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    # Fit inside with crisp white background
    scale = min(target_w / im.width, target_h / im.height)
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (target_w, target_h), (248, 250, 252))
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2))
    return canvas


def compose_grid(panels, out_name, cols=2, cell_w=1160, cell_h=652, pad=28, cap_h=52):
    rows = (len(panels) + cols - 1) // cols
    total_w = pad + cols * (cell_w + pad)
    total_h = pad + rows * (cell_h + cap_h + pad)
    canvas = Image.new("RGB", (total_w, total_h), (255, 255, 255))
    draw = ImageDraw.Draw(canvas)
    font_bold = get_font(26, bold=True)
    font_reg = get_font(25, bold=False)

    for idx, (img_path, tag, caption) in enumerate(panels):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * (cell_w + pad)
        y0 = pad + r * (cell_h + cap_h + pad)
        im = Image.open(img_path).convert("RGB")
        fitted = fit_cover(im, cell_w, cell_h)
        canvas.paste(fitted, (x0, y0))
        # Crisp 2px slate frame around screenshot
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + cell_h - 1], outline=(203, 213, 225), width=2)
        # Centered sub-caption below image
        tag_text = f"{tag} "
        tb = draw.textbbox((0, 0), tag_text, font=font_bold)
        cb = draw.textbbox((0, 0), caption, font=font_reg)
        tw = tb[2] - tb[0]
        cw = cb[2] - cb[0]
        tx = x0 + (cell_w - (tw + cw)) // 2
        ty = y0 + cell_h + 11
        draw.text((tx, ty), tag_text, fill=(21, 76, 121), font=font_bold)
        draw.text((tx + tw, ty), caption, fill=(30, 41, 59), font=font_reg)

    out_path = os.path.join(OUT, out_name)
    canvas.save(out_path, "PNG", optimize=True)
    print(f"Saved {out_name}: {canvas.size[0]}x{canvas.size[1]} ({os.path.getsize(out_path)//1024} KB)")


# English IEEE Access Fig. 8: Factory, Live Monitoring, Map/Assets & Spatial X-Ray
compose_grid(
    [
        (os.path.join(STAGE2, "balanced-overview.png"), "(a)", "Factory Hall Overview (4K Balanced PBR Render)"),
        (os.path.join(RAW, "ui_monitoring_panel_en.png"), "(b)", "Robot Monitoring Telemetry & 2D Camera Previews"),
        (os.path.join(RAW, "ui_factory_map_en.png"), "(c)", "Interactive SVG Factory Map (6 Cells, 24 Assets)"),
        (os.path.join(STAGE2, "balanced-xray.png"), "(d)", "Spatial Engineering View (Reversible X-Ray & Section)"),
    ],
    "fig8_ui_factory_spatial_en.png",
    cols=2,
    cell_w=1160,
    cell_h=652,
)

# English IEEE Access Fig. 9: History Replay/Analytics & Bilingual Evidence-Grounded Copilot
compose_grid(
    [
        (os.path.join(RAW, "ui_history_analytics_en.png"), "(a)", "Source-Time Replay Timeline, Joint Analytics & TCP"),
        (os.path.join(RAW, "ui_copilot_en.png"), "(b)", "Industrial AI Copilot (EN): UNAVAILABLE & Action"),
        (os.path.join(RAW, "ui_copilot_tr.png"), "(c)", "Bilingual Copilot (TR): DOCUMENTATION & Citations"),
        (os.path.join(RAW, "ui_copilot_reports_en.png"), "(d)", "Local Deterministic Engineering Report Generator"),
    ],
    "fig9_ui_history_copilot_en.png",
    cols=2,
    cell_w=1160,
    cell_h=652,
)

# English IEEE Access Fig. 10: Standalone Revision-Scoped V&V Center (/vv/)
compose_grid(
    [
        (os.path.join(RAW, "ui_vv_overview_en.png"), "(a)", "V&V Release Assessment Overview (REV-PHASE6)"),
        (os.path.join(RAW, "ui_vv_traceability_en.png"), "(b)", "Revision-Linked Traceability Matrix & Evidence IDs"),
    ],
    "fig10_ui_vv_center_en.png",
    cols=2,
    cell_w=1160,
    cell_h=696,
)

# Turkish IEEE Conference Paper Fig. 4: Paired 2x2 Real UI Captures
compose_grid(
    [
        (os.path.join(STAGE2, "balanced-overview.png"), "(a)", "3B Fabrika Salonu ve İzleme İstasyonu (4K Dengeli)"),
        (os.path.join(STAGE2, "balanced-xray.png"), "(b)", "Uzamsal Mühendislik (X-Ray ve Kesit Düzlemi)"),
        (os.path.join(RAW, "ui_copilot_tr.png"), "(c)", "Türkçe Dijital İkiz Asistanı ve Kanıt Kartı"),
        (os.path.join(RAW, "ui_vv_traceability_tr.png"), "(d)", "Revizyon Bağlı D&G Merkezi İzlenebilirlik Matrisi (/vv/)"),
    ],
    "tr_fig4_ui_captures.png",
    cols=2,
    cell_w=1160,
    cell_h=652,
)

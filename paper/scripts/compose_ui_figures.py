import os
from PIL import Image, ImageDraw, ImageFont

ROOT = r"c:\Users\burak\Desktop\esogu\ESOGU-MonitoringTool"
RAW = os.path.join(ROOT, "paper", "figures", "raw")
STAGE2 = os.path.join(ROOT, "artifacts", "platform-phase-5.1", "stage2-screenshots")
OUT = os.path.join(ROOT, "paper", "figures")
os.makedirs(OUT, exist_ok=True)


def get_font(size, bold=False):
    candidates = [
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
    ]
    for c in candidates:
        if os.path.exists(c):
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def fit_panel(im, target_w, target_h):
    src_ratio = im.width / im.height
    dst_ratio = target_w / target_h
    if abs(src_ratio - dst_ratio) < 0.04:
        return im.resize((target_w, target_h), Image.Resampling.LANCZOS)
    scale = min(target_w / im.width, target_h / im.height)
    nw, nh = int(round(im.width * scale)), int(round(im.height * scale))
    resized = im.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGB", (target_w, target_h), (255, 255, 255))
    canvas.paste(resized, ((target_w - nw) // 2, (target_h - nh) // 2))
    return canvas


def compose_grid(panels, out_name, cols=2, cell_w=1180, cell_h=664, pad=24, cap_h=48):
    rows = (len(panels) + cols - 1) // cols
    total_w = pad + cols * (cell_w + pad)
    total_h = pad + rows * (cell_h + cap_h + pad)
    canvas = Image.new("RGB", (total_w, total_h), (255, 255, 255))
    draw = ImageDraw.Draw(canvas)
    font_bold = get_font(25, bold=True)
    font_reg = get_font(24, bold=False)

    for idx, (img_path, tag, caption) in enumerate(panels):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * (cell_w + pad)
        y0 = pad + r * (cell_h + cap_h + pad)
        im = Image.open(img_path).convert("RGB")
        fitted = fit_panel(im, cell_w, cell_h)
        canvas.paste(fitted, (x0, y0))
        # Crisp monochrome IEEE black 2px frame around each panel
        draw.rectangle([x0, y0, x0 + cell_w - 1, y0 + cell_h - 1], outline=(34, 34, 34), width=2)
        tag_text = f"{tag} "
        tb = draw.textbbox((0, 0), tag_text, font=font_bold)
        cb = draw.textbbox((0, 0), caption, font=font_reg)
        tw = tb[2] - tb[0]
        cw = cb[2] - cb[0]
        tx = x0 + (cell_w - (tw + cw)) // 2
        ty = y0 + cell_h + 10
        draw.text((tx, ty), tag_text, fill=(0, 0, 0), font=font_bold)
        draw.text((tx + tw, ty), caption, fill=(17, 17, 17), font=font_reg)

    out_path = os.path.join(OUT, out_name)
    canvas.save(out_path, "PNG", optimize=True)
    print(f"Saved {out_name}: {canvas.size[0]}x{canvas.size[1]} ({os.path.getsize(out_path)//1024} KB)")


# English IEEE Access Fig. 8: Four Distinct Multi-Angle 3D Digital Twin Views
compose_grid(
    [
        (os.path.join(RAW, "dt_monitoring_closeup.png"), "(a)", "Live Monitoring Cell (UR10e + Kawasaki AGV, Live SSE)"),
        (os.path.join(RAW, "dt_bus_inspection_closeup.png"), "(b)", "Bus-Body Inspection Cell (Dual 5-Axis Gantries R1 & R2)"),
        (os.path.join(RAW, "dt_demo_cells_closeup.png"), "(c)", "Collaborative Demo Workcells (Door Assembly & Pick/Place)"),
        (os.path.join(RAW, "dt_factory_isometric.png"), "(d)", "Isometric Full-Factory Layout (6 Workcells, 24 Assets)"),
    ],
    "fig8_ui_factory_spatial_en.png",
    cols=2,
)

# English IEEE Access Fig. 9: Spatial Engineering, Live Diagnostics, 3D TCP Replay & Analytics
compose_grid(
    [
        (os.path.join(STAGE2, "balanced-xray.png"), "(a)", "Spatial Engineering View (Reversible X-Ray & Section)"),
        (os.path.join(RAW, "dt_diagnostics_live.png"), "(b)", "Live Performance Diagnostics (FPS, Draws, Startup Marks)"),
        (os.path.join(RAW, "dt_history_tcp_closeup.png"), "(c)", "Source-Time Replay Timeline & 3D Model-Derived TCP Path"),
        (os.path.join(RAW, "ui_history_analytics_en.png"), "(d)", "Synchronized Multi-Joint Analytics (J1–J4) & Gap Handling"),
    ],
    "fig9_ui_history_copilot_en.png",
    cols=2,
)

# English IEEE Access Fig. 10: Evidence-Grounded Bilingual AI Copilot & Standalone V&V Center
compose_grid(
    [
        (os.path.join(RAW, "ui_copilot_en.png"), "(a)", "Industrial AI Copilot (EN): UNAVAILABLE Archive & Action"),
        (os.path.join(RAW, "ui_copilot_tr.png"), "(b)", "Bilingual Copilot (TR): DOCUMENTATION & Citations"),
        (os.path.join(RAW, "ui_vv_overview_en.png"), "(c)", "Standalone V&V Center (/vv/): Release Assessment Overview"),
        (os.path.join(RAW, "ui_vv_traceability_en.png"), "(d)", "Standalone V&V Center (/vv/): Revision Traceability Matrix"),
    ],
    "fig10_ui_vv_center_en.png",
    cols=2,
)

# Turkish IEEE Conference Paper Fig. 4: Four Distinct Multi-Angle & Governance Captures
compose_grid(
    [
        (os.path.join(RAW, "dt_monitoring_closeup.png"), "(a)", "Canlı İzleme Hücresi (UR10e + Kawasaki AGV, Canlı SSE)"),
        (os.path.join(RAW, "dt_bus_inspection_closeup.png"), "(b)", "Otobüs Gövdesi Muayene Hücresi (5 Eksenli R1/R2)"),
        (os.path.join(RAW, "dt_history_tcp_closeup.png"), "(c)", "Kaynak Zamanlı Tekrar Oynatma ve 3B Model TCP İzi"),
        (os.path.join(RAW, "ui_vv_traceability_tr.png"), "(d)", "Revizyon Bağlı /vv/ D&G Merkezi İzlenebilirlik Matrisi"),
    ],
    "tr_fig4_ui_captures.png",
    cols=2,
)

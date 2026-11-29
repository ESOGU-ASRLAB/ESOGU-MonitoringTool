"""Build local compact WebP variants from the authored hall maps."""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1] / 'client/public/assets/realism'
TIERS = [('hall-concrete-surface', 512), ('hall-lightmap', 1024)]

for stem, size in TIERS:
    with Image.open(ROOT / f'{stem}.webp') as authored:
        compact = authored.convert('RGB').resize((size, size), Image.Resampling.LANCZOS)
        compact.save(ROOT / f'{stem}-{size}.webp', lossless=True, method=6)

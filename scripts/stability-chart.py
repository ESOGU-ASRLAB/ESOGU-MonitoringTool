"""Render the reviewed stability CSV samples as a local PNG."""

import csv
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def read_series(filename):
    with Path(filename).open(encoding="utf-8", newline="") as source:
        return [row for row in csv.DictReader(source) if float(row["durationMs"]) >= 999]


def typeface(size):
    try:
        return ImageFont.truetype("arial.ttf", size)
    except OSError:
        return ImageFont.load_default(size)


def render(title, reference, candidate, destination):
    image = Image.new("RGB", (1200, 850), "#f8fafc")
    draw = ImageDraw.Draw(image)
    large, text, small = typeface(28), typeface(18), typeface(14)
    draw.text((75, 36), title, font=large, fill="#0f172a")
    colors = ("#145da0", "#a4431c")
    for index, (label, color) in enumerate(zip(("Faz 5.2", "Faz 6"), colors)):
        x = 80 + index * 130
        draw.line((x, 93, x + 25, 93), fill=color, width=4)
        draw.text((x + 34, 81), label, font=text, fill="#0f172a")
    left, right = 85, 1160
    seconds = max(len(reference), len(candidate)) - 1
    for index, (key, label, max_value) in enumerate([
        ("fps", "Render döngüsü (FPS)", 64),
        ("p95", "Kare süresi p95 (ms)", 250),
        ("dpr", "Gerçek çizim DPR", 2.05),
    ]):
        top = 128 + index * 230
        bottom = top + 174
        draw.text((left, top - 23), label, font=small, fill="#0f172a")
        for grid in range(5):
            y = bottom - (bottom - top) * grid / 4
            value = max_value * grid / 4
            draw.line((left, y, right, y), fill="#dbe3ed", width=1)
            draw.text((left - 11, y), f"{value:.3g}", fill="#465568", font=small, anchor="rm")
        for label_seconds in range(0, seconds + 1, 60):
            x = left + (right - left) * label_seconds / seconds
            draw.line((x, top, x, bottom), fill="#dbe3ed", width=1)
            draw.text((x, bottom + 6), str(label_seconds), fill="#465568", font=small, anchor="mt")
        for values, color in zip((reference, candidate), colors):
            prior = None
            for row in values:
                raw = row[key]
                if not raw:
                    prior = None
                    continue
                value = float(raw)
                x = left + (right - left) * int(row["second"]) / seconds
                y = bottom - (bottom - top) * min(value, max_value) / max_value
                point = (x, y)
                if prior:
                    draw.line((*prior, *point), fill=color, width=2)
                if value > max_value:
                    draw.ellipse((x - 2, top - 2, x + 2, top + 2), fill=color)
                prior = point
    draw.text((left, 822), "Ölçüm başlangıcından itibaren saniye · Üst sınırı aşan değerler noktayla işaretli.", font=small, fill="#465568")
    image.save(destination)


if __name__ == "__main__":
    caption, reference_csv, candidate_csv, png = sys.argv[1:]
    render(caption, read_series(reference_csv), read_series(candidate_csv), png)

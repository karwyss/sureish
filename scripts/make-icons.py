"""Draws the app icons (paper, baseline, brick range band, two ink handles). Run once, commit the PNGs."""
from PIL import Image, ImageDraw

PAPER, INK, BRICK = "#f3eee2", "#1b2430", "#b5452b"


def icon(size: int, safe: float) -> Image.Image:
    img = Image.new("RGB", (size, size), PAPER)
    d = ImageDraw.Draw(img)
    pad = size * (1 - safe) / 2
    s = size * safe
    x = lambda f: pad + s * f
    y = lambda f: pad + s * f
    d.line([(x(0.12), y(0.69)), (x(0.88), y(0.69))], fill=INK, width=max(2, round(s * 0.047)))
    d.rectangle([x(0.31), y(0.47), x(0.72), y(0.69)], outline=BRICK, width=max(2, round(s * 0.047)))
    for fx in (0.31, 0.72):
        d.rectangle([x(fx) - s * 0.04, y(0.34), x(fx) + s * 0.04, y(0.81)], fill=INK)
    return img


for name, size, safe in [("icon-192.png", 192, 1.0), ("icon-512.png", 512, 1.0), ("icon-maskable-512.png", 512, 0.8), ("apple-touch-icon.png", 180, 1.0)]:
    icon(size, safe).save(f"public/{name}")
    print("wrote", name)

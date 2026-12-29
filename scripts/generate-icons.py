from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"


def make_icon(size: int) -> Image.Image:
    image = Image.new("RGB", (size, size), "#b85c38")
    draw = ImageDraw.Draw(image)

    def box(x0: float, y0: float, x1: float, y1: float) -> tuple[int, int, int, int]:
        return (round(x0 * size), round(y0 * size), round(x1 * size), round(y1 * size))

    draw.rounded_rectangle(box(0.22, 0.46, 0.78, 0.54), radius=round(0.04 * size), fill="#fffdf9")
    draw.rounded_rectangle(box(0.14, 0.30, 0.27, 0.70), radius=round(0.06 * size), fill="#fffdf9")
    draw.rounded_rectangle(box(0.73, 0.30, 0.86, 0.70), radius=round(0.06 * size), fill="#fffdf9")
    draw.rounded_rectangle(box(0.07, 0.39, 0.15, 0.61), radius=round(0.03 * size), fill="#f1dfce")
    draw.rounded_rectangle(box(0.85, 0.39, 0.93, 0.61), radius=round(0.03 * size), fill="#f1dfce")
    return image


def main() -> None:
    OUT.mkdir(exist_ok=True)
    for filename, size in (
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ):
        make_icon(size).save(OUT / filename, format="PNG")


if __name__ == "__main__":
    main()

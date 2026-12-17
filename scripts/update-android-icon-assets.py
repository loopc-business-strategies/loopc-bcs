"""Update Android splash + adaptive background assets to LoopC BCS black icon."""
from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(r"c:\Users\USER\Desktop\ops-dashboard")
MASTER = ROOT / "mobile" / "store" / "brand-icon" / "loopc-bcs-1024.png"
RES = ROOT / "mobile" / "android" / "app" / "src" / "main" / "res"

# Splash logo drawable densities (approx dp→px for ~288dp logo area; use contain-friendly sizes)
SPLASH = {
    "drawable-mdpi": 200,
    "drawable-hdpi": 300,
    "drawable-xhdpi": 400,
    "drawable-xxhdpi": 600,
    "drawable-xxxhdpi": 800,
}

# Adaptive background mipmaps (solid black)
BG_MIPMAPS = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def crush(img: Image.Image, threshold: int = 12) -> Image.Image:
    out = img.convert("RGB")
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r < threshold and g < threshold and b < threshold:
                px[x, y] = (0, 0, 0)
    return out


def main() -> None:
    master = crush(Image.open(MASTER))

    for folder, size in SPLASH.items():
        d = RES / folder
        d.mkdir(parents=True, exist_ok=True)
        out = crush(master.resize((size, size), Image.Resampling.LANCZOS))
        # Transparent black for splash animated icon? Expo uses opaque logo on colored bg.
        # Keep RGB black background so logo matches brand splash.
        path = d / "splashscreen_logo.png"
        out.save(path, "PNG", optimize=True)
        print(f"splash {path} {out.size}")

    for folder, size in BG_MIPMAPS.items():
        d = RES / folder
        if not d.exists():
            continue
        black = Image.new("RGB", (size, size), (3, 3, 3))
        # Prefer PNG overwrite; remove stale webp if present so build picks PNG
        webp = d / "ic_launcher_background.webp"
        png = d / "ic_launcher_background.png"
        black.save(png, "PNG")
        if webp.exists():
            webp.unlink()
        print(f"bg {png} {size}x{size}")

    # Also ensure foreground mipmaps exist as PNG (already written by generate script)
    print("android asset update done")


if __name__ == "__main__":
    main()

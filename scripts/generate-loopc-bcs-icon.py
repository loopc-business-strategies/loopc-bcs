"""Generate LoopC BCS app icon assets from the official reference image.

Pads the mark into a safe zone so Android/iOS rounded masks do not clip letterforms.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

REF = Path(
    r"C:\Users\USER\.cursor\projects\c-Users-USER-Desktop-ops-dashboard\assets"
    r"\WhatsApp_Image_2026-12-16_at_2.14.55_PM-9e6a50d0-5145-45c7-bef4-aaef9291f446.jpg"
)
ROOT = Path(r"c:\Users\USER\Desktop\ops-dashboard")
OUT_BRAND = ROOT / "mobile" / "store" / "brand-icon"
OUT_ASSETS = ROOT / "mobile" / "assets" / "images"
OUT_MIPMAP = ROOT / "mobile" / "android" / "app" / "src" / "main" / "res"

SIZES = [1024, 512, 256, 192, 180, 152, 144, 128, 96, 48]

# Content fraction of canvas (rest is black padding). Android squircles clip more than 66%.
SAFE_ZONE = 0.52
ADAPTIVE_SAFE_ZONE = 0.48

MIPMAPS = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def crush_near_black(img: Image.Image, threshold: int = 12) -> Image.Image:
    out = img.convert("RGB")
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r < threshold and g < threshold and b < threshold:
                px[x, y] = (0, 0, 0)
    return out


def black_to_transparent(img: Image.Image, threshold: int = 10) -> Image.Image:
    rgba = img.convert("RGBA")
    datas = list(rgba.getdata())
    new = []
    for r, g, b, a in datas:
        if r < threshold and g < threshold and b < threshold:
            new.append((0, 0, 0, 0))
        else:
            new.append((r, g, b, 255))
    rgba.putdata(new)
    return rgba


def content_bbox_rgb(img: Image.Image, threshold: int = 20) -> tuple[int, int, int, int]:
    a = img.convert("RGB")
    px = a.load()
    w, h = a.size
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r > threshold or g > threshold or b > threshold:
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y
    if max_x < 0:
        raise SystemExit("No logo content found")
    return min_x, min_y, max_x + 1, max_y + 1


def fit_on_canvas(
    cropped: Image.Image,
    canvas: int,
    safe_frac: float,
    *,
    transparent: bool,
) -> Image.Image:
    """Scale cropped mark into safe_frac of canvas, centered."""
    mode = "RGBA" if transparent else "RGB"
    bg = (0, 0, 0, 0) if transparent else (0, 0, 0)
    out = Image.new(mode, (canvas, canvas), bg)
    safe = max(1, int(canvas * safe_frac))
    cw, ch = cropped.size
    scale = min(safe / cw, safe / ch)
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (canvas - nw) // 2
    oy = (canvas - nh) // 2
    if transparent:
        if resized.mode != "RGBA":
            resized = resized.convert("RGBA")
        out.paste(resized, (ox, oy), resized)
    else:
        out.paste(resized.convert("RGB"), (ox, oy))
    return out if not transparent else out


def resize_clean(master: Image.Image, size: int) -> Image.Image:
    out = master.resize((size, size), Image.Resampling.LANCZOS)
    return crush_near_black(out, threshold=12)


def main() -> None:
    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    OUT_ASSETS.mkdir(parents=True, exist_ok=True)

    src = Image.open(REF).convert("RGB")
    assert src.size == (1024, 1024), f"Expected 1024x1024, got {src.size}"
    raw = crush_near_black(src, threshold=8)

    bbox = content_bbox_rgb(raw)
    cropped_rgb = raw.crop(bbox)
    # Padded master for launcher / splash / iOS (black plate, mark inset)
    master = fit_on_canvas(cropped_rgb, 1024, SAFE_ZONE, transparent=False)
    master = crush_near_black(master, threshold=8)

    cropped_rgba = black_to_transparent(raw).crop(bbox)

    for s in SIZES:
        img = master if s == 1024 else resize_clean(master, s)
        path = OUT_BRAND / f"loopc-bcs-{s}.png"
        img.save(path, "PNG", optimize=True)
        print(f"wrote {path} {img.size}")

    master.save(OUT_ASSETS / "icon.png", "PNG", optimize=True)
    resize_clean(master, 48).save(OUT_ASSETS / "favicon.png", "PNG", optimize=True)
    # Splash: same padded mark so edges stay clear of device chrome
    master.save(OUT_ASSETS / "splash-icon.png", "PNG", optimize=True)

    Image.new("RGB", (1024, 1024), (0, 0, 0)).save(
        OUT_ASSETS / "android-icon-background.png", "PNG"
    )

    fg = fit_on_canvas(cropped_rgba, 1024, ADAPTIVE_SAFE_ZONE, transparent=True)
    fg.save(OUT_ASSETS / "android-icon-foreground.png", "PNG")

    # Monochrome silhouette from adaptive FG
    mono = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    md = []
    for r, g, b, a in fg.getdata():
        md.append((255, 255, 255, 255) if a > 20 else (0, 0, 0, 0))
    mono.putdata(md)
    mono.save(OUT_ASSETS / "android-icon-monochrome.png", "PNG")

    master.save(OUT_ASSETS / "icon-android.png", "PNG", optimize=True)
    master.save(OUT_ASSETS / "icon-ios.png", "PNG", optimize=True)

    print("assets updated:")
    for name in [
        "icon.png",
        "favicon.png",
        "splash-icon.png",
        "android-icon-background.png",
        "android-icon-foreground.png",
        "android-icon-monochrome.png",
        "icon-android.png",
        "icon-ios.png",
    ]:
        im = Image.open(OUT_ASSETS / name)
        print(f"  {name}: {im.size} {im.mode}")

    if OUT_MIPMAP.exists():
        for folder, size in MIPMAPS.items():
            d = OUT_MIPMAP / folder
            if not d.exists():
                continue
            round_img = resize_clean(master, size)
            fg_d = fit_on_canvas(cropped_rgba, size, ADAPTIVE_SAFE_ZONE, transparent=True)
            for fname in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
                target = d / fname
                if fname == "ic_launcher_foreground.png":
                    fg_d.save(target, "PNG")
                else:
                    round_img.save(target, "PNG", optimize=True)
                print(f"mipmap {folder}/{fname} -> {size}x{size}")

    print("done")


if __name__ == "__main__":
    main()

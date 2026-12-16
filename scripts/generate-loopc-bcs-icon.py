"""Generate LoopC BCS app icon assets from the official reference image."""
from __future__ import annotations

import os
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

# Android mipmap densities (launcher icon px)
MIPMAPS = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}


def crush_near_black(img: Image.Image, threshold: int = 12) -> Image.Image:
    """Force near-black pixels to pure #000000 (no gray fringe)."""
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


def resize_clean(master: Image.Image, size: int) -> Image.Image:
    out = master.resize((size, size), Image.Resampling.LANCZOS)
    return crush_near_black(out, threshold=12)


def main() -> None:
    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    OUT_ASSETS.mkdir(parents=True, exist_ok=True)

    src = Image.open(REF).convert("RGB")
    assert src.size == (1024, 1024), f"Expected 1024x1024, got {src.size}"
    master = crush_near_black(src, threshold=8)

    # Brand export pack
    for s in SIZES:
        img = master if s == 1024 else resize_clean(master, s)
        path = OUT_BRAND / f"loopc-bcs-{s}.png"
        img.save(path, "PNG", optimize=True)
        print(f"wrote {path} {img.size}")

    # Expo / app assets — exact brand mark
    master.save(OUT_ASSETS / "icon.png", "PNG", optimize=True)
    resize_clean(master, 48).save(OUT_ASSETS / "favicon.png", "PNG", optimize=True)
    master.save(OUT_ASSETS / "splash-icon.png", "PNG", optimize=True)

    # Android adaptive background
    Image.new("RGB", (1024, 1024), (0, 0, 0)).save(
        OUT_ASSETS / "android-icon-background.png", "PNG"
    )

    # Adaptive foreground: logo on transparent, scaled into ~66% safe zone
    rgba = black_to_transparent(master)
    bbox = rgba.getbbox()
    if bbox is None:
        raise SystemExit("No non-black content found in reference")
    cropped = rgba.crop(bbox)
    safe = int(1024 * 0.66)
    cw, ch = cropped.size
    scale = min(safe / cw, safe / ch)
    nw, nh = int(cw * scale), int(ch * scale)
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (1024 - nw) // 2
    oy = (1024 - nh) // 2

    fg = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    fg.paste(resized, (ox, oy), resized)
    fg.save(OUT_ASSETS / "android-icon-foreground.png", "PNG")

    # Monochrome (white silhouette) for Android themed icon
    mono = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    md = []
    for r, g, b, a in resized.getdata():
        md.append((255, 255, 255, 255) if a > 20 else (0, 0, 0, 0))
    mimg = Image.new("RGBA", resized.size)
    mimg.putdata(md)
    mono.paste(mimg, (ox, oy), mimg)
    mono.save(OUT_ASSETS / "android-icon-monochrome.png", "PNG")

    # Legacy/compat names some Expo templates use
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

    # Update committed Android mipmaps if present
    if OUT_MIPMAP.exists():
        for folder, size in MIPMAPS.items():
            d = OUT_MIPMAP / folder
            if not d.exists():
                continue
            round_img = resize_clean(master, size)
            for fname in ("ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"):
                target = d / fname
                if fname == "ic_launcher_foreground.png":
                    # transparent FG scaled into safe zone for that density
                    safe_d = int(size * 0.66)
                    sc = min(safe_d / cw, safe_d / ch)
                    nw2, nh2 = max(1, int(cw * sc)), max(1, int(ch * sc))
                    r2 = cropped.resize((nw2, nh2), Image.Resampling.LANCZOS)
                    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
                    layer.paste(r2, ((size - nw2) // 2, (size - nh2) // 2), r2)
                    layer.save(target, "PNG")
                else:
                    round_img.save(target, "PNG", optimize=True)
                print(f"mipmap {folder}/{fname} -> {size}x{size}")

    print("done")


if __name__ == "__main__":
    main()

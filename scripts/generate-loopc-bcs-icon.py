"""Generate LoopC BCS app icon assets from the official BCS brand reference.

Uses the full square composition (metallic waves + BCS + red dot). Adaptive
foreground is inset into Android's safe zone so the squircle mask does not
clip letterforms or the accent dot.
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image

REF = Path(
    r"C:\Users\USER\.grok\agent-host-daemon\projects\c-Users-USER-Desktop-ops-dashboard"
    r"\assets\file_000000008b3c82089ef7f4f47c692557-d819d219-dffc-4e8d-9673-8179e64e2b1f.jpg"
)
# Optional AI recreation (kept as alternate master if present)
GEN = Path(
    r"C:\Users\USER\.grok\agent-host-daemon\projects\c-Users-USER-Desktop-ops-dashboard"
    r"\assets\bcs-app-icon-master.jpg"
)
ROOT = Path(r"c:\Users\USER\Desktop\ops-dashboard")
OUT_BRAND = ROOT / "mobile" / "store" / "brand-icon"
OUT_ASSETS = ROOT / "mobile" / "assets" / "images"
OUT_MIPMAP = ROOT / "mobile" / "android" / "app" / "src" / "main" / "res"

SIZES = [1024, 512, 256, 192, 180, 152, 144, 128, 96, 48]

# Full-bleed square master (OS applies the rounded mask). Adaptive FG is inset.
SAFE_ZONE = 1.0
ADAPTIVE_SAFE_ZONE = 0.72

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


def fit_on_canvas(
    src: Image.Image,
    canvas: int,
    safe_frac: float,
    *,
    transparent: bool,
) -> Image.Image:
    """Scale full artwork into safe_frac of canvas, centered on black/transparent."""
    mode = "RGBA" if transparent else "RGB"
    bg = (0, 0, 0, 0) if transparent else (0, 0, 0)
    out = Image.new(mode, (canvas, canvas), bg)
    safe = max(1, int(canvas * safe_frac))
    resized = src.resize((safe, safe), Image.Resampling.LANCZOS)
    if transparent:
        if resized.mode != "RGBA":
            # Keep dark pixels; only needed for FG paste
            resized = resized.convert("RGBA")
        ox = (canvas - safe) // 2
        oy = (canvas - safe) // 2
        out.paste(resized, (ox, oy), resized)
    else:
        ox = (canvas - safe) // 2
        oy = (canvas - safe) // 2
        out.paste(resized.convert("RGB"), (ox, oy))
    return out


def to_monochrome_silhouette(src: Image.Image, canvas: int, safe_frac: float) -> Image.Image:
    """White alpha silhouette of bright logo + red accent for notification icons."""
    rgb = src.convert("RGB")
    px = rgb.load()
    w, h = rgb.size
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            # White lettering
            if r > 200 and g > 200 and b > 200:
                mp[x, y] = 255
            # Crimson accent dot
            elif r > 180 and g < 80 and b < 100:
                mp[x, y] = 255
    safe = max(1, int(canvas * safe_frac))
    mask_r = mask.resize((safe, safe), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    white = Image.new("RGBA", (safe, safe), (255, 255, 255, 255))
    ox = (canvas - safe) // 2
    oy = (canvas - safe) // 2
    out.paste(white, (ox, oy), mask_r)
    return out


def resize_clean(master: Image.Image, size: int) -> Image.Image:
    return crush_near_black(master.resize((size, size), Image.Resampling.LANCZOS), threshold=12)


def main() -> None:
    OUT_BRAND.mkdir(parents=True, exist_ok=True)
    OUT_ASSETS.mkdir(parents=True, exist_ok=True)

    src_path = REF if REF.exists() else GEN
    if not src_path.exists():
        raise SystemExit(f"Missing icon reference: {REF}")

    src = Image.open(src_path).convert("RGB")
    if src.size != (1024, 1024):
        src = src.resize((1024, 1024), Image.Resampling.LANCZOS)
    raw = crush_near_black(src, threshold=8)

    # Master icon: full composition with mild safe inset (keeps metallic waves).
    master = fit_on_canvas(raw, 1024, SAFE_ZONE, transparent=False)
    master = crush_near_black(master, threshold=8)

    # Also keep an unpadded archival master for store / marketing.
    raw.save(OUT_BRAND / "bcs-reference-1024.png", "PNG", optimize=True)

    for s in SIZES:
        img = master if s == 1024 else resize_clean(master, s)
        path = OUT_BRAND / f"loopc-bcs-{s}.png"
        img.save(path, "PNG", optimize=True)
        print(f"wrote {path} {img.size}")

    master.save(OUT_ASSETS / "icon.png", "PNG", optimize=True)
    resize_clean(master, 48).save(OUT_ASSETS / "favicon.png", "PNG", optimize=True)
    master.save(OUT_ASSETS / "splash-icon.png", "PNG", optimize=True)

    Image.new("RGB", (1024, 1024), (3, 3, 3)).save(
        OUT_ASSETS / "android-icon-background.png", "PNG"
    )

    fg = fit_on_canvas(raw.convert("RGBA"), 1024, ADAPTIVE_SAFE_ZONE, transparent=True)
    fg.save(OUT_ASSETS / "android-icon-foreground.png", "PNG")

    mono = to_monochrome_silhouette(raw, 1024, ADAPTIVE_SAFE_ZONE)
    mono.save(OUT_ASSETS / "android-icon-monochrome.png", "PNG")

    master.save(OUT_ASSETS / "icon-android.png", "PNG", optimize=True)
    master.save(OUT_ASSETS / "icon-ios.png", "PNG", optimize=True)

    print(f"source: {src_path}")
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
            fg_d = fit_on_canvas(raw.convert("RGBA"), size, ADAPTIVE_SAFE_ZONE, transparent=True)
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

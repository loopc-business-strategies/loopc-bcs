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


def _drop_tiny_white_specks(img: Image.Image, min_pixels: int = 40) -> Image.Image:
    """Remove disconnected white streak/artifact components (keep large BCS glyphs)."""
    w, h = img.size
    px = img.load()
    visited = [[False] * w for _ in range(h)]
    for y0 in range(h):
        for x0 in range(w):
            r, g, b, a = px[x0, y0]
            if visited[y0][x0] or a < 128 or not (r >= 235 and g >= 235 and b >= 235):
                continue
            stack = [(x0, y0)]
            visited[y0][x0] = True
            comp: list[tuple[int, int]] = []
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if nx < 0 or ny < 0 or nx >= w or ny >= h or visited[ny][nx]:
                        continue
                    rr, gg, bb, aa = px[nx, ny]
                    if aa < 128 or not (rr >= 235 and gg >= 235 and bb >= 235):
                        continue
                    visited[ny][nx] = True
                    stack.append((nx, ny))
            if len(comp) < min_pixels:
                for x, y in comp:
                    px[x, y] = (0, 0, 0, 0)
    return img


def repair_accent_dot(img: Image.Image, color: tuple[int, int, int, int] = (242, 13, 59, 255)) -> Image.Image:
    """Replace a clipped/partial red accent with a full antialiased circle.

    Brand masters and Android 12 circle masks both nibble the accent; rebuild a
    clean disc from the red blob so splash never shows a flat chord.
    """
    from PIL import ImageDraw

    px = img.load()
    w, h = img.size
    reds: list[tuple[int, int]] = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a >= 128 and r >= 200 and g <= 60 and b <= 90 and r > g + 80:
                reds.append((x, y))
    if len(reds) < 20:
        return img

    xs = [x for x, _ in reds]
    ys = [y for _, y in reds]
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    for x, y in reds:
        px[x, y] = (0, 0, 0, 0)

    bw = max_x - min_x + 1
    bh = max_y - min_y + 1
    # Slightly enlarge so a previously cropped chord becomes a full disc.
    radius = max(bw, bh) / 2.0 * 1.06
    # Keep the accent seated on the S: lock left contact, center vertically.
    cx = min_x + radius
    cy = (min_y + max_y) / 2.0

    scale = 4
    hi = Image.new("RGBA", (w * scale, h * scale), (0, 0, 0, 0))
    hd = ImageDraw.Draw(hi)
    hd.ellipse(
        [
            (cx - radius) * scale,
            (cy - radius) * scale,
            (cx + radius) * scale,
            (cy + radius) * scale,
        ],
        fill=color,
    )
    overlay = hi.resize((w, h), Image.Resampling.LANCZOS)
    return Image.alpha_composite(img, overlay)


def logo_mark_rgba(src: Image.Image, white_thr: int = 235, red_min: int = 200) -> Image.Image:
    """Extract white BCS lettering + crimson accent as RGBA (transparent elsewhere)."""
    rgb = src.convert("RGB")
    px = rgb.load()
    w, h = rgb.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    op = out.load()
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            keep = False
            # Pure white lettering only (ignore brushed-metal edge highlights).
            if r >= white_thr and g >= white_thr and b >= white_thr:
                keep = True
                color = (255, 255, 255, 255)
            # Crimson accent (#F20D3B family)
            elif r >= red_min and g <= 60 and b <= 90 and r > g + 80 and r > b + 80:
                keep = True
                color = (242, 13, 59, 255)
            if keep:
                op[x, y] = color
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y
    if max_x < 0:
        raise SystemExit("No BCS logo mark found in reference")

    # Repair clipped accent + strip metal-edge white streaks before crop.
    out = repair_accent_dot(out)
    out = _drop_tiny_white_specks(out, min_pixels=80)
    # Recompute bounds after repair (dot may extend past old crop).
    px = out.load()
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if px[x, y][3] >= 128:
                if x < min_x:
                    min_x = x
                if y < min_y:
                    min_y = y
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y
    # Generous pad so the rebuilt red circle never touches the canvas edge.
    pad = 48
    return out.crop(
        (
            max(0, min_x - pad),
            max(0, min_y - pad),
            min(w, max_x + 1 + pad),
            min(h, max_y + 1 + pad),
        )
    )


def _scale_mark(mark: Image.Image, canvas: int, mark_frac: float) -> tuple[Image.Image, int, int]:
    mw, mh = mark.size
    target = max(1, int(canvas * mark_frac))
    scale = min(target / mw, target / mh)
    nw, nh = max(1, int(mw * scale)), max(1, int(mh * scale))
    resized = mark.resize((nw, nh), Image.Resampling.LANCZOS)
    ox = (canvas - nw) // 2
    oy = (canvas - nh) // 2
    return resized, ox, oy


def make_splash(src: Image.Image, canvas: int = 1024, mark_frac: float = 0.70) -> Image.Image:
    """Solid #030303 plate + BCS mark (padded so accent never kisses the edge)."""
    bg = (3, 3, 3)
    out = Image.new("RGB", (canvas, canvas), bg)
    mark = logo_mark_rgba(src)
    resized, ox, oy = _scale_mark(mark, canvas, mark_frac)
    out.paste(resized, (ox, oy), resized)
    # Crush residual anti-alias gray fringes back to brand plate (keep white + red).
    px = out.load()
    for y in range(canvas):
        for x in range(canvas):
            r, g, b = px[x, y]
            if r >= 235 and g >= 235 and b >= 235:
                px[x, y] = (255, 255, 255)
            elif r >= 200 and g <= 60 and b <= 90 and r > g + 80:
                px[x, y] = (242, 13, 59)
            elif r != 3 or g != 3 or b != 3:
                # Soft AA near glyphs: keep only very light gray as white-ish blend, else plate.
                if r > 160 and g > 160 and b > 160:
                    px[x, y] = (255, 255, 255)
                else:
                    px[x, y] = bg
    return out


def make_splash_transparent(src: Image.Image, canvas: int = 1024, mark_frac: float = 0.58) -> Image.Image:
    """Transparent splash glyph for Android 12 circular animated icon.

    Mark must stay inside the circle safe zone (~2/3 diameter). Corner of BCS+dot
    at mark_frac≈0.72 sits on the mask edge and clips the red accent.
    """
    out = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
    mark = logo_mark_rgba(src)
    resized, ox, oy = _scale_mark(mark, canvas, mark_frac)
    out.paste(resized, (ox, oy), resized)
    return out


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

    # Splash: BCS mark on #030303 (Expo/iOS) + smaller transparent glyph for Android 12 circle.
    splash = make_splash(raw, 1024, mark_frac=0.70)
    splash.save(OUT_ASSETS / "splash-icon.png", "PNG", optimize=True)
    splash.save(OUT_BRAND / "splash-bcs-1024.png", "PNG", optimize=True)
    splash_fx = make_splash_transparent(raw, 1024, mark_frac=0.58)
    splash_fx.save(OUT_BRAND / "splash-bcs-transparent-1024.png", "PNG")
    splash_fx.save(OUT_ASSETS / "splash-icon-android.png", "PNG")

    # Previews: phone plate + Android circular mask (verify red dot is whole).
    phone = Image.new("RGB", (390, 844), (3, 3, 3))
    mark_phone = splash_fx.resize((260, 260), Image.Resampling.LANCZOS)
    phone.paste(mark_phone, ((390 - 260) // 2, (844 - 260) // 2), mark_phone)
    phone.save(OUT_BRAND / "preview-android-splash.png", "PNG")
    from PIL import ImageDraw as _ImageDraw

    circ = Image.new("RGBA", (512, 512), (3, 3, 3, 255))
    glyph = splash_fx.resize((512, 512), Image.Resampling.LANCZOS)
    mask = Image.new("L", (512, 512), 0)
    _ImageDraw.Draw(mask).ellipse((0, 0, 511, 511), fill=255)
    circ.paste(glyph, (0, 0), mask)
    circ.convert("RGB").save(OUT_BRAND / "preview-splash-circle-mask.png", "PNG")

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

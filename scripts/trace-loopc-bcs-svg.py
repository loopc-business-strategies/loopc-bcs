"""Trace the official LoopC BCS icon into an editable SVG master."""
from __future__ import annotations

import re
from pathlib import Path

import vtracer
from PIL import Image

ROOT = Path(r"c:\Users\USER\Desktop\ops-dashboard")
PNG = ROOT / "mobile" / "store" / "brand-icon" / "loopc-bcs-1024.png"
SVG = ROOT / "mobile" / "store" / "brand-icon" / "loopc-bcs-master.svg"
TMP = ROOT / "mobile" / "store" / "brand-icon" / "_trace-tmp.svg"


def normalize_hex(rgb: tuple[int, int, int]) -> str:
    r, g, b = rgb
    # Snap near-white / near-red / near-black to brand colors
    if r < 20 and g < 20 and b < 20:
        return "#000000"
    if r > 200 and g > 200 and b > 200:
        return "#FFFFFF"
    if r > 180 and g < 120 and b < 120:
        return "#FF1018"
    return f"#{r:02X}{g:02X}{b:02X}"


def parse_fill_rgb(fill: str) -> tuple[int, int, int] | None:
    fill = fill.strip()
    m = re.match(r"rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)", fill, re.I)
    if m:
        return int(m.group(1)), int(m.group(2)), int(m.group(3))
    m = re.match(r"#([0-9a-fA-F]{6})", fill)
    if m:
        h = m.group(1)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    m = re.match(r"#([0-9a-fA-F]{3})$", fill)
    if m:
        h = m.group(1)
        return int(h[0] * 2, 16), int(h[1] * 2, 16), int(h[2] * 2, 16)
    return None


def main() -> None:
    assert PNG.exists(), PNG

    cfg = vtracer.Config(
        clustering="color-cluster",
        hierarchical="stacked",
        mode="spline",
        filter_speckle=6,
        color_precision=5,
        layer_difference=20,
        corner_threshold=55,
        length_threshold=4.0,
        max_iterations=12,
        splice_threshold=45,
        path_precision=2,
        max_colors=8,
        optimize=1,
    )
    vtracer.convert_file(str(PNG), str(TMP), cfg)
    raw = TMP.read_text(encoding="utf-8")

    # Normalize fills to brand palette
    def repl_style(m: re.Match[str]) -> str:
        style = m.group(1)
        fill_m = re.search(r"fill:\s*([^;]+)", style)
        if not fill_m:
            return m.group(0)
        rgb = parse_fill_rgb(fill_m.group(1))
        if not rgb:
            return m.group(0)
        hex_c = normalize_hex(rgb)
        if hex_c == "#000000":
            # Drop black path layers; we use a solid background rect
            return 'data-drop="1" style="' + style + '"'
        new_style = re.sub(r"fill:\s*[^;]+", f"fill:{hex_c}", style)
        return f'style="{new_style}"'

    # Handle style="fill:..."
    processed = re.sub(r'style="([^"]*)"', repl_style, raw)

    # Also handle fill="..."
    def repl_fill_attr(m: re.Match[str]) -> str:
        rgb = parse_fill_rgb(m.group(1))
        if not rgb:
            return m.group(0)
        hex_c = normalize_hex(rgb)
        if hex_c == "#000000":
            return 'data-drop="1" fill="#000000"'
        return f'fill="{hex_c}"'

    processed = re.sub(r'fill="([^"]+)"', repl_fill_attr, processed)

    # Remove black path elements (keep structure clean)
    processed = re.sub(
        r"<path[^>]*data-drop=\"1\"[^>]*/?>",
        "",
        processed,
        flags=re.I,
    )
    processed = re.sub(
        r"<path[^>]*data-drop=\"1\"[^>]*>.*?</path>",
        "",
        processed,
        flags=re.I | re.S,
    )

    # Ensure viewBox 0 0 1024 1024 and solid black background rect first
    if 'viewBox="' not in processed:
        processed = processed.replace(
            "<svg",
            '<svg viewBox="0 0 1024 1024"',
            1,
        )
    else:
        processed = re.sub(
            r'viewBox="[^"]*"',
            'viewBox="0 0 1024 1024"',
            processed,
            count=1,
        )

    # Inject editable layer groups
    bg = '<rect id="background" width="1024" height="1024" fill="#000000"/>\n'
    if "<svg" in processed:
        # Insert after opening svg tag
        processed = re.sub(
            r"(<svg[^>]*>)",
            r"\1\n  <!-- LoopC BCS master icon — editable layers -->\n  "
            + bg
            + '  <g id="logo">\n',
            processed,
            count=1,
        )
        processed = processed.replace("</svg>", "  </g>\n</svg>")

    # Clean empty lines
    lines = [ln for ln in processed.splitlines() if ln.strip()]
    master = "\n".join(lines) + "\n"
    SVG.write_text(master, encoding="utf-8")
    TMP.unlink(missing_ok=True)

    # Sanity: also verify PNG dimensions
    im = Image.open(PNG)
    print(f"PNG {im.size} {im.mode}")
    print(f"SVG wrote {SVG} ({SVG.stat().st_size} bytes)")
    print(f"paths: {master.count('<path')}")
    print(f"has #FF1018: {'#FF1018' in master}")
    print(f"has #FFFFFF: {'#FFFFFF' in master}")


if __name__ == "__main__":
    main()

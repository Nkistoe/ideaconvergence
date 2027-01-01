#!/usr/bin/env python3
"""
make-icon.py — generate packaging/macos/OmniDev.icns for the native macOS app.

A macOS application without an ICNS ships with the generic system icon, which
is why this exists. It is pure-Python (Pillow) so it can run on any host; only
the resulting .icns is macOS-specific, and .icns is just a container of PNGs.

The artwork matches the product mark: three stacked violet layers on a deep
near-black squircle with an ambient purple glow.

Usage:
    python3 packaging/macos/make-icon.py            # writes OmniDev.icns
    python3 packaging/macos/make-icon.py out.icns   # explicit destination
"""
import os
import struct
import sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "OmniDev.icns")

# Master render size. Everything is drawn here first, then downsampled with
# LANCZOS so every smaller size is cleanly anti-aliased.
MASTER = 1024

# (icns OSType, pixel size). Covers 16/32/64/128/256/512/1024 logical sizes
# plus the @2x variants, all of which macOS 10.13 understands.
ICNS_TYPES = [
    ("icp4", 16),
    ("icp5", 32),
    ("ic11", 32),
    ("ic12", 64),
    ("ic07", 128),
    ("ic13", 256),
    ("ic08", 256),
    ("ic14", 512),
    ("ic09", 512),
    ("ic10", 1024),
]

BG_EDGE = (9, 10, 16)          # near-black corner
BG_CENTER = (26, 20, 43)       # lifted purple-black centre
GLOW = (124, 58, 237)          # violet
LAYER_TOP = (196, 181, 253)    # lilac
LAYER_MID = (139, 92, 246)     # violet
LAYER_BOT = (91, 33, 182)      # deep violet


def _radial_glow(size, center_rgb, edge_rgb, radius_scale=0.62, strength=1.0):
    """Cheap radial gradient built from concentric ellipses."""
    img = Image.new("RGB", (size, size), edge_rgb)
    draw = ImageDraw.Draw(img)
    steps = 220
    for i in range(steps, 0, -1):
        t = i / steps                      # 1.0 outer -> 0.0 inner
        radius = size * radius_scale * t
        blend = (1.0 - t) ** 1.6 * strength
        color = tuple(
            int(edge_rgb[c] + (center_rgb[c] - edge_rgb[c]) * blend) for c in range(3)
        )
        x0 = size / 2 - radius
        y0 = size / 2 - radius * 0.95
        draw.ellipse([x0, y0, size - x0, size - y0], fill=color)
    return img


def _squircle(size, radius_ratio=0.225):
    """Rounded-square alpha mask approximating a macOS app tile."""
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    inset = size * 0.055
    d.rounded_rectangle(
        [inset, inset, size - inset, size - inset],
        radius=size * radius_ratio,
        fill=255,
    )
    return mask


def _layer(draw, cx, cy, half_w, half_h, thickness, fill, outline):
    """One stacked 'layer' rhombus (the product mark)."""
    pts = [(cx, cy - half_h), (cx + half_w, cy), (cx, cy + half_h), (cx - half_w, cy)]
    draw.polygon(pts, fill=fill, outline=outline)


def render_master(size=MASTER):
    base = _radial_glow(size, GLOW, BG_EDGE, radius_scale=0.60, strength=0.55).convert("RGBA")
    # Blend a slightly brighter, purple-tinted centre on top.
    centre = _radial_glow(size, BG_CENTER, BG_EDGE, radius_scale=0.42, strength=0.9).convert("RGBA")
    base = Image.blend(base, centre, 0.55)

    # Clip to the squircle tile.
    mask = _squircle(size)
    tile = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    tile.paste(base, (0, 0), mask)

    draw = ImageDraw.Draw(tile)

    # --- Product mark: three stacked layers ---------------------------------
    cx = size / 2
    half_w = size * 0.235
    half_h = size * 0.115
    gap = size * 0.135          # vertical distance between layer centres
    top_cy = size * 0.40
    outline = (12, 10, 20, 255)

    # Bottom layer is drawn first (paint order), then the two above it.
    _layer(draw, cx, top_cy + gap * 2, half_w, half_h, 0, LAYER_BOT + (255,), outline)
    _layer(draw, cx, top_cy + gap, half_w, half_h, 0, LAYER_MID + (255,), outline)
    _layer(draw, cx, top_cy, half_w, half_h, 0, LAYER_TOP + (255,), outline)

    return tile


def build_icns(master, out_path):
    """Write a PNG-based .icns container. Format: 'icns' + u32 length + chunks."""
    chunks = []
    for ostype, px in ICNS_TYPES:
        img = master.resize((px, px), Image.LANCZOS)
        import io

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        data = buf.getvalue()
        # Chunk: 4-byte OSType + 4-byte total chunk length (incl. header) + data
        chunk = ostype.encode("ascii") + struct.pack(">I", 8 + len(data)) + data
        chunks.append(chunk)

    body = b"".join(chunks)
    with open(out_path, "wb") as fh:
        fh.write(b"icns")
        fh.write(struct.pack(">I", 8 + len(body)))
        fh.write(body)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    master = render_master()
    build_icns(master, out)
    kbytes = os.path.getsize(out) / 1024
    print(f"wrote {out} ({kbytes:.1f} KB, {len(ICNS_TYPES)} sizes)")


if __name__ == "__main__":
    main()

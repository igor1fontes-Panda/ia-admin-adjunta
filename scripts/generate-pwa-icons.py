#!/usr/bin/env python3
"""Generate the app icons for the installable PWA (no third-party deps).

The icon repeats the favicon design used in index.html: a dark rounded tile,
a gold rounded square and a simple robot face. Pixels are drawn on a 4x grid
and box-filtered down, so the edges stay smooth without Pillow.

Usage: python3 scripts/generate-pwa-icons.py
Output: public/icons/icon-192.png, icon-512.png, maskable-512.png
"""

from __future__ import annotations

import os
import struct
import zlib

DARK = (8, 8, 12, 255)
GOLD = (245, 158, 11, 255)
TRANSPARENT = (0, 0, 0, 0)
SUPERSAMPLE = 4


def write_png(path: str, width: int, height: int, pixels: list[list[tuple[int, int, int, int]]]) -> None:
    raw = bytearray()
    for row in pixels:
        raw.append(0)  # filter type 0
        for r, g, b, a in row:
            raw += bytes((r, g, b, a))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(png)


def rounded_rect(px, py, x0, y0, x1, y1, radius):
    if not (x0 <= px < x1 and y0 <= py < y1):
        return False
    cx = min(max(px, x0 + radius), x1 - radius)
    cy = min(max(py, y0 + radius), y1 - radius)
    return (px - cx) ** 2 + (py - cy) ** 2 <= radius**2


def draw(size: int, maskable: bool) -> list[list[tuple[int, int, int, int]]]:
    big = size * SUPERSAMPLE
    tile_inset = 0 if maskable else int(big * 0.04)
    tile_radius = int(big * 0.22)
    face_inset = int(big * 0.18)
    face_radius = int(big * 0.16)

    grid: list[list[tuple[int, int, int, int]]] = []
    for y in range(big):
        row = []
        for x in range(big):
            colour = TRANSPARENT
            if maskable or rounded_rect(x, y, tile_inset, tile_inset, big - tile_inset, big - tile_inset, tile_radius):
                colour = DARK
            if rounded_rect(x, y, face_inset, face_inset, big - face_inset, big - face_inset, face_radius):
                colour = GOLD
            # eyes and mouth, same proportions as the favicon
            for eye_x in (big * 0.40, big * 0.60):
                if (x - eye_x) ** 2 + (y - big * 0.47) ** 2 <= (big * 0.055) ** 2:
                    colour = DARK
            if big * 0.60 <= y <= big * 0.635 and big * 0.37 <= x <= big * 0.63:
                colour = DARK
            row.append(colour)
        grid.append(row)

    # box filter
    out = []
    for y in range(size):
        row = []
        for x in range(size):
            r = g = b = a = 0
            for dy in range(SUPERSAMPLE):
                for dx in range(SUPERSAMPLE):
                    pr, pg, pb, pa = grid[y * SUPERSAMPLE + dy][x * SUPERSAMPLE + dx]
                    r += pr * pa
                    g += pg * pa
                    b += pb * pa
                    a += pa
            count = SUPERSAMPLE * SUPERSAMPLE
            if a == 0:
                row.append(TRANSPARENT)
            else:
                row.append((r // a, g // a, b // a, a // count))
        out.append(row)
    return out


def main() -> None:
    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "icons")
    write_png(os.path.join(root, "icon-192.png"), 192, 192, draw(192, maskable=False))
    write_png(os.path.join(root, "icon-512.png"), 512, 512, draw(512, maskable=False))
    write_png(os.path.join(root, "maskable-512.png"), 512, 512, draw(512, maskable=True))
    print("icons written to", root)


if __name__ == "__main__":
    main()

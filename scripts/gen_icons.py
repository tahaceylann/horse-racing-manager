#!/usr/bin/env python3
"""Şampiyon Ahır ikonlarını üretir. Yalnızca Python stdlib (zlib + struct)
kullanır, Pillow gerekmez. Koyu kahverengi arkaplan üzerinde altın bir
nal (horseshoe) ikonu çizer.
"""
import os
import struct
import zlib
import math

SIZES = [512, 192, 180, 32, 16]
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "icons")

BG1 = (21, 15, 10)      # #150f0a
BG2 = (46, 32, 17)      # #2e2011
GOLD1 = (255, 184, 77)  # #ffb84d
GOLD2 = (255, 107, 61)  # #ff6b3d
RIM = (60, 30, 10)


def lerp(a, b, t): return a + (b - a) * t
def lerp_color(c1, c2, t): return tuple(int(round(lerp(c1[i], c2[i], t))) for i in range(3))


def make_pixels(size):
    cx = cy = size / 2
    outer_r = size * 0.40
    inner_r = size * 0.24
    gap_start = -125  # derece, üstte açık ağız
    gap_end = -55
    nail_positions = [-20, 30, 80, 130, 180, 230]

    pixels = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            idx = (y * size + x) * 4
            bt = (x + y) / (2 * size)
            r, g, b = lerp_color(BG1, BG2, bt)
            a = 255

            dx = x - cx
            dy = y - cy
            dist = math.hypot(dx, dy)
            ang = math.degrees(math.atan2(dy, dx))  # -180..180, 0=sağ, -90=yukarı

            in_ring = inner_r <= dist <= outer_r
            in_gap = gap_start <= ang <= gap_end
            inside = in_ring and not in_gap

            if inside:
                t = (dist - inner_r) / (outer_r - inner_r)
                gc = lerp_color(GOLD1, GOLD2, t)
                edge = 0.0
                if dist > outer_r - size * 0.01 or dist < inner_r + size * 0.01:
                    edge = 0.5
                gc = lerp_color(gc, RIM, edge)
                r, g, b = gc
                a = 255

                for na in nail_positions:
                    nx = cx + math.cos(math.radians(na)) * (inner_r + outer_r) / 2
                    ny = cy + math.sin(math.radians(na)) * (inner_r + outer_r) / 2
                    if math.hypot(x - nx, y - ny) < size * 0.018:
                        r, g, b = RIM
                        a = 255

            pixels[idx + 0] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = a
    return pixels


def write_png(path, size, pixels):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    raw = bytearray()
    stride = size * 4
    for y in range(size):
        raw.append(0)
        raw.extend(pixels[y * stride:(y + 1) * stride])
    idat = zlib.compress(bytes(raw), 9)
    with open(path, "wb") as f:
        f.write(sig)
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", idat))
        f.write(chunk(b"IEND", b""))


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for size in SIZES:
        pixels = make_pixels(size)
        out_path = os.path.join(OUT_DIR, f"icon-{size}.png")
        write_png(out_path, size, pixels)
        print("yazildi:", out_path)


if __name__ == "__main__":
    main()

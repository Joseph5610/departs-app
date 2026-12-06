"""
Builds the app's Allo files from the `allo-font` npm package's AlloVariable.woff2:

  src/assets/fonts/allo/AlloVariable.woff2   the UI face, cut to the axes, letters and features the app uses
  public/fonts/<folder>/<start>-<end>.pbf    MapLibre SDF glyphs of one static instance, for map labels

Usage: python3 scripts/buildAlloFonts.py <AlloVariable.woff2> <glyph folder, e.g. allo-semibold>
Needs: pip install fonttools brotli freetype-py numpy scipy

The glyph folder is served immutable (public/_headers), so changed glyphs need a new folder name in MAP_GLYPHS.
"""
import io
import math
import os
import re
import sys

import freetype
import numpy as np
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from scipy.ndimage import distance_transform_edt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

UI_AXES = {'wght': (400, 800), 'ROND': (30, 100)}
UI_UNICODES = ('U+0000-00FF,U+0100-017F,U+0131,U+0152-0153,U+02BB-02BC,U+02C6-02C7,U+02D8-02DD,U+0304,U+0308,'
               'U+030C,U+0329,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215,U+FEFF,U+FFFD')
UI_FEATURES = ['kern', 'liga', 'calt', 'case', 'tnum', 'cv01', 'cv04', 'locl', 'ccmp', 'mark', 'mkmk', 'rvrn']

MAP_AXES = {'wght': 640, 'ROND': 50, 'opsz': 16}
MAP_STACK = 'Allo SemiBold'
# fontnik's layout, which MapLibre expects: a 24 px em, 3 px of buffer, an 8 px distance radius, the edge at 0.75.
EM, BUFFER, RADIUS, CUTOFF, OVERSAMPLE = 24, 3, 8, 0.25, 8


def instance(source: str, axes: dict) -> TTFont:
    """`axes` pinned or limited, reloaded so later steps see plain tables rather than the instancer's lazy ones."""
    font = instancer.instantiateVariableFont(TTFont(source), axes)
    font.flavor = None
    buffer = io.BytesIO()
    font.save(buffer)
    buffer.seek(0)
    return TTFont(buffer)


def build_ui_font(source: str) -> None:
    font = instance(source, UI_AXES)
    options = subset.Options()
    options.layout_features = UI_FEATURES
    options.hinting = False
    options.desubroutinize = True
    options.flavor = 'woff2'
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=subset.parse_unicodes(UI_UNICODES))
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(os.path.join(ROOT, 'src/assets/fonts/allo/AlloVariable.woff2'))


def map_glyph_ranges() -> list[int]:
    with open(os.path.join(ROOT, 'src/config/mapLayers.ts'), encoding='utf8') as f:
        match = re.search(r'MAP_GLYPHS = \{.*?ranges: \[([\d, ]+)\]', f.read(), re.S)
    if not match:
        sys.exit('MAP_GLYPHS.ranges not found in src/config/mapLayers.ts')
    return [int(n) for n in match.group(1).split(',')]


def varint(n: int) -> bytes:
    out = bytearray()
    while True:
        byte, n = n & 0x7F, n >> 7
        out.append(byte | (0x80 if n else 0))
        if not n:
            return bytes(out)


def uint_field(tag: int, value: int) -> bytes:
    return varint(tag << 3) + varint(value)


def sint_field(tag: int, value: int) -> bytes:
    return varint(tag << 3) + varint((value << 1) ^ (value >> 63))


def bytes_field(tag: int, value: bytes) -> bytes:
    return varint((tag << 3) | 2) + varint(len(value)) + value


def sdf_glyph(face: freetype.Face, codepoint: int) -> bytes:
    face.load_char(chr(codepoint), freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    slot, bitmap = face.glyph, face.glyph.bitmap
    advance = round(slot.advance.x / 64 / OVERSAMPLE)
    if bitmap.width == 0 or bitmap.rows == 0:
        return uint_field(1, codepoint) + uint_field(3, 0) + uint_field(4, 0) + sint_field(5, 0) + sint_field(6, -EM) + uint_field(7, advance)
    ink = np.array(bitmap.buffer, dtype=np.uint8).reshape(bitmap.rows, bitmap.pitch)[:, :bitmap.width] >= 128
    left = math.floor(slot.bitmap_left / OVERSAMPLE)
    top = math.ceil(slot.bitmap_top / OVERSAMPLE)
    width = math.ceil((slot.bitmap_left + bitmap.width) / OVERSAMPLE) - left
    height = top - math.floor((slot.bitmap_top - bitmap.rows) / OVERSAMPLE)
    canvas = np.zeros(((height + 2 * BUFFER) * OVERSAMPLE, (width + 2 * BUFFER) * OVERSAMPLE), dtype=bool)
    x = slot.bitmap_left - left * OVERSAMPLE + BUFFER * OVERSAMPLE
    y = top * OVERSAMPLE - slot.bitmap_top + BUFFER * OVERSAMPLE
    canvas[y:y + bitmap.rows, x:x + bitmap.width] = ink
    distance = (distance_transform_edt(~canvas) - distance_transform_edt(canvas)) / OVERSAMPLE
    centres = np.arange(OVERSAMPLE // 2, canvas.shape[0], OVERSAMPLE), np.arange(OVERSAMPLE // 2, canvas.shape[1], OVERSAMPLE)
    sdf = np.clip(255 - 255 * (distance[np.ix_(*centres)] / RADIUS + CUTOFF), 0, 255).round().astype(np.uint8)
    return (uint_field(1, codepoint) + bytes_field(2, sdf.tobytes()) + uint_field(3, width) + uint_field(4, height)
            + sint_field(5, left) + sint_field(6, top - EM) + uint_field(7, advance))


def build_map_glyphs(source: str, folder: str) -> None:
    static = instance(source, MAP_AXES)
    ttf = os.path.join(ROOT, 'scratch', 'allo-map.ttf')
    os.makedirs(os.path.dirname(ttf), exist_ok=True)
    static.save(ttf)
    face = freetype.Face(ttf)
    face.set_char_size(EM * OVERSAMPLE * 64, 0, 72, 72)
    codepoints = {code for code, _ in face.get_chars()}
    out = os.path.join(ROOT, 'public/fonts', folder)
    os.makedirs(out, exist_ok=True)
    for start in map_glyph_ranges():
        end = start + 255
        stack = bytes_field(1, MAP_STACK.encode()) + bytes_field(2, f'{start}-{end}'.encode())
        for codepoint in range(start, end + 1):
            if codepoint in codepoints:
                stack += bytes_field(3, sdf_glyph(face, codepoint))
        with open(os.path.join(out, f'{start}-{end}.pbf'), 'wb') as f:
            f.write(bytes_field(1, stack))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    build_ui_font(sys.argv[1])
    build_map_glyphs(sys.argv[1], sys.argv[2])

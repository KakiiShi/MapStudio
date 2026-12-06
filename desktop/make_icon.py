# -*- coding: utf-8 -*-
"""生成多尺寸 ICO：每个尺寸单独绘制、单独编码，不做缩放模糊"""

import io
import os
import struct

from PIL import Image, ImageDraw

OUT = r"E:\kakiweb\programs\MapStudio\desktop\app.ico"
RED = (178, 58, 35, 255)
BLACK = (26, 24, 20, 255)


def draw(size: int) -> Image.Image:
    """按像素网格绘制：红块在上，黑块在右下后层。"""
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 以 16 为基准计算整数格，保证任何尺寸都落在像素上
    pad = max(1, round(size * 0.09))
    sq = max(4, round(size * 0.56))
    off = max(1, round(size * 0.18))

    bx = min(pad + off, size - pad - sq)
    by = min(pad + off, size - pad - sq)
    d.rectangle([bx, by, bx + sq - 1, by + sq - 1], fill=BLACK)
    d.rectangle([pad, pad, pad + sq - 1, pad + sq - 1], fill=RED)
    return img


def main():
    sizes = [(16, 16), (20, 20), (24, 24), (32, 32), (40, 40),
             (48, 48), (64, 64), (128, 128), (256, 256)]

    blobs = []
    for w, h in sizes:
        im = draw(w)
        buf = io.BytesIO()
        im.save(buf, format="PNG", optimize=True)
        blobs.append((w, h, buf.getvalue()))

    # 手写 ICO 目录（Vista+ 支持 PNG 压缩的图标项）
    header = struct.pack("<HHH", 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    entries = b""
    data = b""
    for w, h, blob in blobs:
        entries += struct.pack(
            "<BBBBHHII",
            0 if w >= 256 else w,
            0 if h >= 256 else h,
            0, 0, 1, 32, len(blob), offset,
        )
        data += blob
        offset += len(blob)

    with open(OUT, "wb") as f:
        f.write(header + entries + data)

    print("写出", OUT, os.path.getsize(OUT) // 1024, "KB，尺寸:",
          ", ".join(str(w) for w, _ in sizes))


if __name__ == "__main__":
    main()

"""把线稿转成纸感背景：白底透明化 + 线条染成暖墨色"""

import os

from PIL import Image

SRC = r"E:\kakiweb\programs\MapStudio\desktop\webui\assets\minikakieatimg.png"
DST = r"E:\kakiweb\programs\MapStudio\desktop\webui\assets\bg-kaki.png"

INK = (58, 50, 42)      # 暖墨色
PAPER = (242, 239, 231)  # 纸色

im = Image.open(SRC).convert("RGB")
w, h = im.size
# 保留原始分辨率（1182），显示时再缩放

out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
src = im.load()
dst = out.load()

for y in range(h):
    for x in range(w):
        r, g, b = src[x, y]
        lum = (r * 299 + g * 587 + b * 114) // 1000
        # 白(255) -> 透明，黑(0) -> 不透明
        a = int(min(255, (255 - lum) * 1.8))
        if a < 45:      # 去掉抗锯齿白边
            continue
        a = int(min(255, (a - 45) * 255 / 210))

        # 线条按亮度做一点渐变，避免死黑
        t = a / 255.0
        rr = int(INK[0] + (PAPER[0] - INK[0]) * (1 - t) * 0.35)
        gg = int(INK[1] + (PAPER[1] - INK[1]) * (1 - t) * 0.35)
        bb = int(INK[2] + (PAPER[2] - INK[2]) * (1 - t) * 0.35)
        dst[x, y] = (rr, gg, bb, a)

out.save(DST)
print("写出", DST, os.path.getsize(DST) // 1024, "KB", out.size)

# -*- coding: utf-8 -*-
"""按界面用到的字符子集化字体（直接用字符串，避免文本文件编码问题）"""

import glob
import os

from fontTools import subset
from fontTools.ttLib import TTFont

BASE = r"E:\kakiweb\programs\MapStudio\desktop"
UI = os.path.join(BASE, "webui")
OUT = BASE

chars = set()

# 界面文件
for pat in ("*.html", "*.js", "*.css"):
    for p in glob.glob(os.path.join(UI, pat)):
        chars.update(open(p, encoding="utf-8").read())

# 网站页面
for p in (r"E:\kakiweb\portfolio\index.html",
          r"E:\kakiweb\programs\MapStudio\site\index.html"):
    if os.path.exists(p):
        chars.update(open(p, encoding="utf-8").read())

# 基础字符
chars.update(" 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ")
chars.update(".,!?:;'\"()[]{}<>/\\+-=_|@#$%^&*~`")
chars.update("，。！？：；“”‘’（）【】《》、—…·")
chars.update("§")

text = "".join(sorted(chars))
print("字符数:", len(text))

for src, name in [
    (r"C:\Windows\Fonts\MapleMono-NF-CN-Regular.ttf", "maple-regular.ttf"),
    (r"C:\Windows\Fonts\MapleMono-NF-CN-SemiBold.ttf", "maple-semibold.ttf"),
]:
    font = TTFont(src)
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.hinting = False
    opts.desubroutinize = True
    opts.notdef_outline = True
    subsetter = subset.Subsetter(options=opts)
    subsetter.populate(text=text)
    subsetter.subset(font)
    dst = os.path.join(OUT, name)
    font.save(dst)
    print("写出", dst, os.path.getsize(dst) // 1024, "KB")

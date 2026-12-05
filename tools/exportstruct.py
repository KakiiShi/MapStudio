# -*- coding: utf-8 -*-
"""导出结构文件 + 写入地图记录

用法：
  python exportstruct.py 图片 --world 世界 --cols 3 --rows 2 --orient wall --out 桌面/名字
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import time

import importstruct as imp

TOOLS = os.path.dirname(os.path.abspath(__file__))
BIN = os.path.join(TOOLS, "bin")
WORK = os.path.join(os.path.dirname(TOOLS), "work")


def exe(name):
    return os.path.join(BIN, name + ".exe")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("--world", required=True)
    ap.add_argument("--cols", type=int, default=1)
    ap.add_argument("--rows", type=int, default=1)
    ap.add_argument("--orient", choices=["wall", "floor"], default="wall")
    ap.add_argument("--out", required=True, help="输出 .mcstructure 的完整路径")
    ap.add_argument("--base-id", type=int, default=-4294966900)
    a = ap.parse_args()

    out = a.out
    if out.lower().endswith(".mcstructure"):
        out = out[:-len(".mcstructure")]
    # 自动加时间戳，避免同名结构被客户端缓存
    stamp = time.strftime("%H%M%S")
    if not out.endswith("-" + stamp):
        out = "%s-%s" % (out, stamp)
    out += ".mcstructure"
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)

    tmp = os.path.join(WORK, "export_" + time.strftime("%H%M%S") + ".mcstructure")
    os.makedirs(WORK, exist_ok=True)

    r = subprocess.run([exe("makestruct"), tmp, str(a.cols), str(a.rows), a.orient, str(a.base_id)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    print((r.stdout or "").strip())
    if r.returncode != 0:
        print((r.stderr or "").strip())
        return 1

    # 写入匹配的地图记录
    code, log = imp_apply(tmp, a.world, a.image)
    print(log.strip())
    if code != 0:
        return 1

    shutil.copy2(tmp, out)
    print("结构文件已导出: %s" % out)

    # 同时放一份到世界的 structures 目录，方便直接按名字加载
    wname = os.path.splitext(os.path.basename(out))[0]
    sdir = os.path.join(a.world, "structures")
    os.makedirs(sdir, exist_ok=True)
    shutil.copy2(tmp, os.path.join(sdir, wname + ".mcstructure"))
    print("世界内副本: %s" % os.path.join(sdir, wname + ".mcstructure"))
    print("游戏里用结构方块加载，名称填: %s" % wname)
    return 0


def imp_apply(struct_path, world, image):
    """调用 importstruct 的流程：按结构里的地图 ID 写记录"""
    sys.argv = ["importstruct", struct_path, "--target", world, "--image", image]
    import io
    buf = io.StringIO()
    old = sys.stdout
    sys.stdout = buf
    try:
        code = imp.main()
    finally:
        sys.stdout = old
    return code, buf.getvalue()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())

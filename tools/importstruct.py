# -*- coding: utf-8 -*-
"""把 .mcstructure 引用的地图写进任意存档

用法：
  python importstruct.py 结构.mcstructure --target 目标世界 --image 图片
  python importstruct.py 结构.mcstructure --target 目标世界 --list
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time

from PIL import Image

import netease_crypt as nc

TOOLS = os.path.dirname(os.path.abspath(__file__))
BIN = os.path.join(TOOLS, "bin")
WORK = os.path.join(os.path.dirname(TOOLS), "work")
TILE = 128


def exe(name):
    return os.path.join(BIN, name + ".exe")


def run(name, *args):
    r = subprocess.run([exe(name)] + [str(a) for a in args],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def game_running():
    try:
        r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq Minecraft.Windows.exe"],
                           capture_output=True, text=True)
        return "Minecraft.Windows.exe" in (r.stdout or "")
    except Exception:
        return False


def parse_frames(struct_path):
    code, out = run("structmaps", struct_path)
    # stdout 是 JSON，stderr 是统计
    start = out.find("[")
    end = out.rfind("]")
    if start < 0 or end < 0:
        raise SystemExit("解析结构失败: " + out[:300])
    return json.loads(out[start:end + 1])


def pos_from_name(name):
    m = re.search(r"(\d+)\s*-\s*(\d+)", name)
    if not m:
        return None
    return int(m.group(1)), int(m.group(2))


def decrypt(world, tag):
    dec = os.path.join(WORK, "imp_" + tag)
    shutil.rmtree(dec, ignore_errors=True)
    nc.process_world(world, dec, decrypt=True)
    return dec


def deploy(dec, world):
    if game_running():
        raise SystemExit("游戏正在运行，请先完全退出游戏再写入存档")
    enc = os.path.join(WORK, "imp_enc_" + str(int(time.time())))
    shutil.rmtree(enc, ignore_errors=True)
    nc.process_world(dec, enc, decrypt=False)
    live = os.path.join(world, "db")
    backup = os.path.join(WORK, "db_backup_" + time.strftime("%Y%m%d-%H%M%S"))
    shutil.copytree(live, backup)
    shutil.rmtree(live)
    shutil.copytree(os.path.join(enc, "db"), live)
    return backup


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("structure")
    ap.add_argument("--target", required=True)
    ap.add_argument("--image")
    ap.add_argument("--list", action="store_true")
    a = ap.parse_args()

    frames = parse_frames(a.structure)
    if a.list:
        print("展示框 %d 个，地图 ID:" % len(frames))
        for f in frames:
            print("  %s  uuid=%d  index=%d" % (f["name"], f["map_uuid"], f["map_name_index"]))
        return 0

    if not a.image:
        print("需要 --image 才能生成像素")
        return 1

    # 从名字推行列
    cells = []
    max_r = max_c = 0
    for f in frames:
        rc = pos_from_name(f.get("name", ""))
        if not rc:
            print("无法从名字解析行列:", f.get("name"))
            return 1
        r, c = rc
        max_r, max_c = max(max_r, r), max(max_c, c)
        cells.append((r, c, f))
    print("结构网格：%d 行 × %d 列" % (max_r, max_c))

    img = Image.open(a.image).convert("RGBA")
    tw, th = TILE * max_c, TILE * max_r
    s = max(tw / img.width, th / img.height)
    img = img.resize((int(img.width * s + 0.5), int(img.height * s + 0.5)), Image.LANCZOS)
    left = (img.width - tw) // 2
    top = (img.height - th) // 2
    img = img.crop((left, top, left + tw, top + th))

    tiledir = os.path.join(WORK, "imptiles")
    shutil.rmtree(tiledir, ignore_errors=True)
    os.makedirs(tiledir)

    entries = []
    for r, c, f in cells:
        tile = img.crop(((c - 1) * TILE, (r - 1) * TILE, c * TILE, r * TILE))
        p = os.path.join(tiledir, "t_%d_%d.raw" % (r, c))
        with open(p, "wb") as fh:
            fh.write(tile.tobytes())
        entries.append({
            "mapId": f["map_uuid"],
            "raw": p,
            "slot": 0,
            "nameIndex": f["map_name_index"],
            "name": f.get("name", ""),
        })

    dec = decrypt(a.target, "target")
    mf = os.path.join(tiledir, "manifest.json")
    with open(mf, "w", encoding="utf-8") as fh:
        json.dump(entries, fh, ensure_ascii=False)

    code, out = run("mapbatch", dec, "file:" + os.path.join(TOOLS, "template.map"), mf, "--rec")
    print(out.strip())
    import re
    m = re.search(r"done (\d+)/(\d+)", out)
    written = int(m.group(1)) if m else 0
    total = int(m.group(2)) if m else len(entries)
    if code != 0 or not m or written != len(entries) or total != len(entries):
        print("写入失败：实际写入 %d/%d（应为 %d）" % (written, total, len(entries)))
        return 1

    backup = deploy(dec, a.target)
    print("完成：%d 条地图记录已写入" % len(entries))
    print("db 备份：%s" % backup)
    print("现在进游戏，用结构方块加载这个 .mcstructure 即可")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())

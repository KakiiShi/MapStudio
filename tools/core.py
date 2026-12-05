# -*- coding: utf-8 -*-
"""Map Studio 核心流程：图片 → 锁定地图 → 潜影盒"""

import json
import os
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
ID_FLOOR = -4294966900  # 新地图 ID 起点（负数体系）


def _exe(name):
    return os.path.join(BIN, name + ".exe")


def _run(exe, *args):
    r = subprocess.run([_exe(exe)] + [str(a) for a in args],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def _decrypt(world, tag):
    dec = os.path.join(WORK, "dec_" + tag)
    shutil.rmtree(dec, ignore_errors=True)
    nc.process_world(world, dec, decrypt=True)
    return dec


def _deploy(dec, world):
    enc = os.path.join(WORK, "enc_" + str(int(time.time())))
    shutil.rmtree(enc, ignore_errors=True)
    nc.process_world(dec, enc, decrypt=False)
    live = os.path.join(world, "db")
    backup = os.path.join(WORK, "db_backup_" + time.strftime("%Y%m%d-%H%M%S"))
    shutil.copytree(live, backup)
    shutil.rmtree(live)
    shutil.copytree(os.path.join(enc, "db"), live)
    return backup


def list_maps(world):
    dec = _decrypt(world, "list")
    code, out = _run("maptool", "list", dec)
    keys = [l.strip() for l in out.splitlines() if l.startswith("map_")]
    return keys, dec


def build(image_path, world, cols, rows, progress=None):
    """把图片切成 cols×rows 张 128×128，克隆成锁定地图，装进潜影盒。"""
    log = []

    def say(s):
        log.append(s)
        if progress:
            progress(s)

    os.makedirs(WORK, exist_ok=True)
    keys, dec = list_maps(world)
    TEMPLATE = os.path.join(TOOLS, "template.map")
    if keys:
        template = keys[0]
        say("模板：%s（世界内 %d 张地图）" % (template, len(keys)))
    elif os.path.exists(TEMPLATE):
        template = "file:" + TEMPLATE
        say("模板：内置 template.map（世界内暂无地图）")
    else:
        return "缺少模板且世界里没有地图，无法生成", False

    img = Image.open(image_path).convert("RGBA")
    tw, th = TILE * cols, TILE * rows
    s = max(tw / img.width, th / img.height)
    img = img.resize((int(img.width * s + 0.5), int(img.height * s + 0.5)), Image.LANCZOS)
    left = (img.width - tw) // 2
    top = (img.height - th) // 2
    img = img.crop((left, top, left + tw, top + th))
    say("输出：%d × %d 像素（%d 张地图）" % (tw, th, cols * rows))

    tiledir = os.path.join(WORK, "tiles")
    shutil.rmtree(tiledir, ignore_errors=True)
    os.makedirs(tiledir)

    used = [int(k.split("_")[1]) for k in keys] or [ID_FLOOR]
    base = max(used) + 1
    if base > ID_FLOOR:
        base = ID_FLOOR

    entries = []
    n = 0
    for r in range(rows):
        for c in range(cols):
            tile = img.crop((c * TILE, r * TILE, (c + 1) * TILE, (r + 1) * TILE))
            p = os.path.join(tiledir, "t%02d.raw" % n)
            with open(p, "wb") as f:
                f.write(tile.tobytes())
            entries.append({
                "mapId": base + n,
                "raw": p,
                "slot": n,
                "nameIndex": 300 + n,
                "name": "§b地图 %d-%d" % (r + 1, c + 1),
            })
            n += 1

    mf = os.path.join(tiledir, "manifest.json")
    with open(mf, "w", encoding="utf-8") as f:
        json.dump(entries, f, ensure_ascii=False)

    code, out = _run("mapbatch", dec, template, mf, "--box")
    for line in out.strip().splitlines():
        say("  " + line)
    if code != 0:
        return "\n".join(log) + "\n写入失败", False

    backup = _deploy(dec, world)
    say("db 已备份：%s" % backup)
    say("完成：%d 张锁定地图已装入潜影盒" % (cols * rows))
    return "\n".join(log), True

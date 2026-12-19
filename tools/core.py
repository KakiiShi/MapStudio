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


def game_running():
    """游戏进程是否在运行（LevelDB 独占锁）"""
    try:
        r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq Minecraft.Windows.exe"],
                           capture_output=True, text=True,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return "Minecraft.Windows.exe" in (r.stdout or "")
    except Exception:
        return False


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
    if game_running():
        raise RuntimeError("游戏正在运行，请先完全退出游戏再写入存档")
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
    if game_running():
        return "游戏正在运行，请先完全退出游戏再写入存档", False
    keys, dec = list_maps(world)
    TEMPLATE = os.path.join(TOOLS, "template.map")
    # 内置模板优先：世界里的某条地图记录可能是坏数据（端序不对），不能当模板
    if os.path.exists(TEMPLATE):
        template = "file:" + TEMPLATE
        say("模板：内置 template.map（世界内 %d 张地图）" % len(keys))
    elif keys:
        template = keys[0]
        say("模板：%s（世界内 %d 张地图）" % (template, len(keys)))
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

    used = [int(k.split("_")[1]) for k in keys]
    # 新 ID 往更负的方向走，避免和已有地图撞号（二次导入不会覆盖上一批）
    base = (min(used) - 1) if used else ID_FLOOR

    entries = []
    n = 0
    for r in range(rows):
        for c in range(cols):
            tile = img.crop((c * TILE, r * TILE, (c + 1) * TILE, (r + 1) * TILE))
            p = os.path.join(tiledir, "t%02d.raw" % n)
            with open(p, "wb") as f:
                f.write(tile.tobytes())
            entries.append({
                "mapId": base - n,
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

    # 核对实际写入数量：mapbatch 会输出 done N/M，失败时退出码非 0
    import re
    m = re.search(r"done (\d+)/(\d+)", out)
    written = int(m.group(1)) if m else 0
    total = int(m.group(2)) if m else len(entries)
    if code != 0 or not m or written != len(entries) or total != len(entries):
        return "\n".join(log) + ("\n写入失败：实际写入 %d/%d（应为 %d）" % (written, total, len(entries))), False

    try:
        backup = _deploy(dec, world)
    except RuntimeError as e:
        return "\n".join(log) + "\n" + str(e), False
    say("db 已备份：%s" % backup)
    if "skip shulker box" in out:
        say("完成：%d 张锁定地图已写入（玩家数据解析失败，潜影盒未写入背包）" % (cols * rows))
    else:
        say("完成：%d 张锁定地图已装入潜影盒" % (cols * rows))
    return "\n".join(log), True

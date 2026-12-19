# -*- coding: utf-8 -*-
"""MAP STUDIO 导入器 —— 把 .mapart 包写进网易版基岩存档

用法：
  python import_mapart.py 图片.mapart --world 世界目录

依赖同目录下的：
  mapbatch.exe    （写地图记录）
  template.map    （地图记录模板）
  netease_crypt.py
"""

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import netease_crypt as nc  # noqa: E402


def find_world(path):
    if os.path.exists(os.path.join(path, "level.dat")):
        return path
    raise SystemExit("这个目录不是存档（缺少 level.dat）: %s" % path)


def game_running():
    try:
        r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq Minecraft.Windows.exe"],
                           capture_output=True, text=True)
        return "Minecraft.Windows.exe" in (r.stdout or "")
    except Exception:
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("bundle")
    ap.add_argument("--world", required=True)
    ap.add_argument("--keep-structure-name", action="store_true")
    a = ap.parse_args()

    with open(a.bundle, "r", encoding="utf-8") as f:
        b = json.load(f)
    if b.get("format") != "mapstudio-mapart":
        raise SystemExit("不是 MAP STUDIO 导入包")

    world = find_world(os.path.abspath(a.world))
    cols, rows = b["cols"], b["rows"]
    print("导入包: %d×%d，%d 张地图，%s" % (cols, rows, len(b["maps"]), b["orient"]))

    # 1) 结构文件 → 世界的 structures 目录
    sname = os.path.splitext(os.path.basename(a.bundle))[0]
    sdir = os.path.join(world, "structures")
    os.makedirs(sdir, exist_ok=True)
    spath = os.path.join(sdir, sname + ".mcstructure")
    with open(spath, "wb") as f:
        f.write(base64.b64decode(b["structure"]))
    print("结构已放入:", spath)

    # 2) 解密存档
    work = tempfile.mkdtemp(prefix="mapstudio-")
    dec = os.path.join(work, "dec")
    enc = os.path.join(work, "enc")
    nc.process_world(world, dec, decrypt=True)

    # 3) 写地图记录
    man = []
    for m in b["maps"]:
        raw = os.path.join(work, "map_%d.raw" % m["mapId"])
        with open(raw, "wb") as f:
            f.write(base64.b64decode(m["rgba"]))
        man.append({"mapId": m["mapId"], "raw": raw, "slot": 0,
                    "nameIndex": m["nameIndex"], "name": m["name"]})
    mf = os.path.join(work, "manifest.json")
    with open(mf, "w", encoding="utf-8") as f:
        json.dump(man, f, ensure_ascii=False)

    exe = os.path.join(HERE, "mapbatch.exe")
    tpl = os.path.join(HERE, "template.map")
    if not os.path.exists(exe) or not os.path.exists(tpl):
        raise SystemExit("缺少 mapbatch.exe 或 template.map")

    r = subprocess.run([exe, dec, "file:" + tpl, mf, "--rec"],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    out = ((r.stdout or "") + (r.stderr or "")).strip()
    print(out)
    import re
    m = re.search(r"done (\d+)/(\d+)", out)
    written = int(m.group(1)) if m else 0
    total = int(m.group(2)) if m else len(man)
    if r.returncode != 0 or not m or written != len(man) or total != len(man):
        raise SystemExit("写地图记录失败：实际写入 %d/%d（应为 %d）" % (written, total, len(man)))

    # 4) 加密并替换
    if game_running():
        raise SystemExit("游戏正在运行，请先完全退出游戏再写入存档")
    nc.process_world(dec, enc, decrypt=False)
    live = os.path.join(world, "db")
    backup = os.path.join(work, "db_backup")
    shutil.copytree(live, backup)
    shutil.rmtree(live)
    shutil.copytree(os.path.join(enc, "db"), live)
    print("已写回存档。原 db 备份在:", backup)
    print()
    print("进游戏，用结构方块加载，名称填:", sname)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main())

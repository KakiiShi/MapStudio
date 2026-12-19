import base64
import json
import os
import shutil
import subprocess
import sys
import time
import webview

FROZEN = getattr(sys, "frozen", False)
APP = os.path.dirname(os.path.abspath(sys.executable if FROZEN else __file__))
BUNDLE = getattr(sys, "_MEIPASS", APP)
UI = os.path.join(BUNDLE, "webui")

TILES = 128
BASE_ID = -4294966900
PREFIX = "§b地图 "
_WORLD_DIRS = (
    "MinecraftPC_Netease_PB",   # 新版网易启动器
    "MinecraftPE_Netease",      # 旧版（当前本机使用）
    "MinecraftPE_Netease_Editor",
)


def find_worlds_dir():
    appdata = os.environ.get("APPDATA", "")
    for name in _WORLD_DIRS:
        p = os.path.join(appdata, name, "minecraftWorlds")
        if os.path.isdir(p):
            return p
    return os.path.join(appdata, _WORLD_DIRS[0], "minecraftWorlds")


WORLDS = find_worlds_dir()


def resource(name):
    p = os.path.join(BUNDLE, name)
    return p if os.path.exists(p) else os.path.join(APP, name)


def run(exe, *args):
    r = subprocess.run([exe] + [str(a) for a in args], capture_output=True, text=True, encoding="utf-8", errors="replace", creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def game_running():
    try:
        out = subprocess.run(["tasklist", "/FI", "IMAGENAME eq Minecraft.Windows.exe"],capture_output=True, text=True).stdout
        return "Minecraft.Windows.exe" in out
    except Exception:
        return False


def default_world():
    if not os.path.isdir(WORLDS):
        return ""
    names = [n for n in sorted(os.listdir(WORLDS))
             if os.path.exists(os.path.join(WORLDS, n, "level.dat"))]
    return os.path.join(WORLDS, names[0]) if names else ""


def register_fonts():
    """把内置字体注册到当前进程，保证 WebView 里 local() 也能命中。"""
    try:
        import ctypes
        for name in ("maple-regular.ttf", "maple-semibold.ttf"):
            p = os.path.join(UI, "fonts", name)
            if os.path.exists(p):
                ctypes.windll.gdi32.AddFontResourceExW(p, 0x10, 0)  # FR_PRIVATE
    except Exception:
        pass


class Api:
    def default_world(self):
        return default_world()

    def pick_world(self):
        cur = default_world() or (WORLDS if os.path.isdir(WORLDS) else None)
        res = webview.windows[0].create_file_dialog(
            webview.FOLDER_DIALOG, directory=cur or "")
        if not res:
            return ""
        p = res[0] if isinstance(res, (list, tuple)) else res
        if not os.path.exists(os.path.join(p, "level.dat")):
            return ""
        return p

    def export_structure(self, payload):
        """只导出 .mcstructure 文件，不写存档。"""
        try:
            data = json.loads(payload)
            name = "mapart-%dx%d-%s" % (data["cols"], data["rows"], time.strftime("%H%M%S"))
            res = webview.windows[0].create_file_dialog(
                webview.SAVE_DIALOG,
                directory=os.path.join(os.path.expanduser("~"), "Desktop"),
                save_filename=name + ".mcstructure",
                file_types=("mcstructure 文件 (*.mcstructure)", "所有文件 (*.*)"),
            )
            if not res:
                return ""
            path = res if isinstance(res, str) else res[0]
            if not path.lower().endswith(".mcstructure"):
                path += ".mcstructure"
            with open(path, "wb") as f:
                f.write(base64.b64decode(data["structure"]))
            return "已导出: " + path
        except Exception as e:
            return "导出失败: " + str(e)

    def apply(self, payload):
        lines = []

        def say(s):
            lines.append(s)

        try:
            data = json.loads(payload)
            world = data["world"]
            if not os.path.exists(os.path.join(world, "level.dat")):
                return "存档目录无效"
            if game_running():
                return "游戏正在运行，请先完全退出"

            work = os.path.join(os.path.dirname(os.path.abspath(world)), ".mapstudio_work")
            shutil.rmtree(work, ignore_errors=True)
            os.makedirs(work, exist_ok=True)

            say("写入 %d 张地图（背包生成潜影盒）…" % len(data["maps"]))
            man = []
            for m in data["maps"]:
                raw = os.path.join(work, "m_%d.raw" % m["mapId"])
                with open(raw, "wb") as f:
                    f.write(base64.b64decode(m["rgba"]))
                man.append({"mapId": m["mapId"], "raw": raw, "slot": 0,
                            "nameIndex": m["nameIndex"], "name": m["name"]})

            st = os.path.join(work, "art.mcstructure")
            with open(st, "wb") as f:
                f.write(base64.b64decode(data["structure"]))

            say("解密存档…")
            import netease_crypt as nc
            dec = os.path.join(work, "dec")
            enc = os.path.join(work, "enc")
            nc.process_world(world, dec, decrypt=True)

            mf = os.path.join(work, "manifest.json")
            with open(mf, "w", encoding="utf-8") as f:
                json.dump(man, f, ensure_ascii=False)

            code, out = run(resource("mapbatch.exe"), dec,
                            "file:" + resource("template.map"), mf, "--box")
            tail = out.strip().splitlines()
            say(tail[-1] if tail else code)
            import re
            mm = re.search(r"done (\d+)/(\d+)", out)
            written = int(mm.group(1)) if mm else 0
            total = int(mm.group(2)) if mm else len(data["maps"])
            if code != 0 or not mm or written != len(data["maps"]) or total != len(data["maps"]):
                return "\n".join(lines) + ("\n写记录失败：实际写入 %d/%d（应为 %d）" % (written, total, len(data["maps"])))

            say("加密并写回…")
            nc.process_world(dec, enc, decrypt=False)
            live = os.path.join(world, "db")
            shutil.copytree(live, os.path.join(work, "db_backup"))
            shutil.rmtree(live)
            shutil.copytree(os.path.join(enc, "db"), live)

            sdir = os.path.join(world, "structures")
            os.makedirs(sdir, exist_ok=True)
            name = "mapart-" + time.strftime("%m%d-%H%M%S")
            shutil.copy2(st, os.path.join(sdir, name + ".mcstructure"))

            say("完成！" + ("潜影盒已放进背包（首个空槽）" if "skip shulker box" not in out
                          else "地图已写入（玩家数据解析失败，潜影盒未写入背包）"))
            say("结构已放入世界：structures/" + name + ".mcstructure")
            say("也可以进游戏用结构方块加载，名称填 " + name)
            return "\n".join(lines)
        except Exception as e:
            return "\n".join(lines + ["错误：" + str(e)])


def main():
    api = Api()
    webview.create_window(
        "Map Studio",
        os.path.join(UI, "index.html"),
        js_api=api,
        width=1120,
        height=780,
        min_size=(940, 620),
        background_color="#f2efe7",
    )
    webview.start(http_server=True)


if __name__ == "__main__":
    if len(sys.argv) >= 7 and sys.argv[1] == "--cli":
        import tempfile
        from PIL import Image

        img, world, cols, rows, orient = sys.argv[2:7]
        cols, rows = int(cols), int(rows)
        work = tempfile.mkdtemp(prefix="mscli-")

        st = os.path.join(work, "s.mcstructure")
        code, out = run(resource("makestruct.exe"), st, cols, rows, orient, BASE_ID)
        if code != 0:
            print("结构生成失败:", out)
            sys.exit(1)
        structure_b64 = base64.b64encode(open(st, "rb").read()).decode()

        im = Image.open(img).convert("RGBA")
        W, H = cols * TILES, rows * TILES
        s = max(W / im.width, H / im.height)
        im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
        left, top = (im.width - W) // 2, (im.height - H) // 2
        im = im.crop((left, top, left + W, top + H))

        maps = []
        for r in range(rows):
            for c in range(cols):
                idx = r * cols + c
                tile = im.crop((c * TILES, r * TILES, (c + 1) * TILES, (r + 1) * TILES))
                maps.append({
                    "mapId": BASE_ID + idx, "nameIndex": 300 + idx,
                    "name": PREFIX + "%d-%d" % (r + 1, c + 1),
                    "rgba": base64.b64encode(tile.tobytes()).decode(),
                })

        payload = json.dumps({
            "world": world, "cols": cols, "rows": rows, "orient": orient,
            "structure": structure_b64, "maps": maps,
        }, ensure_ascii=False)
        print(Api().apply(payload))
    else:
        main()
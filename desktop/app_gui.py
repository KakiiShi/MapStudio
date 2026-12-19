# -*- coding: utf-8 -*-
"""Map Studio 桌面版 —— 图片 → 基岩版地图画（写入存档 + 导出结构）

双击运行；命令行测试用：
  MapStudio.exe --cli 图片 存档目录 列 行 wall|floor
"""

import os
import queue
import shutil
import subprocess
import sys
import threading
import time
import tkinter as tk
from tkinter import filedialog, messagebox, ttk

APP = os.path.dirname(os.path.abspath(sys.executable if getattr(sys, "frozen", False) else __file__))
BUNDLE = getattr(sys, "_MEIPASS", APP)
TILES = 128
BASE_ID = -4294966900
PREFIX = "§b地图 "

WORLDS = None
for _name in ("MinecraftPC_Netease_PB", "MinecraftPE_Netease", "MinecraftPE_Netease_Editor"):
    _p = os.path.join(os.environ.get("APPDATA", ""), _name, "minecraftWorlds")
    if os.path.isdir(_p):
        WORLDS = _p
        break
if WORLDS is None:
    WORLDS = os.path.join(os.environ.get("APPDATA", ""), "MinecraftPC_Netease_PB", "minecraftWorlds")


def resource(name):
    p = os.path.join(BUNDLE, name)
    return p if os.path.exists(p) else os.path.join(APP, name)


def run(exe, *args):
    r = subprocess.run([exe] + [str(a) for a in args],
                       capture_output=True, text=True,
                       encoding="utf-8", errors="replace",
                       creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return r.returncode, (r.stdout or "") + (r.stderr or "")


def process(img, world, cols, rows, orient, say=lambda s: None):
    from PIL import Image
    import json
    import netease_crypt as nc

    work = os.path.join(os.path.dirname(os.path.abspath(world)), ".mapstudio_work")
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(work, exist_ok=True)

    say("切图 %d×%d ..." % (cols, rows))
    im = Image.open(img).convert("RGBA")
    W, H = cols * TILES, rows * TILES
    s = max(W / im.width, H / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    left = (im.width - W) // 2
    top = (im.height - H) // 2
    im = im.crop((left, top, left + W, top + H))

    man = []
    for r in range(rows):
        for c in range(cols):
            idx = r * cols + c
            tile = im.crop((c * TILES, r * TILES, (c + 1) * TILES, (r + 1) * TILES))
            p = os.path.join(work, "m%03d.raw" % idx)
            with open(p, "wb") as f:
                f.write(tile.tobytes())
            man.append({"mapId": BASE_ID + idx, "raw": p, "slot": idx,
                        "nameIndex": 300 + idx,
                        "name": PREFIX + "%d-%d" % (r + 1, c + 1)})

    say("生成结构 ...")
    st = os.path.join(work, "art.mcstructure")
    code, out = run(resource("makestruct.exe"), st, cols, rows, orient, BASE_ID)
    if code != 0:
        raise RuntimeError(out)
    say("  " + out.strip())

    say("解密存档 ...")
    dec = os.path.join(work, "dec")
    enc = os.path.join(work, "enc")
    nc.process_world(world, dec, decrypt=True)

    say("写入地图记录 ...")
    mf = os.path.join(work, "manifest.json")
    with open(mf, "w", encoding="utf-8") as f:
        json.dump(man, f, ensure_ascii=False)
    code, out = run(resource("mapbatch.exe"), dec, "file:" + resource("template.map"), mf, "--rec")
    for line in out.strip().splitlines()[-5:]:
        say("  " + line)
    if code != 0 or "done " not in out:
        raise RuntimeError("写记录失败\n" + out)

    say("加密并写回 ...")
    nc.process_world(dec, enc, decrypt=False)
    live = os.path.join(world, "db")
    shutil.copytree(live, os.path.join(work, "db_backup"))
    shutil.rmtree(live)
    shutil.copytree(os.path.join(enc, "db"), live)

    sdir = os.path.join(world, "structures")
    os.makedirs(sdir, exist_ok=True)
    name = "mapart-" + time.strftime("%m%d-%H%M%S")
    shutil.copy2(st, os.path.join(sdir, name + ".mcstructure"))
    say("")
    say("完成！结构名：" + name)
    say("进游戏用结构方块加载，名称填 " + name)
    return name


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Map Studio")
        self.geometry("720x560")
        self.minsize(680, 520)
        try:
            self.iconbitmap(resource("app.ico"))
        except Exception:
            pass

        self.image_path = tk.StringVar()
        self.world_path = tk.StringVar()
        self.cols = tk.IntVar(value=2)
        self.rows = tk.IntVar(value=2)
        self.orient = tk.StringVar(value="wall")
        self.status = tk.StringVar(value="准备就绪")
        self.q = queue.Queue()

        self._build()
        self.after(80, self._pump)

    def _build(self):
        pad = {"padx": 10, "pady": 4}
        frm = ttk.Frame(self, padding=14)
        frm.pack(fill="both", expand=True)

        ttk.Label(frm, text="1. 选择图片").grid(row=0, column=0, sticky="w", **pad)
        ttk.Entry(frm, textvariable=self.image_path, width=64).grid(row=1, column=0, sticky="we", **pad)
        ttk.Button(frm, text="浏览...", command=self.pick_image).grid(row=1, column=1, **pad)

        ttk.Label(frm, text="2. 选择存档").grid(row=2, column=0, sticky="w", pady=(14, 4), padx=10)
        ttk.Entry(frm, textvariable=self.world_path, width=64).grid(row=3, column=0, sticky="we", **pad)
        ttk.Button(frm, text="浏览...", command=self.pick_world).grid(row=3, column=1, **pad)

        box = ttk.LabelFrame(frm, text="3. 尺寸与摆放", padding=10)
        box.grid(row=4, column=0, columnspan=2, sticky="we", padx=10, pady=(14, 4))
        ttk.Label(box, text="列").pack(side="left")
        ttk.Spinbox(box, from_=1, to=8, width=4, textvariable=self.cols).pack(side="left", padx=(6, 16))
        ttk.Label(box, text="行").pack(side="left")
        ttk.Spinbox(box, from_=1, to=8, width=4, textvariable=self.rows).pack(side="left", padx=(6, 24))
        ttk.Radiobutton(box, text="竖放（挂墙）", value="wall", variable=self.orient).pack(side="left")
        ttk.Radiobutton(box, text="横放（铺地）", value="floor", variable=self.orient).pack(side="left", padx=(12, 0))

        self.btn = ttk.Button(frm, text="生成并写入存档", command=self.start)
        self.btn.grid(row=5, column=0, columnspan=2, sticky="we", padx=10, pady=(18, 6))

        self.bar = ttk.Progressbar(frm, mode="indeterminate")
        self.bar.grid(row=6, column=0, columnspan=2, sticky="we", padx=10)

        self.log = tk.Text(frm, height=12, wrap="word", font=("Consolas", 9))
        self.log.grid(row=7, column=0, columnspan=2, sticky="nsew", padx=10, pady=(10, 4))

        ttk.Label(frm, textvariable=self.status, foreground="#555").grid(
            row=8, column=0, columnspan=2, sticky="w", padx=10, pady=(0, 8))

        frm.columnconfigure(0, weight=1)
        frm.rowconfigure(7, weight=1)

    def pick_image(self):
        p = filedialog.askopenfilename(
            title="选择图片",
            filetypes=[("图片", "*.png *.jpg *.jpeg *.webp *.bmp"), ("所有文件", "*.*")])
        if p:
            self.image_path.set(p)

    def pick_world(self):
        p = filedialog.askdirectory(title="选择存档目录（含 level.dat）",
                                    initialdir=WORLDS if os.path.isdir(WORLDS) else None)
        if p:
            self.world_path.set(p)

    def say(self, text):
        self.q.put(("log", text))

    def start(self):
        img = self.image_path.get().strip()
        world = self.world_path.get().strip()
        if not os.path.isfile(img):
            messagebox.showerror("Map Studio", "请先选择图片")
            return
        if not os.path.exists(os.path.join(world, "level.dat")):
            messagebox.showerror("Map Studio", "存档目录不对（里面要有 level.dat）")
            return
        try:
            if "Minecraft.Windows.exe" in subprocess.run(
                    ["tasklist", "/FI", "IMAGENAME eq Minecraft.Windows.exe"],
                    capture_output=True, text=True).stdout:
                messagebox.showerror("Map Studio", "游戏正在运行，请先完全退出")
                return
        except Exception:
            pass

        self.btn.config(state="disabled")
        self.bar.start(12)
        self.log.delete("1.0", "end")
        self.status.set("处理中...")
        threading.Thread(target=self.work,
                         args=(img, world, self.cols.get(), self.rows.get(), self.orient.get()),
                         daemon=True).start()

    def work(self, img, world, cols, rows, orient):
        try:
            name = process(img, world, cols, rows, orient, self.say)
            self.q.put(("done", "完成 · " + name))
        except Exception as e:
            self.q.put(("error", str(e)))

    def _pump(self):
        try:
            while True:
                kind, msg = self.q.get_nowait()
                if kind == "log":
                    self.log.insert("end", msg + "\n")
                    self.log.see("end")
                elif kind == "done":
                    self.bar.stop()
                    self.btn.config(state="normal")
                    self.status.set(msg)
                elif kind == "error":
                    self.bar.stop()
                    self.btn.config(state="normal")
                    self.status.set("失败")
                    self.log.insert("end", "\n错误：" + msg + "\n")
                    messagebox.showerror("Map Studio", msg)
        except queue.Empty:
            pass
        self.after(120, self._pump)


if __name__ == "__main__":
    if len(sys.argv) >= 7 and sys.argv[1] == "--cli":
        _, _, img, world, cols, rows, orient = sys.argv[:7]
        try:
            name = process(img, world, int(cols), int(rows), orient, lambda s: print(s, flush=True))
            print("OK", name)
        except Exception as e:
            print("FAIL", e)
            sys.exit(1)
    else:
        App().mainloop()

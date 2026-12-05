# -*- coding: utf-8 -*-
"""MAP STUDIO — 本地服务

python app.py   →   http://127.0.0.1:8791
"""

import base64
import json
import os
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
sys.path.insert(0, os.path.join(ROOT, "tools"))

import core  # noqa: E402

WORLDS = os.path.join(os.environ.get("APPDATA", ""),
                      "MinecraftPE_Netease", "minecraftWorlds")
UPLOADS = os.path.join(ROOT, "uploads")
PORT = 8791


def world_list():
    out = []
    if not os.path.isdir(WORLDS):
        return out
    for name in os.listdir(WORLDS):
        p = os.path.join(WORLDS, name)
        if not os.path.isdir(p) or not os.path.exists(os.path.join(p, "level.dat")):
            continue
        title = ""
        lv = os.path.join(p, "levelname.txt")
        if os.path.exists(lv):
            try:
                title = open(lv, "rb").read().decode("utf-8", "replace").strip()
            except Exception:
                title = ""
        out.append({"id": name, "title": name, "mtime": os.path.getmtime(p)})
    out.sort(key=lambda x: x["mtime"], reverse=True)
    return out


def browse(path):
    """列出目录；path 为空时返回所有盘符。"""
    if not path:
        drives = []
        for d in "CDEFGHIJ":
            root = d + ":\\\\"
            if os.path.isdir(root):
                drives.append({"name": root, "path": root, "isWorld": False})
        return {"path": "", "parent": "", "dirs": drives, "isWorld": False}

    path = os.path.abspath(path)
    if not os.path.isdir(path):
        return {"path": path, "parent": "", "dirs": [], "isWorld": False}

    dirs = []
    try:
        for name in sorted(os.listdir(path)):
            full = os.path.join(path, name)
            if not os.path.isdir(full):
                continue
            try:
                dirs.append({
                    "name": name,
                    "path": full,
                    "isWorld": os.path.exists(os.path.join(full, "level.dat")),
                })
            except Exception:
                pass
    except Exception:
        pass

    parent = os.path.dirname(path)
    if parent == path:
        parent = ""
    return {
        "path": path,
        "parent": parent,
        "dirs": dirs,
        "isWorld": os.path.exists(os.path.join(path, "level.dat")),
    }


def game_running():
    try:
        r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq Minecraft.Windows.exe"],
                           capture_output=True, text=True, timeout=10)
        return "Minecraft.Windows.exe" in r.stdout
    except Exception:
        return False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/worlds":
            return self._send(200, json.dumps(world_list(), ensure_ascii=False))
        if path == "/api/status":
            return self._send(200, json.dumps({"gameRunning": game_running()}))
        if path == "/api/browse":
            from urllib.parse import urlparse, parse_qs
            q = parse_qs(urlparse(self.path).query)
            target = q.get("path", [""])[0]
            return self._send(200, json.dumps(browse(target), ensure_ascii=False))
        if path == "/":
            path = "/index.html"
        fp = os.path.join(WEB, path.lstrip("/"))
        if os.path.isfile(fp):
            ctype = {"html": "text/html; charset=utf-8", "css": "text/css",
                     "js": "application/javascript", "png": "image/png"}.get(
                fp.rsplit(".", 1)[-1], "application/octet-stream")
            with open(fp, "rb") as f:
                return self._send(200, f.read(), ctype)
        return self._send(404, "not found", "text/plain")

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        try:
            data = json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:
            return self._send(400, json.dumps({"error": "bad json"}))

        if self.path == "/api/export":
            if game_running():
                return self._send(200, json.dumps(
                    {"ok": False, "log": "游戏正在运行，请先完全关闭客户端"}, ensure_ascii=False))
            world = data.get("world", "")
            cols = int(data.get("cols", 1))
            rows = int(data.get("rows", 1))
            orient = data.get("orient", "wall")
            out = data.get("out", "")
            img_b64 = data.get("image", "")
            if not world or not img_b64 or not out:
                return self._send(400, json.dumps({"error": "missing args"}))
            os.makedirs(UPLOADS, exist_ok=True)
            p = os.path.join(UPLOADS, "export-%s.png" % time.strftime("%Y%m%d-%H%M%S"))
            with open(p, "wb") as f:
                f.write(base64.b64decode(img_b64.split(",")[-1]))
            world_path = world if os.path.isabs(world) else os.path.join(WORLDS, world)
            cmd = [sys.executable, os.path.join(ROOT, "tools", "exportstruct.py"), p,
                   "--world", world_path, "--cols", str(cols), "--rows", str(rows),
                   "--orient", orient, "--out", out]
            try:
                r = subprocess.run(cmd, cwd=os.path.join(ROOT, "tools"),
                                   capture_output=True, text=True,
                                   encoding="utf-8", errors="replace", timeout=600)
                log = (r.stdout or "") + (r.stderr or "")
                ok = r.returncode == 0
            except Exception as e:
                log, ok = "导出失败: %s" % e, False
            return self._send(200, json.dumps({"ok": ok, "log": log}, ensure_ascii=False))

        if self.path == "/api/apply":
            if game_running():
                return self._send(200, json.dumps(
                    {"ok": False, "log": "游戏正在运行，请先完全关闭客户端"}, ensure_ascii=False))
            world = data.get("world", "")
            cols = int(data.get("cols", 1))
            rows = int(data.get("rows", 1))
            img_b64 = data.get("image", "")
            if not world or not img_b64:
                return self._send(400, json.dumps({"error": "missing args"}))
            os.makedirs(UPLOADS, exist_ok=True)
            p = os.path.join(UPLOADS, "upload-%s.png" % time.strftime("%Y%m%d-%H%M%S"))
            with open(p, "wb") as f:
                f.write(base64.b64decode(img_b64.split(",")[-1]))
            try:
                world_path = world if os.path.isabs(world) else os.path.join(WORLDS, world)
                log, ok = core.build(p, world_path, cols, rows)
            except Exception as e:
                log, ok = "执行失败: %s" % e, False
            return self._send(200, json.dumps({"ok": ok, "log": log}, ensure_ascii=False))

        return self._send(404, "not found", "text/plain")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    os.makedirs(UPLOADS, exist_ok=True)
    os.makedirs(core.WORK, exist_ok=True)
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print("Map Studio: http://127.0.0.1:%d" % PORT)
    srv.serve_forever()

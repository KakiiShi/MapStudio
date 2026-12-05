# -*- coding: utf-8 -*-
"""网易存档加解密（被动模式，默认密钥 88329851）"""

import os
import shutil
import sys

HEADER = bytes([0x80, 0x1D, 0x30, 0x01])
HEADER2 = bytes([0x90, 0x1D, 0x30, 0x01])
KEY = b"88329851"
LDB_MAGIC = bytes.fromhex("57FB808B247547DB")


def is_encrypted(data):
    return len(data) >= 4 and (data[:4] == HEADER or data[:4] == HEADER2)


def xor(data, key):
    out = bytearray(data)
    for i in range(len(out)):
        out[i] ^= key[i % len(key)]
    return bytes(out)


def decrypt_file(data, key=KEY):
    if not is_encrypted(data):
        return None
    return xor(data[4:], key)


def encrypt_file(data, key=KEY):
    return HEADER + xor(data, key)


def process_world(src, dst, decrypt=True, key=KEY):
    if not os.path.isdir(src):
        raise SystemExit("源目录不存在: %s" % src)
    src_db = os.path.join(src, "db")
    if not os.path.isdir(src_db):
        raise SystemExit("没有 db 目录: %s" % src_db)
    if os.path.exists(dst):
        shutil.rmtree(dst)
    shutil.copytree(src, dst)

    db = os.path.join(dst, "db")

    changed = 0
    for name in os.listdir(db):
        p = os.path.join(db, name)
        if not os.path.isfile(p):
            continue
        if not (name == "CURRENT" or name.startswith("MANIFEST-") or name.endswith(".ldb")):
            continue
        data = open(p, "rb").read()
        if decrypt:
            out = decrypt_file(data, key)
        else:
            out = encrypt_file(data, key)
        if out is None:
            continue
        open(p, "wb").write(out)
        changed += 1
    return changed


if __name__ == "__main__":
    src, dst = sys.argv[1], sys.argv[2]
    mode = sys.argv[3] if len(sys.argv) > 3 else "dec"
    n = process_world(src, dst, decrypt=(mode == "dec"))
    print("处理 %d 个文件 -> %s" % (n, dst))

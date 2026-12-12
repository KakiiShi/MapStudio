"""Generate still assets for the Map Studio promo video."""
import os
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "assets")
os.makedirs(ASSETS, exist_ok=True)

src = Image.open(os.path.join(ASSETS, "demo-src.jpg")).convert("RGB")
w, h = src.size
side = min(w, h)
left = (w - side) // 2
top = (h - side) // 2
sq = src.crop((left, top, left + side, top + side))

# --- 2x2 map tiles: 128px each, limited palette, then nearest-upscaled ---
for r in range(2):
    for c in range(2):
        tile = sq.crop((c * side // 2, r * side // 2, (c + 1) * side // 2, (r + 1) * side // 2))
        tile = tile.resize((128, 128), Image.LANCZOS)
        tile = tile.quantize(colors=48, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
        big = tile.resize((512, 512), Image.NEAREST)
        big.save(os.path.join(ASSETS, f"tile_{r}{c}.png"))
print("tiles ok")

# --- 1x1 preview (whole image, 128) ---
one = sq.resize((128, 128), Image.LANCZOS).quantize(colors=48, dither=Image.NONE).convert("RGB")
one.resize((512, 512), Image.NEAREST).save(os.path.join(ASSETS, "tile_full.png"))

# --- paper grain ---
rng = np.random.default_rng(7)
grain = rng.normal(0, 1, (256, 256))
grain = (grain - grain.min()) / (grain.max() - grain.min())
alpha = (np.abs(grain - 0.5) * 2 * 26).astype(np.uint8)
rgba = np.zeros((256, 256, 4), dtype=np.uint8)
rgba[..., 0] = 30
rgba[..., 1] = 26
rgba[..., 2] = 20
rgba[..., 3] = alpha
Image.fromarray(rgba, "RGBA").save(os.path.join(ASSETS, "grain.png"))

# --- stone block face: 16x16 texels, upscaled 8x with hard pixel edges ---
rng = np.random.default_rng(11)
tex = np.zeros((16, 16), dtype=np.float32)
base = 96
for _ in range(26):
    x, y = rng.integers(0, 15), rng.integers(0, 15)
    ww, hh = rng.integers(2, 6), rng.integers(2, 6)
    v = rng.integers(-22, 20)
    tex[y:y + hh, x:x + ww] += v
tex += rng.normal(0, 5, (16, 16))
tex = np.clip(base + tex, 40, 160).astype(np.uint8)
img16 = Image.fromarray(tex, "L").convert("RGB")
img = img16.resize((128, 128), Image.NEAREST)
arr = np.array(img).astype(np.int16)
# block-face shading: darker right/bottom edges
arr[:, -2:] = (arr[:, -2:] * 0.78).astype(np.int16)
arr[-2:, :] = (arr[-2:, :] * 0.78).astype(np.int16)
arr[:, :1] = (arr[:, :1] * 1.12).astype(np.int16)
arr[:1, :] = (arr[:1, :] * 1.12).astype(np.int16)
Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB").save(os.path.join(ASSETS, "stone.png"))
print("grain/stone ok")

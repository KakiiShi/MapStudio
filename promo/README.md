# Map Studio 宣传片

成片：`out/MapStudio-promo.mp4` · 1920×1080 · 30fps · 42.0 秒 · 约 10 MB

```
00  0.0 – 3.6   片头：红黑图标浮现 → MAP STUDIO → 一句话说明 → BY KAKI → 两个方块分开
01  3.6 – 8.4   每张地图只有 128 × 128 个像素
02  8.4 –13.2   图片被压进 128 × 128，切成 2×2
03 13.2 –20.4   Map Studio 桌面版：选图 → 4×4 → 写入 → 完成
04 20.4 –25.2   背包里生成潜影盒 + 16 张锁定地图
05 25.2 –27.6   实机录屏：进游戏，挂上墙
06 27.6 –34.8   卖点两页：不用装任何东西 / 画质不打折（64 格拼图翻开）
07 34.8 –42.0   Logo + 一句话卖点 + 下载地址
```

## 这是怎么做出来的

没有用剪辑软件，也没有用生成式视频模型。整条片子是**一个 HTML 页面 + 一条时间轴**，
用无头 Chrome 逐帧截图，再用 ffmpeg 合成：

- **画面**：`promo.html` + `promo.js`，所有元素由 `seek(t)` 根据时间算出位置/透明度，
  没有 CSS 动画，所以每一帧都可以精确复现、随时改文案重渲染。
  片头 3.6 秒单独一段（`INTRO`），正片时间轴整体后移，`T` 里仍是正片自己的 0–38.4 秒。
- **界面**：`tools/ui-shot.js` 用 CDP 驱动真实桌面版，截 2× 图，共 4 个状态
  （2×2 / 4×4 / 写入中 / 完成）。
- **实机**：你提供的录屏按 `assets/game/` 里的 72 帧序列播放（2.4 秒，30fps），
  裁掉了窗口标题栏（`crop=2350:810:0:36`），缩放到 1920×662。
- **官网**：`tools/site-shot.js` 用无头 Chrome 截 `site/index.html` 整页长图（900 宽、2 倍），
  片尾放进浏览器窗口里，再让页面在窗口里慢慢往下滚。
- **地图画**：用软件自己的算法把原图压成 128px / 48 色，2×2 切片；
  第 6 场右侧的 64 格拼图就是这张图按 8×8 切开、每格填一块。
- **音乐**：`tools/music.py` 用 numpy 合成，100 BPM、16 小节，正好 38.4 秒；
  前面再接 3.6 秒片头（低频 drone + Logo 轻击 + 上行的 riser），总长 42.0 秒。
  场景切换点都落在小节线上（8.4 / 13.2 / 20.4 / 25.2 / 27.6 / 30.0 翻页 / 34.8），
  whoosh、点击、翻页、落地、Logo 重音都写在代码里。
- **渲染**：`tools/render.js` 以 2 倍分辨率（3840×2160）截图，ffmpeg 用 lanczos 缩到 1080p，
  等于超采样抗锯齿，字比直接 1080p 截图干净很多。

## 换一段实机录屏

录屏要 30fps、裁掉标题栏，取 2.4 秒（72 帧）：

```powershell
ffmpeg -y -ss 119.2 -i 录屏.mp4 -vf "crop=2350:810:0:36,fps=30,scale=1920:662:flags=lanczos" `
  -frames:v 72 -q:v 3 assets/game/f_%03d.jpg
```

（`crop` 的两个数字是录屏窗口的内容尺寸，换成你自己的；`-ss` 是起点。）
改完重渲染即可，`promo.js` 里 `GAME_N = 72` 对应帧数。

## 文件

```
promo.html          画面结构 + 全部样式（纸、墨、红、Maple Mono）
promo.js            时间轴：window.seek(t)，T 对象里是七个场景的时间点
assets/             截图、地图切片、实机帧、纸纹
tools/cdp.js        极简 Chrome DevTools Protocol 驱动（无 npm 依赖）
tools/ui-shot.js    截桌面版四个状态 ui-a/b/c/d
tools/site-shot.js  截官网整页长图 site-full.png（900 宽）
tools/gen_assets.py 生成 128px 地图切片、纸纹、石头
tools/render.js     逐帧渲染到 frames/
tools/music.py      合成配乐 out/score.wav
tools/build.ps1     一键：起服务 → 生成素材 → 配乐 → 渲染 → 编码
out/                成片
stills/             调试用静帧
```

## 改它

| 想改什么 | 改哪里 |
|---|---|
| 文案 | `promo.html` 里对应的 id（`#s1l2`、`#s2h`、`#p1 .row`…） |
| 场景时长 | `promo.js` 顶部 `T`；同时改 `tools/music.py` 里的 `sec` 和 `prog` 小节数 |
| 配色 | `promo.html` 的 `:root`（`--paper` `--ink` `--accent`） |
| 换演示图 | 替换 `assets/demo-src.jpg`，重跑 `gen_assets.py` 和 `tools/ui-shot.js` |
| 换实机 | 见上面「换一段实机录屏」 |
| 音乐 | `tools/music.py` 的 `CH` 和弦表、`pattern`、鼓组条件 |

改完重渲染：

```powershell
powershell -ExecutionPolicy Bypass -File tools\build.ps1
```

## 环境

Windows + Chrome + Node 18+ + ffmpeg + Python 3（Pillow / numpy / scipy）。
渲染前需要一个静态服务（`build.ps1` 会自己起在 8777 端口）。

## 取舍

- 128×128 是地图画的真实分辨率，所以第 2 场能明显看到色块；换一张高对比的图会更“像素”。
- 第 5 场是实机录屏，但边角做了暗角、外面加了深色底和说明文字——是“包装过的实机”，
  不是原片直出。
- 竖版（9:16）没有做。同一套素材可以重排一版，工作量主要在重新构图。
- 视频里没有旁白，信息全靠字幕和音乐。

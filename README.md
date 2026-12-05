# Map Studio

把图片变成《我的世界》**基岩版**（网易中国版）的地图画。

- 纯静态下载页 + Windows 桌面版
- 桌面版界面用 WebView2（HTML/CSS/JS），文件写入用 Python 桥接
- 不联网、不上传，所有处理都在本机

## 它能做什么

| 功能 | 说明 |
|---|---|
| 图片 → 地图画 | 每张地图固定 128×128 像素 |
| 拼贴 | 1×1 ~ 8×8，自动切片 |
| 摆放 | 竖放（挂墙）/ 横放（铺地） |
| 写入存档 | 背包生成潜影盒（内含全部锁定地图）+ 结构放进世界 |
| 导出结构 | 只生成 `.mcstructure` 文件 |

## 目录

```
desktop/            桌面版
├─ app_web.py       WebView2 外壳 + Python 桥接
├─ app_gui.py       早期 tkinter 版（保留参考）
├─ webui/           界面：index.html / app.js / struct.js / styles.css / fonts
├─ subset_fonts.py  字体子集化脚本
├─ makestruct.exe   结构生成器（Go 编译）
├─ mapbatch.exe     地图记录写入器（Go 编译）
└─ template.map     地图记录模板（65535 字节的地图 NBT 原型）

site/               下载页
├─ index.html
├─ icon.svg
├─ fonts/           Maple Mono NF CN（子集化）
├─ web/             网页版工具（旧方案，保留）
└─ mapart-importer.zip

tools/              构建脚本与源码辅助
├─ netease_crypt.py 网易存档 XOR 加解密
├─ importstruct.py  按结构写入地图记录
└─ exportstruct.py  生成结构 + 写入记录

legacy/local-server/  早期的本地服务版（Flask 风格，用 http.server）
```

## 构建

### 1. Go 工具

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-go.ps1
```

需要 Go 1.21+。会编译出 `makestruct.exe` / `mapbatch.exe` / `maptool.exe`。

### 2. 桌面版

```powershell
cd desktop
py -3.13 -m PyInstaller --noconfirm --clean --onefile --windowed `
  --name MapStudioWeb --icon app.ico `
  --hidden-import netease_crypt --hidden-import webview --hidden-import clr `
  --add-data "webui;webui" --add-data "makestruct.exe;." `
  --add-data "mapbatch.exe;." --add-data "template.map;." --add-data "app.ico;." `
  app_web.py
```

产物：`desktop/dist/MapStudioWeb.exe`（约 65 MB）

## 原理

1. **地图像素存在存档里**：LevelDB 的 `map_<id>` 记录，`colors` 是 128×128×4 字节 RGBA
2. **结构文件只存引用**：`.mcstructure` 里是发光展示框 + `map_uuid`，不含像素
3. 所以「结构」和「地图记录」必须配套写入

### 为什么不能重新编码地图 NBT

客户端解析地图记录时对字段顺序敏感——重新编码会导致崩溃。
所以写入采用**字节级克隆**：复制一份模板记录，只改 `mapId`（8 字节）和 `colors`（65536 字节），
再把 `mapLocked` 置 1，防止地形重绘覆盖。

### 网易存档加密

```
头部 [0x80, 0x1D, 0x30, 0x01] + 每文件 XOR 密钥 "88329851"
```

解密后是标准 LevelDB。写入流程：解密 → 改库 → 重新加密 → 整目录替换，全程自动备份。

## 已知限制

- 只支持网易版（中国版）存档；国际版存档未加密，用不上这个工具
- 导入器/桌面版是 Windows 专用
- 写入前必须完全退出游戏（LevelDB 独占锁）
- 结构方块按名字缓存，同名结构改了不会重新读取 → 结构名自动带时间戳

## License

MIT

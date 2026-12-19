# Map Studio

把图片变成《我的世界》**基岩版**（网易中国版）的地图画。

纯本地工具：Windows 桌面版负责切图、生成结构、写入存档；不联网、不上传。

## 功能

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
├─ app_web.py       WebView2 外壳 + Python 桥接（写存档、加密、放结构）
├─ app_gui.py       早期 tkinter 版本，仅作参考
├─ webui/           界面：index.html / app.js / struct.js / styles.css
│  ├─ assets/       预览区底图
│  └─ fonts/        Maple Mono 字体子集
├─ app.ico          应用图标（多尺寸）
├─ template.map     地图记录模板
└─ netease_crypt.py 网易存档加解密

tools/
├─ src/makestruct/  生成 .mcstructure
├─ src/mapbatch/    写入地图记录 / 生成潜影盒
├─ src/maptool/     查看、提取、修补存档里的地图
├─ src/structmaps/  从结构文件读出展示框与地图引用
├─ src/third_party/ bedrock-world-operator 本地副本（修了 level.dat 短读）
├─ build-go.ps1     编译上面四个 Go 工具
├─ netease_crypt.py 加解密
├─ importstruct.py  按结构写入地图记录
├─ exportstruct.py  生成结构并写入
└─ import_mapart.py 导入 .mapart 包
```

## 构建

### 1. Go 工具

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-go.ps1
```

需要 Go 1.21+。产出 `makestruct.exe` / `mapbatch.exe` / `maptool.exe` / `structmaps.exe`。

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

产物：`desktop/dist/MapStudioWeb.exe`

## 原理

- 基岩版地图的像素存在存档 LevelDB 的 `map_<id>` 记录里（128×128 RGBA）
- `.mcstructure` 只保存发光展示框和 `map_uuid` 引用，不含像素
- 写入采用**字节级克隆模板**，只改 `mapId` 和 `colors`，避免重编码导致客户端崩溃
- 地图记录必须锁定（`mapLocked = 1`），否则会被地形重绘覆盖

### 存档加密

```
头部 [0x80, 0x1D, 0x30, 0x01] + 每文件 XOR 密钥 "88329851"
```

解密后是标准 LevelDB。写入流程：解密 → 改库 → 重新加密 → 整目录替换，全程自动备份。

## 已知限制

- 只支持网易版（中国版）存档；国际版存档未加密，用不上这个工具
- 桌面版为 Windows 专用，需要 WebView2 运行时（Win10/11 自带）
- 写入前必须完全退出游戏（LevelDB 独占锁）
- 结构方块按名字缓存，同名结构改了不会重新读取 → 结构名自动带时间戳

## 致谢
好友：**奇异墨鱼**

## License

MIT

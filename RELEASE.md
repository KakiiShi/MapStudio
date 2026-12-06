# 发布说明

## 产物

| 文件 | 说明 |
|---|---|
| `desktop\dist\MapStudioWeb.exe` | 桌面版（WebView2 外壳），67 MB |
| `desktop\webui\` | 桌面版界面（HTML/CSS/JS，含底图与字体） |
| `site\` | 下载页（静态，部署到 Cloudflare Pages） |

## 构建

### Go 工具

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-go.ps1
```

### 桌面版

```powershell
cd desktop
py -3.13 -m PyInstaller --noconfirm --clean --onefile --windowed `
  --name MapStudioWeb --icon app.ico `
  --hidden-import netease_crypt --hidden-import webview --hidden-import clr `
  --add-data "webui;webui" --add-data "makestruct.exe;." `
  --add-data "mapbatch.exe;." --add-data "template.map;." --add-data "app.ico;." `
  app_web.py
```

## 发布到 GitHub Releases

exe 67 MB，超过 Cloudflare Pages 的 25 MB 单文件限制，所以走 release 附件。

1. 仓库 → **Releases** → **Draft a new release**
2. Tag：`v1.0.0`（输入后回车新建）
3. 上传 `desktop\dist\MapStudioWeb.exe`
4. **上传后双击附件名，改成 `MapStudio.exe`**（下载链接写死了这个名字）
5. **Publish release**

验证：

```powershell
curl.exe -sIL https://github.com/KakiiShi/MapStudio/releases/latest/download/MapStudio.exe
```

`302` → `200` 即成功。

页面里的下载链接：

```html
<a class="dl" href="https://github.com/KakiiShi/MapStudio/releases/latest/download/MapStudio.exe" download>
```

`latest` 永远指向最新 release，**以后发新版不用改页面**，只要附件还叫 `MapStudio.exe`。

## 部署下载页

Cloudflare Pages 项目 `mapstudio`，上传 `site\` 目录，绑 `mapstudio.kakishi.cn`。

## 桌面版自测（不开界面）

```powershell
MapStudioWeb.exe --cli 图片.jpg "存档目录" 2 2 wall
```

成功会打印 `完成！潜影盒已放进背包`。

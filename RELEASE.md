# 发布说明（MapStudio）

## 文件

| 文件 | 说明 |
|---|---|
| `dist\MapStudioWeb.exe` | 桌面版（WebView2 外壳），65 MB |
| `webui\` | 桌面版界面（HTML/CSS/JS） |
| `site\` | 下载页（静态） |
| `site\web\` | 网页版工具（旧方案，保留） |

## 桌面版怎么来的

界面是 `webui/index.html`，用 pywebview 装进 WebView2 窗口；
文件写入由 `app_web.py` 的 Python 桥接完成（解密、写记录、加密、放结构）。

## 打包

```powershell
cd E:\kakiweb\programs\MapStudio\desktop
py -3.13 -m PyInstaller --noconfirm --clean --onefile --windowed `
  --name MapStudioWeb --icon app.ico `
  --hidden-import netease_crypt --hidden-import webview --hidden-import clr `
  --add-data "webui;webui" --add-data "makestruct.exe;." `
  --add-data "mapbatch.exe;." --add-data "template.map;." --add-data "app.ico;." `
  app_web.py
```

## 发布（注意）

exe 65 MB，**超过 Cloudflare Pages 的 25 MB/文件限制**，不能直接放进 `site\`。

两个可行方案：

1. **GitHub Releases**（推荐）
   把 `MapStudioWeb.exe` 传到 release，改 `site\index.html` 里下载链接：
   ```html
   <a class="dl" href="https://github.com/<用户>/<仓库>/releases/latest/download/MapStudio.exe" download>
   ```

2. **Cloudflare R2**
   建 bucket，绑自定义域（如 `dl.kakishi.cn`），上传 exe，
   下载链接改成 `https://dl.kakishi.cn/MapStudio.exe`。

页面默认链接是相对路径 `MapStudio.exe`，改上面任意一种即可。

## 桌面版自测（不用开界面）

```powershell
MapStudioWeb.exe --cli 图片.jpg "存档目录" 2 2 wall
```

成功会打印 `完成！结构名：mapart-...`。
---

## 方案二：Cloudflare R2（推荐，和域名同家）

exe 65 MB，超过 Pages 的单文件 25 MB 限制，放 R2 再用自定义域下载。

### 一次性配置（网页操作，约 5 分钟）

1. **开通 R2**
   Cloudflare Dashboard → 左侧 **R2** → 首次进入会要求绑定支付方式（免费额度内不扣费：
   存储 10 GB、A 类操作 100 万次/月、B 类 1000 万次/月、**出网流量免费**）。

2. **建 bucket**
   R2 → **Create bucket** → 名称填 `kaki-files` → 位置选 **Automatic** → 创建。

3. **上传 exe**
   bucket → **Upload** → 选 `desktop\dist\MapStudioWeb.exe` → 上传。
   也可以命令行：

   ```powershell
   npx --yes wrangler@latest r2 object put kaki-files/MapStudio.exe `
     --file "E:\kakiweb\programs\MapStudio\desktop\dist\MapStudioWeb.exe" --remote
   ```

4. **绑自定义域**
   bucket → **Settings** → **Custom Domains** → **Connect Domain** →
   填 `dl.kakishi.cn` → 确认（域名已在 Cloudflare，DNS 和证书自动配好）。

5. **验证**

   ```powershell
   curl.exe -sI https://dl.kakishi.cn/MapStudio.exe
   ```

   返回 `200` 且 `Content-Length` 约 65 MB 就成功了。

### 页面链接

`site\index.html` 里的下载按钮已经指向：

```html
<a class="dl" href="https://dl.kakishi.cn/MapStudio.exe" download>
```

### 注意

- 不要用 R2 的 `r2.dev` 公共地址做正式下载（有限速，只适合临时测试）
- 自定义域走 Cloudflare CDN，国内也能访问（跨境链路，速度取决于线路）
- 以后更新 exe：覆盖上传同名对象即可，链接不变
---

## 方案一：GitHub Releases（当前使用）

exe 65 MB，放 release 附件，页面用 "latest" 链接永久指向最新版。

### 步骤

1. **建仓库**（不需要是公开的？公开才能被匿名下载，建议 public）

   ```
   仓库名：mapstudio
   ```

2. **建 release**

   仓库页 → **Releases** → **Draft a new release**
   - Tag：`v1.0.0`（点 "Choose a tag" 输入后回车新建）
   - Title：`Map Studio v1.0.0`
   - 上传附件：`desktop\dist\MapStudioWeb.exe`，上传后**双击附件改名为** `MapStudio.exe`
   - **Publish release**

3. **页面链接**

   `site\index.html` 里已经写好（把 `USER` 换成你的 GitHub 用户名）：

   ```html
   <a class="dl" href="https://github.com/USER/mapstudio/releases/latest/download/MapStudio.exe" download>
   ```

   这个 `latest/download/文件名` 的好处：**以后发新版本不用改页面**，只要新 release 里的附件还叫 `MapStudio.exe`。

4. **验证**

   ```powershell
   curl.exe -sIL https://github.com/USER/mapstudio/releases/latest/download/MapStudio.exe
   ```

   看到 `HTTP/2 302` 跳到 `objects.githubusercontent.com` 再 `200` 就是对的。

### 注意

- 附件名必须和链接里的文件名一致
- release 必须是 **published** 状态，draft 的 `latest` 链接 404
- 单个附件上限 2 GB，足够
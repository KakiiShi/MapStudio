# 构建 Go 工具（makestruct / mapbatch / maptool）
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File tools\build-go.ps1
#
# 产物：
#   desktop\makestruct.exe  desktop\mapbatch.exe
#   tools\bin\maptool.exe   tools\bin\mapbatch.exe  tools\bin\makestruct.exe

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $PSScriptRoot 'src'

if (-not (Get-Command go -ErrorAction SilentlyContinue)) {
    Write-Host '找不到 go，请先安装 Go 1.21+：https://go.dev/dl/' -ForegroundColor Red
    exit 1
}

Push-Location $src
try {
    $env:GOFLAGS = '-mod=mod'
    foreach ($name in 'makestruct', 'mapbatch', 'maptool', 'structmaps') {
        Write-Host "编译 $name ..." -ForegroundColor Cyan
        & go build -o (Join-Path $root "desktop\$name.exe") "./$name"
        if ($LASTEXITCODE -ne 0) { throw "$name 编译失败" }
    }
}
finally {
    Pop-Location
}

# 工具目录也放一份
$bin = Join-Path $root 'tools\bin'
New-Item -ItemType Directory -Path $bin -Force | Out-Null
foreach ($name in 'makestruct', 'mapbatch', 'maptool', 'structmaps') {
    Copy-Item (Join-Path $root "desktop\$name.exe") (Join-Path $bin "$name.exe") -Force
}

Write-Host ''
Write-Host '完成：' -ForegroundColor Green
Get-ChildItem (Join-Path $root 'desktop\*.exe'), (Join-Path $bin '*.exe') |
    Select-Object Name, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 2) } } |
    Format-Table -AutoSize

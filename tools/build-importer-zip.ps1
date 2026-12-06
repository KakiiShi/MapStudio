# 重新打包导入器 zip（site\mapart-importer.zip）
# 前置：先跑 tools\build-go.ps1 生成 mapbatch.exe
# 用法：powershell -ExecutionPolicy Bypass -File tools\build-importer-zip.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$imp = Join-Path $root 'importer'
$zip = Join-Path $root 'site\mapart-importer.zip'

if (-not (Test-Path $imp)) { throw "缺少 importer 目录：$imp" }

# 确保 mapbatch.exe 就位（从 desktop 借）
$mb = Join-Path $imp 'mapbatch.exe'
if (-not (Test-Path $mb)) {
    $src = Join-Path $root 'desktop\mapbatch.exe'
    if (-not (Test-Path $src)) { throw "缺少 mapbatch.exe，请先运行 tools\build-go.ps1" }
    Copy-Item $src $mb -Force
}

Remove-Item $zip -Force -ErrorAction SilentlyContinue
Compress-Archive -Path (Join-Path $imp '*') -DestinationPath $zip -CompressionLevel Optimal
Write-Host "已生成 $zip ($([math]::Round((Get-Item $zip).Length/1MB,2)) MB)" -ForegroundColor Green
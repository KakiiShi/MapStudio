# Build the Map Studio promo end to end.
# usage: powershell -ExecutionPolicy Bypass -File tools\build.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$promo = Split-Path -Parent $here
$repo = Split-Path -Parent $promo

Write-Host '1/5 static server on :8777'
$server = Start-Process python -ArgumentList '-m', 'http.server', '8777', '--bind', '127.0.0.1' `
  -WorkingDirectory $repo -PassThru -WindowStyle Hidden
try {
  Start-Sleep -Milliseconds 900
  Push-Location $promo

  Write-Host '2/5 assets'
  python tools\gen_assets.py

  Write-Host '3/5 score'
  python tools\music.py

  Write-Host '4/5 frames (4K supersample)'
  node tools\render.js --fps 30 --scale 2 --width 1920 --height 1080 --out frames

  Write-Host '5/5 encode'
  ffmpeg -y -hide_banner -loglevel warning -framerate 30 -i frames/%05d.jpg -i out/score.wav `
    -vf "scale=1920:1080:flags=lanczos:in_range=full:out_range=limited,format=yuv420p" `
    -c:v libx264 -preset slow -crf 17 -profile:v high -level 4.2 `
    -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 `
    -movflags +faststart -c:a aac -b:a 192k -ar 48000 -shortest out\MapStudio-promo.mp4

  Write-Host 'done -> out\MapStudio-promo.mp4'
} finally {
  if ($server -and -not $server.HasExited) { Stop-Process -Id $server.Id -Force }
  Pop-Location
}

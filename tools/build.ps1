# Build a single self-contained HTML from the split sources.
# Usage:  powershell -File tools/build.ps1
# Output: dist/yozora-yozora.html  (can be opened directly with file://)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'dist'
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }

$htmlPath = Join-Path $root 'index.html'
$html = [System.IO.File]::ReadAllText($htmlPath, [System.Text.Encoding]::UTF8)

# 1) inline stylesheet
$cssPath = Join-Path $root 'css\style.css'
$css = [System.IO.File]::ReadAllText($cssPath, [System.Text.Encoding]::UTF8)
$html = [regex]::Replace($html, '<link rel="stylesheet"[^>]*>', "<style>`n" + $css + "`n</style>")

# 2) inline scripts in the order they appear in index.html
$pattern = '<script src="([^"]+)"></script>'
$eval = {
  param($m)
  $rel = $m.Groups[1].Value -replace '/', '\'
  $p = Join-Path $root $rel
  if (-not (Test-Path $p)) { throw "missing script: $rel" }
  $src = [System.IO.File]::ReadAllText($p, [System.Text.Encoding]::UTF8)
  "<script>`n" + $src + "`n</script>"
}
$html = [regex]::Replace($html, $pattern, [System.Text.RegularExpressions.MatchEvaluator]$eval)

$outPath = Join-Path $outDir 'yozora-yozora.html'
[System.IO.File]::WriteAllText($outPath, $html, (New-Object System.Text.UTF8Encoding($false)))
Write-Output ("built " + $outPath + " " + (Get-Item $outPath).Length + " bytes")

# tools/gen-designer.ps1
# Injects the live board (js/07-board.js -> SAO_BOARD_V2) into tools/board-designer.html
# so the designer always starts from the parts currently installed in the cabinet.
# Usage: powershell -NoProfile -File tools\gen-designer.ps1
# NOTE: keep this file ASCII-only (Windows PowerShell 5.1 misreads BOM-less UTF-8).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root 'js\07-board.js'
$html = Join-Path $root 'tools\board-designer.html'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$raw = [System.IO.File]::ReadAllText($src, [System.Text.Encoding]::UTF8)
$m = [regex]::Match($raw, 'const\s+SAO_BOARD_V2\s*=\s*(\{[\s\S]*?\})\s*;')
if (-not $m.Success) { throw "SAO_BOARD_V2 object literal not found: $src" }
$boardJson = $m.Groups[1].Value
$board = $boardJson | ConvertFrom-Json           # doubles as a JSON validity check
$parts = $board.boards.pachinko.parts.Count

$page = [System.IO.File]::ReadAllText($html, [System.Text.Encoding]::UTF8)
$rx = [regex]'(?s)<script id="seed-data" type="application/json">.*?</script>'
if (-not $rx.IsMatch($page)) { throw 'seed-data script tag not found in board-designer.html' }
$new = '<script id="seed-data" type="application/json">' + $boardJson + '</script>'
$page = $rx.Replace($page, [System.Text.RegularExpressions.MatchEvaluator]{ param($mm) $new }, 1)

[System.IO.File]::WriteAllText($html, $page, $utf8)
Write-Output ("board-designer.html  seed parts={0}  w={1} h={2}  bytes={3}" -f `
  $parts, $board.boards.pachinko.w, $board.boards.pachinko.h, (Get-Item $html).Length)

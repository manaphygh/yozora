# js/07-board.js (true source) -> data/board.json (identical content).
# Usage: powershell -File tools\sync-board.ps1
# NOTE: keep this file ASCII-only. Windows PowerShell 5.1 reads BOM-less UTF-8
#       as ANSI and multibyte sequences can swallow following ASCII bytes.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root 'js\07-board.js'
$dst  = Join-Path $root 'data\board.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$raw = [System.IO.File]::ReadAllText($src, [System.Text.Encoding]::UTF8)
$m = [regex]::Match($raw, 'const\s+SAO_BOARD_V2\s*=\s*(\{[\s\S]*\})\s*;')
if (-not $m.Success) { throw "SAO_BOARD_V2 object literal not found: $src" }
$board = $m.Groups[1].Value | ConvertFrom-Json   # doubles as JSON validity check
$json  = $board | ConvertTo-Json -Depth 40
if ($json.Length -lt 1000) { throw "serialised board json too short: $($json.Length)" }
New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
[System.IO.File]::WriteAllText($dst, $json + "`n", $utf8)

$rt = [System.IO.File]::ReadAllText($dst, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
if ($rt.boards.pachinko.parts.Count -ne $board.boards.pachinko.parts.Count) { throw 'part count mismatch after round-trip' }
Write-Output ("data/board.json  parts={0}  w={1} h={2}" -f $rt.boards.pachinko.parts.Count, $rt.boards.pachinko.w, $rt.boards.pachinko.h)

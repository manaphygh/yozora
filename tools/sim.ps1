# Board layout sim wrapper: reads data/board.json, runs tools/sim-board.py, prints numbers.
# Usage: powershell -File tools\sim.ps1 [-Balls 1000] [-Seed 20261210]
# ASCII-only file (PowerShell 5.1 reads BOM-less UTF-8 as ANSI).
param(
  [int]$Balls = 1000,
  [int]$Seed = 20261210
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$py = Join-Path $PSScriptRoot 'sim-board.py'
$board = Join-Path $root 'data\board.json'
if (-not (Test-Path $board)) { throw "missing $board (run tools\sync-board.ps1 first)" }
Write-Output "== JSON validity (data/board.json) =="
$j = [System.IO.File]::ReadAllText($board, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
Write-Output ("  parts={0}  w={1} h={2}" -f $j.boards.pachinko.parts.Count, $j.boards.pachinko.w, $j.boards.pachinko.h)
Write-Output "== ball-path sim =="
& python $py $board $Balls $Seed
if ($LASTEXITCODE -ne 0) { Write-Warning "sim-board.py exit code $LASTEXITCODE (static check failed)" }
exit $LASTEXITCODE

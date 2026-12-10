$ErrorActionPreference = 'Stop'
$root = "E:\Works\Strata\workspace\yozora\sao-yozora"
$utf8 = New-Object System.Text.UTF8Encoding($false)
$raw  = [System.IO.File]::ReadAllText("$root\original\incremental-pachin-pinball.html", [System.Text.Encoding]::UTF8)
$L    = $raw -split "\r?\n"
function Slice([int]$a, [int]$b) { $L[($a-1)..($b-1)] }

# ASCII-only marker checks
$chk = [ordered]@{161='<script>';166='const CONFIG = {';368='function makeRng';410='function newSaveState';
  492='function upgLevel';642='function tickSmartBall';780='const PHYS = {';980='const SAO_BOARD_V2';
  1011='function PachinkoPhysics';1679='const CG = CONFIG.pachinko.geo';2105='const D2R =';2549='function syncGeo';
  2567='let activeLayer';2746='let gameTime';2908='</script>'}
foreach ($k in $chk.Keys) { if ($L[$k-1] -notlike "*$($chk[$k])*") { throw "marker mismatch line $k : $($L[$k-1])" } }

$parts = @(
  @('js/01-config.js',163,363), @('js/02-rng.js',364,405), @('js/03-state.js',406,487),
  @('js/04-upgrades.js',488,635), @('js/05-background.js',636,774), @('js/06-smartball.js',775,979),
  @('js/08-pachphys.js',981,1665), @('js/09-pachinko.js',1666,2094), @('js/10-pinball.js',2095,2541),
  @('js/11-syncgeo.js',2542,2562), @('js/12-ui.js',2563,2741), @('js/13-loop.js',2742,2907))

foreach ($p in $parts) {
  $out = Join-Path $root $p[0]; New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
  [System.IO.File]::WriteAllText($out, ("'use strict';`n" + ((Slice $p[1] $p[2]) -join "`n") + "`n"), $utf8)
  Write-Output ("{0}`t{1} lines" -f $p[0], ($p[2]-$p[1]+1))
}

New-Item -ItemType Directory -Force (Join-Path $root 'css') | Out-Null
[System.IO.File]::WriteAllText((Join-Path $root 'css\style.css'), ((Slice 8 103) -join "`n") + "`n", $utf8)

$rawBoard = $L[979] -replace '^const SAO_BOARD_V2 = ','' -replace ';$',''
$board = $rawBoard | ConvertFrom-Json
New-Item -ItemType Directory -Force (Join-Path $root 'data') | Out-Null
$json = ($board | ConvertTo-Json -Depth 30)
[System.IO.File]::WriteAllText((Join-Path $root 'data\board.json'), $json + "`n", $utf8)
[System.IO.File]::WriteAllText((Join-Path $root 'js\07-board.js'),
  "// board data (from original line 980). same content as data/board.json`nconst SAO_BOARD_V2 = $json;`n", $utf8)
Write-Output ("js/07-board.js`t parts=" + $board.boards.pachinko.parts.Count)

$names = '01-config','02-rng','03-state','04-upgrades','05-background','06-smartball','07-board',
         '08-pachphys','09-pachinko','10-pinball','11-syncgeo','12-ui','13-loop'
$scripts = ($names | ForEach-Object { '<script src="js/' + $_ + '.js"></script>' }) -join "`n"
$html = "<!DOCTYPE html>`n" + ((Slice 2 6) -join "`n") + "`n<link rel=`"stylesheet`" href=`"css/style.css`">`n</head>`n" +
        ((Slice 106 160) -join "`n") + "`n$scripts`n</body>`n</html>`n"
[System.IO.File]::WriteAllText((Join-Path $root 'index.html'), $html, $utf8)
Write-Output "index.html"

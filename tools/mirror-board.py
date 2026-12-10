#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""tools/mirror-board.py -- js/07-board.js の部品を水平ミラー（x' = W - x）で書き換える一度目の生成器。

task6 B: 発射を左レーンへ移すため、右発射で詰めた板を左右反転させる。
  x' = W - x / rot' = -rot / arc: a0' = 180 - a1, a1' = 180 - a0（負なら +360）
中央対称な部品（rotor / mc / wa+wb 等）はミラー後も同じ位置・角度になるため実質不変更。
このスクリプトは 1 回だけ実行し、以降は js/07-board.js を直接編集する。
"""
import json
import re
import sys

SRC = "js/07-board.js"
W = 360.0

with open(SRC, "r", encoding="utf-8-sig") as f:
    text = f.read()

m = re.search(r"const SAO_BOARD_V2 = ", text)
if not m:
    print("SAO_BOARD_V2 not found")
    sys.exit(1)
body = text[m.end():].rstrip()
if body.endswith(";"):
    body = body[:-1]
data = json.loads(body)
board = data["boards"]["pachinko"]

mirrored = []
for p in board["parts"]:
    q = json.loads(json.dumps(p))
    q["x"] = round(W - p["x"], 3)
    if p.get("rot"):
        q["rot"] = -p["rot"]
    A = q.get("physics") or {}
    if A.get("shape") == "arc" and "a0" in A and "a1" in A:
        a0, a1 = 180.0 - A["a1"], 180.0 - A["a0"]
        if a0 < 0:
            a0 += 360.0
            a1 += 360.0
        A["a0"], A["a1"] = a0, a1
    if q["kind"] == "flipper" and "dir" in A:
        A["dir"] = -A["dir"]
    if q["kind"] == "rotor" and "orange" in A:
        # 穴番号の対面 (i -> holes - i) でオレンジ穴を反転（見た目の対称性維持）
        n = A.get("holes", 6)
        A["orange"] = sorted((n - i) % n for i in A["orange"])
    mirrored.append(q)

board["parts"] = mirrored
board["name"] = "sao-yozora-v4-left"

HEADER = """// board data — 実機「e SAO アリシゼーション 夜空」レイアウト再現 (task6: 左レーン発射へ水平ミラー)
// 上部 = 大型LCD（CONFIG.pachinko.geo.screen y=40..204。物理部品なし）
// 下部 = 釘盤帯 y=204..640:
//   発射レーン(x=12.5..32.5 / wj,wk) → 出口で wg(rot -40° の跳ね上げ板)により右/upへ跳ね、
//   wh(天井 y=200) と wq(床 y=250, rot +6) の間の天井リターン帯を右へ走る → 右端(x≈120)で盤上へ落下
//   → GOスルー(go / 天井帯に開口、通過型sensor x=88) → FAIR STARTカウンター(fair / 機械式カウンタは 09-pachinko.js)
//   → 5玉目は回転体 ROTOR(円形 rx=ry=44 / x=180,y=300)確定 → 1/3 で HEARTヘソ(mc: 真下 y=378)
//   残り4玉は plus START(右上 x=290,y=300) / 釘盤を経由してドレイン(dn,do)
//   レーンに上がり切らなかった玉は dq(レーン底 x=23)で還流。右打ち = 電チュー(ch / x=60,y=576 / 左打ち中は closedLeft で跳ね返す)
// このファイルが真実のソース。data/board.json は tools/sync-board.ps1 で同一内容に生成する。
"""

out = [HEADER, "const SAO_BOARD_V2 = {", '  "version": %d,' % data["version"],
       '  "tool": "%s",' % data["tool"], '  "active": "%s",' % data["active"],
       '  "boards": {', '    "pachinko": {', '      "name": "%s",' % board["name"],
       '      "w": %d,' % board["w"], '      "h": %d,' % board["h"], '      "parts": [']
out.append(",\n".join("        " + json.dumps(p, ensure_ascii=False) for p in mirrored))
out.append("      ]")
out.append("    }")
out.append("  }")
out.append("};")

with open(SRC, "w", encoding="utf-8") as f:
    f.write("\n".join(out) + "\n")
print("mirrored %d parts -> %s" % (len(mirrored), SRC))

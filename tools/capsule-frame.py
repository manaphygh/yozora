#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""tools/capsule-frame.py -- js/07-board.js の外枠をカプセル状（弧+短冊壁）へ作り替える一度目の生成器。

task6-A: 矩形の直線壁 w1..w4 をやめ、実機プラ枠と同じ「角が弧の盤形状」にする。
  枠中心線 = 盤端から fw=8 の位置。角は半径 R=30 の弧（engine: curve/arc, band [R-t/2,R+t/2]）。
  直線壁は弧の接線まで短冊化。角度はエンジン表記（0=上, 時計回り, atan2(dx,-dy)）。
    TL 中心(38,38)  a0=270 a1=360 / TR (322,38) 0..90 / BR (322,602) 90..180 / BL (38,602) 180..270
  盤の論理サイズ 360x640 は不変更（遊び領域だけが内側に丸く落ちる）。
"""
import json
import re
import sys

SRC = "js/07-board.js"

with open(SRC, "r", encoding="utf-8-sig") as f:
    text = f.read()
m = re.search(r"const SAO_BOARD_V2 = ", text)
if not m:
    print("SAO_BOARD_V2 not found")
    sys.exit(1)
body = text[m.end():].rstrip().rstrip(";")
data = json.loads(body)
board = data["boards"]["pachinko"]
parts = board["parts"]
by = {p["id"]: p for p in parts}

FW = 8          # 枠の厚み（壁 w=8 と弧 thickness=8 で揃える）
R = 30          # 角の弧の半径（枠中心線）

# ── 直線壁を弧の接線まで短冊化 ──
def wall(pid, x, y, w, h):
    p = by[pid]
    p["x"], p["y"], p["w"], p["h"] = x, y, w, h
    p["physics"]["w"], p["physics"]["h"] = w, h
    p["physics"]["restitution"] = 0.35
    p["visual"]["label"] = "Frame"

wall("w1", 8, 320, FW, 564)      # 左: y 38..602
wall("w2", 352, 320, FW, 564)    # 右
wall("w3", 180, 8, 284, FW)      # 天井: x 38..322
wall("w4", 180, 632, 284, FW)    # 底

# ── 四隅の弧（curve）──
def arc(pid, x, y, a0, a1, stroke="#8fa0c8", lw=2):
    return {"id": pid, "kind": "curve", "x": x, "y": y, "w": 2 * R, "h": 2 * R, "rot": 0,
            "visual": {"fill": "none", "stroke": stroke, "lineWidth": lw, "opacity": 1, "label": ""},
            "physics": {"shape": "arc", "radius": R, "thickness": FW,
                        "a0": a0, "a1": a1, "restitution": 0.35, "active": True}}

corners = [arc("kTL", 38, 38, 270, 360), arc("kTR", 322, 38, 0, 90),
           arc("kBR", 322, 602, 90, 180), arc("kBL", 38, 602, 180, 270)]
parts[0:0] = corners

# ── 打ち出しレーン（幅一定 20 = 玉14+遊び6）と底の扱い ──
def wallp(pid, x, y, w, h, rest=0.15):
    p = by[pid]
    p["x"], p["y"], p["w"], p["h"] = x, y, w, h
    p["physics"]["w"], p["physics"]["h"] = w, h
    p["physics"]["restitution"] = rest

wallp("wk", 10, 402, 5, 400)     # レーン外壁: y 202..602（弧の手前まで）
wallp("wj", 35, 433, 5, 338)     # レーン内壁: y 264..602

# レーン底（上がり損ないの還流口）を弧の内側へ持ち上げる
dq = by["dq"]
dq["x"], dq["y"], dq["w"], dq["h"] = 26, 606, 18, 16
dq["physics"]["w"], dq["physics"]["h"] = 18, 16

# 発射フリッパー（演出）も弧の内側へ
lf = by["launcher"]
lf["x"], lf["y"] = 26, 596

# ── ドレイン（戻り道）を枠に沿って ──
def hole(pid, x, y, w, h):
    p = by[pid]
    p["x"], p["y"], p["w"], p["h"] = x, y, w, h
    p["physics"]["w"], p["physics"]["h"] = w, h

hole("dn", 252, 614, 136, 28)    # x 184..320
hole("do", 110, 614, 110, 28)    # x  55..165

# ── 右打ちの道: 電チューへ落ちる導き壁（閉口の受け皿）──
def guide(pid, x, y, w, h, rot):
    return {"id": pid, "kind": "wall", "x": x, "y": y, "w": w, "h": h, "rot": rot,
            "visual": {"fill": "#4f5a78", "stroke": "rgba(0,0,0,0)", "lineWidth": 1, "opacity": 1, "label": ""},
            "physics": {"shape": "rect", "w": w, "h": h, "restitution": 0.35, "sensor": False, "active": True}}

parts[0:0] = [guide("rgL", 42, 548, 4, 40, -18), guide("rgR", 78, 548, 4, 40, 18)]

board["parts"] = parts
board["name"] = "sao-yozora-v5-capsule"

HEADER = """// board data — 実機「e SAO アリシゼーション 夜空」再現 (task6: カプセル枠 + 左レーン発射)
// 枠形状（task6-A）: 盤端から fw=8 の中心線に枠。四隅は半径 R=30 の弧、直線壁は弧の接線まで。
//   弧: kTL(38,38 a270-360) kTR(322,38 a0-90) kBR(322,602 a90-180) kBL(38,602 a180-270)  ※角度はエンジン表記(0=上,時計)
//   壁: w1 左 x=8 y38..602 / w2 右 x=352 同 / w3 天井 y=8 x38..322 / w4 底 y=632 x38..322
//   論理サイズ 360x640 は不変更。遊び領域だけが内側に丸く落ちる（枠は 0..8 と 352..360 等の環）。
//
// 玉筋（task6-B: 5本の道）
//   [1 発射レーン] launcher(26,596) → wk(x=10)/wj(x=35) の幅20の一直線レールを y618→248 まで上る
//                  上がり損ないは dq(26,606) で還流（レーン底は kBL の弧で閉じる）
//   [2 射出口]     レール上端 → wg(x=28,rot -40 の跳ね上げ板)で右/upへ弾き、wh(天井 y=200) と
//                  wq(床 y=250,rot +6) の間の天井リターン帯を右へ走り、c6(120,252 R20 a270-360) で
//                  盤上へ落とす。render 側に「EXIT→」の目印を描く（09-pachinko.js）
//   [3 左打ちの道] 落下 → go(88,246 GOスルー/通過型) → fair(136,268 FAIR START) →
//                  5玉目だけ rotor(180,300 R44) 捕捉 → 1/3 で mc HEARTヘソ(180,378 / wa,wb が案内)
//                  残り4玉は plus(290,300) または釘盤を経由して [5 戻り道]
//   [4 右打ちの道] レールを上がった玉が盤面右寄りに落ち rgL(42,548 rot-18)/rgR(78,548 rot+18) の
//                  導き壁で ch 電チュー(60,576) へ落とす。左打ち中は closedLeft で閉 → 口で跳ね返る
//   [5 戻り道]     入賞しなかった玉は w4 と kBL/kBR の弧に沿って落ち、do(110,614) / dn(252,614) で出る
// このファイルが真実のソース。data/board.json は tools/sync-board.ps1 で同一内容に生成する。
"""

out = [HEADER, "const SAO_BOARD_V2 = {", '  "version": %d,' % data["version"],
       '  "tool": "%s",' % data["tool"], '  "active": "%s",' % data["active"],
       '  "boards": {', '    "pachinko": {', '      "name": "%s",' % board["name"],
       '      "w": %d,' % board["w"], '      "h": %d,' % board["h"], '      "parts": [']
out.append(",\n".join("        " + json.dumps(p, ensure_ascii=False) for p in parts))
out.append("      ]")
out.append("    }")
out.append("  }")
out.append("};")
with open(SRC, "w", encoding="utf-8") as f:
    f.write("\n".join(out) + "\n")
print("capsule frame applied: %d parts -> %s" % (len(parts), SRC))

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""task8: スタジアム(胶囊)盤を **横幅 450** へ拡大（縦長シルエット是正）。真の胶囊は維持。

  js/07-board.js を読み、
    - 枠 = 半径 R=213 の上下弧(各2分割) + 左右の長い直壁        (盤 450x720)
    - 上部 = 上端弧に沿ったリターン帯（発射レーン → 弧 → 射出口）
    - 釘は 旧盤(640) → 水平ミラー(x'=360-x, y'=y+45) → 横方向線形写像(x''=16+(x'-16)*418/328)
    - 写像結果が枠・レーン・リターン帯に食い込む釘は除去（理由を print）
  を行って js/07-board.js を書き換える。data/board.json は tools/sync-board.ps1 で同期。

  枠の中心線（fw=8 の帯の中心。盘端から 12 inset ではない → 中心線は 8/442、遊び領域の内縁は 16/434）:
    上弧 中心(225,225) R=213  … 弧の帯は半径 209..217
    下弧 中心(225,495) R=213
    直壁 左 x=12 / 右 x=438 (y 225..495)
  → 平坦部(中心線) = 450 - 2*213 = 24px、R/W = 213/450 = 0.473（task7 の 0.467 を維持しつつ太くした）
  隠し壁（裏受け）は作らない。枠弧は keepInner=true で「帯を貫通した玉を内側へ戻す」だけを物理1層で表現。
"""
import io, json, re, sys

SRC = 'js/07-board.js'
BW, BH = 450, 720
FR = 213          # 枠弧の半径（中心線）
FT = 8            # 枠厚み
CT = (225, 225)   # 上弧中心
CB = (225, 495)   # 下弧中心
SHIFT = 45        # 旧盤(640) → 新盤(720) の下方向シフト
IN0, IN1 = 16, 434          # 遊び領域の左右内縁（枠 8 + 厚み/2）
MAP = 418.0 / 328.0         # task7(360) → task8(450) の x 線形写像

def mx(x):                    # 360 盤の内側 x → 450 盤の内側 x
    return round(IN0 + (x - IN0) * MAP, 1)

def curve(pid, cx, cy, a0, a1, r=FR, t=FT, stroke='#8fa0c8', lw=2, keep_inner=False):
    return {"id": pid, "kind": "curve", "x": cx, "y": cy, "w": r * 2, "h": r * 2, "rot": 0,
            "visual": {"fill": "none", "stroke": stroke, "lineWidth": lw, "opacity": 1, "label": ""},
            "physics": {"shape": "arc", "radius": r, "thickness": t, "a0": a0, "a1": a1,
                        "restitution": 0.35, "active": True, "keepInner": keep_inner}}

def wall(pid, x, y, w, h, rot=0, fill='#454f6b', stroke='#8fa0c8', rest=0.35, label='', lw=1):
    return {"id": pid, "kind": "wall", "x": x, "y": y, "w": w, "h": h, "rot": rot,
            "visual": {"fill": fill, "stroke": stroke, "lineWidth": lw, "opacity": 1, "label": label},
            "physics": {"shape": "rect", "w": w, "h": h, "restitution": rest, "sensor": False, "active": True}}

def mouth(pid, x, y, w, h, label, fill, stroke, tag=None, passthrough=False, extra=None):
    ph = {"shape": "rect", "w": w, "h": h, "sensor": True, "active": True}
    if tag: ph["startTag"] = tag
    if passthrough: ph["passthrough"] = True
    if extra: ph.update(extra)
    return {"id": pid, "kind": "mouth", "x": x, "y": y, "w": w, "h": h, "rot": 0,
            "visual": {"fill": fill, "stroke": stroke, "lineWidth": 1 if pid != 'go' else 2,
                       "opacity": 1, "label": label}, "physics": ph}

def hole(pid, x, y, w, h, label='drain', fill='rgba(20,20,30,0.8)'):
    return {"id": pid, "kind": "hole", "x": x, "y": y, "w": w, "h": h, "rot": 0,
            "visual": {"fill": fill, "stroke": "#333", "lineWidth": 1, "opacity": 1, "label": label},
            "physics": {"shape": "rect", "w": w, "h": h, "drainTag": "drain", "sensor": True, "active": True}}

def inside_play(x, y, pad):
    """枠の帯（fw=8）より内側か。上下は弧（内縁 R-4=209）、左右は直壁（内縁 16 / 434）。"""
    if x < IN0 + pad or x > IN1 - pad: return False
    if y < IN0 + pad or y > BH - IN0 - pad: return False
    if y < CT[1] and (x - CT[0]) ** 2 + (y - CT[1]) ** 2 > (FR - FT / 2 - pad) ** 2: return False
    if y > CB[1] and (x - CB[0]) ** 2 + (y - CB[1]) ** 2 > (FR - FT / 2 - pad) ** 2: return False
    return True

def main():
    txt = io.open(SRC, encoding='utf-8-sig').read()
    i = txt.index('{'); j = txt.rindex('}')
    data = json.loads(txt[i:j + 1])
    old = data['boards']['pachinko']['parts']
    # 冪等性: 既に胶囊生成済みなら、一旦 旧盤(640)の座標系へ戻してから再変換する
    undid = data.get('tool', '').endswith('3-stadium') or data.get('tool', '').endswith('4-wide')
    if undid:
        old = [dict(p, x=360 - mx(p['x']) if False else 360 - (IN0 + (p['x'] - IN0) / MAP),
                    y=p['y'] - SHIFT, rot=-p.get('rot', 0)) if p['kind'] == 'peg' else p for p in old]
        print('(既存 胶囊 盤を旧座標系(360x640)へ戻して再生成)')

    # ── 1) 枠（スタジアム / 450x720 / R=213）───────────────
    frame = [
        curve('kT1', *CT, 270, 360, keep_inner=True), curve('kT2', *CT, 0, 90, keep_inner=True),
        curve('kB1', *CB, 90, 180, keep_inner=True), curve('kB2', *CB, 180, 270, keep_inner=True),
        wall('w1', 12, 360, FT, 270, label='Frame'),      # y 225..495
        wall('w2', 438, 360, FT, 270, label='Frame'),
        # 枠弧は keepInner=true: 高速の玉が帯の中心線を跨いでも枠の外（盤端の死蔵領域）へ弾き出さず、
        #   内側へ戻す。隠し壁（裏受け）は使わない — 輪郭は物理1層で閉じている。
        # リターン帯の内側レール（上端弧と同心 R=163 → 帯幅 = 209-163 = 46、玉中心の通路は 35px）
        curve('kD1', *CT, 285, 360, r=163, t=6, stroke='#6f86ad', lw=2),
        curve('kD2', *CT, 0, 75, r=163, t=6, stroke='#6f86ad', lw=2),
    ]
    # ── 2) 発射レーン（左舷の直線に沿って下→上）────────────
    #   下から順に launcher(発射フリッパー 28,486) → dq(戻り口 28,462) → 発射点(28,410)。
    #   下部弧の円弧部が x=28 を飲み込むため、レーンの底は直壁区間(y 225..495)内に収める。
    lane = [
        wall('wj', 42, 360, 5, 280, rest=0.15),           # y 220..500 / 内側面 x=39.5
        {"id": "launcher", "kind": "flipper", "x": 28, "y": 486, "w": 18, "h": 4, "rot": 0,
         "visual": {"fill": "rgba(255,143,90,0.7)", "stroke": "#a34d24", "lineWidth": 1,
                    "opacity": 1, "label": "LAUNCH"},
         "physics": {"shape": "rect", "length": 18, "height": 4, "pivot": 0.5, "baseAngle": 0,
                     "maxAngle": 60, "dir": -1, "state": 0, "restitution": 0.5, "oneway": None,
                     "maxRate": 14, "active": True}},
        hole('dq', 28, 462, 18, 16, label='', fill='rgba(20,20,30,0.7)'),   # 上がり損ないの戻り口
        # レーン上端の跳ね上げ板: 真上に上がるだけの玉を右舷（上端弧の接線方向）へ弾く
        wall('wg', 34, 152, 52, 5, rot=-45, fill='#6f86ad', rest=0.5),
    ]
    # ── 3) 射出口（弧を回った玉を盤面へ落とす）＋ 左打ちの道 ──
    exitp = [
        wall('wq', mx(285), 185, 100, 6, rot=-20, fill='#5a6c8a', label='EXIT floor'),
        mouth('go', mx(268), 238, 136, 64, 'GO', 'rgba(127,212,255,0.22)', '#7fd4ff', 'go', True),
        mouth('fair', mx(188), 290, 46, 16, 'FAIR', 'rgba(255,209,102,0.30)', '#ffd166', 'fair', True),
        {"id": "rotor", "kind": "rotor", "x": 225, "y": 355, "w": 88, "h": 88, "rot": 0,
         "visual": {"fill": "rgba(255,180,60,0.30)", "stroke": "#ffb43c", "lineWidth": 2,
                    "opacity": 1, "label": "ROTOR"},
         "physics": {"shape": "ellipse", "rx": 44, "ry": 44, "holes": 8, "orange": [0, 3, 5],
                     "holeR": 8, "holeDist": 0.85, "slotW": 20, "slotTop": 40,
                     "pOrange": 1.0 / 3.0, "omega": 9, "fric": 0.35, "restitution": 0.3, "active": True}},
        mouth('mc', 225, 443, 24, 22, 'HEART', 'rgba(80,220,120,0.45)', '#3fae66', 'heso'),
        wall('wa', mx(152), 415, 4, 34, rot=-10, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        wall('wb', mx(208), 415, 4, 34, rot=10, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        {"id": "plus", "kind": "plus", "x": 95, "y": 355, "w": 20, "h": 12, "rot": 0,
         "visual": {"fill": "rgba(150,120,255,0.4)", "stroke": "#8a6cff", "lineWidth": 1,
                    "opacity": 1, "label": "PLUS"},
         "physics": {"shape": "rect", "w": 20, "h": 12, "sensor": True, "active": True}},
    ]
    # ── 4) 右打ちの道（電チューへの導き）──────────────────
    #   下部弧が左右を大きく飲み込むため、導き壁と電チューは弧の内側（y>495 では |x-225| の許容が縮む）へ寄せる
    right = [
        wall('rgL', 336, 548, 4, 30, rot=18, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        wall('rgR', 383, 548, 4, 30, rot=-18, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        mouth('ch', 344, 590, 26, 22, '電チュー', 'rgba(76,201,240,0.45)', '#4cc9f0', 'chucker',
              extra={'closedLeft': True}),
    ]
    # ── 5) 戻り道（下部カプセルの弧に沿ってアウト口へ）──────
    back = [
        # アウト口は下部弧の「床」に貼る（床の最低点 = 495+209-7 = 697 / x=225）
        hole('dn', 225, 685, 100, 26),
        hole('do', 125, 644, 64, 22),
    ]
    # ── 6) 釘（水平ミラー + シフト + 横写像、枠/レーン/リターン帯に食い込む物は除去）──
    DROP_OLD = {'kTL', 'kTR', 'kBR', 'kBL', 'w1', 'w2', 'w3', 'w4', 'wj', 'wk', 'wh', 'wg', 'wq',
                'c6', 'go', 'fair', 'rotor', 'mc', 'wa', 'wb', 'plus', 'ch', 'dn', 'do', 'dq',
                'launcher', 'rgL', 'rgR'}
    pegs, dropped = [], []
    for p in old:
        if p['id'] in DROP_OLD or p['kind'] not in ('peg',):
            continue
        nx, ny = mx(round(360 - p['x'], 1)), round(p['y'] + SHIFT, 1)
        r = p['physics'].get('radius', 4)
        if not inside_play(nx, ny, r + 9):
            dropped.append((p['id'], p['x'], p['y'], nx, ny, '枠外'))
            continue
        if IN0 <= nx <= 54 and 200 <= ny <= 520:           # 発射レーン(内縁16..wj 42)を塞がない
            dropped.append((p['id'], p['x'], p['y'], nx, ny, '発射レーン内'))
            continue
        if ny <= 250 and (nx - CT[0]) ** 2 + (ny - CT[1]) ** 2 < 175 ** 2:
            dropped.append((p['id'], p['x'], p['y'], nx, ny, 'リターン帯内'))
            continue
        q = dict(p); q['x'] = nx; q['y'] = ny
        q['visual'] = dict(p['visual']); q['physics'] = dict(p['physics'])
        q['rot'] = -p.get('rot', 0)
        pegs.append(q)

    parts = frame + lane + exitp + right + back + pegs
    out = {
        "version": 1, "tool": "sao-v2-builder/4-wide", "active": "pachinko",
        "boards": {"pachinko": {"name": "sao-yozora-v7-wide", "w": BW, "h": BH, "parts": parts}},
    }

    head = """// board data — 実機「e SAO アリシゼーション 夜空」再現 (task8: 横幅450の太い胶囊盤 / 上部LCD撤去)
// 枠形状（盤そのものの形が胶囊。450x720、R/W=213/450=0.473、平坦部24px）
//   弧(中心線 fw=8 の帯): kT1/kT2 = 中心(225,225) R213 t8, a270-360 / a0-90
//                        kB1/kB2 = 中心(225,495) R213 t8, a90-180 / a180-270
//     端点: kT1 (12,225)→(225,12) / kT2 (225,12)→(438,225)
//           kB1 (438,495)→(225,708) / kB2 (225,708)→(12,495)
//   直壁: w1 左 x=12 y225..495 / w2 右 x=438 y225..495（上下は弧で閉じる。隠し壁は無い）
//   リターン帯内側レール: kD1/kD2 = 中心(225,225) R163 t6（上端弧と同心 → 帯幅46 / 玉中心の通路35px）
//   弧は各90°に分割（同一円の連続弧。接合点は盤頂(225,12)/盤底(225,708)で gap=0）
//   枠弧は keepInner=true（帯を貫通した玉を枠の外へ弾かず内側へ戻す。物理1層で輪郭を閉じる）
//
// 玉筋（5本の道 / 論理 450x720）
//   [1 発射レーン] launcher(28,486 の発射フリッパー)で打ち出された玉が、左舷の直壁 w1(内縁 x=16) と
//                  wj(42 / 内側面 x=39.5) の間の幅23.5 レールを y486 → y220 まで上る（発射点 28,410）。
//                  上がり損ないは dq(28,462) で戻り、レーン底へ落ちる
//   [2 射出口]     レーン上端で wg(34,152 rot-45 の跳ね上げ板)に当たり、上端弧 kT1/kT2 に沿って右へ回る
//                  （玉中心は盤頂 y≈19 まで上がる）。kD2 の終端(384,149) でリターン帯を離れ、
//                  wq(358.8,185 rot-20) の傾床で左下へ落ち、go(336.5,238 136x64 盤面入口ゲート) へ。
//                  render 側に「射出口」の目印と矢印（09-pachinko.js）
//   [3 左打ちの道] go(336.5,238 GO通過) → fair(224.2,290 FAIR START) → 5玉に1玉だけ
//                  rotor(225,355 R44) 捕捉 → 1/3 で mc HEARTヘソ(225,443 / wa 186.5, wb 259.3 が案内)
//                  残り4玉は plus(95,355) または釘盤を経由して [5 戻り道]
//   [4 右打ちの道] 釘盤を抜けた玉が rgL(336,548 rot+18)/rgR(383,548 rot-18) の導き壁で
//                  ch 電チュー(344,590) へ。左打ち中は closedLeft で閉 → 口で跳ね返る
//   [5 戻り道]     入賞しなかった玉は下部弧 kB1/kB2 に沿って下に集まり do(125,644) / dn(225,685) で出る
// このファイルが真実のソース。data/board.json は tools/sync-board.ps1 で同一内容に生成する。
// 生成: tools/stadium-board.py（釘は旧盤の水平ミラー x'=360-x, y'=y+%d → 横写像 x''=16+(x'-16)*418/328。除去: %d 本）
""" % (SHIFT, len(dropped))

    # 1部品=1行 で書き出す（レビュー・diff 読みやすさ優先。data/board.json 側は sync-board.ps1 が整形）
    b = out['boards']['pachinko']
    lines = ['{', '  "version": %d,' % out['version'], '  "tool": "%s",' % out['tool'],
             '  "active": "%s",' % out['active'], '  "boards": {', '    "pachinko": {',
             '      "name": "%s",' % b['name'], '      "w": %d,' % b['w'], '      "h": %d,' % b['h'],
             '      "parts": [']
    for i, p in enumerate(b['parts']):
        lines.append('        ' + json.dumps(p, ensure_ascii=False) + (',' if i < len(b['parts']) - 1 else ''))
    lines += ['      ]', '    }', '  }', '}']
    io.open(SRC, 'w', encoding='utf-8').write(head + 'const SAO_BOARD_V2 = ' + '\n'.join(lines) + ';\n')

    print('parts=%d (frame%d+lane%d+exit%d+right%d+back%d+pegs%d)  w=%d h=%d' %
          (len(parts), len(frame), len(lane), len(exitp), len(right), len(back), len(pegs), BW, BH))
    for d in dropped:
        print('  drop %-5s (%s,%s) -> (%s,%s) %s' % d)

if __name__ == '__main__':
    main()

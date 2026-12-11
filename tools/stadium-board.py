#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""task7: 盤輪郭を「スタジアム(胶囊)」へ根本作り直し + 上部LCD廃止。

  js/07-board.js を読み、
    - 枠 = 半径 R=168 の上下弧(各2分割) + 左右の長い直壁   (盤 360x720)
    - 上部 = 上端弧に沿ったリターン帯（発射レーン → 弧 → 射出口）
    - 既存の釘/センサー類は 水平ミラー(x'=360-x) + 下方向シフト(y'=y+45) で新形状へ移す
    - ミラー結果が枠・レーン・リターン帯に食い込む釘は除去（理由を print）
  を行って js/07-board.js を書き換える。data/board.json は tools/sync-board.ps1 で同期。

  枠の中心線（fw=8 の帯の中心）:
    上弧 中心(180,180) R=168  … 弧の帯は半径 164..172、盤端から 8〜16
    下弧 中心(180,540) R=168
    直壁 左 x=12 / 右 x=348 (y 180..540)
  → 平坦部(中心線) = 360 - 2*168 = 24px、R/W = 168/360 = 0.467（実機のカプセルに近い）
"""
import io, json, re, sys

SRC = 'js/07-board.js'
BW, BH = 360, 720
FR = 168          # 枠弧の半径（中心線）
FT = 8            # 枠厚み
CT = (180, 180)   # 上弧中心
CB = (180, 540)   # 下弧中心
SHIFT = 45        # 旧盤(640) → 新盤(720) の下方向シフト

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
    """枠の帯（fw=8）より内側か。上下は弧、左右は直壁。"""
    if x < 16 + pad or x > 344 - pad: return False
    if y < 16 + pad or y > 704 - pad: return False
    if y < CT[1] and (x - CT[0]) ** 2 + (y - CT[1]) ** 2 > (164 - pad) ** 2: return False
    if y > CB[1] and (x - CB[0]) ** 2 + (y - CB[1]) ** 2 > (164 - pad) ** 2: return False
    return True

def main():
    txt = io.open(SRC, encoding='utf-8-sig').read()
    i = txt.index('{'); j = txt.rindex('}')
    data = json.loads(txt[i:j + 1])
    old = data['boards']['pachinko']['parts']
    # 冪等性: 既に v3(胶囊)生成済みなら、一旦 旧盤(640)の座標系へ戻してから再変換する
    undid = data.get('tool', '').endswith('3-stadium')
    if undid:
        old = [dict(p, x=BW - p['x'], y=p['y'] - SHIFT,
                    rot=-p.get('rot', 0)) if p['kind'] == 'peg' else p for p in old]
        print('(既存 v3 盤を旧座標系へ戻して再生成)')

    # ── 1) 枠（スタジアム）────────────────────────────────
    frame = [
        curve('kT1', *CT, 270, 360, keep_inner=True), curve('kT2', *CT, 0, 90, keep_inner=True),
        curve('kB1', *CB, 90, 180, keep_inner=True), curve('kB2', *CB, 180, 270, keep_inner=True),
        wall('w1', 12, 360, FT, 360, label='Frame'),
        wall('w2', 348, 360, FT, 360, label='Frame'),
        # 枠弧は keepInner=true: 高速の玉が帯の中心線を跨いでも枠の外（盤端の死蔵領域）へ弾き出さず、
        #   内側へ戻す。task7 実測で timeout 63.9%（玉が枠の外で往復）になったための構造対策。
        # リターン帯の内側レール（上端弧と同心。ここを玉が回って射出口へ落ちる）
        curve('kD1', *CT, 285, 360, r=118, t=6, stroke='#6f86ad', lw=2),
        curve('kD2', *CT, 0, 75, r=118, t=6, stroke='#6f86ad', lw=2),
    ]
    # ── 2) 発射レーン（左舷の直線に沿って下→上）────────────
    #   下から順に launcher(発射フリッパー 28,594) → dq(上がり損ないの戻り口 28,570) → 発射点(28,520)。
    #   発射点はフリッパー・戻り口から 40px 以上離す。重なった同一座標にスポーンすると衝突解決が
    #   速度を殺し、玉がレーンを登れなかった（task7 実測 GO 0% / dq=994 の直接原因）。
    lane = [
        wall('wj', 42, 390, 5, 380, rest=0.15),           # レーン内側壁 x=42（外側は枠 w1 そのもの）
        {"id": "launcher", "kind": "flipper", "x": 28, "y": 594, "w": 18, "h": 4, "rot": 0,
         "visual": {"fill": "rgba(255,143,90,0.7)", "stroke": "#a34d24", "lineWidth": 1,
                    "opacity": 1, "label": "LAUNCH"},
         "physics": {"shape": "rect", "length": 18, "height": 4, "pivot": 0.5, "baseAngle": 0,
                     "maxAngle": 60, "dir": -1, "state": 0, "restitution": 0.5, "oneway": None,
                     "maxRate": 14, "active": True}},
        hole('dq', 28, 570, 18, 16, label='', fill='rgba(20,20,30,0.7)'),   # 上がり損ないの戻り口
        # レーン上端の跳ね上げ板: 真上に上がるだけの玉を右舷（上端弧の接線方向）へ弾く。
        #   これがないと玉は弧に/clamp で沿わされても速度が縦のまま → 盤頂で速度 0 になり落ち戻す
        #   （task7 実測: 盤頂 y=23 まで到達するが射出口へ回れない）。
        wall('wg', 34, 178, 52, 5, rot=-45, fill='#6f86ad', rest=0.5),
    ]
    # ── 3) 射出口（弧を回った玉を盤面へ落とす）＋ 左打ちの道 ──
    exitp = [
        wall('wq', 285, 185, 100, 6, rot=-20, fill='#5a6c8a', label='EXIT floor'),
        mouth('go', 268, 238, 136, 64, 'GO', 'rgba(127,212,255,0.22)', '#7fd4ff', 'go', True),
        mouth('fair', 188, 290, 46, 16, 'FAIR', 'rgba(255,209,102,0.30)', '#ffd166', 'fair', True),
        {"id": "rotor", "kind": "rotor", "x": 180, "y": 355, "w": 88, "h": 88, "rot": 0,
         "visual": {"fill": "rgba(255,180,60,0.30)", "stroke": "#ffb43c", "lineWidth": 2,
                    "opacity": 1, "label": "ROTOR"},
         "physics": {"shape": "ellipse", "rx": 44, "ry": 44, "holes": 8, "orange": [0, 3, 5],
                     "holeR": 8, "holeDist": 0.85, "slotW": 20, "slotTop": 40,
                     "pOrange": 1.0 / 3.0, "omega": 9, "fric": 0.35, "restitution": 0.3, "active": True}},
        mouth('mc', 180, 443, 24, 22, 'HEART', 'rgba(80,220,120,0.45)', '#3fae66', 'heso'),
        wall('wa', 152, 415, 4, 34, rot=-10, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        wall('wb', 208, 415, 4, 34, rot=10, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        {"id": "plus", "kind": "plus", "x": 70, "y": 355, "w": 20, "h": 12, "rot": 0,
         "visual": {"fill": "rgba(150,120,255,0.4)", "stroke": "#8a6cff", "lineWidth": 1,
                    "opacity": 1, "label": "PLUS"},
         "physics": {"shape": "rect", "w": 20, "h": 12, "sensor": True, "active": True}},
    ]
    # ── 4) 右打ちの道（電チューへの導き）──────────────────
    right = [
        wall('rgL', 272, 575, 4, 30, rot=18, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        wall('rgR', 320, 575, 4, 30, rot=-18, fill='#4f5a78', stroke='rgba(0,0,0,0)'),
        mouth('ch', 296, 620, 26, 22, '電チュー', 'rgba(76,201,240,0.45)', '#4cc9f0', 'chucker',
              extra={'closedLeft': True}),
    ]
    # ── 5) 戻り道（下部カプセルの弧に沿ってアウト口へ）──────
    back = [
        # アウト口は下部弧の「床」に貼り付ける（床は y=697 = 540+164-7。上に置くと玉が床を転がって止まる）
        hole('dn', 185, 688, 110, 24),
        hole('do', 105, 668, 70, 24),
    ]
    # ── 6) 釘（水平ミラー + シフト、枠/レーン/リターン帯に食い込む物は除去）──
    DROP_OLD = {'kTL', 'kTR', 'kBR', 'kBL', 'w1', 'w2', 'w3', 'w4', 'wj', 'wk', 'wh', 'wg', 'wq',
                'c6', 'go', 'fair', 'rotor', 'mc', 'wa', 'wb', 'plus', 'ch', 'dn', 'do', 'dq',
                'launcher', 'rgL', 'rgR'}
    pegs, dropped = [], []
    for p in old:
        if p['id'] in DROP_OLD or p['kind'] not in ('peg',):
            continue
        nx, ny = round(BW - p['x'], 1), round(p['y'] + SHIFT, 1)
        r = p['physics'].get('radius', 4)
        if not inside_play(nx, ny, r + 9):
            dropped.append((p['id'], p['x'], p['y'], nx, ny, '枠外'))
            continue
        if 16 <= nx <= 52 and 190 <= ny <= 600:           # 発射レーン(枠内縁16..wj 42)を塞がない
            dropped.append((p['id'], p['x'], p['y'], nx, ny, '発射レーン内'))
            continue
        if ny <= 205 and (nx - CT[0]) ** 2 + (ny - CT[1]) ** 2 < 130 ** 2:
            dropped.append((p['id'], p['x'], p['y'], nx, ny, 'リターン帯内'))
            continue
        q = dict(p); q['x'] = nx; q['y'] = ny
        q['visual'] = dict(p['visual']); q['physics'] = dict(p['physics'])
        pegs.append(q)

    parts = frame + lane + exitp + right + back + pegs
    out = {
        "version": 1, "tool": "sao-v2-builder/3-stadium", "active": "pachinko",
        "boards": {"pachinko": {"name": "sao-yozora-v6-stadium", "w": BW, "h": BH, "parts": parts}},
    }

    head = """// board data — 実機「e SAO アリシゼーション 夜空」再現 (task7: スタジアム=胶囊 盤 + 上部LCD撤去)
// 枠形状（task7: 盤そのものの形を胶囊にする。360x720、R/W=168/360=0.467、平坦部24px）
//   弧(中心線 fw=8 の帯): kT1/kT2 = 中心(180,180) R168 t8, a270-360 / a0-90
//                        kB1/kB2 = 中心(180,540) R168 t8, a90-180 / a180-270
//   直壁: w1 左 x=12 y180..540 / w2 右 x=348 y180..540（上下は弧で閉じる）
//         + 裏受け w3 y=4 / w4 y=716（弧が玉を外側へ退避させたとき枠内に留めるための受け。盤端の死蔵域を作らない）
//   リターン帯内側レール: kD1/kD2 = 中心(180,180) R118 t6（上端弧と同心 → 幅29の帯が一周道になる）
//   弧は各90°に分割（同一円の連続弧なので接線は途切れない。継ぎ目=盤頂/盤底の正上/真正下）
//
// 玉筋（5本の道 / 論理 360x720）
//   [1 発射レーン] launcher(28,594 の発射フリッパー)で打ち出された玉が、左舷の直壁 w1(x=12) と
//                  wj(x=42) の間の幅~23 レールを y594 → y200 まで上る（発射点は 28,520）。
//                  上がり損ないは dq(28,570) で戻り、レーン底へ落ちる
//   [2 射出口]     レール上端で wg(34,178 rot-45 の跳ね上げ板)に当たり、上端弧 kT1/kT2 に沿って右へ回る
//                  （玉中心は盤頂 y≈25 まで上がる）。kD2 の終端(294,149) でリターン帯を離れ、
//                  wq(285,185 rot-20) の傾床で左下へ落ち、go(268,238 136x64 盤面入口ゲート) へ。
//                  render 側に「射出口」の目印と矢印（09-pachinko.js）
//   [3 左打ちの道] go(268,238 GO通過) → fair(188,290 FAIR START) → 5玉に1玉だけ
//                  rotor(180,355 R44) 捕捉 → 1/3 で mc HEARTヘソ(180,443 / wa,wb が案内)
//                  残り4玉は plus(70,355) または釘盤を経由して [5 戻り道]
//   [4 右打ちの道] 釘盤を抜けた玉が rgL(272,575 rot+18)/rgR(320,575 rot-18) の導き壁で
//                  ch 電チュー(296,620) へ。左打ち中は closedLeft で閉 → 口で跳ね返る
//   [5 戻り道]     入賞しなかった玉は下部弧 kB1/kB2 に沿って下に集まり do(105,668) / dn(185,688) で出る
// このファイルが真実のソース。data/board.json は tools/sync-board.ps1 で同一内容に生成する。
// 生成: tools/stadium-board.py（釘は旧盤の水平ミラー x'=360-x, y'=y+%d。除去: %d 本）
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

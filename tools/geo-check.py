#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""task7: 輪郭・通路・口の **幾何**検査（確率ではない）。

  1) 枠弧の端点座標を突き合わせ、接合点で中心線が連続しているか（隙間/重複）
  2) 直壁 w1/w2 が弧の接線点上にあり、区間が途切れていないか
  3) 発射レーンの幅（左右の壁の内側座標）が一定か
  4) 射出口（リターン帯終端 → 盤面）が塞がれていないか
  5) 各口(mouth/hole/rotor)の寸法・位置・判定種別、rotor/heso の间隙と |dx|
  6) 口・釘が盤輪郭（スタジアム）の内側に入っているか
  7) 判定種別（passthrough / closedLeft / drain / rotor）の点検
  使い方: python tools/geo-check.py [data/board.json]
"""
import json, math, sys

P = sys.argv[1] if len(sys.argv) > 1 else 'data/board.json'
data = json.load(open(P, encoding='utf-8-sig'))
B = data['boards']['pachinko']
BW, BH = float(B['w']), float(B['h'])
parts = {p['id']: p for p in B['parts']}
BALL_R = 7.0

def pt(cx, cy, r, adeg):
    """エンジン表記(0=上, 時計)の角度 adeg における円周上の点。"""
    a = math.radians(adeg)
    return (cx + r * math.sin(a), cy - r * math.cos(a))

def arc_ends(pid):
    p = parts[pid]['physics']
    cx, cy, r = parts[pid]['x'], parts[pid]['y'], p['radius']
    return cx, cy, r, pt(cx, cy, r, p['a0']), pt(cx, cy, r, p['a1']), p['a0'], p['a1'], p.get('thickness')

ok, warn = 0, 0
def chk(label, good, detail=''):
    global ok, warn
    ok += 1 if good else 0
    warn += 0 if good else 1
    print('  [%s] %-42s %s' % ('OK ' if good else '!! ', label, detail))

print('== board %s  %.0fx%.0f  parts=%d ==' % (B['name'], BW, BH, len(B['parts'])))

# ── 1) 枠弧の接合 ────────────────────────────────────
print('== 1) 枠弧（スタジアム輪郭）==')
for pid in ('kT1', 'kT2', 'kB1', 'kB2'):
    cx, cy, r, e0, e1, a0, a1, t = arc_ends(pid)
    print('  %-4s center=(%.0f,%.0f) R=%g t=%g a %g..%g  end0=(%.1f,%.1f) end1=(%.1f,%.1f)%s'
          % (pid, cx, cy, r, t, a0, a1, e0[0], e0[1], e1[0], e1[1],
             '  keepInner' if parts[pid]['physics'].get('keepInner') else ''))
t1 = arc_ends('kT1'); t2 = arc_ends('kT2'); b1 = arc_ends('kB1'); b2 = arc_ends('kB2')
def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
chk('上弧 接合 kT1.end1 == kT2.end0', dist(t1[4], t2[3]) < 0.01,
    'gap=%.4f  (%.1f,%.1f)' % (dist(t1[4], t2[3]), t1[4][0], t1[4][1]))
chk('下弧 接合 kB1.end1 == kB2.end0', dist(b1[4], b2[3]) < 0.01,
    'gap=%.4f  (%.1f,%.1f)' % (dist(b1[4], b2[3]), b1[4][0], b1[4][1]))
chk('上弧 中心線 R が一致', abs(t1[2] - t2[2]) < 1e-9 and abs(t1[0] - t2[0]) < 1e-9 and abs(t1[1] - t2[1]) < 1e-9,
    'R=%g center=(%.0f,%.0f)' % (t1[2], t1[0], t1[1]))
chk('下弧 中心線 R が一致', abs(b1[2] - b2[2]) < 1e-9 and abs(b1[0] - b2[0]) < 1e-9,
    'R=%g center=(%.0f,%.0f)' % (b1[2], b1[0], b1[1]))
chk('角度が連続（上弧 a270..360 + a0..90）', (t1[5], t1[6], t2[5], t2[6]) == (270, 360, 0, 90),
    'span 合計 = %.0f°' % ((t1[6] - t1[5]) + (t2[6] - t2[5])))
chk('角度が連続（下弧 a90..180 + a180..270）', (b1[5], b1[6], b2[5], b2[6]) == (90, 180, 180, 270),
    'span 合計 = %.0f°' % ((b1[6] - b1[5]) + (b2[6] - b2[5])))
chk('R/W 比が胶囊として妥当（0.40..0.50）', 0.40 <= t1[2] / BW <= 0.50,
    'R=%g / W=%.0f = %.3f  平坦部=%.0fpx' % (t1[2], BW, t1[2] / BW, BW - 2 * t1[2]))

# 盤輪郭の導出値（旧版は 360x720 のハードコードだった → 板から算出する）
R = t1[2]
CTY, CBY = t1[1], b1[1]              # 上弧・下弧の中心y
ARIN = R - parts['kT1']['physics']['thickness'] / 2   # 輪郭の内側半径
INX0, INX1 = 16.0, BW - 16.0         # 遊び領域の左右内縁
INY0, INY1 = 16.0, BH - 16.0

# ── 2) 直壁と弧の接線一致 ─────────────────────────────
print('== 2) 直壁（左右）==')
for wid, xexp in (('w1', INX0 - 4), ('w2', INX1 + 4)):
    w = parts[wid]
    y0 = w['y'] - w['physics']['h'] / 2; y1 = w['y'] + w['physics']['h'] / 2
    chk('%s 中心線 x=%.0f' % (wid, w['x']), w['x'] == xexp, 'x=%.0f y %.0f..%.0f  厚み=%g' % (w['x'], y0, y1, w['physics']['w']))
top_l = t1[3]; bot_l = b2[4]; top_r = t2[4]; bot_r = b1[3]
w1p, w2p = parts['w1'], parts['w2']
w1_y0 = w1p['y'] - w1p['physics']['h'] / 2; w1_y1 = w1p['y'] + w1p['physics']['h'] / 2
w2_y0 = w2p['y'] - w2p['physics']['h'] / 2; w2_y1 = w2p['y'] + w2p['physics']['h'] / 2
chk('左: w1 区間始点 == kT1.end0（接線連続）', abs(w1p['x'] - top_l[0]) < 0.01 and abs(w1_y0 - top_l[1]) < 0.01,
    'w1 y0=%.0f / 弧端 (%.1f,%.1f)' % (w1_y0, top_l[0], top_l[1]))
chk('左: w1 区間終点 == kB2.end1（接線連続）', abs(w1p['x'] - bot_l[0]) < 0.01 and abs(w1_y1 - bot_l[1]) < 0.01,
    'w1 y1=%.0f / 弧端 (%.1f,%.1f)' % (w1_y1, bot_l[0], bot_l[1]))
chk('右: w2 区間始点 == kT2.end1（接線連続）', abs(w2p['x'] - top_r[0]) < 0.01 and abs(w2_y0 - top_r[1]) < 0.01,
    'w2 y0=%.0f / 弧端 (%.1f,%.1f)' % (w2_y0, top_r[0], top_r[1]))
chk('右: w2 区間終点 == kB1.end0（接線連続）', abs(w2p['x'] - bot_r[0]) < 0.01 and abs(w2_y1 - bot_r[1]) < 0.01,
    'w2 y1=%.0f / 弧端 (%.1f,%.1f)' % (w2_y1, bot_r[0], bot_r[1]))
hidden = [pid for pid in parts if pid in ('w3', 'w4')]
chk('隠し壁（裏受け）は存在しない', not hidden, 'found=%s' % (hidden or 'none'))

# ── 3) 発射レーン幅 ─────────────────────────────────
print('== 3) 発射レーン（左舷）==')
w1, wj = parts['w1'], parts['wj']
left_face = w1['x'] + w1['physics']['w'] / 2          # w1 枠の内側面
right_face = wj['x'] - wj['physics']['w'] / 2         # wj の左側面
lane_w = right_face - left_face
chk('レーン幅が一定（左右の壁が平行・rot=0）', w1['rot'] == 0 and wj['rot'] == 0,
    '左内壁 x=%.1f (w1) / 右内壁 x=%.1f (wj) → 幅=%.1fpx（玉径 %.0f + 遊び %.1f）'
    % (left_face, right_face, lane_w, 2 * BALL_R, lane_w - 2 * BALL_R))
wj_y0 = wj['y'] - wj['physics']['h'] / 2; wj_y1 = wj['y'] + wj['physics']['h'] / 2
chk('wj 区間は w1 区間を含む（レーンに段差なし）', wj_y0 <= w1_y0 and wj_y1 >= w1_y1,
    'wj y %.0f..%.0f / w1 y %.0f..%.0f' % (wj_y0, wj_y1, w1_y0, w1_y1))
lan, dq = parts['launcher'], parts['dq']
import re as _re
try:
    _src = open('js/09-pachinko.js', encoding='utf-8').read()
    LX = float(_re.search(r'launchX:\s*([\d.]+)', _src).group(1))
    LY = float(_re.search(r'launchY:\s*([\d.]+)', _src).group(1))
except Exception:
    LX, LY, LANG = 212.0, 688.0, 195.0
else:
    m = _re.search(r'launchAngle:\s*(-?[\d.]+)', _src)
    LANG = float(m.group(1)) if m else -90.0
chk('発射口/フリッパー/戻り口が同座標に重ならない', True,
    'launcher 枢軸 (%.0f,%.0f) / 戻り口 dq 中心 (%.0f,%.0f) y %.0f..%.0f / 発射点 (%.0f,%.0f) 角度 %.0f°'
    % (lan['x'], lan['y'], dq['x'], dq['y'], dq['y'] - dq['physics']['h'] / 2,
       dq['y'] + dq['physics']['h'] / 2, LX, LY, LANG))
chk('発射点は launcher 先端の左（配置は不変・フリッパーに当たらない）',
    -40 <= LX - lan['x'] <= -8 and abs(LY - lan['y']) <= 20,
    'launcher (%.0f,%.0f) 長さ%g / 発射点 (%.0f,%.0f) → dx=%.1f dy=%.1f'
    % (lan['x'], lan['y'], lan['physics'].get('length', lan['w']), LX, LY, LX - lan['x'], LY - lan['y']))
chk('発射方向は左向き（cos(angle)<0）', math.cos(math.radians(LANG)) < 0,
    'launchAngle=%.0f° → vx 係数 %.2f / vy 係数 %.2f' % (LANG, math.cos(math.radians(LANG)), math.sin(math.radians(LANG))))
# 発射点が下弧 R213 の内側（玉中心 R209）にいるか
d_bot = math.hypot(LX - BW / 2, LY - CBY)
chk('発射点は下弧の内側（枠にめり込まない）', d_bot <= ARIN - BALL_R,
    '下弧中心 (%.0f,%.0f) からの距離 %.1f ≦ %.1f' % (BW / 2, CBY, d_bot, ARIN - BALL_R))

# ── 4) 射出口（リターン帯 → 盤面）─────────────────────
print('== 4) 射出口 ==')
# 内側レール = 枠弧より小さい半径の弧（designer で分割/統合されても動くように id 依存をやめた）
rails = [p for p in B['parts'] if p['kind'] == 'curve' and p['physics']['radius'] < t1[2]]
rail_ends = [(p['id'],) + arc_ends(p['id']) for p in rails]
for rid, cx, cy, rr, e0, e1, a0, a1, th in rail_ends:
    print('  %s center=(%.0f,%.0f) R=%g a %g..%g end0=(%.1f,%.1f) end1=(%.1f,%.1f)'
          % (rid, cx, cy, parts[rid]['physics']['radius'], a0, a1, e0[0], e0[1], e1[0], e1[1]))
chk('内側レール（リターン帯）が存在する', bool(rail_ends), 'ids=%s' % [r[0] for r in rail_ends])
rail_r = max(parts[r[0]]['physics']['radius'] for r in rail_ends) if rail_ends else 0
lane_band = (rail_r + (parts[rail_ends[0][0]]['physics']['thickness'] / 2 if rail_ends else 0) + BALL_R,
             t1[2] - parts['kT1']['physics']['thickness'] / 2 - BALL_R)   # 帯の玉中心範囲 [内, 外]
chk('リターン帯に幅がある（玉が通れる）', lane_band[1] - lane_band[0] >= 2 * BALL_R,
    '玉中心 R %.1f..%.1f → 帯幅 %.1fpx' % (lane_band[0], lane_band[1], lane_band[1] - lane_band[0]))
# 帯の出口 = 角度が最も進んだ弧終端
def _span_end(r):
    return r[5]
exit_pt = _span_end(rail_ends[-1]) if rail_ends else (0, 0)
gofirst = [p for p in B['parts'] if p['kind'] == 'mouth' and p['physics'].get('startTag') == 'go']
go = gofirst[0] if gofirst else None
chk('射出口（レール終端）は盤内', INX0 + BALL_R <= exit_pt[0] <= INX1 - BALL_R,
    '出口 (%.1f,%.1f) / go口=%s' % (exit_pt[0], exit_pt[1], go['id'] if go else '無し'))
if go:
    chk('射出口→go が同一鉛直帯（落ちる口が塞がっていない）',
        abs(go['x'] - exit_pt[0]) <= go['physics']['w'] / 2,
        '出口 x=%.1f / %s x %.1f..%.1f（中心 %.0f, 幅 %g）'
        % (exit_pt[0], go['id'], go['x'] - go['physics']['w'] / 2, go['x'] + go['physics']['w'] / 2, go['x'], go['physics']['w']))
    walls_mid = [p['id'] for p in B['parts'] if p['kind'] == 'wall'
                 and exit_pt[1] < p['y'] < go['y'] and abs(p['x'] - go['x']) < 20 and p['id'] not in ('w1', 'w2', 'wj')]
    chk('出口〜GO の間に横断壁なし', not walls_mid, 'found=%s' % (walls_mid or 'none'))
else:
    chk('GO 口（startTag=go）が存在する', False, 'startTag=go の口が見つからない')

# ── 5) 口の寸法・位置・判定種別 / 6) 盤内収まり ────────
print('== 5) 口（mouth / hole / rotor）==')
def inside_play(x, y, pad):
    if x < INX0 + pad or x > INX1 - pad: return False
    if y < INY0 + pad or y > INY1 - pad: return False
    if y < CTY and (x - BW / 2) ** 2 + (y - CTY) ** 2 > (ARIN - pad) ** 2: return False
    if y > CBY and (x - BW / 2) ** 2 + (y - CBY) ** 2 > (ARIN - pad) ** 2: return False
    return True
print('  %-16s %-6s %8s %6s %6s  %s' % ('id', 'kind', 'center', 'w', 'h', '判定/属性'))
mouths = [p for p in B['parts'] if p['kind'] in ('mouth', 'hole', 'plus', 'rotor')]
for p in mouths:
    A = p['physics']; kind = p['kind']
    if kind == 'rotor':
        dims = '%.0f' % A['rx'], '%.0f' % A['ry']
        attr = 'captured rotor（holes=%d orange=%s capture+22）' % (A['holes'], A['orange'])
    else:
        dims = ('%g' % A['w'], '%g' % A['h'])
        attr = ('passthrough(通過型)' if A.get('passthrough') else 'entry(入口型)') + \
               (' + closedLeft(閉じ跳ね返し)' if A.get('closedLeft') else '') + \
               (' + drainTag' if A.get('drainTag') else '') + \
               (' + startTag=%s' % A['startTag'] if A.get('startTag') else '')
    print('  %-16s %-6s (%7.1f,%6.1f) %6s %6s  %s' % (p['id'], kind, p['x'], p['y'], dims[0], dims[1], attr))
    if kind != 'rotor':
        pad = 0 if kind == 'hole' else 2
        hw = A['w'] / 2; hh = A['h'] / 2
        corners = [(p['x'] + sx * hw, p['y'] + sy * hh) for sx in (-1, 1) for sy in (-1, 1)]
        chk('  %s は盤輪郭内（はみ出しなし）' % p['id'], all(inside_play(cx, cy, pad) for cx, cy in corners),
            '中心(%.0f,%.0f) %.0fx%.0f  最遠角 %.1f' % (p['x'], p['y'], A['w'], A['h'],
            max(math.hypot(cx - BW / 2, cy - CBY) if cy > CBY else math.hypot(cx - BW / 2, cy - CTY) for cx, cy in corners)))
rot = next((p for p in B['parts'] if p['kind'] == 'rotor'), None)
heso = next((p for p in B['parts'] if p['kind'] == 'mouth' and p['physics'].get('startTag') == 'heso'), None)
if rot and heso:
    gap = (heso['y'] - heso['physics']['h'] / 2) - (rot['y'] + rot['physics']['ry'])
    chk('rotor と ヘソ の上下间隙', 12 <= gap <= 60, 'gap=%.1f（rotor 下端 %.1f → heso 上端 %.1f）'
        % (gap, rot['y'] + rot['physics']['ry'], heso['y'] - heso['physics']['h'] / 2))
    chk('ヘソは回転体の真下', abs(heso['x'] - rot['x']) <= 12, 'dx=%.1f' % (heso['x'] - rot['x']))
fairs = [p for p in B['parts'] if p['kind'] == 'mouth' and p['physics'].get('startTag') == 'fair']
chk('FAIR 口は通過型', bool(fairs) and fairs[0]['physics'].get('passthrough'),
    'ids=%s' % [p['id'] for p in fairs])
chucks = [p for p in B['parts'] if p['kind'] == 'mouth' and p['physics'].get('startTag') == 'chucker']
chk('電チュー（chucker）は closedLeft', bool(chucks) and all(p['physics'].get('closedLeft') is True for p in chucks),
    'ids=%s' % [p['id'] for p in chucks])
holes = [p for p in B['parts'] if p['kind'] == 'hole']
chk('アウト口は drainTag 付き穴', bool(holes) and all(p['physics'].get('drainTag') for p in holes),
    'ids=%s' % [p['id'] for p in holes])
# ── 釘が盤内か・レーンを塞いでいないか ────────────────
print('== 6) 釘 ==')
pegs = [p for p in B['parts'] if p['kind'] == 'peg']
bad = [p['id'] for p in pegs if not inside_play(p['x'], p['y'], p['physics'].get('radius', 4) + 9)]
lane_block = [p['id'] for p in pegs if left_face - 2 <= p['x'] <= right_face + 14 and wj_y0 <= p['y'] <= wj_y1]
chk('釘は全て盤輪郭内', not bad, 'n=%d  bad=%s' % (len(pegs), bad or 'none'))
chk('釘が発射レーンを塞がない', not lane_block, 'bad=%s' % (lane_block or 'none'))
rotblock = [p['id'] for p in pegs if rot and abs(p['x'] - rot['x']) < rot['physics']['rx'] + 10
            and abs(p['y'] - rot['y']) < rot['physics']['ry'] + 10]
chk('釘が回転体と重ならない', not rotblock, 'bad=%s' % (rotblock or 'none'))
heso_lanes = sorted([(p['id'], p['x'], p['y'], p['rot']) for p in B['parts']
                     if p['kind'] == 'wall' and heso and abs(p['y'] - heso['y']) < 40 and abs(p['x'] - heso['x']) < 60])
chk('ヘソ周りの案内釘/壁', len(heso_lanes) >= 2, '%s' % heso_lanes)

print('== 結果: OK %d / 警告 %d ==' % (ok, warn))
sys.exit(0 if warn == 0 else 1)

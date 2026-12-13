#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tools/sim-board.py -- board-layout validator for the sao-yozora pachinko board.

Reads data/board.json and runs a SIMPLIFIED ball-path simulation (gravity,
peg circle collisions, rotated rect walls, arc bands, sensor boxes, rotor
capture + FAIR START mechanical counter) for N balls, then prints numbers:
  heso reach rate / plus rate / drain rate / stuck(timeout) rate,
  GO pass count vs rotor-route count (is the 5-ball counter respected?),
  rotor -> heso conversion, and the rotor/heso overlap check.

This is NOT the shipped JS physics (08-pachphys.js has CCD, flipper, drum
friction). Its purpose is layout sanity: does a ball launched from the right
lane reach GO, does 1/5 get routed to the rotor, can the rotor feed the heso,
do balls get stuck on pegs. Keep the parameters below in sync with
js/09-pachinko.js pachPhysOpts().
"""
import json
import math
import random
import sys

BOARD = sys.argv[1] if len(sys.argv) > 1 else "data/board.json"
NBALLS = int(sys.argv[2]) if len(sys.argv) > 2 else 1000
SEED = int(sys.argv[3]) if len(sys.argv) > 3 else 20261210
TRACE = "--trace" in sys.argv          # 先頭玉の玉筋を 0.05s 刻みで print（構造デバッグ用）
TRACE_T = 3.0
ANNUL_LOG = []               # 弧が「外側へ押し出した」事例（構造バグ切り分け用）

# --- js/09-pachinko.js pachPhysOpts() と同期させる値 ---
G = 9500.0
BALL_R = 7.0
DRAG = 0.12
LAUNCH_X, LAUNCH_Y = 194.0, 688.0  # js/09-pachinko.js と同期（launcher(212,695) の上／左方向発射）
LAUNCH_ANGLE = 195.0               # 度。-90=真上 / 180=真左 / 195=左上がり
LAUNCH_V, LAUNCH_VJIT, LAUNCH_XJIT = 4200.0, 100.0, 2.5
STALL_SPEED, STALL_TIME, STALL_KICK = 45.0, 1.6, (160.0, 300.0)
MAX_LIFE = 25.0
# --- js/01-config.js の投資単位（task5: 発射と回転の分離）と同期させる値 ---
LAUNCH_RATE = 4.2          # CONFIG.pachinko.launchRate（玉/秒）
RES_MAX = 4                # CONFIG.pachinko.resMax（保留 最大4個）
EFFECT_MS_NORMAL = 1600.0  # CONFIG.pachinko.effectMs.normal（保留1個の消化=1変動の時間）
SUB = 1.0 / 600.0          # JS は 1/240 + CCD。本simはサブステップを細かくして代替
BOARD_W, BOARD_H = 360.0, 720.0   # task7: 胶囊盤（load_parts で板JSONから上書き）


def load_parts(path):
    global BOARD_W, BOARD_H
    with open(path, "r", encoding="utf-8-sig") as f:
        data = json.load(f)
    board = data["boards"]["pachinko"]
    BOARD_W, BOARD_H = float(board["w"]), float(board["h"])
    solids, sensors, rotors = [], [], []
    for p in board["parts"]:
        A = p.get("physics") or {}
        if A.get("active") is False:
            continue
        k = p["kind"]
        if k in ("peg",) or (k == "bumper" and A.get("shape") != "rect"):
            r = A.get("radius", p.get("w", 0) / 2.0)
            solids.append(("circle", p["id"], p["x"], p["y"], r,
                           A.get("restitution", 0.3), A.get("jitter", 6)))
        elif k == "wall":
            solids.append(("obb", p["id"], p["x"], p["y"],
                           A.get("w", p["w"]), A.get("h", p["h"]),
                           math.radians(p.get("rot", 0)), A.get("restitution", 0.35),
                           A.get("oneway") == "top"))
        elif k == "curve" or A.get("shape") == "arc":
            solids.append(("annulus", p["id"], p["x"], p["y"],
                           A.get("radius", min(p["w"], p["h"]) / 2.0),
                           A.get("thickness", 5),
                           math.radians(A.get("a0", 0)), math.radians(A.get("a1", 360)),
                           math.radians(p.get("rot", 0)), A.get("restitution", 0.35),
                            bool(A.get("keepInner", False))))
        elif k in ("plus", "mouth"):
            sensors.append(("oneway", p["id"], p["x"], p["y"],
                            A.get("w", p["w"]), A.get("h", p["h"]),
                            math.radians(p.get("rot", 0)),
                            "plus" if k == "plus" else A.get("startTag", "heso"),
                            A.get("passthrough") is True,
                            A.get("closedLeft") is True))
        elif k == "hole":
            sensors.append(("open", p["id"], p["x"], p["y"],
                            A.get("w", p["w"]), A.get("h", p["h"]),
                            math.radians(p.get("rot", 0)),
                            A.get("drainTag", "drain"), False))
        elif k == "rotor":
            rotors.append({"id": p["id"], "x": p["x"], "y": p["y"],
                           "rx": A.get("rx", 24), "ry": A.get("ry", 16),
                           "holes": A.get("holes", 6), "holeR": A.get("holeR", 11),
                           "holeDist": A.get("holeDist", 0.8),
                           "pOrange": A.get("pOrange", 1.0 / 3.0),
                           "orange": A.get("orange", [1, 4]),
                           "slotW": A.get("slotW", 18)})
    return board, solids, sensors, rotors


def hit_circle(b, s):
    _, _, cx, cy, r, rest, jit = s
    dx, dy = b["x"] - cx, b["y"] - cy
    rr = BALL_R + r
    d2 = dx * dx + dy * dy
    if d2 >= rr * rr or d2 < 1e-9:
        return
    d = math.sqrt(d2)
    nx, ny = dx / d, dy / d
    b["x"], b["y"] = cx + nx * rr, cy + ny * rr
    vn = b["vx"] * nx + b["vy"] * ny
    if vn < 0:
        b["vx"] -= (1 + rest) * vn * nx
        b["vy"] -= (1 + rest) * vn * ny
        b["vx"] += (random.random() * 2 - 1) * jit


def hit_obb(b, s):
    _, _, cx, cy, w, h, rot, rest, oneway_top = s
    cA, sA = math.cos(rot), math.sin(rot)
    dx, dy = b["x"] - cx, b["y"] - cy
    lx = dx * cA + dy * sA
    ly = -dx * sA + dy * cA
    cw, ch = w / 2 + BALL_R, h / 2 + BALL_R
    if lx > cw or lx < -cw or ly > ch or ly < -ch:
        return
    if oneway_top:
        pdx, pdy = b["px"] - cx, b["py"] - cy
        ply = -pdx * sA + pdy * cA
        if ply >= -h / 2:
            return
        tly = -(h / 2 + BALL_R)
        b["x"] = cx + lx * cA - tly * sA
        b["y"] = cy + lx * sA + tly * cA
        vlx = b["vx"] * cA + b["vy"] * sA
        vly = -b["vx"] * sA + b["vy"] * cA
        if vly > 0:
            vly = -vly * (1 + rest)
        b["vx"] = vlx * cA - vly * sA
        b["vy"] = vlx * sA + vly * cA
        return
    cxl = max(-w / 2, min(w / 2, lx))
    cyl = max(-h / 2, min(h / 2, ly))
    ddx, ddy = lx - cxl, ly - cyl
    d2 = ddx * ddx + ddy * ddy
    if d2 >= BALL_R * BALL_R:
        return
    if d2 > 1e-9:
        d = math.sqrt(d2)
        nlx, nly = ddx / d, ddy / d
        push = BALL_R - d
    else:
        pen_x = w / 2 - abs(lx)
        pen_y = h / 2 - abs(ly)
        if pen_x < pen_y:
            nlx, nly, push = (1 if lx >= 0 else -1), 0, w / 2 - abs(lx) + BALL_R
        else:
            nlx, nly, push = 0, (1 if ly >= 0 else -1), h / 2 - abs(ly) + BALL_R
    wx, wy = nlx * cA - nly * sA, nlx * sA + nly * cA
    b["x"] += wx * push
    b["y"] += wy * push
    vn = b["vx"] * wx + b["vy"] * wy
    if vn < 0:
        b["vx"] -= (1 + rest) * vn * wx
        b["vy"] -= (1 + rest) * vn * wy


def hit_annulus(b, s):
    _, _, cx, cy, R, t, a0, a1, rot, rest = s[:10]
    keep = s[10] if len(s) > 10 else False
    dx, dy = b["x"] - cx, b["y"] - cy
    d = math.hypot(dx, dy)
    d_out, d_in = R + t / 2 + BALL_R, max(0.0, R - t / 2 - BALL_R)
    if d > d_out or d < d_in:
        return
    a = math.atan2(dx, -dy) - rot
    a = a % (2 * math.pi)
    span = ((a1 - a0) % (2 * math.pi)) or (2 * math.pi)
    rel = (a - a0) % (2 * math.pi)
    if rel > span + 0.002 and span < 2 * math.pi - 0.002:
        return
    if d < 1e-9:
        return
    nx, ny = dx / d, dy / d
    if TRACE and d >= R and len(ANNUL_LOG) < 8:
        ANNUL_LOG.append(s[1])
        print("  ANNUL-OUT %s d=%.1f prev=(%.1f,%.1f) pos=(%.1f,%.1f) v=(%.0f,%.0f)" %
              (s[1], d, b["px"], b["py"], b["x"], b["y"], b["vx"], b["vy"]))
    if d < R or keep:   # keepInner: 枠弧は貫通しても内側へ戻す（外側へ弾き出さない）
        b["x"], b["y"] = cx + nx * (R - t / 2 - BALL_R), cy + ny * (R - t / 2 - BALL_R)
        vn = b["vx"] * nx + b["vy"] * ny
        if vn < 0:
            b["vx"] -= (1 + rest) * vn * nx
            b["vy"] -= (1 + rest) * vn * ny
    else:
        b["x"], b["y"] = cx + nx * (R + t / 2 + BALL_R), cy + ny * (R + t / 2 + BALL_R)
        vn = b["vx"] * nx + b["vy"] * ny
        if vn > 0:
            b["vx"] -= (1 + rest) * vn * nx
            b["vy"] -= (1 + rest) * vn * ny


def in_box(bx, by, s, pad=0.0):
    _, _, cx, cy, w, h, rot = s[:7]
    dx, dy = bx - cx, by - cy
    cA, sA = math.cos(rot), math.sin(rot)
    lx = dx * cA + dy * sA
    ly = -dx * sA + dy * cA
    return abs(lx) < w / 2 + pad and abs(ly) < h / 2 + pad


def main():
    board, solids, sensors, rotors = load_parts(BOARD)
    heso = next((s for s in sensors if s[7] == "heso"), None)
    if heso is None:
        print("heso sensor missing")
        return 1
    rotor = rotors[0] if rotors else None

    # --- 配置の静的チェック ---
    checks = []
    if rotor and heso:
        dx = rotor["x"] - heso[2]
        dy = rotor["y"] - heso[3]
        gap = heso[3] - heso[5] / 2 - (rotor["y"] + rotor["ry"])
        checks.append(("rotor/heso overlap", gap > 0,
                       "gap=%.1f (rotor bottom %.0f -> heso top %.0f)" % (gap, rotor["y"] + rotor["ry"], heso[3] - heso[5] / 2)))
        checks.append(("heso under rotor (|dx|<=12)", abs(dx) <= 12, "dx=%.1f" % dx))
    for s in sensors:
        if s[1] in ("dn", "do", "dq"):
            checks.append(("drain %s inside band y<640" % s[1], s[3] + s[5] / 2 <= BOARD_H,
                           "y2=%.0f" % (s[3] + s[5] / 2)))
    pegs = [s for s in solids if s[0] == "circle"]
    if rotor:
        for s in pegs:
            d = math.hypot(s[2] - rotor["x"], s[3] - rotor["y"])
            if d < rotor["rx"] + BALL_R + s[4]:
                checks.append(("peg %s clear of rotor" % s[1], False, "d=%.1f" % d))

    stats = {}
    detail = {"go": 0, "go_routed": 0, "rotor_capture": 0, "rotor_to_heso": 0,
              "routed_reach_rotor_band": 0}
    stuck_positions = []
    fair_cycle = 0
    starts = []        # (始動時刻 s, 'heso'|'plus') … 保留シミュレーションの入力

    for bi in range(NBALLS):
        launch_t = bi / LAUNCH_RATE      # 実機同律: launchRate 玉/秒で等間隔打ち出し
        _a = math.radians(LAUNCH_ANGLE)
        _v = LAUNCH_V + (random.random() * 2 - 1) * LAUNCH_VJIT
        b = {"x": LAUNCH_X + (random.random() * 2 - 1) * LAUNCH_XJIT, "y": LAUNCH_Y,
             "vx": _v * math.cos(_a) + (random.random() * 2 - 1) * 40,
             "vy": _v * math.sin(_a)}
        b["px"], b["py"], b["age"], b["slow"] = b["x"], b["y"], 0.0, 0.0
        b["rotorRoute"] = False
        b["channel"] = False
        b["inS"] = None
        b["goSeen"] = False
        b["minY"] = b["y"]
        outcome = None
        while True:
            if b["channel"]:
                b["vx"] += (heso[2] - b["x"]) * 8 * SUB
                b["vx"] *= 0.4 ** SUB
                b["vy"] += G * SUB
                if b["vy"] > 1200:
                    b["vy"] = 1200
                b["px"], b["py"] = b["x"], b["y"]
                b["x"] += b["vx"] * SUB
                b["y"] += b["vy"] * SUB
                if b["y"] >= heso[3] - 2:
                    starts.append((launch_t + b["age"], "heso"))
                    outcome = "heso"
                    break
                b["age"] += SUB
                if b["age"] > MAX_LIFE:
                    outcome = "timeout"
                    break
                continue

            b["vy"] += G * SUB
            dmp = math.exp(-DRAG * SUB)
            b["vx"] *= dmp
            b["vy"] *= dmp
            b["px"], b["py"] = b["x"], b["y"]
            b["x"] += b["vx"] * SUB
            b["y"] += b["vy"] * SUB
            if b["y"] < b["minY"]:
                b["minY"] = b["y"]
            if b["y"] < BALL_R:
                b["y"] = BALL_R
                if b["vy"] < 0:
                    b["vy"] = -b["vy"] * 0.3
            if b["y"] > BOARD_H - BALL_R:
                b["y"] = BOARD_H - BALL_R
                if b["vy"] > 0:
                    b["vy"] = -b["vy"] * 0.3
            if b["x"] < BALL_R:
                b["x"] = BALL_R
                if b["vx"] < 0:
                    b["vx"] = -b["vx"] * 0.3
            if b["x"] > BOARD_W - BALL_R:
                b["x"] = BOARD_W - BALL_R
                if b["vx"] > 0:
                    b["vx"] = -b["vx"] * 0.3

            for s in solids:
                if s[0] == "circle":
                    hit_circle(b, s)
                elif s[0] == "obb":
                    hit_obb(b, s)
                else:
                    hit_annulus(b, s)

            if TRACE and bi == 0 and b["age"] <= TRACE_T and int(b["age"] / 0.05) != int((b["age"] - SUB) / 0.05):
                print("  t=%.2f (%6.1f,%6.1f) v=(%7.1f,%7.1f)" % (b["age"], b["x"], b["y"], b["vx"], b["vy"]))

            # rotor: 円盤として衝突 + FAIR START 仕分け球の捕捉
            if rotor:
                rx, ry = rotor["rx"], rotor["ry"]
                dx, dy = b["x"] - rotor["x"], b["y"] - rotor["y"]
                d = math.hypot(dx, dy)
                rr = max(rx, ry) + BALL_R
                if b["rotorRoute"] and rotor["y"] - ry - BALL_R - 22 < b["y"] < rotor["y"] + ry + BALL_R + 22 \
                        and abs(b["x"] - rotor["x"]) < rx + BALL_R + 22:
                    detail["rotor_capture"] += 1
                    b["rotorRoute"] = False
                    if random.random() < rotor["pOrange"]:
                        b["channel"] = True
                        b["vx"] *= 0.1
                        b["vy"] = max(b["vy"], 40)
                    else:
                        side = 1 if b["x"] >= rotor["x"] else -1
                        b["x"] = rotor["x"] + side * (rx + BALL_R + 1)
                        b["y"] = rotor["y"] + ry * 0.45
                        b["px"], b["py"] = b["x"], b["y"]
                        b["vx"] = side * (120 + random.random() * 160)
                        b["vy"] = 60 + random.random() * 120
                elif d < rr and d > 1e-9:
                    nx, ny = dx / d, dy / d
                    b["x"], b["y"] = rotor["x"] + nx * rr, rotor["y"] + ny * rr
                    vn = b["vx"] * nx + b["vy"] * ny
                    if vn < 0:
                        b["vx"] -= 1.3 * vn * nx
                        b["vy"] -= 1.3 * vn * ny

            for s in sensors:
                inside = in_box(b["x"], b["y"], s)
                if not inside:
                    if b["inS"] is s:
                        b["inS"] = None
                    continue
                if b["inS"] is s:
                    continue
                b["inS"] = s
                if s[0] == "open":
                    outcome = "drain"
                    detail["death:" + s[1]] = detail.get("death:" + s[1], 0) + 1
                    break
                if b["py"] < s[3]:
                    tag = s[7]
                    if len(s) > 9 and s[9]:      # closedLeft: 左打ち中は閉じた電チュー（口から押し上げ・横へ払い出す）
                        b["y"] = s[3] - s[5] / 2 - BALL_R - 1.0
                        b["vy"] = -(600 + random.random() * 400)
                        side = -1 if b["x"] < s[2] else 1
                        b["vx"] += side * (350 + random.random() * 250)
                        detail["ch_closed"] = detail.get("ch_closed", 0) + 1
                        continue
                    if tag == "go":
                        detail["go"] += 1
                        b["goSeen"] = True
                        fair_cycle = (fair_cycle + 1) % 5
                        b["rotorRoute"] = (fair_cycle == 0)
                        if b["rotorRoute"]:
                            detail["go_routed"] += 1
                    elif tag in ("heso", "plus", "chucker"):
                        starts.append((launch_t + b["age"], tag))
                        outcome = tag
                        break
                    elif not s[8]:          # 非通過型 sensor は JS と同じく玉を消す
                        outcome = tag
                        break
                    # 通過型(go/fair)はここでは消えない。JS hitSensor の passthrough と一致。
            if outcome:
                break

            sp = math.hypot(b["vx"], b["vy"])
            b["slow"] = b["slow"] + SUB if sp < STALL_SPEED else 0.0
            if b["slow"] > STALL_TIME:
                k0, k1 = STALL_KICK
                b["vx"] += (-1 if random.random() < 0.5 else 1) * (k0 + random.random() * (k1 - k0))
                b["vy"] -= k0 + random.random() * (k1 - k0)
                b["slow"] = 0.0
            b["age"] += SUB
            if b["age"] > MAX_LIFE:
                outcome = "timeout"
                stuck_positions.append((round(b["x"]), round(b["y"])))
                break
        stats[outcome if outcome else "UNDEFINED"] = stats.get(outcome if outcome else "UNDEFINED", 0) + 1
        if not b["goSeen"]:
            band = int(b["minY"] // 50) * 50
            key = "noGoBand%d" % band
            detail[key] = detail.get(key, 0) + 1

    # ── 保留付き回転シミュレーション（js/09 tickReserves と同じ FIFO + 消化時間モデル）──
    starts.sort()
    total_time = (NBALLS - 1) / LAUNCH_RATE + MAX_LIFE   # 最後の打ち出し + 玉の飛行猶予
    q, res_timer = [], 0.0
    consumed = overflow = 0
    full_time = 0.0
    si = 0
    t = 0.0
    while t < total_time:
        while si < len(starts) and starts[si][0] <= t:      # 始動イベントを保留へ（満杯なら溢れ）
            if len(q) >= RES_MAX:
                overflow += 1
            else:
                q.append(starts[si][0])
            si += 1
        if len(q) >= RES_MAX:
            full_time += 1.0 / 60.0
        res_timer -= 1.0 / 60.0                             # 消化（FIFO・1変動 = effectMs.normal）
        while q and res_timer <= 0:
            q.pop(0)
            consumed += 1
            res_timer += EFFECT_MS_NORMAL / 1000.0
        t += 1.0 / 60.0
    n = NBALLS
    rot_min = 60.0 * consumed / total_time
    print("== board layout sim (%d balls, seed %d) ==" % (n, SEED))
    print("  -- terminal categories (all) --")
    tot = 0
    for k in sorted(stats, key=lambda k: -stats[k]):
        c = stats[k]
        tot += c
        print("  %-8s %5d  %6.2f%%" % (k, c, 100.0 * c / n))
    print("  accounted  %5d / %d  (%s)" % (tot, n, "OK" if tot == n else "MISSING %d" % (n - tot)))
    start = stats.get("heso", 0) + stats.get("plus", 0)
    print("  START(heso+plus)      %6.2f%%   heso/(heso+plus) = %.1f%%" %
          (100.0 * start / n, 100.0 * stats.get("heso", 0) / max(1, start)))
    if detail.get("ch_closed"):
        print("  電チュー(左打ち・閉) 跳ね返し %d 回 / chucker入賞 %d" %
              (detail["ch_closed"], stats.get("chucker", 0)))
    print("  -- 保留付き回転シミュレーション (launchRate=%.1f玉/s, resMax=%d, effectMs=%.0fms) --"
          % (LAUNCH_RATE, RES_MAX, EFFECT_MS_NORMAL))
    print("  観測時間              %.1f s  (%.2f 分)" % (total_time, total_time / 60.0))
    print("  打ち出し              %d 玉 (launchRate %.2f 玉/秒。観測 %.1f s)" % (n, LAUNCH_RATE, total_time))
    print("  始動(ヘソ+プラス)     %d 回 = 始動率 %.2f%%" % (len(starts), 100.0 * len(starts) / n))
    print("  保留消化(=回転)       %d 回 -> %.1f 回転/分" % (consumed, rot_min))
    print("  1回転あたり投資玉数   %.2f 玉/回転  (実機 約12.4)" % (n / max(1, consumed)))
    print("  保留4個超過(溢れ)     %d 回 (%.2f%% の始動が無効) / 満杯時間 %.1f s (%.1f%%)"
          % (overflow, 100.0 * overflow / max(1, len(starts) + overflow),
             full_time, 100.0 * full_time / total_time))
    print("  消化律速上限          %.1f 回転/分 (1000/effectMs)" % (60000.0 / EFFECT_MS_NORMAL))
    # 右打ち(ST中)は電チュー主体: 始動率が消化律速を超えるため保留は満杯になり溢れが出る。
    # js/01-config.js chuckerProb を用いた決定的計算（物理不要・単位系は左打ちと同じ）
    cprob = 0.92
    arr = LAUNCH_RATE * cprob                      # 始動 個/秒
    srv = 1000.0 / EFFECT_MS_NORMAL                # 消化 個/秒
    span = 60.0
    q2, rt2, cons2, ovf2 = [], 0.0, 0, 0
    t2 = 0.0
    step = 1.0 / 60.0
    acc = 0.0
    while t2 < span:
        acc += arr * step
        while acc >= 1.0:
            acc -= 1.0
            if len(q2) >= RES_MAX:
                ovf2 += 1
            else:
                q2.append(t2)
        rt2 -= step
        while q2 and rt2 <= 0:
            q2.pop(0)
            cons2 += 1
            rt2 += EFFECT_MS_NORMAL / 1000.0
        t2 += step
    rps = cons2 / span                             # 右打ちの消化回転/秒（=ST回転の進み速度）
    print("  右打ち(電チュー %.0f%%): 始動 %.1f 回/分 -> 消化 %.1f 回/分 / 溢れ %.1f 回/分 / ST53回転 = %.1f 秒"
          % (100.0 * cprob, arr * 60.0, rps * 60.0, ovf2 * 60.0 / span, 53.0 / rps))
    print("  -- FAIR START counter --")
    print("  GO passed             %d   routed to rotor   %d   (1 per 5 -> expect %.1f)"
          % (detail["go"], detail["go_routed"], detail["go"] / 5.0))
    print("  GO pass rate          %.1f%%" % (100.0 * detail["go"] / n))
    deaths = sorted((k for k in detail if k.startswith("death:")), key=lambda k: -detail[k])
    print("  death sensors: " + ", ".join("%s=%d" % (k[6:], detail[k]) for k in deaths))
    bands = sorted((k for k in detail if k.startswith("noGoBand")), key=lambda k: int(k[8:]))
    print("  balls that never passed GO, min-Y reached: " + ", ".join("y<%d:%d" % (int(k[8:]) + 50, detail[k]) for k in bands))
    print("  rotor captures        %d   (of routed %d = %.1f%%)"
          % (detail["rotor_capture"], detail["go_routed"],
             100.0 * detail["rotor_capture"] / max(1, detail["go_routed"])))
    print("  heso total            %d   of which rotor-origin 1/3 of captures ~= %.1f"
          % (stats.get("heso", 0), detail["rotor_capture"] * (1.0 / 3.0)))
    print("  effective heso rate   %.2f%%  (target ~6.6%%: 1/15)" % (100.0 * stats.get("heso", 0) / n))
    print("  -- static checks --")
    ok = True
    for name, good, info in checks:
        print("  [%s] %-34s %s" % ("OK" if good else "NG", name, info))
        ok = ok and good
    if stuck_positions:
        agg = {}
        for xy in stuck_positions:
            agg[xy] = agg.get(xy, 0) + 1
        top = sorted(agg.items(), key=lambda kv: -kv[1])[:6]
        print("  stuck hotspots (x,y x count): " + ", ".join("%s x%d" % (k, v) for k, v in top))
    return 0 if ok else 2


if __name__ == "__main__":
    random.seed(SEED)
    sys.exit(main())

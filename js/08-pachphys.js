'use strict';
// ============================================================
// pach-phys.js — pure 2D pachinko physics (board-v1 driven)
// Units: mm. No DOM. Deterministic given rng seed.
// board-v1 part kinds handled:
//   peg (solid circle), wall (solid OBB), curve/arc (annulus band),
//   flipper (kinematic OBB, MC/game controlled), rotor (ellipse + rotating holes),
//   plus / mouth (one-way sensor, from above), hole (open sensor = drain),
//   label (ignored). physics.active===false => skipped.
// v2 (verified): flipper hinge fixed at rest pose; sensor entry tracking via b._inS;
//   rotor commit on rim contact over hole + "passed" free-fall after slot exit.
// v5.2: OBB CCD extended to the ballR-inflated BAND region (0 < d2 < ballR^2):
//   a full tunnel through a THIN wall leaves the endpoint on the far side inside
//   the inflated band; the plain nearest-point push there teleported the ball
//   across the wall with no velocity change (seed 6748 phantom IN family).
//   Fix: slab-crossing test (prev->cur vs box volume) resolves to the entry side.
// ============================================================
(function (global) {
'use strict';
const PHYS_D2R = Math.PI / 180;
const PHYS_TAU = Math.PI * 2;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function PachinkoPhysics(board, opts) {
  opts = opts || {};
  this.rng = opts.rng || mulberry32(opts.seed != null ? opts.seed : 1);
  this.g = opts.g != null ? opts.g : 9500;          // mm/s^2 (board tilt ~8deg)
  this.ballR = opts.ballR != null ? opts.ballR : 7; // ball d14
  this.dragC = opts.dragC != null ? opts.dragC : 0.12; // linear air drag 1/s
  this.balls = [];
  this.events = [];
  this.t = 0;
  this.bw = board.w; this.bh = board.h;
  this.parts = [];
  this.partBB = [];  // bboxes for culling [x0,y0,x1,y1] incl ballR margin
  this.rotors = [];
  this.flippers = [];
  this.sensors = [];
  this.parseParts(board.parts || []);
  // FAIR START gate flap controller (opts.flip: {p, trigY, trigW, x, resetY, flipTag})
  this.flipCtrl = opts.flip || null;
  this.launchX = opts.launchX != null ? opts.launchX : board.w / 2;
  this.launchY = opts.launchY != null ? opts.launchY : board.h - 10;
  this.launchV = opts.launchV != null ? opts.launchV : 3400;
  this.launchVJit = opts.launchVJit != null ? opts.launchVJit : 170;
  this.launchXJit = opts.launchXJit != null ? opts.launchXJit : 3;
  this.launchAngle = opts.launchAngle != null ? opts.launchAngle : -90;   // 度。-90=真上 / 180=真左 / 195=左上がり
  this.rightX = opts.rightX != null ? opts.rightX : 338;
  this.rightV = opts.rightV != null ? opts.rightV : 3000;
  this.stallSpeed = opts.stallSpeed != null ? opts.stallSpeed : 45;
  this.stallTime = opts.stallTime != null ? opts.stallTime : 1.6;
  this.maxLife = opts.maxLife != null ? opts.maxLife : 25;
  this.stallKick = Array.isArray(opts.stallKick) ? opts.stallKick : [260, 520]; // v5 fix (b): [k0, k1]
}

PachinkoPhysics.prototype.parseParts = function (list) {
  for (const p of list) {
    if (p.physics && p.physics.active === false) continue;
    const A = p.physics || {};
    let part = null;
    if (p.kind === 'peg' || (p.kind === 'bumper' && A.shape !== 'rect')) {
      const r = A.radius != null ? A.radius : (p.w / 2);
      part = { kind: 'circle', x: p.x, y: p.y, r: r,
        rest: A.restitution != null ? A.restitution : (p.kind === 'bumper' ? 1.2 : 0.3),
        jitter: A.jitter != null ? A.jitter : 6, tag: p.id };
      this.parts.push(part);
      this.partBB.push([p.x - r - this.ballR - 2, p.y - r - this.ballR - 2, p.x + r + this.ballR + 2, p.y + r + this.ballR + 2]);
    } else if (p.kind === 'wall') {
      const w = A.w != null ? A.w : p.w, h = A.h != null ? A.h : p.h;
      const rot = (p.rot || 0) * PHYS_D2R;
      part = { kind: 'obb', x: p.x, y: p.y, w: w, h: h, rot: rot,
        rest: A.restitution != null ? A.restitution : 0.35, tag: p.id,
        oneway: A.oneway === 'top' ? 'top' : null };
      if (Math.abs(rot) < 1e-9) {
        this.parts.push(part);
        this.partBB.push([p.x - w / 2 - this.ballR - 2, p.y - h / 2 - this.ballR - 2, p.x + w / 2 + this.ballR + 2, p.y + h / 2 + this.ballR + 2]);
      } else {
        this.parts.push(part);
        const e = Math.max(w, h) / 2 + this.ballR + 2;
        this.partBB.push([p.x - e, p.y - e, p.x + e, p.y + e]);
      }
    } else if (p.kind === 'curve' || A.shape === 'arc') {
      const R = A.radius != null ? A.radius : Math.min(p.w, p.h) / 2;
      part = { kind: 'annulus', x: p.x, y: p.y,
        R: R, t: A.thickness != null ? A.thickness : 5,
        a0: (A.a0 != null ? A.a0 : 0) * PHYS_D2R, a1: (A.a1 != null ? A.a1 : 360) * PHYS_D2R,
        rot: (p.rot || 0) * PHYS_D2R, rest: A.restitution != null ? A.restitution : 0.35, tag: p.id,
        // keepInner: 盤枠の弧专用。高速の玉が帯の中心線を跨いだとき、帯の外側（盤端の死蔵領域）へ
        //   弾き出さず、内側（遊び領域）へ戻す。task7 実測で timeout 63.9%（玉が枠の外で往復）の対策。
        keepInner: !!A.keepInner };
      this.parts.push(part);
      this.partBB.push([p.x - R - part.t - this.ballR - 2, p.y - R - part.t - this.ballR - 2, p.x + R + part.t + this.ballR + 2, p.y + R + part.t + this.ballR + 2]);
    } else if (p.kind === 'flipper') {
      const len = A.length != null ? A.length : p.w;
      const wid = A.height != null ? A.height : p.h;
      const maxRate = A.maxRate != null ? A.maxRate : 14; // rad/s (fast flapper: opts flip.maxRate or physics.maxRate)
      const base = ((A.baseAngle != null ? A.baseAngle : 0)) * PHYS_D2R;
      const maxA = ((A.maxAngle != null ? A.maxAngle : 0)) * PHYS_D2R;
      const pivot = A.pivot != null ? A.pivot : 0.5;
      const f = { kind: 'flipper', x: p.x, y: p.y, len: len, wid: wid,
        pivot: pivot, base: base, maxA: maxA,
        dir: A.dir != null ? A.dir : 1,
        ang: base, angV: 0, state: 0, maxRate: maxRate,
        oneway: A.oneway === 'bottom' ? 'bottom' : null,
        target: base,
        rest: A.restitution != null ? A.restitution : 0.5, tag: p.id };
      f.state = A.state != null ? A.state : 0;
      f.target = f.base + f.state * f.dir * f.maxA;
      f.ang = f.target; // start at rest pose (no initial swing)
      // hinge is a FIXED point: rest center + pivot offset rotated by base angle
      f.hx = f.x + (f.pivot - 0.5) * f.len * Math.cos(f.base);
      f.hy = f.y + (f.pivot - 0.5) * f.len * Math.sin(f.base);
      this.parts.push(f); this.flippers.push(f);
      const e = len / 2 + this.ballR + 4;
      this.partBB.push([f.hx - e, f.hy - e, f.hx + e, f.hy + e]);
    } else if (p.kind === 'rotor') {
      const r = { kind: 'rotor', x: p.x, y: p.y,
        rx: A.rx != null ? A.rx : 24, ry: A.ry != null ? A.ry : 16,
        rot: (p.rot || 0) * PHYS_D2R, omega: A.omega != null ? A.omega : 9,
        holes: (A.holes != null ? A.holes : 6), orange: A.orange != null ? A.orange : [1, 4],
        holeR: A.holeR != null ? A.holeR : 11, holeDist: A.holeDist != null ? A.holeDist : 0.8,
        slotW: A.slotW != null ? A.slotW : 18,
        slotTop: A.slotTop != null ? A.slotTop : 999, // top opening width (999 = full top)
        pOrange: A.pOrange != null ? A.pOrange : 1 / 3,
        fric: A.fric != null ? A.fric : 0.35,
        inTime: 0, rest: A.restitution != null ? A.restitution : 0.3, tag: p.id };
      this.parts.push(r); this.rotors.push(r);
      const e = Math.max(r.rx, r.ry) + this.ballR + 4;
      this.partBB.push([r.x - e, r.y - e, r.x + e, r.y + e]);
    } else if (p.kind === 'plus' || p.kind === 'mouth') {
      // NOTE: sensors live in this.sensors, NOT this.parts — do NOT push partBB here
      // (partBB is index-locked to this.parts; a push here misaligns every later part).
      const w = A.w != null ? A.w : p.w, h = A.h != null ? A.h : p.h;
      const s = { kind: 'oneway', x: p.x, y: p.y, w: w, h: h, rot: (p.rot || 0) * PHYS_D2R,
        tag: p.id, type: p.kind === 'plus' ? 'plus' : (A.startTag || 'heso'),
        // v6 (task4): GOスルー / FAIR STARTカウンターは「通過しても玉を消さない」sensor。
        // 実機の GO(スルーチャッカー)・機械式カウンタは球を止めないので、イベントだけ通知する。
        passthrough: A.passthrough === true,
        // v7 (task5): 電チューは左打ち中は閉じている（実機の特図1では開かない）。
        // 閉じている間は sensor を発動させず、玉を上部で跳ね返す（=無駄玉だが始動しない）。
        closedLeft: A.closedLeft === true };
      this.sensors.push(s);
    } else if (p.kind === 'hole') {
      const w = A.w != null ? A.w : p.w, h = A.h != null ? A.h : p.h;
      const s = { kind: 'open', x: p.x, y: p.y, w: w, h: h, rot: (p.rot || 0) * PHYS_D2R,
        tag: p.id, type: (A.drainTag || 'drain') };
      this.sensors.push(s);
    }
    // label / other: ignore
  }
};

PachinkoPhysics.prototype.setFlip = function (f, state) {
  f.state = state ? 1 : 0;
  f.target = f.base + f.state * f.dir * f.maxA;
};

PachinkoPhysics.prototype.launch = function (mode) {
  const r = this.rng;
  let b;
  if (mode === 'right') {
    const sx = this.rightX + (r() * 2 - 1) * 2;
    const ar = (this.launchAngle != null ? this.launchAngle : -90) * Math.PI / 180;
    const rv = this.rightV + r() * 120;
    b = { x: sx, y: this.launchY, vx: rv * Math.cos(ar) + (r() * 2 - 1) * 10, vy: rv * Math.sin(ar), mode: 'right' };
  } else {
    const sx = this.launchX + (r() * 2 - 1) * this.launchXJit;
    // launchAngle: 発射角（度。画面座標で -90=真上、180=真左、195=左上がり）。
    // 既定は -90（従来の真上発射）なので launchAngle を渡さない盤は挙動不変。
    const a = (this.launchAngle != null ? this.launchAngle : -90) * Math.PI / 180;
    const v = this.launchV + (r() * 2 - 1) * this.launchVJit;
    b = { x: sx, y: this.launchY, vx: v * Math.cos(a) + (r() * 2 - 1) * 40, vy: v * Math.sin(a), mode: 'left' };
  }
  b.px = b.x; b.py = b.y; b.age = 0; b.slow = 0;
  b.flipDecided = false;
  b.rotorIn = -1; b.rotorAge = 0; b.channel = false;
  b.rotorDecided = false; b.rotorOrange = false;
  b.rotorRoute = false; // v5: set by FAIR START distribution coin (open) => guaranteed rotor capture
  b._inS = null;
  this.balls.push(b);
  return b;
};

// FAIR START gate: coin when a rising left ball crosses trigger line
// v6 (task4): 廃止。実機の FAIR START は機械式カウンター（5玉に1玉）で、RNGコインではない。
// 09-pachinko.js の pachPhysOpts から opts.flip を削除したため flipCtrl=null →
// stepBall から呼ばれても即 return する（何もしない）。gate フリッパー部品も盤から削除済み。
PachinkoPhysics.prototype.flipTrigger = function (b, h) {
  const F = this.flipCtrl;
  if (!F || b.mode !== 'left' || b.channel) return;
  // v5: reset flap to CLOSED state when the ball is below the reset line.
  // NOTE: does NOT set flipDecided (v4 bug: a launched ball at y=launchY>resetY
  // was marked decided at t0 => the coin never fired and the flap never moved).
  // The flipper physically sits between resetY and trigY, so the reset is invisible
  // to a ball that has already passed above it.
  if (F.resetY != null && b.y > F.resetY) {
    for (const f of this.flippers) if (f.tag === F.flipTag) this.setFlip(f, 0);
  }
  if (b.flipDecided) return;
  // v5 fix (a): the age cap is REMOVED, and the crossing test is a SWEPT
  // segment test on the just-completed step (prev -> cur): "the ball crossed
  // the trigger line upward" = prev above/on the line, cur below it, and the
  // step moved upward (b.y < b.py).
  // The old test (vy < 0 && py >= trigY-1 && y < trigY) used a 1mm window and
  // the CURRENT vy: a ball whose 15mm substep landed 1.5mm ABOVE the line,
  // then got bounced by the gate bar (vy flips), never satisfied it (18/500
  // lost their coin => lost from the 1/5 distribution => rotorStart deficit).
  // The swept test fires on the straddling step regardless of the post-bounce
  // velocity, so every ball that passes the distribution line upward coins.
  if (b.y < b.py && b.py >= F.trigY && b.y < F.trigY &&
      Math.abs(b.x - (F.x != null ? F.x : this.bw / 2)) < F.trigW) {
    b.flipDecided = true;
    const open = this.rng() < F.p; // open => ball continues to the ROTOR (1/5 fair start)
    for (const f of this.flippers) if (f.tag === F.flipTag) this.setFlip(f, open ? 1 : 0);
    b.rotorRoute = open;
  }
};

PachinkoPhysics.prototype.hitCircle = function (b, p) {
  const dx = b.x - p.x, dy = b.y - p.y;
  const rr = this.ballR + p.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 < 1e-9) return;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  b.x = p.x + nx * rr; b.y = p.y + ny * rr;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= (1 + p.rest) * vn * nx;
    b.vy -= (1 + p.rest) * vn * ny;
    if (p.jitter) { b.vx += (this.rng() * 2 - 1) * p.jitter; }
  }
};

PachinkoPhysics.prototype.hitOBB = function (b, p, cA, sA, surfVx, surfVy) {
  const dx = b.x - p.x, dy = b.y - p.y;
  const lx = dx * cA + dy * sA, ly = -dx * sA + dy * cA;
  const cw = p.w / 2 + this.ballR, ch = p.h / 2 + this.ballR;
  if (lx > cw || lx < -cw || ly > ch || ly < -ch) return;
  if (p.oneway === 'top') {
    // v4.2 one-way CEILING: only a ball whose previous position was ABOVE the top
    // edge collides. On contact we snap the ball to the TOP edge and reflect the
    // local downward velocity — NEVER push it down through the wall.
    // (v4 nearest-point push sent a ball that tunneled just below the thin roof
    // further DOWN + into the box => false fieldHeso events.)
    const pdx = b.px - p.x, pdy = b.py - p.y;
    const ply = -pdx * sA + pdy * cA;
    if (ply >= -p.h / 2) return; // escaped/passed already: let it go
    const tly = -(p.h / 2 + this.ballR);
    b.x = p.x + lx * cA - tly * sA;
    b.y = p.y + lx * sA + tly * cA;
    const vlx = b.vx * cA + b.vy * sA;
    let vly = -b.vx * sA + b.vy * cA;
    if (vly > 0) vly = -vly * (1 + p.rest);
    b.vx = vlx * cA - vly * sA;
    b.vy = vlx * sA + vly * cA;
    return;
  }
  const cx = Math.max(-p.w / 2, Math.min(p.w / 2, lx));
  const cy = Math.max(-p.h / 2, Math.min(p.h / 2, ly));
  const ddx = lx - cx, ddy = ly - cy;
  const d2 = ddx * ddx + ddy * ddy;
  if (d2 >= this.ballR * this.ballR) {
    // v5.1 CCD (slab test): ball center is OUTSIDE the inflated box, but the
    // just-completed step (prev -> cur) may have crossed the box VOLUME (full
    // tunnel through a thin wall at 5000mm/s = 21mm/substep). The v5.2 fix below
    // reuses the same resolver for the band region; see hitOBBCcd.
    this.hitOBBCcd(b, p, cA, sA);
    return;
  }
  // v5.2 CCD (band region): endpoint is INSIDE the ballR-inflated band around the
  // box, but the prev->cur segment crossed the box VOLUME — a full tunnel through
  // a THIN wall whose far side the endpoint now sits on (5mm wall < 14mm ball:
  // a 21mm step can land 2-7mm past the far face, d2 in (0, ballR^2)).
  // The plain nearest-point push below would push the ball FURTHER across to the
  // far side, and since it moves along the push the velocity is NOT reflected
  // (vn>0) — the ball simply teleports through the wall and keeps going.
  // Measured (seed 6748): 5000mm/s ball, step lands 5.2mm past the corridor wall's
  // far face => pushed 1.9mm farther, still +5000mm/s, trapped in the sealed
  // corridor, ceiling bounce, fell into the IN mouth. 8/10000 = 0.08% phantom IN.
  // Resolution (identical to the outside case): rewind to the first entry point,
  // place the ball on the entry side, reflect the velocity. The d2=0 case (center
  // strictly inside the box) is left to the v5c2 entry-side push below — v5
  // convergence was verified with that exact behavior, so it is untouched.
  if (d2 > 1e-9 && this.hitOBBCcd(b, p, cA, sA)) return;
  let nlx, nly, d;
  if (d2 > 1e-9) { d = Math.sqrt(d2); nlx = ddx / d; nly = ddy / d; }
  else {
    // v5 fix (c2): ball CENTER inside the OBB box — it tunnelled into a thin
    // wall within one substep. Push it back out the way it CAME IN, so a ball
    // can never be teleported across a wall to the far side:
    //   old code pushed local-y (carried a ball DOWN thin walls into the
    //   channel); a plain sign-offset push pushes it THROUGH the wall. Both
    //   leaked false INs (seeds 1290/1425: ball entered the 5mm channel side
    //   while moving laterally and was carried into the channel to the IN).
    //  1) previous position outside on this axis -> push toward that side
    //  2) else push opposite the current local velocity (it is moving IN)
    //  3) else (v~0 on that axis) push along the current offset side
    const penX = p.w / 2 - Math.abs(lx);
    const penY = p.h / 2 - Math.abs(ly);
    if (penX < penY) {
      const plx = (b.px - p.x) * cA + (b.py - p.y) * sA;
      if (Math.abs(plx) > p.w / 2) { nlx = plx > 0 ? 1 : -1; }
      else {
        const vlx = b.vx * cA + b.vy * sA;
        nlx = vlx > 0 ? -1 : (vlx < 0 ? 1 : (lx >= 0 ? 1 : -1));
      }
      nly = 0;
    } else {
      const ply2 = -(b.px - p.x) * sA + (b.py - p.y) * cA;
      if (Math.abs(ply2) > p.h / 2) { nly = ply2 > 0 ? 1 : -1; }
      else {
        const vly = -b.vx * sA + b.vy * cA;
        nly = vly > 0 ? -1 : (vly < 0 ? 1 : (ly >= 0 ? 1 : -1));
      }
      nlx = 0;
    }
    d = 0;
  }
  const wx = nlx * cA - nly * sA, wy = nlx * sA + nly * cA; // world normal
  const push = this.ballR - d;
  b.x += wx * push; b.y += wy * push;
  const rvx = b.vx - surfVx, rvy = b.vy - surfVy;
  const vn = rvx * wx + rvy * wy;
  if (vn < 0) {
    b.vx = rvx - (1 + p.rest) * vn * wx + surfVx;
    b.vy = rvy - (1 + p.rest) * vn * wy + surfVy;
  }
};

// CCD slab crossing test (v5.1/v5.2): does the just-completed step segment
// (prev -> cur, in the box frame) pass through the box VOLUME with real depth?
// If yes: rewind to the first entry point, place the ball ballR on the entry
// side, reflect the velocity off that face. Returns true if it resolved.
PachinkoPhysics.prototype.hitOBBCcd = function (b, p, cA, sA) {
  const plx = (b.px - p.x) * cA + (b.py - p.y) * sA;
  const ply = -(b.px - p.x) * sA + (b.py - p.y) * cA;
  const lx = (b.x - p.x) * cA + (b.y - p.y) * sA;
  const ly = -(b.x - p.x) * sA + (b.y - p.y) * cA;
  const dX = lx - plx, dY = ly - ply;
  const hw = p.w / 2, hh = p.h / 2;
  let tEnter = -1, tExit = 2, cross = true;
  if (Math.abs(dX) < 1e-12) {
    if (plx < -hw || plx > hw) cross = false;
  } else {
    let ta = (-hw - plx) / dX, tb = (hw - plx) / dX;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    tEnter = Math.max(tEnter, ta); tExit = Math.min(tExit, tb);
  }
  if (cross) {
    if (Math.abs(dY) < 1e-12) {
      if (ply < -hh || ply > hh) cross = false;
    } else {
      let ta = (-hh - ply) / dY, tb = (hh - ply) / dY;
      if (ta > tb) { const s = ta; ta = tb; tb = s; }
      tEnter = Math.max(tEnter, ta); tExit = Math.min(tExit, tb);
    }
  }
  if (cross && tExit > tEnter) {
    const stepLen = Math.hypot(dX, dY);
    if (stepLen * (tExit - tEnter) > 0.1) { // real crossing, not a measure-zero graze
      const te = Math.max(0, Math.min(1, tEnter));
      const ex = plx + dX * te, ey = ply + dY * te;
      let nx = plx - ex, ny = ply - ey; // toward the side the ball came from
      let nl = Math.hypot(nx, ny);
      if (nl < 1e-9) {
        const vlx = b.vx * cA + b.vy * sA, vly = -b.vx * sA + b.vy * cA;
        nl = Math.hypot(vlx, vly);
        if (nl < 1e-9) return false;
        nx = -vlx / nl; ny = -vly / nl;
      } else { nx /= nl; ny /= nl; }
      const wx = nx * cA - ny * sA, wy = nx * sA + ny * cA; // world normal
      b.x = p.x + (ex + nx) * cA - (ey + ny) * sA;
      b.y = p.y + (ex + nx) * sA + (ey + ny) * cA;
      b.px = b.x; b.py = b.y;
      const vn = b.vx * wx + b.vy * wy;
      if (vn < 0) {
        b.vx -= (1 + p.rest) * vn * wx;
        b.vy -= (1 + p.rest) * vn * wy;
      }
      return true;
    }
  }
  return false;
};

// annulus (curve): band [R-t/2, R+t/2] within angular span a0..a1 (0=up clockwise) + rot
PachinkoPhysics.prototype.hitAnnulus = function (b, p) {
  const dx = b.x - p.x, dy = b.y - p.y;
  const d = Math.hypot(dx, dy);
  const R = p.R, t = p.t, br = this.ballR;
  const dOut = R + t / 2 + br, dIn = R - t / 2 - br;
  if (d > dOut || d < Math.max(0, dIn)) return;
  let a = Math.atan2(dx, -dy); // 0 at up, positive clockwise
  a -= p.rot;
  a = ((a % PHYS_TAU) + PHYS_TAU) % PHYS_TAU;
  const span = (((p.a1 - p.a0) % PHYS_TAU) + PHYS_TAU) % PHYS_TAU || PHYS_TAU;
  const rel = ((a - p.a0) % PHYS_TAU + PHYS_TAU) % PHYS_TAU;
  if (rel > span + 0.002 && span < PHYS_TAU - 0.002) return;
  const nx = dx / d, ny = dy / d;
  if (d < R || p.keepInner) { // inside edge: push inward (hard snap for tunneling)
    b.x = p.x + nx * (R - t / 2 - br); b.y = p.y + ny * (R - t / 2 - br);
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) { b.vx -= (1 + p.rest) * vn * nx; b.vy -= (1 + p.rest) * vn * ny; }
    else if (p.keepInner && vn > 0) { b.vx -= (1 + p.rest) * vn * nx; b.vy -= (1 + p.rest) * vn * ny; }
  } else { // outer edge: push outward
    b.x = p.x + nx * (R + t / 2 + br); b.y = p.y + ny * (R + t / 2 + br);
    const vn = b.vx * nx + b.vy * ny;
    if (vn > 0) { b.vx -= (1 + p.rest) * vn * nx; b.vy -= (1 + p.rest) * vn * ny; }
  }
};

PachinkoPhysics.prototype.hitFlipper = function (b, f) {
  const cA = Math.cos(f.ang), sA = Math.sin(f.ang);
  // ball in hinge frame (bar spans local x 0..len)
  const dx = b.x - f.hx, dy = b.y - f.hy;
  const lx = dx * cA + dy * sA, ly = -dx * sA + dy * cA;
  const cw = f.len + this.ballR, ch = f.wid / 2 + this.ballR;
  if (lx > cw || lx < -this.ballR || ly > ch || ly < -ch) return;
  if (f.oneway === 'bottom') {
    // v5 fix: a ROUTED ball (FAIR START distribution coin = open) passes through
    // the gate bar in ANY swing state — the flap is open for it; it is on its
    // way to the rotor and must not be bounced off the mid-swing bar.
    if (b.rotorRoute) return;
    // v5 FAIR START gate: one-way from ABOVE. A ball whose previous position
    // was above the bottom edge (falling from above, e.g. dome return) passes
    // through. A ball coming from below (rising) collides: snap to the bottom
    // edge and reflect local upward velocity (a rising ball is stopped/bounced).
    const pdx = b.px - f.hx, pdy = b.py - f.hy;
    const ply = -pdx * sA + pdy * cA;
    if (ply < f.wid / 2) return; // came from above: let it pass
    const tly = f.wid / 2 + this.ballR;
    b.x = f.hx + lx * cA - tly * sA;
    b.y = f.hy + lx * sA + tly * cA;
    const vlx = b.vx * cA + b.vy * sA;
    let vly = -b.vx * sA + b.vy * cA;
    if (vly < 0) vly = -vly * (1 + f.rest);
    b.vx = vlx * cA - vly * sA;
    b.vy = vlx * sA + vly * cA;
    return;
  }
  const cx = Math.max(0, Math.min(f.len, lx));
  const cy = Math.max(-f.wid / 2, Math.min(f.wid / 2, ly));
  const ddx = lx - cx, ddy = ly - cy;
  const d2 = ddx * ddx + ddy * ddy;
  if (d2 >= this.ballR * this.ballR || d2 < 1e-9) return;
  const d = Math.sqrt(d2), nlx = ddx / d, nly = ddy / d;
  const wx = nlx * cA - nly * sA, wy = nlx * sA + nly * cA;
  const push = this.ballR - d;
  b.x += wx * push; b.y += wy * push;
  // surface velocity at contact (rigid body rotating about hinge)
  const rvx = b.vx - f.angV * (-(b.y - f.hy));
  const rvy = b.vy - f.angV * (b.x - f.hx);
  const vn = rvx * wx + rvy * wy;
  if (vn < 0) {
    b.vx = rvx - (1 + f.rest) * vn * wx + f.angV * (-(b.y - f.hy));
    b.vy = rvy - (1 + f.rest) * vn * wy + f.angV * (b.x - f.hx);
  }
};

// rotor v3: solid ellipse except openings (top slot + bottom slot).
// Ball crossing the TOP edge (any direction) => captured (interior mode).
// At capture: one-time coin pOrange => orange = hidden channel to heso (start).
// Non-orange: bounces inside shrunken ellipse (drum friction), exits bottom slot.
PachinkoPhysics.prototype.hitRotor = function (b, r, h) {
  const cA = Math.cos(-r.rot), sA = Math.sin(-r.rot);
  const dx = b.x - r.x, dy = b.y - r.y;
  const fx = dx * cA + dy * sA, fy = -dx * sA + dy * cA;
  const br = this.ballR;
  const eIn = (fx * fx) / (r.rx * r.rx) + (fy * fy) / (r.ry * r.ry);
  const sx = r.rx - br, sy = r.ry - br;
  const eShr = (fx * fx) / (sx * sx) + (fy * fy) / (sy * sy);
  // --- interior (captured) ---
  if (b.rotorIn === 2) {
    b.rotorAge += h;
    if (eShr >= 1) {
      // poking out: through an opening? let it, else push back inside
      const overTop = fy < 0 && Math.abs(fx) < r.slotTop / 2;
      const overSlot = fy > 0 && Math.abs(fx) < r.slotW / 2;
      if (overTop || overSlot) {
        if (eIn >= 1) { b.rotorIn = -1; b.rotorAge = 0; } // fully out
        return;
      }
      // push back to shrunken boundary (inward), reflect + drum friction
      const gx = (2 * fx) / (sx * sx), gy = (2 * fy) / (sy * sy);
      const gl = Math.hypot(gx, gy) || 1;
      let nx = (gx / gl) * cA - (gy / gl) * sA;
      let ny = (gx / gl) * sA + (gy / gl) * cA;
      nx = -nx; ny = -ny; // inward
      const sc = 1 / Math.sqrt(Math.max(1e-9, eShr));
      b.x = r.x + fx * sc * cA - fy * sc * sA;
      b.y = r.y + fx * sc * sA + fy * sc * cA;
      const vn = b.vx * nx + b.vy * ny;
      if (vn > 0) { // moving outward -> reflect inward
        b.vx -= (1 + r.rest) * vn * nx;
        b.vy -= (1 + r.rest) * vn * ny;
      }
      // drum surface friction (tangential coupling at contact)
      const tvx = -r.omega * fy * cA - 0 * fy, tvy = 0; // placeholder (rot=0 handled below)
      const tvx2 = r.omega * (-fy), tvy2 = r.omega * (fx); // world tangential (rot=0)
      b.vx += (tvx2 - b.vx) * r.fric * 0.1;
      b.vy += (tvy2 - b.vy) * r.fric * 0.1;
      return;
    }
    // safety: forced slot exit
    if (b.rotorAge > 4) {
      b.x = r.x; b.y = r.y + r.ry + br + 1;
      b.px = b.x; b.py = b.y;
      b.rotorIn = -1; b.rotorAge = 0;
      b.vx *= 0.3; b.vy = Math.abs(b.vy) * 0.3 + 60;
    }
    return;
  }
  // --- v6 capture: FAIR START ルート確定球（カウンタは 09-pachinko.js が決める）---
  // 実機: 5玉に1玉が回転体へ仕分けされ、その球は必ず円形穴輪の穴に入る（8穴中3穴=1/3がヘソ）。
  // 2D 実装: 穴輪は「半径 rx の円盤」として衝突するので、仕分け球が輪の正面（穴の帯）に
  // 入った時点で捕捉し、抽選結果で出口を変える:
  //   1/3 (pOrange)  = 当たり穴 → 輪の内部を通る隐藏チャネルで直下の HEART へ（実機でも
  //                    回転体の内側を玉が降りる構造。円盤はソリッドなので物理的には通れない）
  //   2/3            = 外れ穴 → 輪の側面（交互の穴位置）へ落として钉盤へ返す（ヘソには届かない）
  // 捕捉帯は穴の配置半径(rx*holeDist)より広め。回転体はヘソの真上なので、
  // 仕分け球が輪の上部に入る限り必ず処理される。
  if (b.mode === 'left' && b.rotorRoute && !b.channel && b.rotorIn !== 2 &&
      b.y < r.y + r.ry + br + 22 && b.y > r.y - r.ry - br - 22 &&
      Math.abs(b.x - r.x) < r.rx + br + 22) {
    b.rotorRoute = false;
    if (b.rotorDecided !== true) {
      b.rotorOrange = this.rng() < r.pOrange;
      b.rotorDecided = true;
    }
    if (b.rotorOrange) {
      b.channel = true;                 // 当たり穴: 隐藏チャネルでヘソへ（_hesoTarget 参照）
      b.vx *= 0.1; b.vy = Math.max(b.vy, 40);
    } else {                            // 外れ穴: 輪の左右交互の出口へ弾き出す
      const side = (b.x >= r.x) ? 1 : -1;
      b.x = r.x + side * (r.rx + br + 1);
      b.y = r.y + r.ry * 0.45;
      b.px = b.x; b.py = b.y;
      b.vx = side * (120 + this.rng() * 160);
      b.vy = 60 + this.rng() * 120;
    }
    return;
  }
  // --- solid rim (outside; top edge is open slot) ---
  const m = (fx * fx) / ((r.rx + br) * (r.rx + br)) + (fy * fy) / ((r.ry + br) * (r.ry + br));
  if (m >= 1) return;
  if (fy < -r.ry * 0.4 && Math.abs(fx) < r.slotTop / 2) return; // top opening: no collision
  const gx = (2 * fx) / ((r.rx + br) * (r.rx + br)), gy = (2 * fy) / ((r.ry + br) * (r.ry + br));
  const gl = Math.hypot(gx, gy) || 1;
  const wx = (gx / gl) * cA - (gy / gl) * sA, wy = (gx / gl) * sA + (gy / gl) * cA;
  const push = this.ballR * (1 - Math.sqrt(m)) + 0.05;
  b.x += wx * push * 3; b.y += wy * push * 3;
  const vn = b.vx * wx + b.vy * wy;
  if (vn < 0) {
    b.vx -= (1 + r.rest) * vn * wx;
    b.vy -= (1 + r.rest) * vn * wy;
  }
  // ball deep inside without capture (tunnel): push out
  if (eIn < 1 && m < 1) {
    const g2x = (2 * fx) / (r.rx * r.rx), g2y = (2 * fy) / (r.ry * r.ry);
    const g2l = Math.hypot(g2x, g2y) || 1;
    const nx = (g2x / g2l) * cA - (g2y / g2l) * sA, ny = (g2x / g2l) * sA + (g2y / g2l) * cA;
    const kx = r.rx + br, ky = r.ry + br;
    const mm = (fx * fx) / (kx * kx) + (fy * fy) / (ky * ky);
    if (mm < 1) {
      const sc = 1 / Math.sqrt(Math.max(1e-9, mm));
      b.x = r.x + fx * sc * cA - fy * sc * sA;
      b.y = r.y + fx * sc * sA + fy * sc * cA;
    }
    const vn2 = b.vx * nx + b.vy * ny;
    if (vn2 < 0) { b.vx -= (1 + r.rest) * vn2 * nx; b.vy -= (1 + r.rest) * vn2 * ny; }
  }
};

PachinkoPhysics.prototype.hitSensor = function (b, s) {
  const cA = Math.cos(s.rot), sA = Math.sin(s.rot);
  const dx = b.x - s.x, dy = b.y - s.y;
  const lx = dx * cA + dy * sA, ly = -dx * sA + dy * cA;
  const inside = Math.abs(lx) < s.w / 2 && Math.abs(ly) < s.h / 2;
  if (!inside) { if (b._inS === s) b._inS = null; return; }
  if (b._inS === s) return; // already inside (no re-trigger)
  b._inS = s;
  // closedLeft: 左打ち中は閉じている電チュー（特図1では開かない）。始動せず跳ね返す。
  //   縦だけ殺すと受け皿（導き壁）の中で往復して滞留するので、横へ押し出して戻り道へ落とす。
  if (s.closedLeft && b.mode === 'left') {
    b.y = s.y - s.h / 2 - this.ballR - 1;
    b.vy = -(600 + this.rng() * 400);                  // g=9500 に対して口から抜けるだけの仰角（19..43px 戻る）
    const side = b.x < s.x ? -1 : 1;
    b.vx += side * (350 + this.rng() * 250);           // 口の外（戻り道側）へ払い出す
    this.events.push({ type: 'chclosed', x: b.x, y: b.y, t: this.t, mode: b.mode, ball: b });
    return;
  }
  if (s.kind === 'open') { // drain: any direction
    this.events.push({ type: s.type, x: b.x, y: b.y, t: this.t, via: b.channel ? 'rotor' : 'field', mode: b.mode, ball: b });
    this.killBall(b);
    return;
  }
  // oneway: only from above
  if (b.py < s.y) {
    this.events.push({ type: s.type, x: b.x, y: b.y, t: this.t, via: b.channel ? 'rotor' : 'field', mode: b.mode, ball: b });
    if (!s.passthrough) this.killBall(b); // v6: GO/FAIR は通過型（実機のスルー＝球を止めない）
  }
  // entered from below/side: passes through, no event
};

PachinkoPhysics.prototype.killBall = function (b) { b.dead = true; };

PachinkoPhysics.prototype.stepBall = function (b, h) {
  // channel: hidden drop to heso target (rotor start ball)
  if (b.channel) {
    const target = this._hesoTarget;
    if (target) {
      b.vx += (target.x - b.x) * 8 * h; b.vx *= Math.pow(0.4, h);
      b.vy += this.g * h;
      if (b.vy > 1200) b.vy = 1200;
      b.px = b.x; b.py = b.y;
      b.x += b.vx * h; b.y += b.vy * h;
      if (b.y >= target.y - 2) {
        this.events.push({ type: 'heso', x: target.x, y: target.y, t: this.t, via: 'rotor', mode: b.mode, ball: b });
        this.killBall(b);
      }
    }
    b.age += h;
    if (b.age > this.maxLife) {
      if (!b.dead) this.events.push({ type: 'timeout', x: b.x, y: b.y, t: this.t, via: 'rotor', mode: b.mode, ball: b });
      this.killBall(b);
    }
    return;
  }
  // flipper controller trigger
  this.flipTrigger(b, h);
  // integrate
  b.vy += this.g * h;
  const dmp = Math.exp(-this.dragC * h);
  b.vx *= dmp; b.vy *= dmp;
  b.px = b.x; b.py = b.y;
  b.x += b.vx * h; b.y += b.vy * h;
  // frame bounds safety
  if (b.y < this.ballR) { b.y = this.ballR; if (b.vy < 0) b.vy = -b.vy * 0.3; }
  if (b.y > this.bh - this.ballR) { b.y = this.bh - this.ballR; if (b.vy > 0) b.vy = -b.vy * 0.3; }
  if (b.x < this.ballR) { b.x = this.ballR; if (b.vx < 0) b.vx = -b.vx * 0.3; }
  if (b.x > this.bw - this.ballR) { b.x = this.bw - this.ballR; if (b.vx > 0) b.vx = -b.vx * 0.3; }
  // solids
  for (let i = 0; i < this.parts.length; i++) {
    const bb = this.partBB[i];
    if (b.x < bb[0] || b.x > bb[2] || b.y < bb[1] || b.y > bb[3]) continue;
    const p = this.parts[i];
    if (p.kind === 'circle') this.hitCircle(b, p);
    else if (p.kind === 'obb') {
      const cA = Math.cos(p.rot), sA = Math.sin(p.rot);
      this.hitOBB(b, p, cA, sA, 0, 0);
    } else if (p.kind === 'annulus') this.hitAnnulus(b, p);
    else if (p.kind === 'flipper') this.hitFlipper(b, p);
    else if (p.kind === 'rotor') this.hitRotor(b, p, h);
  }
  // sensors
  for (const s of this.sensors) {
    this.hitSensor(b, s);
    if (b.dead) return;
  }
  // stall kick (anywhere; slow balls get a random nudge)
  const sp = Math.hypot(b.vx, b.vy);
  if (sp < this.stallSpeed) b.slow += h; else b.slow = 0;
  if (b.slow > this.stallTime) {
    // v4.2: stronger dislodge kick. A 120-280 kick on a FLAT surface (one-way
    // roof) only drifted the ball 5-15mm (hop airtime ~0.1s) => perpetual trap.
    // 260-520 carries it across the whole roof/plate region in one hop.
    // v5 fix (b): configurable [k0,k1] — mc.ts passes [320,640] so a ball
    // stalled on the gate bar (18mm wide, 12deg tilt) hops ~0.12s and moves
    // ~50mm, escaping the bar width in one hop.
    const k0 = this.stallKick[0], k1 = this.stallKick[1];
    b.vx += (this.rng() < 0.5 ? -1 : 1) * (k0 + this.rng() * (k1 - k0));
    b.vy -= k0 + this.rng() * (k1 - k0);
    b.slow = 0;
  }
  b.age += h;
  if (b.age > this.maxLife) {
    if (!b.dead) this.events.push({ type: 'timeout', x: b.x, y: b.y, t: this.t, via: b.channel ? 'rotor' : 'field', mode: b.mode, ball: b });
    this.killBall(b);
  }
};

PachinkoPhysics.prototype.step = function (dt) {
  if (!this._hesoTarget) {
    for (const s of this.sensors) if (s.type === 'heso') { this._hesoTarget = s; break; }
  }
  // v5: rotor SHAPE is fixed (the 2D cross-section of the rotating drum does
  // not sweep); r.omega is used only for drum friction on captured balls.
  // (v4 advanced r.rot += omega*dt: the "top slot" rotated with it and captures
  // became a moving-target coincidence — 9/500 random tunnel events.)
  for (const f of this.flippers) {
    const da = f.target - f.ang;
    if (Math.abs(da) > 1e-6) {
      const maxStep = (f.maxRate != null ? f.maxRate : 14) * dt; // fast snap (real flappers blur)
      const mv = Math.max(-maxStep, Math.min(maxStep, da));
      f.angV = mv / dt;
      f.ang += mv;
    } else {
      f.angV = 0;
    }
  }
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (let j = this.balls.length - 1; j >= 0; j--) {
      const b = this.balls[j];
      this.stepBall(b, h);
      if (b.dead) this.balls.splice(j, 1);
    }
  }
  this.t += dt;
};

global.PachinkoPhysics = PachinkoPhysics;
global.mulberry32 = mulberry32;
})(typeof window !== 'undefined' ? window : globalThis);

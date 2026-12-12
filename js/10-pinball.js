'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑥-c ピンボール層（task3: 自作物理 + 手動フリッパー + 残機）
   資源: 倍率玉(残機) → 1玉=1プレイ → スコア。
   - 手動フリッパーのみ（spec: オートフリッパー非実装）。input を関数引数
     として受け、将来 CONFIG.pinball.autoFlipper を差し込める構造。
   - スコア = Σ生pts × (baseScorePerBall/rawExpect) × mult（発射時サンプリング）。
     rawExpect はキャリブレーションノブ（「無フリッパー」プレイの期待生pts実測値）。
   - 倍率は足し算係数の積: (1+ストックボーナス)×(1+強化) → spec「足し算基本」に両立。
   ════════════════════════════════════════════════════════════════ */
const D2R = Math.PI / 180;
const PG = CONFIG.pinball.geo;
let PB_CHANNEL = PG.channel;
let PB_ENTER_Y = PG.enterY;              // launching中に下向き通過 → メインフィールド
let PB_POCKET_Y = PG.pocket.y;           // ギャター線（これより下でポケット外 = 失玉）
let PB_POCKET_X0 = PG.pocket.x0, PB_POCKET_X1 = PG.pocket.x1;
let PB_POCKET_CD = PG.pocket.centerDepth; // 中央ドレインの描画奥行き（見た目）
let PB_DRAIN_Y = PHYS.boardH + PG.drainY; // 中央ドレイン（画面外へ落下）
let FLIP_LEN = PG.flip.len, FLIP_R = PG.flip.r;

// 釘（スマボと同アルゴリズム）。チャネル内釘は装飾（非衝突: チャネル壁で完全封じ込め）
const PEGS_PB = [];
function buildPegsPb() {
  const g = PG.pegs;
  PEGS_PB.length = 0;
  for (let i = 0; i < g.rows.length; i++) {
    const off = (i % 2) * g.offset;
    for (let j = 0; j < g.cols; j++) {
      const x = g.x0 + j * g.spacing + off;
      if (x > g.margin && x < PHYS.boardW - g.margin) PEGS_PB.push({ x: x, y: g.rows[i] });
    }
  }
}
// 得点対象（CONFIG参照=ライブ反映）
let PB_GATES = PG.gates;   // r=gate.sensor センサー。中央=発射時に必ず通過
let PB_SLINGS = PG.slings;
// 壁（線分）: 発射チャネル（常時有効=フィールド玉のチャネル再突入も封じ込め）+ ドレイン内側ガイド
function buildPbSegs() {
  return [
    { x0: PB_CHANNEL.x0, y0: PB_CHANNEL.top, x1: PB_CHANNEL.x0, y1: PB_CHANNEL.bottom },
    { x0: PB_CHANNEL.x1, y0: PB_CHANNEL.top, x1: PB_CHANNEL.x1, y1: PB_CHANNEL.bottom },
  ];
}
let PB_SEGS_CHANNEL = buildPbSegs();

// フリッパー（画面座標 y下向き・実ピンボール風のV字）:
// rest 30°/150°（下向き内側）でチップが中央(225,585)で対面 → 玉は中央に落ちてVに載る
// active -14°/194°（上向き）でチップが交差 → クリンプ&打ち上げ。スイング44°≒0.06秒
function makeFlippers() {
  return PG.flip.flippers.map(function (f) {
    return { piv: { x: f.x, y: f.y }, rest: f.rest * D2R, active: f.active * D2R, ang: f.rest * D2R, omega: 0, held: false };
  });
}
let flippers = makeFlippers();
// CONFIGから再同期（保持中のフリッパーは角度を保持し、非保持はrestにリセット）
function syncFlippers() {
  const src = PG.flip.flippers;
  if (src.length !== flippers.length) { flippers = makeFlippers(); return; }
  for (let i = 0; i < flippers.length; i++) {
    const f = flippers[i], s = src[i];
    f.piv.x = s.x; f.piv.y = s.y;
    f.rest = s.rest * D2R; f.active = s.active * D2R;
    if (!f.held) f.ang = f.rest;
  }
}

/* 非永続の台上状態（セーブ構造は変更しない） */
const pb = {
  ball: null,           // 現在の玉
  selectedRank: 'bronze',
  saverOn: true,        // ボールセーバー ON/OFF
  fx: null,             // プレイ終了演出 { t, dur, label, color, score, mult }
  pops: [],
  fireAnim: 0,
  lastRaw: 0, lastScore: 0, // 直前プレイ（キャリブレーション・デバッグ用）
};

/* 線分 vs 円: closest-point pushout（band = 玉半径 + 壁半厚1） */
function segCollide(b, s, band) {
  const ex = s.x1 - s.x0, ey = s.y1 - s.y0;
  const L2 = ex * ex + ey * ey;
  if (L2 < 1e-9) return;
  let t = ((b.x - s.x0) * ex + (b.y - s.y0) * ey) / L2;
  t = clamp(t, 0, 1);
  const cx = s.x0 + ex * t, cy = s.y0 + ey * t;
  const dx = b.x - cx, dy = b.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= band * band || d2 < 1e-9) return;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  b.x = cx + nx * band; b.y = cy + ny * band;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= (1 + PHYS.wallRest) * vn * nx;
    b.vy -= (1 + PHYS.wallRest) * vn * ny;
  }
}

/* 得点（命中時に即時 bank: 使用可能+生涯+プレイ集計） */
function addPbScore(pts, x, y) {
  const cur = state.pinball.current;
  if (!cur || pts <= 0) return;
  const Pb = CONFIG.pinball;
  const gain = pts * (Pb.baseScorePerBall / Pb.rawExpect) * cur.mult;
  state.resources.score += gain;
  state.resources.totalScore += gain;
  cur.score += gain;
  cur.raw += pts;
  pb.pops.push({ x: clamp(x, PG.pop.clamp, PHYS.boardW - PG.pop.clamp), y: y, t: 0, text: '+' + fmt(gain), color: '#ffd166', size: 11 });
}
function endPlay() {
  const cur = state.pinball.current;
  if (!cur) { pb.ball = null; return; }
  const rank = rankById(cur.rankId);
  pb.fx = { t: 0, dur: PG.endFx, label: rank.label, color: rank.color, score: cur.score, mult: cur.mult };
  pb.lastRaw = cur.raw;
  pb.lastScore = cur.score;
  state.pinball.current = null;
  pb.ball = null;
}
function launchPinball() {
  if (activeLayer !== 'pinball' || pb.ball) return;
  const m = state.resources.multiball;
  let rankId = m[pb.selectedRank] > 0 ? pb.selectedRank : null;
  if (!rankId) for (const r of CONFIG.pachinko.ranks) if (m[r.id] > 0) { rankId = r.id; break; }
  if (!rankId) { toast('残機なし（パチンコで稼げます）'); return; }
  const Pb = CONFIG.pinball;
  const mult = getPinballMult(totalMultiball()); // 消費前のストックで倍率をサンプリング
  m[rankId]--;
  state.pinball.plays++;
  state.pinball.current = { rankId: rankId, mult: mult, score: 0, raw: 0 };
  const sx = (PB_CHANNEL.x0 + PB_CHANNEL.x1) / 2;
  pb.ball = {
    x: sx, y: PB_CHANNEL.bottom + PG.launch.yOff, px: sx, py: PB_CHANNEL.bottom + PG.launch.yOff,
    vx: (rng() * 2 - 1) * PG.launch.vx, vy: -(PG.launch.vy + rng() * PG.launch.vyVar),
    launching: true, t: 0, life: 0, stall: 0, onFlipperUp: false,
    saverT: (Pb.ballSaver.enabled && pb.saverOn) ? Pb.ballSaver.durationSec : 0,
    saverUsed: false,
    pegCds: new Array(PEGS_PB.length).fill(-1e9),
    gateCds: new Array(PB_GATES.length).fill(-1e9),
    slingCds: new Array(PB_SLINGS.length).fill(-1e9),
  };
  pb.fireAnim = 1;
}

function stepPbBall(b, h, input) {
  const Pb = CONFIG.pinball;
  b.px = b.x; b.py = b.y;
  b.vy += PHYS.gravity * h;
  const drag = Math.pow(PG.airDrag, h * PHYS.dragRefFps);
  b.vx *= drag; b.vy *= drag;
  const sp = Math.hypot(b.vx, b.vy);
  if (sp > PG.maxSpeed) { const s = PG.maxSpeed / sp; b.vx *= s; b.vy *= s; }
  b.x += b.vx * h; b.y += b.vy * h;
  // フリッパー（角度+角速度）
  for (let i = 0; i < flippers.length; i++) {
    const f = flippers[i];
    f.held = i === 0 ? !!input.left : !!input.right;
    const step = clamp((f.held ? f.active : f.rest) - f.ang, -Pb.flipSpeed * h, Pb.flipSpeed * h);
    f.omega = step / h;
    f.ang += step;
  }
  b.onFlipperUp = false;
  // 一般境界（天板 y=35 / 左右壁）
  if (b.y < PG.top.y) { b.y = PG.top.y; b.vy = Math.abs(b.vy) * PG.top.rest; b.vx *= PG.top.vxDamp; }
  if (b.x < PHYS.ballR) { b.x = PHYS.ballR; b.vx = Math.abs(b.vx) * PHYS.wallRest; }
  if (b.x > PHYS.boardW - PHYS.ballR) { b.x = PHYS.boardW - PHYS.ballR; b.vx = -Math.abs(b.vx) * PHYS.wallRest; }
  // 発射チャネル壁（常時有効）
  for (const s of PB_SEGS_CHANNEL) segCollide(b, s, PHYS.ballR + 1);
  // 発射フェーズ: 入口判定のみ（フィールド物体は非適用）
  if (b.launching) {
    if (b.y > PB_ENTER_Y && b.vy > 0 && b.x > PB_CHANNEL.x0 - PG.enterPad && b.x < PB_CHANNEL.x1 + PG.enterPad) b.launching = false;
    b.t += h; b.life += h;
    if (b.life > Pb.playMaxLifeSec) endPlay();
    return;
  }
  // 釘（チャネル内釘=装飾・スキップ）
  for (let i = 0; i < PEGS_PB.length; i++) {
    const p = PEGS_PB[i];
    if (p.x > PB_CHANNEL.x0 && p.x < PB_CHANNEL.x1) continue;
    const dx = b.x - p.x, dy = b.y - p.y;
    const rr = PHYS.ballR + PHYS.pegR, d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 1e-6) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = p.x + nx * rr; b.y = p.y + ny * rr;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + PHYS.pegRest) * vn * nx;
        b.vy -= (1 + PHYS.pegRest) * vn * ny;
        b.vx += (rng() * 2 - 1) * PG.pegJitter;
      }
      if (b.t - b.pegCds[i] > PG.pegCd) { b.pegCds[i] = b.t; addPbScore(Pb.perPeg, b.x, b.y); }
    }
  }
  // ゲート（センサー=非固体。入賞=得点のみ）
  for (let i = 0; i < PB_GATES.length; i++) {
    const g = PB_GATES[i];
    const dx = b.x - g.x, dy = b.y - g.y;
    if (dx * dx + dy * dy < (PHYS.ballR + PG.gate.sensor) * (PHYS.ballR + PG.gate.sensor) && b.t - b.gateCds[i] > PG.gate.cd) {
      b.gateCds[i] = b.t;
      addPbScore(Pb.perGate, g.x, g.y);
    }
  }
  // スリング（バムパ式: pushout + 中心側へブースト + 得点）
  for (let i = 0; i < PB_SLINGS.length; i++) {
    const s = PB_SLINGS[i];
    const dx = b.x - s.x, dy = b.y - s.y;
    const rr = PHYS.ballR + s.r, d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 1e-6) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = s.x + nx * rr; b.y = s.y + ny * rr;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= PG.sling.rest * vn * nx; b.vy -= PG.sling.rest * vn * ny; }
      if (b.t - b.slingCds[i] > PG.sling.cd) {
        b.slingCds[i] = b.t;
        b.vx += nx * PG.sling.boost; b.vy += ny * PG.sling.boost;
        addPbScore(Pb.perSling, b.x, b.y);
      }
    }
  }
  // フリッパー（capsule: 最近点 pushout + 表面速度インパルス）
  for (const f of flippers) {
    const tx = f.piv.x + FLIP_LEN * Math.cos(f.ang);
    const ty = f.piv.y + FLIP_LEN * Math.sin(f.ang);
    const ex = tx - f.piv.x, ey = ty - f.piv.y;
    const L2 = ex * ex + ey * ey;
    let t = L2 > 1e-9 ? ((b.x - f.piv.x) * ex + (b.y - f.piv.y) * ey) / L2 : 0;
    t = clamp(t, 0, 1);
    const cx = f.piv.x + ex * t, cy = f.piv.y + ey * t;
    const dx = b.x - cx, dy = b.y - cy;
    const rr = FLIP_R + PHYS.ballR, d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 1e-6) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = cx + nx * rr; b.y = cy + ny * rr;
      if (ny < -PG.flip.upThresh) b.onFlipperUp = true; // フリッパーが玉を支えている（ポケット判定の例外）
      const rx = cx - f.piv.x, ry = cy - f.piv.y;
      const vsx = -f.omega * ry, vsy = f.omega * rx;
      const rvx = b.vx - vsx, rvy = b.vy - vsy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const j = -(1 + PG.flip.restitution) * vn;
        b.vx = vsx + rvx + j * nx;
        b.vy = vsy + rvy + j * ny;
      }
    }
  }
  // セーバーカウントダウン
  if (b.saverT > 0) b.saverT -= h;
  // 失玉: ギャター（セーバーで一度だけ回収）/ 中央ドレイン
  if (b.y > PB_POCKET_Y && (b.x < PB_POCKET_X0 || b.x > PB_POCKET_X1)) {
    if (!b.onFlipperUp) {
      if (b.saverT > 0 && !b.saverUsed) {
        b.saverUsed = true;
        b.y = PB_POCKET_Y - 1;
        b.vy = -(Math.abs(b.vy) * PG.saverKick.vyK + PG.saverKick.vyAdd);
        b.vx = (b.x < PHYS.boardW / 2 ? 1 : -1) * (Math.abs(b.vx) * PG.saverKick.vxK + PG.saverKick.vxAdd);
        addPbScore(Pb.perSaver, b.x, b.y);
      } else {
        endPlay(); return;
      }
    }
  }
  if (b.y > PB_DRAIN_Y) { endPlay(); return; }
  // 滞留対策（フィールド域で低速2秒 → ランダムキック）
  const sp2 = Math.hypot(b.vx, b.vy);
  if (b.y > PG.stall.yBelow && b.y < PG.stall.yAbove && sp2 < PG.stall.speedBelow) b.stall += h; else b.stall = 0;
  if (b.stall > PG.stall.after) { b.stall = 0; b.vx += (rng() < 0.5 ? -1 : 1) * (PG.stall.kickVx + rng() * PG.stall.kickVxVar); b.vy -= PG.stall.kickVy + rng() * PG.stall.kickVyVar; }
  b.t += h; b.life += h;
  if (b.life > Pb.playMaxLifeSec) endPlay();
}

function pinballStep(dt, input) {
  if (pb.ball) {
    const steps = Math.min(PHYS.maxSubSteps, Math.max(1, Math.ceil(dt / PHYS.subStep)));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      if (!pb.ball) break;
      stepPbBall(pb.ball, h, input);
    }
  }
  if (pb.fx) { pb.fx.t += dt; if (pb.fx.t >= pb.fx.dur) pb.fx = null; }
  for (let i = pb.pops.length - 1; i >= 0; i--) {
    pb.pops[i].t += dt;
    if (pb.pops[i].t > PG.pop.life) pb.pops.splice(i, 1);
  }
  if (pb.fireAnim > 0) pb.fireAnim = Math.max(0, pb.fireAnim - dt * 3);
}

function pinballRender() {
  const c = ctx;
  c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  // 台（スマボ青・パチ紫 と差別化する緑系）
  c.fillStyle = '#0e1a24';
  c.fillRect(0, 0, PHYS.boardW, PHYS.boardH);
  c.fillStyle = '#16283a';
  c.fillRect(10, 8, PHYS.boardW - 20, 8);
  // 発射チャネル + プランジャー
  c.fillStyle = 'rgba(76,201,240,0.05)';
  c.fillRect(PB_CHANNEL.x0, PB_CHANNEL.top, PB_CHANNEL.x1 - PB_CHANNEL.x0, PB_CHANNEL.bottom - PB_CHANNEL.top);
  c.strokeStyle = '#39506e'; c.lineWidth = 2;
  c.beginPath();
  c.moveTo(PB_CHANNEL.x0, PB_CHANNEL.top); c.lineTo(PB_CHANNEL.x0, PB_CHANNEL.bottom);
  c.moveTo(PB_CHANNEL.x1, PB_CHANNEL.top); c.lineTo(PB_CHANNEL.x1, PB_CHANNEL.bottom);
  c.stroke();
  const pl = pb.fireAnim;
  c.fillStyle = pl > 0 ? '#ffd166' : '#8a7228';
  c.fillRect(PB_CHANNEL.x0 + 2, PB_CHANNEL.bottom + 6 + (1 - pl) * 8, PB_CHANNEL.x1 - PB_CHANNEL.x0 - 4, 8);
  // ギャター（ポケット）+ 中央ドレイン
  const saverReady = pb.ball && pb.ball.saverT > 0 && !pb.ball.saverUsed;
  c.fillStyle = '#070b12';
  c.fillRect(0, PB_POCKET_Y, PB_POCKET_X0, PHYS.boardH - PB_POCKET_Y);
  c.fillRect(PB_POCKET_X1, PB_POCKET_Y, PHYS.boardW - PB_POCKET_X1, PHYS.boardH - PB_POCKET_Y);
  c.fillRect(PB_POCKET_X0, PB_POCKET_Y, PB_POCKET_X1 - PB_POCKET_X0, PHYS.boardH - PB_POCKET_Y - PB_POCKET_CD);
  c.strokeStyle = saverReady ? '#06d6a0' : '#33202f';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(PB_POCKET_X0, PB_POCKET_Y); c.lineTo(PB_POCKET_X0, PHYS.boardH);
  c.moveTo(PB_POCKET_X1, PB_POCKET_Y); c.lineTo(PB_POCKET_X1, PHYS.boardH);
  c.stroke();
  // 釘
  for (const p of PEGS_PB) {
    const inLane = p.x > PB_CHANNEL.x0 && p.x < PB_CHANNEL.x1;
    c.fillStyle = inLane ? '#31445c' : '#3d5a4a';
    c.beginPath(); c.arc(p.x, p.y, PHYS.pegR, 0, 7); c.fill();
    c.fillStyle = inLane ? '#46617e' : '#5d8a6e';
    c.beginPath(); c.arc(p.x - 2, p.y - 2, PHYS.pegR * 0.45, 0, 7); c.fill();
  }
  // ゲート（センサーリング）
  for (const g of PB_GATES) {
    c.fillStyle = 'rgba(201,168,76,.22)';
    c.beginPath(); c.arc(g.x, g.y, PG.gate.sensor, 0, 7); c.fill();
    c.strokeStyle = '#c9a84c'; c.lineWidth = 2;
    c.beginPath(); c.arc(g.x, g.y, PG.gate.sensor, 0, 7); c.stroke();
  }
  // スリング（バムパ式）
  for (const s of PB_SLINGS) {
    c.fillStyle = '#57203a';
    c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill();
    c.strokeStyle = '#a03a58'; c.lineWidth = 3;
    c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.stroke();
    c.fillStyle = '#e0708f';
    c.beginPath(); c.arc(s.x, s.y, 6, 0, 7); c.fill();
  }
  // フリッパー
  for (const f of flippers) {
    const tx = f.piv.x + FLIP_LEN * Math.cos(f.ang);
    const ty = f.piv.y + FLIP_LEN * Math.sin(f.ang);
    c.strokeStyle = f.held ? '#ffe08a' : '#c9a84c';
    c.lineWidth = FLIP_R * 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(f.piv.x, f.piv.y); c.lineTo(tx, ty); c.stroke();
    c.fillStyle = '#8a7228';
    c.beginPath(); c.arc(f.piv.x, f.piv.y, 5, 0, 7); c.fill();
  }
  c.lineCap = 'butt';
  // 玉（ランク色）
  if (pb.ball) {
    const rank = state.pinball.current ? rankById(state.pinball.current.rankId) : CONFIG.pachinko.ranks[0];
    const b = pb.ball;
    const grad = c.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, PHYS.ballR);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, rank.color);
    c.fillStyle = grad;
    c.beginPath(); c.arc(b.x, b.y, PHYS.ballR, 0, 7); c.fill();
  }
  // HUD
  const m = state.resources.multiball;
  const parts = [];
  for (const r of CONFIG.pachinko.ranks) parts.push(r.label + '×' + m[r.id]);
  c.fillStyle = 'rgba(152,160,195,.9)';
  c.font = '10px sans-serif'; c.textAlign = 'left';
  c.fillText('残機 ' + parts.join('  '), 14, 52);
  c.fillText('ボーナス ×' + getPinballMult(totalMultiball()).toFixed(2), 14, 66);
  const cur = state.pinball.current;
  if (cur && pb.ball) {
    c.fillStyle = '#ffd166'; c.font = 'bold 18px sans-serif'; c.textAlign = 'center';
    c.fillText(fmt(cur.score) + ' pt', PHYS.boardW / 2, 56);
    if (pb.ball.saverT > 0 && !pb.ball.saverUsed) {
      c.fillStyle = '#06d6a0'; c.font = '10px sans-serif';
      c.fillText('セーバー ' + pb.ball.saverT.toFixed(1) + 's', PHYS.boardW / 2, PB_POCKET_Y - 8);
    }
  } else if (!pb.fx) {
    c.fillStyle = totalMultiball() > 0 ? 'rgba(238,241,251,.75)' : 'rgba(152,160,195,.55)';
    c.font = 'bold 13px sans-serif'; c.textAlign = 'center';
    c.fillText(totalMultiball() > 0 ? '中央タップで発射' : '残機なし（パチンコで稼げます）', PHYS.boardW / 2, 240);
  }
  // ポップ
  for (const p of pb.pops) {
    c.globalAlpha = clamp(1 - p.t / PG.pop.life, 0, 1);
    c.fillStyle = p.color || '#ffd166';
    c.font = 'bold ' + (p.size || 12) + 'px sans-serif';
    c.textAlign = 'center';
    c.fillText(p.text, p.x, p.y - p.t * PG.pop.rise);
    c.globalAlpha = 1;
  }
  // プレイ終了演出（1.4秒・短め）
  if (pb.fx) {
    const f = pb.fx;
    const e = clamp(f.t / f.dur, 0, 1);
    c.globalAlpha = e > 0.75 ? (1 - e) / 0.25 : 1;
    c.fillStyle = 'rgba(8,12,22,.94)';
    c.fillRect(PHYS.boardW / 2 - 112, 236, 224, 116);
    c.strokeStyle = f.color; c.lineWidth = 2;
    c.strokeRect(PHYS.boardW / 2 - 112, 236, 224, 116);
    c.textAlign = 'center';
    c.fillStyle = f.color; c.font = 'bold 15px sans-serif';
    c.fillText(f.label + '玉 プレイ終了', PHYS.boardW / 2, 264);
    c.fillStyle = '#eef1fb'; c.font = '900 30px sans-serif';
    c.fillText('+' + fmt(f.score) + ' pt', PHYS.boardW / 2, 302);
    c.fillStyle = '#98a0c3'; c.font = '11px sans-serif';
    c.fillText('倍率 ×' + f.mult.toFixed(2), PHYS.boardW / 2, 330);
    c.globalAlpha = 1;
  }
}

/* 操作パネル（ランク選択 + セーバー） */
function buildPbPanel() {
  const row = document.getElementById('pbRankRow');
  if (row) {
    row.innerHTML = '';
    for (const r of CONFIG.pachinko.ranks) {
      const btn = document.createElement('button');
      btn.id = 'pbRank-' + r.id;
      (function (id) { btn.addEventListener('click', function () { pb.selectedRank = id; updatePbPanel(); }); })(r.id);
      row.appendChild(btn);
    }
  }
  const sv = document.getElementById('pbSaverBtn');
  if (sv) sv.addEventListener('click', function () { pb.saverOn = !pb.saverOn; updatePbPanel(); });
}
function updatePbPanel() {
  const row = document.getElementById('pbRankRow');
  if (row) {
    const m = state.resources.multiball;
    for (const r of CONFIG.pachinko.ranks) {
      const btn = document.getElementById('pbRank-' + r.id);
      if (!btn) continue;
      const n = m[r.id];
      btn.textContent = r.label + '×' + n + ' (×' + r.mult + ')';
      btn.disabled = n <= 0 || !!pb.ball;
      btn.classList.toggle('sel', pb.selectedRank === r.id);
    }
  }
  const sv = document.getElementById('pbSaverBtn');
  if (sv) {
    sv.textContent = pb.saverOn ? 'セーバー ON' : 'セーバー OFF';
    sv.classList.toggle('off', !pb.saverOn);
  }
}

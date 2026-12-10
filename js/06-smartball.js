'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑥ スマートボール層（最小プロトタイプ・自作物理）
   ════════════════════════════════════════════════════════════════ */
// 共有物理定数（PHYS getter = CONFIG.physics へライブ参照 → コンソールで CONFIG 変更すると即反映）
const PHYS = {
  get boardW() { return CONFIG.physics.boardW; },
  get boardH() { return CONFIG.physics.boardH; },
  get ballR() { return CONFIG.physics.ballR; },
  get pegR() { return CONFIG.physics.pegR; },
  get gravity() { return CONFIG.physics.gravity; },
  get pegRest() { return CONFIG.physics.pegRest; },
  get wallRest() { return CONFIG.physics.wallRest; },
  get airDrag() { return CONFIG.physics.airDrag; },
  get pegJitter() { return CONFIG.physics.pegJitter; },
  get dragRefFps() { return CONFIG.physics.dragRefFps; },
  get subStep() { return CONFIG.physics.subStep; },
  get maxSubSteps() { return CONFIG.physics.maxSubSteps; },
  get stall() { return CONFIG.physics.stall; },
  get spawn() { return CONFIG.physics.spawn; },
};

let canvas, ctx, viewScale = 1;
const SG = CONFIG.smartball.geo;
const PEGS = [];
function buildPegs() {
  const g = SG.pegs;
  PEGS.length = 0;
  for (let i = 0; i < g.rows.length; i++) {
    const off = (i % 2) * g.offset;
    for (let j = 0; j < g.cols; j++) {
      const x = g.x0 + j * g.spacing + off;
      if (x > g.margin && x < PHYS.boardW - g.margin) PEGS.push({ x: x, y: g.rows[i] });
    }
  }
}
// パイプ帯の境界（x座標）とゾーン表
let PIPE_TOP = SG.pipeTop;
let pipeZones = [], pipeBounds = [];
function buildPipes() {
  pipeZones.length = 0; pipeBounds.length = 0;
  let x = 0;
  for (const p of CONFIG.smartball.pipes) {
    const w = p.width * PHYS.boardW;
    pipeZones.push({ x0: x, x1: x + w, pipe: p });
    if (pipeZones.length > 1) pipeBounds.push(x);
    x += w;
  }
}
function zoneForX(x) {
  for (const z of pipeZones) if (x >= z.x0 && x < z.x1) return z.pipe;
  return null;
}

const sb = {
  balls: [], pops: [], fireAccum: 0, lastManual: -1,
};

function spawnBall() {
  // パイプ表をサンプリングして目標を決め、その方向へ発射（視覚が統計と一致）
  let x = rng(), acc = 0, target = PHYS.boardW - PHYS.spawn.clampX;
  for (const p of CONFIG.smartball.pipes) {
    acc += p.width;
    if (x < acc) { const z = pipeZones[CONFIG.smartball.pipes.indexOf(p)]; target = z.x0 + (z.x1 - z.x0) * (0.3 + 0.4 * rng()); break; }
  }
  const sx = PHYS.boardW / 2 + (rng() * 2 - 1) * PHYS.spawn.jitter;
  sb.balls.push({ x: sx, y: PHYS.spawn.y, px: sx, py: PHYS.spawn.y, vx: (target - sx) / PHYS.spawn.aimTime, vy: PHYS.spawn.vy, life: 0, slow: 0 });
  state.stats.sbFired++;
}
function smartballFire(manual) {
  if (sb.balls.length >= CONFIG.smartball.maxBalls) return;
  if (manual) {
    if (gameTime - sb.lastManual < SG.manualCooldown) return;
    sb.lastManual = gameTime;
  }
  spawnBall();
}
function resolveBall(b) {
  const pipe = zoneForX(b.x);
  const M = getSmartEcon().payoutMult;
  const out = pipe ? stochasticRound(pipe.out * M) : 0;
  if (out > 0) {
    state.resources.smartBall += out;
    state.stats.sbProduced += out;
    sb.pops.push({ x: clamp(b.x, SG.pop.clamp, PHYS.boardW - SG.pop.clamp), y: SG.pop.y, t: 0, text: '+' + out + ' 玉' });
  }
  const i = sb.balls.indexOf(b);
  if (i >= 0) sb.balls.splice(i, 1);
}
function stepBall(b, h) {
  b.px = b.x; b.py = b.y;
  b.vy += PHYS.gravity * h;
  const drag = Math.pow(PHYS.airDrag, h * PHYS.dragRefFps);
  b.vx *= drag; b.vy *= drag;
  b.x += b.vx * h; b.y += b.vy * h;
  // 外壁
  if (b.x < PHYS.ballR) { b.x = PHYS.ballR; b.vx = Math.abs(b.vx) * PHYS.wallRest; }
  if (b.x > PHYS.boardW - PHYS.ballR) { b.x = PHYS.boardW - PHYS.ballR; b.vx = -Math.abs(b.vx) * PHYS.wallRest; }
  if (b.y < PHYS.ballR) { b.y = PHYS.ballR; b.vy = Math.abs(b.vy) * SG.topRest; }
  // 釘
  for (const p of PEGS) {
    const dx = b.x - p.x, dy = b.y - p.y;
    const rr = PHYS.ballR + PHYS.pegR, d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 0.0001) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = p.x + nx * rr; b.y = p.y + ny * rr;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + PHYS.pegRest) * vn * nx;
        b.vy -= (1 + PHYS.pegRest) * vn * ny;
        b.vx += (rng() * 2 - 1) * PHYS.pegJitter;
      }
    }
  }
  // パイプ帯の仕切り（境界跨ぎを禁止）
  if (b.y > PIPE_TOP) {
    for (const bx of pipeBounds) {
      if ((b.px < bx && b.x >= bx) || (b.px > bx && b.x <= bx)) {
        b.x = b.px < bx ? bx - PHYS.ballR : bx + PHYS.ballR;
        b.vx = 0;
      }
    }
  }
  // 滞留対策
  const speed = Math.hypot(b.vx, b.vy);
  if (b.y > PHYS.stall.yBelow && speed < PHYS.stall.speedBelow) b.slow += h; else b.slow = 0;
  if (b.slow > PHYS.stall.after) { b.vx += (rng() < 0.5 ? -1 : 1) * PHYS.stall.kickVx; b.vy -= PHYS.stall.kickVy; b.slow = 0; }
  b.life += h;
}
var smartballUpdate = function (dt) {
  const e = getSmartEcon();
  sb.fireAccum += e.fireRate * dt;
  while (sb.fireAccum >= 1) { sb.fireAccum -= 1; if (sb.balls.length < CONFIG.smartball.maxBalls) spawnBall(); else break; }
  const steps = Math.min(PHYS.maxSubSteps, Math.max(1, Math.ceil(dt / PHYS.subStep)));
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (let i = sb.balls.length - 1; i >= 0; i--) {
      const b = sb.balls[i];
      stepBall(b, h);
      if (b.y - PHYS.ballR > SG.resolveY || b.life > SG.maxLife) resolveBall(b);
    }
  }
  for (let i = sb.pops.length - 1; i >= 0; i--) {
    sb.pops[i].t += dt;
    if (sb.pops[i].t > SG.pop.life) sb.pops.splice(i, 1);
  }
};
var smartballRender = function () {
  const c = ctx;
  c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  // 台
  c.fillStyle = '#10142a';
  c.fillRect(0, 0, PHYS.boardW, PHYS.boardH);
  c.fillStyle = '#171d38';
  c.fillRect(10, 8, PHYS.boardW - 20, 8);
  // パイプ帯
  for (const z of pipeZones) {
    c.fillStyle = z.pipe.color;
    c.fillRect(z.x0 + 1, PIPE_TOP, z.x1 - z.x0 - 2, PHYS.boardH - PIPE_TOP - 8);
    if (z.pipe.label) {
      c.fillStyle = 'rgba(238,241,251,.75)';
      c.font = 'bold 15px sans-serif';
      c.textAlign = 'center';
      c.fillText(z.pipe.label, (z.x0 + z.x1) / 2, PIPE_TOP + 34);
    }
  }
  for (const bx of pipeBounds) {
    c.strokeStyle = '#39415f';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(bx, PIPE_TOP); c.lineTo(bx, PHYS.boardH); c.stroke();
  }
  // 釘
  for (const p of PEGS) {
    c.fillStyle = '#4a5578';
    c.beginPath(); c.arc(p.x, p.y, PHYS.pegR, 0, 7); c.fill();
    c.fillStyle = '#67739e';
    c.beginPath(); c.arc(p.x - 2, p.y - 2, PHYS.pegR * 0.45, 0, 7); c.fill();
  }
  // 発射口
  c.fillStyle = '#2a3358';
  c.fillRect(PHYS.boardW / 2 - 26, 4, 52, 14);
  // 玉
  for (const b of sb.balls) {
    const g = c.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, PHYS.ballR);
    g.addColorStop(0, '#ffe9a8');
    g.addColorStop(1, '#e8a934');
    c.fillStyle = g;
    c.beginPath(); c.arc(b.x, b.y, PHYS.ballR, 0, 7); c.fill();
  }
  // 払い出しポップ
  for (const p of sb.pops) {
    c.globalAlpha = Math.max(0, 1 - p.t / SG.pop.life);
    c.fillStyle = '#ffd166';
    c.font = 'bold 14px sans-serif';
    c.textAlign = 'center';
    c.fillText(p.text, p.x, p.y - p.t * SG.pop.rise);
    c.globalAlpha = 1;
  }
};

/* ════════════════════════════════════════════════════════════════
   SAO夜空 板(SAO_BOARD_V2) + 実物理エンジン(PachinkoPhysics)
   単一HTML・依存ゼロ要件のため、板 JSON と物理エンジンをインライン展開。
   view(見た目) と physics(当たり判定) は板 JSON の各 part で分離管理。
   ════════════════════════════════════════════════════════════════ */

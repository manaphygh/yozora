'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑥-b パチンコ層（task2: 実物理 PachinkoPhysics + SAO夜空板 + 出玉トレー）
   view(見た目) / physics(当たり判定) は板 JSON(SAO_BOARD_V2) で分離管理。
   経済は「球の死因イベント」で確定（実物理が確率を決定 = 物理領域の再現）:
     - 通常(左打ち): heso/plus イベント=スタート→1/33ロール(大当り振り分け)。
       天井(floor)=到達球に印、その球のスタート事件で確定当選(=1/33バイパス)。
       drain/in/timeout=ハズレ(静粛)。密封コリドーなので in は左打ち到達不能。
     - SR/WoU(右打ち): 発射時点で旧 1/51.6 ダイヤ確定(ST/当選/SR→WoU→EPI)。
       密封コリドーで球は天井バウンド→IN(=こぼしゼロ視覚)。返球イベントで演出。
   ════════════════════════════════════════════════════════════════ */
const PC_D2R = Math.PI / 180;
const PC_TAU = Math.PI * 2;
const CG = CONFIG.pachinko.geo;
const BOARD_PC = SAO_BOARD_V2.boards.pachinko;
let PC_PHYS = null;                     // syncGeo → rebuildPcPhys()
let PC_TRAY_TOP = CG.trayTop;           // 出玉トレー帯の上部
let PC_STARS = [];                      // 大画面(夜空)の星(buildPcStars が決定論生成)
const pc = { fireAccum: 0, rot: 0, swings: [], fx: null, pops: [] }; // 台上玉 = PC_PHYS.balls

function pachPhysOpts() { return { g: 9500, ballR: 7, dragC: 0.12,
  launchV: 4300, launchVJit: 130, launchXJit: 3, launchX: 180, launchY: 620,
  flip: { p: 0.2, trigY: 380, trigW: 12, x: 180, resetY: 400, flipTag: 'gate' },
  stallKick: [320, 640], maxLife: 25 }; }
function rebuildPcPhys() {
  PC_PHYS = new PachinkoPhysics(BOARD_PC, pachPhysOpts());
  PC_PHYS.rng = rng;                    // ゲームRNG共有(確率は実物理が決定)
  pc.rot = 0; pc.swings.length = 0;
}
function buildPcStars() {
  const s = CG.screen;
  PC_STARS.length = 0;
  for (let i = 0; i < 24; i++) PC_STARS.push({ x: s.x + 6 + rng() * (s.w - 12), y: s.y + 5 + rng() * (s.h - 10), r: 0.7 + rng() * 1.2, a: 0.25 + rng() * 0.6 });
}
function rotorOmega() { const r = PC_PHYS && PC_PHYS.rotors[0]; return r ? r.omega : 9; }

/* ── 確率通過テロップ（パチンコ fg 表示時のみ。bg/オフライン発生は active=false で破棄）── */
const telex = { items: [], active: false };
let telexEl = null; // boot で #telex DOM を代入
function pushTele(text, tier) {
  if (!telex.active) return;
  telex.items.push({ text: text, tier: tier || 'normal', t: 0 });
  if (telex.items.length > 16) telex.items.shift();
}
function syncTele(dt) {
  if (!telex.items.length) return;
  for (const it of telex.items) it.t += dt;
  while (telex.items.length && telex.items[0].t > 3.5) telex.items.shift();
}
function renderTelex() {
  if (!telexEl) return;
  let html = '';
  for (const it of telex.items) html += '<div class="pcTele t-' + (it.tier || 'normal') + '" style="opacity:' + Math.max(0, 1 - it.t / 3.5).toFixed(2) + '">' + it.text + '</div>';
  if (html !== telexEl._lastHtml) { telexEl._lastHtml = html; telexEl.innerHTML = html; }
}

/* ── 大当り振り分け（実機: Epi 1.5% / LAST FLOOR 48.5%→BATTLE / CODE:871 50%）──
   out=経済結果(変更のみ)。e=getPachEcon結果。grant=出玉付与。payDelta=出玉強化Δ。*/
function applyPachWin(out, e, r, grant, payDelta) {
  const P = CONFIG.pachinko, s = state.pachinko.session;
  const w = r();
  if (w < P.winSplit.epilogue) {
    grant(stochasticRange(P.payout.epilogueRange[0], P.payout.epilogueRange[1], r) + payDelta, 'epilogue', true);
    out.fxLabel = 'EPILOGUE!'; out.fxKey = 'big';
    out.tele.push({ text: 'EPILOGUE 1.5%', tier: 'epic' });
  } else if (w < P.winSplit.epilogue + P.winSplit.lastFloor) {
    grant(e.payout300, 'lastFloor', false);
    out.fxKey = 'normal';
    if (r() < e.battleWin) {
      out.fxLabel = 'LAST FLOOR';
      out.tele.push({ text: 'LAST FLOOR 48.5%', tier: 'normal' });
      s.mode = 'sr'; s.st = P.rush.st; s.wins = 0;
      out.tele.push({ text: 'BATTLE 勝利 → SWORD RUSH', tier: 'good' });
    } else {
      out.fxLabel = 'CODE:871';
      out.tele.push({ text: 'BATTLE 敗北 → CODE:871', tier: 'normal' });
    }
  } else {
    grant(e.payout300, 'code871', false);
    out.fxLabel = 'CODE:871'; out.fxKey = 'normal';
    out.tele.push({ text: 'CODE:871 50%', tier: 'normal' });
  }
}

/* ── 右打ち(SR/WoU)経済判定: 発射時点で旧 1/51.6 ダイヤ確定 ──
   rollPachFire の右打ち分岐を一字一句で関数化(out/s は in-place 変更)。動作不変を保証。*/
function rollPachRight(out, s, e, r, grant, payDelta) {
  const P = CONFIG.pachinko;
  const W = (s.mode === 'sr' ? P.rush : P.wou);
  const sesName = s.mode;
  s.st = Math.max(0, s.st - 1);
  out.win = r() < e.rightProb;
  if (!out.win) {
    out.route = 'free';
    if (s.st <= 0) { s.mode = 'normal'; s.st = 0; state.pachinko.rotation = 0; out.tele.push({ text: sesName === 'sr' ? 'SWORD RUSH 終了' : 'W O U 終了', tier: 'normal' }); }
    return;
  }
  out.route = 'heso'; out.hesoVia = 'right'; // 視覚代理: 右打ち当選球は右(密封)チャネルへ
  state.pachinko.rotation = 0;
  state.pachinko.totalHits++;
  s.wins++;
  s.st = W.st; // ST回復（実機: 当選でST再カウント）
  out.fxKey = 'rush';
  out.fxLabel = sesName === 'sr' ? 'SWORD RUSH' : 'W O U';
  out.tele.push({ text: '右 1/51.6', tier: 'good' });
  grant(e.payoutRush, sesName, false); // 1500玉(+強化) → 銀/金（直接変換）
  if (sesName === 'sr') {
    // 決意の刃: 発生55% → 成功40% → WoU / 失敗65% → EPILOGUE決戦(=虹LT)
    let exit = null;
    if (r() < e.willFire) { if (r() < e.willWin) exit = 'wou'; else if (r() < P.rush.willBlade.decide) exit = 'epi'; }
    if (exit === 'wou') { s.mode = 'wou'; s.st = P.wou.st; s.wins = 0; out.tele.push({ text: '決意の刃 → W O U', tier: 'good' }); }
    else if (exit === 'epi') { grant(stochasticRange(P.payout.epilogueRange[0], P.payout.epilogueRange[1], r) + payDelta, 'epilogue', true); out.fxLabel = 'EPILOGUE!'; out.fxKey = 'big'; s.mode = 'normal'; out.tele.push({ text: '決意の刃 → EPILOGUE', tier: 'epic' }); }
    else if (r() < e.srContinue) { /* SR継続 */ }
    else { s.mode = 'normal'; out.tele.push({ text: 'SWORD RUSH 終了', tier: 'normal' }); }
  } else {
    // WoU: SWORD DRIVE発生40% → 虹LT / 継続75%
    if (r() < e.swordDrive) { grant(stochasticRange(P.payout.swordDriveRange[0], P.payout.swordDriveRange[1], r) + payDelta, 'swordDrive', true); out.fxLabel = 'SWORD DRIVE!'; out.fxKey = 'big'; out.tele.push({ text: 'SWORD DRIVE', tier: 'epic' }); }
    if (r() < e.wouContinue) { /* WoU継続 */ }
    else { s.mode = 'normal'; out.tele.push({ text: 'W O U 終了', tier: 'normal' }); }
  }
}

/* ── 発射1球分の起動 ──
   通常(左): 天井(floor)印のみ。SR/WoU(右): rollPachRight で経済を発射時に確定。球=PC_PHYS.launch。*/
function launchPachPhys(foreground) {
  const P = CONFIG.pachinko;
  if (!P.enabled || !PC_PHYS) return null;
  const ses = state.pachinko.session;
  if (state.resources.smartBall < 1) { state.pachinko.idle = true; return null; } // 投資玉切れ→待機
  state.pachinko.idle = false;
  state.resources.smartBall -= 1;
  state.pachinko.totalRotations++;
  const inSes = !!(ses && (ses.mode === 'sr' || ses.mode === 'wou'));
  const e = getPachEcon(foreground);
  const mult = foreground ? P.foreground.payoutMult : 1; // fg小ボーナス（出玉+10%）
  const payDelta = upgradeDelta('pcHitPayout');
  const res = { fired: true, mode: inSes ? 'right' : 'left', win: false, floorHit: false, route: 'free',
    rankId: null, payoutBalls: 0, mbGain: {}, scoreGain: 0, tele: [], fxLabel: null, fxKey: null };
  const grant = (balls, type, viaQueue) => {
    const b = Math.max(1, Math.round(balls * mult));
    res.rankId = P.sessionRank[type];
    grantPachinkoPayout(b, res.rankId, viaQueue);
    res.payoutBalls += b;
  };
  if (inSes) {
    const m0 = snapMb(), sc0 = state.resources.score;
    rollPachRight(res, ses, e, rng, grant, payDelta); // 発射時点で経済確定(ST/当選/遷移)
    finaliseGain(res, m0, sc0);                       // mbGain/scoreGain 確定
  } else {
    state.pachinko.rotation++;                        // 天井計数
    if (state.pachinko.rotation >= P.floor) res.floorHit = true; // この球のスタート事件で確定当選(=1/33バイパス)
  }
  const b = PC_PHYS.launch(inSes ? 'right' : 'left');
  b.res = res; b.fg = foreground;
  // launcherフリッパー演出(エンジンが base+dir*maxA へスイング。update で base へ復帰)
  const lf = PC_PHYS.flippers.find(function (f) { return f.tag === 'launcher'; });
  if (lf) { lf.target = lf.base + lf.dir * lf.maxA; pc.swings.push({ f: lf, t: 0, back: 0.12 }); }
  for (const t of res.tele) pushTele(t.text, t.tier); // 発射時点で確定したteleを表示
  return b;
}

/* ── 球の死因イベント → 経済確定 ──
   通常: heso/plus=スタート(1/33 or 天井確定)。drain/in/timeout=ハズレ(静粛)。
   右打ち: in(密封コリドー返球)=視覚(fxは当選時)。経済は発射時に確定済み。*/
function resolvePachEvent(ev) {
  const b = ev.ball, res = b ? b.res : null;
  if (!res) return;
  const P = CONFIG.pachinko, s = state.pachinko.session;
  if (res.mode === 'right') {
    if (res.win && (ev.type === 'in' || ev.type === 'timeout')) setFxFromRes(res, rankById(res.rankId || 'bronze'));
    pc.pops.push({ x: ev.x, y: Math.max(24, ev.y - 12), t: 0, text: '返球', color: '#4cc9f0', size: 12 });
    return;
  }
  const isStart = (ev.type === 'heso' || ev.type === 'plus');
  if (!isStart) return; // drain / in(到達不能) / timeout = ハズレ(静粛)
  const e = getPachEcon(b.fg);
  const win = res.floorHit || (rng() < e.hitProb);
  if (!win) return; // スタートしても 1/33 ロール失敗 = 静粛
  state.pachinko.rotation = 0;
  state.pachinko.totalHits++;
  s.wins++;
  const mult = b.fg ? P.foreground.payoutMult : 1;
  const payDelta = upgradeDelta('pcHitPayout');
  const m0 = snapMb(), sc0 = state.resources.score;
  const grant = (balls, type, viaQueue) => {
    const nb = Math.max(1, Math.round(balls * mult));
    res.rankId = P.sessionRank[type];
    grantPachinkoPayout(nb, res.rankId, viaQueue);
    res.payoutBalls += nb;
  };
  applyPachWin(res, e, rng, grant, payDelta);
  finaliseGain(res, m0, sc0);
  setFxFromRes(res, rankById(res.rankId || 'bronze'));
  for (const t of res.tele) pushTele(t.text, t.tier);
}
function snapMb() { const m = state.resources.multiball; return { bronze: m.bronze, silver: m.silver, gold: m.gold, rainbow: m.rainbow }; }
function finaliseGain(res, m0, sc0) {
  for (const rk of CONFIG.pachinko.ranks) { const d = state.resources.multiball[rk.id] - m0[rk.id]; if (d > 0) res.mbGain[rk.id] = (res.mbGain[rk.id] || 0) + d; }
  res.scoreGain = state.resources.score - sc0;
}
function setFxFromRes(res, rk) {
  const P = CONFIG.pachinko;
  const parts = [];
  for (const r of P.ranks) { const d = res.mbGain[r.id]; if (d > 0) parts.push(r.label + '×' + d); }
  const mbText = parts.length ? '倍率玉 +' + parts.join(' ') : null;
  pc.fx = { t: 0, dur: (P.effectMs[res.fxKey] || P.effectMs.normal) / 1000, label: res.fxLabel || 'HIT!', color: rk.color,
    balls: res.payoutBalls || 0, rankId: rk.id, mbText: mbText, big: res.fxKey === 'big' };
  pc.pops.push({ x: PHYS.boardW / 2, y: PC_TRAY_TOP + 26, t: 0, text: '+' + fmt(res.payoutBalls || 0) + ' 玉', color: '#ffd166', size: 15 });
  if (mbText) pc.pops.push({ x: PHYS.boardW / 2, y: PC_TRAY_TOP + 36, t: -0.18, text: mbText, color: rk.color, size: 12 });
}

/* ── バックグラウンド(1Hz)物理進行: パチンコが前景で無い時(他タブアクティブ) ──
   (オフライン8h = 旧 rollPachFire 確率近似 = tickPachinko。tickBackground 側で activeLayer===null に分岐) */
function tickPachinkoPhys(ticks, r) {
  r = r || rng;
  if (!CONFIG.pachinko.enabled || !PC_PHYS) return;
  const P = CONFIG.pachinko;
  for (let i = 0; i < ticks; i++) {
    const fires = poisson(P.fireRate, r);
    for (let f = 0; f < fires; f++) {
      if (PC_PHYS.balls.length >= P.maxBalls) break;
      launchPachPhys(false);
    }
    PC_PHYS.step(1);
    for (const ev of PC_PHYS.events) resolvePachEvent(ev);
    PC_PHYS.events.length = 0;
    pc.rot += 1 * rotorOmega();
    if (pc.fx) { pc.fx.t += 1; if (pc.fx.t >= pc.fx.dur) pc.fx = null; }
    for (let k = pc.pops.length - 1; k >= 0; k--) { pc.pops[k].t += 1; if (pc.pops[k].t > CG.pop.life) pc.pops.splice(k, 1); }
  }
}

/* ── フォアグラウンド(60fps)更新 ── */
function pachinkoUpdate(dt, input) {
  const P = CONFIG.pachinko;
  if (!PC_PHYS) return;
  pc.fireAccum += P.fireRate * dt;
  while (pc.fireAccum >= 1) {
    if (PC_PHYS.balls.length >= P.maxBalls) { pc.fireAccum = 1; break; } // 台上満杯→発射保留
    if (state.resources.smartBall < 1) { pc.fireAccum = Math.min(pc.fireAccum, 1); break; } // 玉切れ保持
    pc.fireAccum -= 1;
    launchPachPhys(true);
  }
  for (let i = pc.swings.length - 1; i >= 0; i--) { // launcher復帰(スイング後に base へ)
    const sw = pc.swings[i]; sw.t += dt;
    if (sw.t > sw.back) { sw.f.target = sw.f.base; pc.swings.splice(i, 1); }
  }
  pc.rot += dt * rotorOmega();
  PC_PHYS.step(dt);
  for (const ev of PC_PHYS.events) resolvePachEvent(ev);
  PC_PHYS.events.length = 0;
  if (pc.fx) { pc.fx.t += dt; if (pc.fx.t >= pc.fx.dur) pc.fx = null; }
  for (let i = pc.pops.length - 1; i >= 0; i--) { pc.pops[i].t += dt; if (pc.pops[i].t > CG.pop.life) pc.pops.splice(i, 1); }
}

/* ═══════════════════════ 描画（view=見た目。部品は板JSONを直接描画）═══════════════════════ */
function pachinkoRender() {
  const c = ctx;
  if (!PC_PHYS) return;
  c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  const P = CONFIG.pachinko;
  const W = PHYS.boardW, H = PHYS.boardH;
  const ses = state.pachinko.session;
  const inSes = !!(ses && (ses.mode === 'sr' || ses.mode === 'wou'));
  // 板背景（夜空=深夜の青紫）
  c.fillStyle = '#161024'; c.fillRect(0, 0, W, H);
  // 密封コリドー(右)内部グロー(inSes=赤)
  c.fillStyle = inSes ? 'rgba(255,120,120,0.16)' : 'rgba(120,130,170,0.05)'; c.fillRect(327.5, 166, 20, 454);
  // 板部品(static)を kind 別で描画。フリッパー・回転体は動的に後で上書き
  for (const part of BOARD_PC.parts) {
    if (part.kind === 'flipper' || part.kind === 'rotor') continue;
    drawPcPart(c, part);
  }
  // 動的: フリッパー(エンジン角)・回転体(視覚回転 pc.rot)
  for (const f of PC_PHYS.flippers) drawPcFlipper(c, f);
  for (const r of PC_PHYS.rotors) drawPcRotor(c, r, pc.rot);
  // 玉(球半径=エンジン ballR。右打ち/チャネル/rotor捕獲=金)
  const br = PC_PHYS.ballR;
  for (const b of PC_PHYS.balls) {
    const gold = (b.mode === 'right' || b.channel || b.rotorIn === 2);
    const g = c.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, Math.max(1, br));
    if (gold) { g.addColorStop(0, '#fff3c4'); g.addColorStop(1, '#e8b934'); }
    else { g.addColorStop(0, '#f8faff'); g.addColorStop(1, '#9aa6cc'); }
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, br, 0, PC_TAU); c.fill();
  }
  // 大画面(夜空帯)+星+SAO
  {
    const s = CG.screen;
    const gr = c.createLinearGradient(0, s.y, 0, s.y + s.h);
    gr.addColorStop(0, '#0a1030'); gr.addColorStop(1, '#14244f');
    c.fillStyle = gr; c.fillRect(s.x, s.y, s.w, s.h);
    c.save(); c.beginPath(); c.rect(s.x, s.y, s.w, s.h); c.clip();
    const t0 = pc.rot * 0.35;
    for (const st of PC_STARS) { c.globalAlpha = st.a * (0.6 + 0.4 * Math.sin(t0 * 2 + st.x * 0.13)); c.fillStyle = '#cfe4ff'; c.beginPath(); c.arc(st.x, st.y, st.r, 0, PC_TAU); c.fill(); }
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(207,228,255,0.35)'; c.font = '700 11px sans-serif'; c.textAlign = 'right';
    c.fillText('SAO', s.x + s.w - 8, s.y + 16);
    c.restore();
    c.strokeStyle = '#2a3358'; c.lineWidth = 2; c.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
  }
  // 出玉トレー帯+dots
  c.fillStyle = '#0d0f1e'; c.fillRect(CG.tray.margin, PC_TRAY_TOP, W - CG.tray.margin * 2, CG.tray.bandH);
  c.strokeStyle = '#2a3358'; c.lineWidth = 1; c.strokeRect(CG.tray.margin + 0.5, PC_TRAY_TOP + 0.5, W - CG.tray.margin * 2 + 1, CG.tray.bandH - 1);
  c.fillStyle = 'rgba(152,160,195,.8)'; c.font = '9px sans-serif'; c.textAlign = 'left'; c.fillText('出玉', 14, PC_TRAY_TOP + 8);
  const cap = P.renderBallCap;
  let burst = 0;
  if (pc.fx) burst = pc.fx.balls * (1 - easeOutQuad(clamp(pc.fx.t / pc.fx.dur, 0, 1)));
  const totalOut = queueTotal() + burst;
  const shown = Math.min(Math.floor(totalOut), cap);
  const dots = CG.tray.dots, cols = dots.cols, ox = dots.ox, oy = PC_TRAY_TOP + dots.oy;
  for (let i = 0; i < shown; i++) {
    const yy = oy + Math.floor(i / cols) * dots.rowH;
    if (yy > PC_TRAY_TOP + dots.maxRow) break;
    c.fillStyle = pc.fx ? '#ffd166' : '#c9d2ea'; c.beginPath(); c.arc(ox + (i % cols) * dots.dx, yy, dots.r, 0, PC_TAU); c.fill();
  }
  if (totalOut > cap) {
    c.fillStyle = 'rgba(13,15,30,.88)'; c.fillRect(W / 2 - 52, PC_TRAY_TOP + 8, 104, 22);
    c.fillStyle = '#eef1fb'; c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.fillText('×' + fmt(totalOut), W / 2, PC_TRAY_TOP + 23);
  }
  // 当たり演出 fx(板中央オーバーレイ。タップでスキップ)
  if (pc.fx) {
    const f = pc.fx, e = clamp(f.t / f.dur, 0, 1);
    c.fillStyle = 'rgba(5,7,15,' + (0.25 + 0.2 * (1 - e)).toFixed(3) + ')'; c.fillRect(0, 0, W, H);
    const pulse = 1 + 0.06 * Math.sin(f.t * 20);
    c.fillStyle = f.color || '#ffd166'; c.font = '900 ' + Math.round((f.big ? 44 : 34) * pulse) + 'px sans-serif'; c.textAlign = 'center';
    c.fillText(f.label || 'HIT!', W / 2, 262);
    c.fillStyle = '#ffffff'; c.font = 'bold 16px sans-serif'; c.fillText('+' + fmt(f.balls || 0) + ' 玉', W / 2, 290);
    if (f.mbText) { c.fillStyle = f.color || '#b28dff'; c.font = 'bold 13px sans-serif'; c.fillText(f.mbText, W / 2, 312); }
    c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(W / 2 - 60, 330, 120, 4);
    c.fillStyle = f.color || '#ffd166'; c.fillRect(W / 2 - 60, 330, 120 * (1 - e), 4);
    c.fillStyle = 'rgba(238,241,251,.55)'; c.font = '10px sans-serif'; c.fillText('タップでスキップ', W / 2, 348);
  }
  // セッション帯(上部)
  {
    c.fillStyle = inSes ? (ses.mode === 'wou' ? 'rgba(178,141,255,0.14)' : 'rgba(255,209,102,0.12)') : 'rgba(90,100,140,0.10)';
    c.fillRect(10, 6, W - 20, 32);
    if (inSes) {
      c.fillStyle = ses.mode === 'wou' ? '#b28dff' : '#ffd166'; c.font = '900 20px sans-serif'; c.textAlign = 'center';
      c.fillText(ses.mode === 'wou' ? 'W O U' : 'SWORD RUSH', W / 2, 22);
      c.font = 'bold 11px sans-serif'; c.fillStyle = 'rgba(238,241,251,.85)';
      c.fillText('ST ' + ses.st + '  当選 ' + ses.wins, W / 2, 34);
    } else {
      c.fillStyle = 'rgba(152,160,195,.6)'; c.font = 'bold 10px sans-serif'; c.textAlign = 'left'; c.fillText('通常', 16, 22);
    }
  }
  // 玉切れ表示
  if (state.resources.smartBall < 1) {
    c.fillStyle = '#ef476f'; c.font = 'bold 12px sans-serif'; c.textAlign = 'center';
    c.fillText('玉切れ（補充中…）', W * 0.25, 110);
  }
  // ポップ
  for (const p of pc.pops) {
    c.globalAlpha = clamp(1 - p.t / CG.pop.life, 0, 1);
    c.fillStyle = p.color; c.font = 'bold ' + (p.size || 13) + 'px sans-serif'; c.textAlign = 'center';
    c.fillText(p.text, p.x, p.y - Math.max(0, p.t) * CG.pop.rise);
    c.globalAlpha = 1;
  }
}

/* ── 板部品描画(kind 別・view=見た目) ── */
function drawPcPart(c, part) {
  const v = part.visual || {}, ph = part.physics || {};
  c.save();
  c.globalAlpha = v.opacity != null ? v.opacity : 1;
  if (part.kind === 'peg' || (part.kind === 'bumper' && ph.shape !== 'rect')) {
    const r = ph.radius != null ? ph.radius : (part.w / 2);
    c.fillStyle = v.fill || '#8a6a1d'; c.beginPath(); c.arc(part.x, part.y, r, 0, PC_TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(part.x - r * 0.3, part.y - r * 0.3, r * 0.4, 0, PC_TAU); c.fill();
  } else if (part.kind === 'wall') {
    c.translate(part.x, part.y); c.rotate((part.rot || 0) * PC_D2R);
    c.fillStyle = v.fill || '#454f6b'; c.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
    if (v.stroke) { c.strokeStyle = v.stroke; c.lineWidth = v.lineWidth || 1; c.strokeRect(-part.w / 2, -part.h / 2, part.w, part.h); }
  } else if (part.kind === 'curve' || ph.shape === 'arc') {
    const R = ph.radius != null ? ph.radius : Math.min(part.w, part.h) / 2;
    const t = ph.thickness != null ? ph.thickness : 5;
    const a0 = (ph.a0 != null ? ph.a0 : 0) * PC_D2R, a1 = (ph.a1 != null ? ph.a1 : 360) * PC_D2R;
    const rot = (part.rot || 0) * PC_D2R;
    const span = (((a1 - a0) % PC_TAU) + PC_TAU) % PC_TAU || PC_TAU;
    c.strokeStyle = v.stroke || '#7fd4ff'; c.lineWidth = t; c.lineCap = 'round';
    c.beginPath();
    const N = Math.max(10, Math.round(span / 0.05));
    for (let i = 0; i <= N; i++) { const phi = a0 + rot + span * (i / N); const x = part.x + R * Math.sin(phi), y = part.y - R * Math.cos(phi); i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  } else if (part.kind === 'plus' || part.kind === 'mouth' || part.kind === 'hole') {
    c.translate(part.x, part.y); c.rotate((part.rot || 0) * PC_D2R);
    c.fillStyle = v.fill || 'rgba(80,220,120,0.3)'; c.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
    if (v.stroke) { c.strokeStyle = v.stroke; c.lineWidth = v.lineWidth || 1; c.strokeRect(-part.w / 2, -part.h / 2, part.w, part.h); }
    if (v.label) { c.fillStyle = v.stroke || 'rgba(238,241,251,.7)'; c.font = '7px sans-serif'; c.textAlign = 'center'; c.fillText(v.label, 0, -part.h / 2 - 3); }
  } else {
    c.translate(part.x, part.y); c.rotate((part.rot || 0) * PC_D2R);
    c.fillStyle = v.fill || 'rgba(255,255,255,0.1)'; c.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
  }
  c.restore();
}
function drawPcFlipper(c, f) {
  const part = BOARD_PC.parts.find(function (p) { return p.id === f.tag; });
  const v = part && part.visual ? part.visual : {};
  c.save();
  c.globalAlpha = v.opacity != null ? v.opacity : 1;
  c.translate(f.hx, f.hy); c.rotate(f.ang);
  c.fillStyle = v.fill || 'rgba(255,143,90,0.9)'; c.fillRect(0, -f.wid / 2, f.len, f.wid);
  if (v.stroke) { c.strokeStyle = v.stroke; c.lineWidth = v.lineWidth || 1; c.strokeRect(0, -f.wid / 2, f.len, f.wid); }
  c.fillStyle = '#a34d24'; c.beginPath(); c.arc(0, 0, Math.max(2, f.wid * 0.4), 0, PC_TAU); c.fill(); // ヒンジ
  c.restore();
}
function drawPcRotor(c, r, visRot) {
  const part = BOARD_PC.parts.find(function (p) { return p.id === r.tag; });
  const v = part && part.visual ? part.visual : {};
  const rx = r.rx, ry = r.ry;
  c.save(); c.globalAlpha = v.opacity != null ? v.opacity : 1;
  c.save(); c.translate(r.x, r.y); c.rotate(visRot); c.scale(1, ry / rx);
  c.fillStyle = v.fill || 'rgba(255,180,60,0.35)'; c.beginPath(); c.arc(0, 0, rx, 0, PC_TAU); c.fill();
  c.strokeStyle = v.stroke || '#ffb43c'; c.lineWidth = (v.lineWidth || 2) * rx / ry; c.beginPath(); c.arc(0, 0, rx, 0, PC_TAU); c.stroke();
  c.restore();
  const cr = Math.cos(visRot), sr = Math.sin(visRot);
  for (let i = 0; i < r.holes; i++) {
    const th = i * PC_TAU / r.holes;
    const lx = Math.cos(th) * rx * r.holeDist, ly = Math.sin(th) * ry * r.holeDist;
    const sx = r.x + lx * cr - ly * sr, sy = r.y + lx * sr + ly * cr;
    const isStart = r.orange.indexOf(i) >= 0;
    c.fillStyle = isStart ? 'rgba(255,209,102,0.85)' : 'rgba(12,16,38,0.9)';
    c.beginPath(); c.arc(sx, sy, 4, 0, PC_TAU); c.fill();
    if (isStart) { c.strokeStyle = '#ffb43c'; c.lineWidth = 1.5; c.beginPath(); c.arc(sx, sy, 6, 0, PC_TAU); c.stroke(); }
  }
  c.restore();
  if (v.label) { c.fillStyle = 'rgba(207,228,255,.4)'; c.font = '8px sans-serif'; c.textAlign = 'center'; c.fillText(v.label, r.x, r.y + ry + 12); }
}
function easeOutQuad(t) { return t * (2 - t); }


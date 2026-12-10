'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑥-b パチンコ層（実物理 PachinkoPhysics + SAO夜空板 + 出玉トレー）
   view(見た目) / physics(当たり判定) は板 JSON(SAO_BOARD_V2) で分離管理。
   task5 の単位系（実機と同じ遊び方）:
     - 発射 = 物理玉の消費のみ（launchRate 4.2玉/s）。発射そのものは回転を増やさない。
     - 回転 = ヘソ(左) / 電チュー(右) 入賞1回 = 保留1個（最大4・FIFO）。
       保留消化時に 1/33 ロールと演出が走る（消化時間 = effectMs。変動時間が回転の律速）。
       保留満杯時の入賞は無効 → state.pachinko.resOverflow（UI 表示。実機の「玉が溢れる」）。
     - 天井 floor=1500 は「回転」単位。drain/timeout = ハズレ（静粛）。
     - 左打ち中の電チュー(ch)は閉じており跳ね返す（08-pachphys closedLeft）。
     - 右打ち(ST)は電チュー入賞=ST1回転（実機 ST53/70 は回転数）。保留満杯なら発射を停止。
   ════════════════════════════════════════════════════════════════ */
const PC_D2R = Math.PI / 180;
const PC_TAU = Math.PI * 2;
const CG = CONFIG.pachinko.geo;
const BOARD_PC = SAO_BOARD_V2.boards.pachinko;
let PC_PHYS = null;                     // syncGeo → rebuildPcPhys()
let PC_TRAY_TOP = CG.trayTop;           // 出玉トレー帯の上部
let PC_STARS = [];                      // 大画面(夜空)の星(buildPcStars が決定論生成)
// FAIR START 機械式カウンターは state.pachinko.fairCycle（保存対象。実機の機械式カン＝巻戻さない）
// pc.resTimer = 保留消化の残り時間 ms（演出時間が回転の律速）
const pc = { fireAccum: 0, rot: 0, swings: [], fx: null, pops: [], resTimer: 0 }; // 台上玉 = PC_PHYS.balls

/* ── 物理オプション（task6 B: 板を水平ミラー → 左レーン打ち出し）──
   launchX/rightX = 左レーン中心 x=22.5（wk=10 / wj=35 の間）。**左打ち・右打ちとも同じレーン**を使う。
     選択理由: 右打ちだけを電チュー直入れにすると、天井リターン帯(wh/wq)と GO/FAIR の配線が
     右打ちで無経路になり「FAIR 5玉に1玉」の機械構造と切り離される。実機も右打ちは同じ打ち出し口を
     使う（特図2は電チュー側のゲートで受ける）ため、同じレーンへ打ち上げて盤面を流す構成を維持した。
   launchV: レーン bottom(618) から天井リターン帯(≈215)へ登り切る値（板のミラーで不変更）。
   flip: 廃止（FAIR START は state.pachinko.fairCycle の機械式カウンタ。RNGコイン/gateフリッパー不要）
   stallKick: 釘盤帯が狭くなったため最小限へ。実機にない人工的エネルギー注入なので
     [320,640]→[160,300]（钉間で挟まった玉が1ホップで抜け切る程度。帯を横断する大きさではない）
   hesoTarget(隐藏チャネル): 残す。回転体は 2D では「半径44のソリッド円盤」なので、
     当たり穴（1/3）が輪の内部を通して直下 HEART へ落とす経路が物理的に通せない。
     → 08-pachphys.js hitRotor の b.channel 経路（コメント参照）。*/
function pachPhysOpts() { return { g: 9500, ballR: 7, dragC: 0.12,
  launchV: 4200, launchVJit: 100, launchXJit: 2.5, launchX: 26, launchY: 590,
  rightX: 26, rightV: 3800,
  stallKick: [160, 300], maxLife: 25 }; }
function rebuildPcPhys() {
  PC_PHYS = new PachinkoPhysics(BOARD_PC, pachPhysOpts());
  PC_PHYS.rng = rng;                    // ゲームRNG共有(確率は実物理が決定)
  pc.rot = 0; pc.swings.length = 0;
}
function buildPcStars() {
  // 星は CG.screen 全域を埋める（大型LCD化で面積あたり密度を旧 240x52=24星 に揃える）
  const s = CG.screen;
  PC_STARS.length = 0;
  const n = Math.max(24, Math.round(24 * (s.w * s.h) / (240 * 52)));
  for (let i = 0; i < n; i++) PC_STARS.push({ x: s.x + 6 + rng() * (s.w - 12), y: s.y + 5 + rng() * (s.h - 10), r: 0.7 + rng() * 1.2, a: 0.25 + rng() * 0.6 });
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

function isRightSession() { const s = state.pachinko.session; return !!(s && (s.mode === 'sr' || s.mode === 'wou')); }
/* ── 発射1球分の起動（task5: 発射は物理玉の消費だけ。回転・経済は保留消化側）──
   実機: 打ち出し ≈4.15玉/s。玉がヘソ/電チューに入るまで回転は増えない。
   SR/WoU(右打ち)でも発射時は经济ロールしない（電チュー入賞=保留1個で消化）。*/
function launchPachPhys(foreground) {
  const P = CONFIG.pachinko;
  if (!P.enabled || !PC_PHYS) return null;
  const ses = state.pachinko.session;
  if (!P.infiniteBalls) {                                  // デバッグ: infiniteBalls=true なら玉を消費しない
    if (state.resources.smartBall < 1) { state.pachinko.idle = true; return null; } // 投資玉切れ→待機
    state.pachinko.idle = false;
    state.resources.smartBall -= 1;
  } else {
    state.pachinko.idle = false;
  }
  const inSes = isRightSession();
  const b = PC_PHYS.launch(inSes ? 'right' : 'left');
  b.res = { fired: true, mode: inSes ? 'right' : 'left', win: false, floorHit: false, route: 'free',
    rankId: null, payoutBalls: 0, mbGain: {}, scoreGain: 0, tele: [], fxLabel: null, fxKey: null };
  b.fg = foreground;
  // launcherフリッパー演出(エンジンが base+dir*maxA へスイング。update で base へ復帰)
  const lf = PC_PHYS.flippers.find(function (f) { return f.tag === 'launcher'; });
  if (lf) { lf.target = lf.base + lf.dir * lf.maxA; pc.swings.push({ f: lf, t: 0, back: 0.12 }); }
  return b;
}

/* ── 保留（実機 最大4個）──
   ヘソ/プラス(左)・電チュー(右) 入賞 = 保留1個。満杯なら入賞は無効（実機の「玉が溢れる」）。
   消化は FIFO。消化時間は演出時間 effectMs（miss=normal 1600ms）で、変動時間が回転の律速。*/
function pushReserve(via, fg, x, y) {
  const P = CONFIG.pachinko;
  const R = state.pachinko.reserves || (state.pachinko.reserves = []);
  if (R.length >= P.resMax) {                     // 満杯 = 無効入賞（発射は止まらないが無駄玉）
    state.pachinko.resOverflow++;
    if (x != null) pc.pops.push({ x: x, y: y - 14, t: 0, text: '溢れ', color: 'rgba(255,120,120,.75)', size: 10 });
    return false;
  }
  R.push({ via: via, fg: !!fg });
  if (x != null) pc.pops.push({ x: x, y: y - 12, t: 0, text: '保留' + R.length, color: '#7fd4ff', size: 10 });
  return true;
}

/* ── 保留1個の消化 = 1回転の確定（当否ロール + 演出）──
   戻り値 = 次の消化までの時間 ms（miss は effectMs.normal。当選は fxKey 別）*/
function runRotation(en) {
  const P = CONFIG.pachinko, s = state.pachinko.session;
  const e = getPachEcon(en.fg);
  const res = { fired: true, mode: en.via === 'chucker' ? 'right' : 'left', win: false, floorHit: false,
    route: 'heso', rankId: null, payoutBalls: 0, mbGain: {}, scoreGain: 0, tele: [], fxLabel: null, fxKey: null };
  const mult = en.fg ? P.foreground.payoutMult : 1;
  const payDelta = upgradeDelta('pcHitPayout');
  const grant = (balls, type, viaQueue) => {
    const nb = Math.max(1, Math.round(balls * mult));
    res.rankId = P.sessionRank[type];
    grantPachinkoPayout(nb, res.rankId, viaQueue);
    res.payoutBalls += nb;
  };
  state.pachinko.totalRotations++;               // 統計の「回転」= 消化した回転（発射玉数ではない）
  const m0 = snapMb(), sc0 = state.resources.score;
  if (en.via === 'chucker') {                    // 右打ち: 電チュー入賞1回 = ST1回転（実機 ST53/70 は回転数）
    rollPachRight(res, s, e, rng, grant, payDelta);
    finaliseGain(res, m0, sc0);
    if (res.win) setFxFromRes(res, rankById(res.rankId || 'bronze'));
    for (const t of res.tele) pushTele(t.text, t.tier);
    return P.effectMs[res.fxKey] || P.effectMs.normal;
  }
  // 通常時: ヘソ/プラス入賞1回 = 1回転。天井 floor は「回転」単位。
  state.pachinko.rotation++;
  res.floorHit = state.pachinko.rotation >= P.floor;
  if (!res.floorHit && !(rng() < e.hitProb)) return P.effectMs.normal; // 1/33 失敗 = 静粛な外れ変動
  state.pachinko.rotation = 0;
  state.pachinko.totalHits++;
  s.wins++;
  res.win = true;
  applyPachWin(res, e, rng, grant, payDelta);
  finaliseGain(res, m0, sc0);
  setFxFromRes(res, rankById(res.rankId || 'bronze'));
  for (const t of res.tele) pushTele(t.text, t.tier);
  return P.effectMs[res.fxKey] || P.effectMs.normal;
}
function tickReserves(dt) {
  const P = CONFIG.pachinko;
  const R = state.pachinko.reserves;
  if (!R || !R.length) { pc.resTimer = 0; return; } // 保留なし = 次の始動で即変動開始
  pc.resTimer -= dt * 1000;
  while (R.length && pc.resTimer <= 0) {
    const en = R.shift();                          // FIFO
    pc.resTimer += runRotation(en);
  }
}

/* ── 球の死因イベント → 保留投入（経済確定は保留消化側 runRotation）──
   heso / plus(左) / chucker(右) = 始動 → 保留1個。
   go / fair = 通過型 sensor（玉は消えない）。go で FAIR START カウンタを進める。
   左打ち中の電チューは閉じており、エンジン側で跳ね返す（chucker イベント自体が出ない）。*/
function resolvePachEvent(ev) {
  const b = ev.ball, res = b ? b.res : null;
  if (!res) return;
  if (ev.type === 'go') {            // GOスルー通過 = FAIR START カウンタの目
    if (res.mode !== 'left') return; // 右打ち(電チュー)は FAIR ルートを素通り
    const st = state.pachinko;
    st.fairCycle = (st.fairCycle + 1) % 5;         // 0..4 を機械的に進め、4→0 の目で仕分け
    b.rotorRoute = (st.fairCycle === 0);           // 5の倍数目だけ回転体ルートへ確定
    pc.pops.push({ x: ev.x, y: ev.y - 14, t: 0, text: b.rotorRoute ? 'FAIR ROTOR' : ('FAIR ' + (st.fairCycle)), color: b.rotorRoute ? '#ffd166' : 'rgba(207,228,255,.6)', size: 10 });
    return;
  }
  if (ev.type === 'fair') {          // カウンター通過（視覚のみ・配分は go で確定済み）
    if (b.rotorRoute) pc.pops.push({ x: ev.x, y: ev.y + 20, t: 0, text: '→ ROTOR', color: '#ffd166', size: 9 });
    return;
  }
  if (res.mode === 'right') {
    if (ev.type === 'chucker' || ev.type === 'in') {
      pc.pops.push({ x: ev.x, y: Math.max(24, ev.y - 12), t: 0, text: '電チュー', color: '#4cc9f0', size: 11 });
      pushReserve('chucker', b.fg, ev.x, ev.y);
    }
    return;
  }
  if (ev.type === 'heso' || ev.type === 'plus') pushReserve(ev.type, b.fg, ev.x, ev.y);
  // drain / timeout = ハズレ（静粛）。始動ではないので保留にも入らない。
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
    const fires = poisson(P.launchRate, r);
    for (let f = 0; f < fires; f++) {
      if (PC_PHYS.balls.length >= P.maxBalls) break;
      launchPachPhys(false);
    }
    tickReserves(1);                    // 保留消化（bg 1Hz でも演出時間単位で進む）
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
  pc.fireAccum += P.launchRate * dt;
  while (pc.fireAccum >= 1) {
    if (PC_PHYS.balls.length >= P.maxBalls) { pc.fireAccum = 1; break; } // 台上満杯→発射保留
    if (!P.infiniteBalls && state.resources.smartBall < 1) { pc.fireAccum = Math.min(pc.fireAccum, 1); break; } // 玉切れ保持
    // 右打ちで保留が満杯 = 電チューが消化しきれない。実機同様 打ち出しを止めて玉を節約する
    // （止めないと 4.2玉/s が無駄玉になり ST の投資が実機(≈1玉/回転)から大きく外れる）
    if (isRightSession() && (state.pachinko.reserves || []).length >= P.resMax) { pc.fireAccum = 1; break; }
    pc.fireAccum -= 1;
    launchPachPhys(true);
  }
  tickReserves(dt);                     // 保留1個=1回転。消化時間=演出時間(実機で回転の律速)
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
/* ── 筐体内枠（実機のプラ枠）task6 A: 盤の論理サイズ 360x640 は変更せず、描画のみで枠を出す。
   CSS 側(#boardWrap)のカプセル額縁と重ねることで、上下ラウンドした筐体の内側嵌め込みを表現する。
   物理壁 w1..w4 は x 0..8 / 352..360 / y 0..8 / 632..640 なので、枠幅 5 は遊び field を侵食しない。
   ★task6 退行の直接原因（実測・修正済み）: roundRectPath が内部で beginPath() を呼んでいたため、
     外周パスが失われ fill('evenodd') が「内側の四角全体」を枠色で塗り潰していた（＝盤面が真っ暗で
     無描画に見えた。ロジックは動く／console エラーなし）。→ パス開始は呼び出し側の責務に変更。*/
function roundRectPath(c, x, y, w, h, rTop, rBot) {
  c.moveTo(x + rTop, y);
  c.lineTo(x + w - rTop, y); c.quadraticCurveTo(x + w, y, x + w, y + rTop);
  c.lineTo(x + w, y + h - rBot); c.quadraticCurveTo(x + w, y + h, x + w - rBot, y + h);
  c.lineTo(x + rBot, y + h); c.quadraticCurveTo(x, y + h, x, y + h - rBot);
  c.lineTo(x, y + rTop); c.quadraticCurveTo(x, y, x + rTop, y);
  c.closePath();
}
function drawPcCabinetFrame(c, W, H) {
  // 物理轮廓と同一曲率: 弧 kTL/kTR/kBR/kBL = 中心(46,46)(314,46)(314,594)(46,594) R30 thickness8
  //   → 枠の帯は「外側: (4,4,352,632) r34」「内側: (12,12,336,616) r26」の環。CSS 側は形を決めずに角丸だけ寄せる。
  const oX = 4, oY = 4, oW = W - 8, oH = H - 8, oR = 34;
  const iX = 12, iY = 12, iW = W - 24, iH = H - 24, iR = 26;
  c.save();
  const gr = c.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, '#3a4667'); gr.addColorStop(0.5, '#232c47'); gr.addColorStop(1, '#161d31');
  c.beginPath();                             // 外周 + 内周（evenodd で額縁の環のみを塗る）
  roundRectPath(c, oX, oY, oW, oH, oR, oR);
  roundRectPath(c, iX, iY, iW, iH, iR, iR);
  c.fillStyle = gr; c.fill('evenodd');
  c.beginPath();                             // 内側の光るライン（枠の内縁 = 遊び領域の輪郭）
  roundRectPath(c, iX - 0.5, iY - 0.5, iW + 1, iH + 1, iR, iR);
  c.strokeStyle = 'rgba(143,160,200,0.55)'; c.lineWidth = 1; c.stroke();
  c.beginPath();                             // 外側の艶
  roundRectPath(c, oX - 0.5, oY - 0.5, oW + 1, oH + 1, oR, oR);
  c.strokeStyle = 'rgba(255,255,255,0.10)'; c.stroke();
  c.restore();
}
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
  // 大画面(実機の上部大型LCD = 夜空帯)。釘盤より先に描く→釘盤の玉/部品が常に手前。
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
  // 釘盤帯(LCD の下の帯)の地色 + LCD との境界枠
  {
    const ft = CG.fieldTop != null ? CG.fieldTop : (CG.screen.y + CG.screen.h);
    c.fillStyle = 'rgba(30,24,52,0.55)'; c.fillRect(12, ft + 2, W - 24, PC_TRAY_TOP - ft - 4);
    c.strokeStyle = '#7d8fbf'; c.lineWidth = 2; c.strokeRect(12.5, ft + 2.5, W - 25, PC_TRAY_TOP - ft - 5);
    c.strokeStyle = 'rgba(125,143,191,0.35)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(12, ft + 6.5); c.lineTo(W - 12, ft + 6.5); c.stroke();   // LCD 枠との二重線
    c.fillStyle = 'rgba(207,228,255,.45)'; c.font = '700 9px sans-serif'; c.textAlign = 'left';
    c.fillText('釘盤', 18, ft + 14);
  }
  // 発射レーン(左・x=12.5..32.5)内部グロー(inSes=赤)
  c.fillStyle = inSes ? 'rgba(255,120,120,0.16)' : 'rgba(120,130,170,0.05)'; c.fillRect(12.5, 248, 20, 390);
  // 板部品(static)を kind 別で描画。フリッパー・回転体は動的に後で上書き
  for (const part of BOARD_PC.parts) {
    if (part.kind === 'flipper' || part.kind === 'rotor') continue;
    drawPcPart(c, part);
  }
  // 動的: フリッパー(エンジン角)・回転体(視覚回転 pc.rot)
  for (const f of PC_PHYS.flippers) drawPcFlipper(c, f);
  for (const r of PC_PHYS.rotors) drawPcRotor(c, r, pc.rot);
  // 道の目印（task6-B: 発射レーン/射出口/左道/右道/戻り道を見せる。部品ではなく描画のみ）
  c.font = '700 9px sans-serif'; c.textAlign = 'left';
  c.fillStyle = 'rgba(127,212,255,.55)'; c.fillText('発射', 15, 574);
  c.fillStyle = 'rgba(255,209,102,.75)'; c.fillText('射出口', 44, 232);
  c.strokeStyle = 'rgba(255,209,102,.6)'; c.lineWidth = 1;
  c.beginPath(); c.moveTo(34, 236); c.lineTo(52, 236); c.moveTo(48, 232); c.lineTo(52, 236); c.lineTo(48, 240); c.stroke();
  c.fillStyle = inSes ? 'rgba(255,140,140,.85)' : 'rgba(150,160,195,.5)';
  c.fillText(inSes ? '電チュー 開' : '電チュー 閉', 38, 598);
  // 玉(球半径=エンジン ballR。右打ち/チャネル/rotor捕獲=金)
  const br = PC_PHYS.ballR;
  for (const b of PC_PHYS.balls) {
    const gold = (b.mode === 'right' || b.channel || b.rotorIn === 2);
    const g = c.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, Math.max(1, br));
    if (gold) { g.addColorStop(0, '#fff3c4'); g.addColorStop(1, '#e8b934'); }
    else { g.addColorStop(0, '#f8faff'); g.addColorStop(1, '#9aa6cc'); }
    c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, br, 0, PC_TAU); c.fill();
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
  // 玉切れ表示（infiniteBalls デバッグ中は出さない）
  if (!P.infiniteBalls && state.resources.smartBall < 1) {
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
  drawPcCabinetFrame(c, W, H);   // 筐体内枠（最前面。物理 field は侵食しない）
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
    if (ph.passthrough) {
      // 通過型 sensor（GOスルー / FAIR STARTカウンター）= 塞がずに「口」として開く。
      // 塗り潰さない + 明るい破線枠 + 外側ラベル で釘盤の壁钉と区別する。
      c.setLineDash([4, 3]); c.strokeStyle = v.stroke || '#7fd4ff'; c.lineWidth = 2;
      c.strokeRect(-part.w / 2, -part.h / 2, part.w, part.h);
      c.setLineDash([]);
      c.fillStyle = v.stroke || '#7fd4ff';
      c.fillRect(-part.w / 2, -part.h / 2, 6, 3); c.fillRect(part.w / 2 - 6, -part.h / 2, 6, 3); // 口の上下バイト
      c.fillRect(-part.w / 2, part.h / 2 - 3, 6, 3); c.fillRect(part.w / 2 - 6, part.h / 2 - 3, 6, 3);
      c.font = '700 8px sans-serif'; c.textAlign = 'center';
      c.fillText(v.label || '', 0, -part.h / 2 - 4);
    } else {
      c.fillStyle = v.fill || 'rgba(80,220,120,0.3)'; c.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
      if (v.stroke) { c.strokeStyle = v.stroke; c.lineWidth = v.lineWidth || 1; c.strokeRect(-part.w / 2, -part.h / 2, part.w, part.h); }
      if (v.label) { c.fillStyle = v.stroke || 'rgba(238,241,251,.7)'; c.font = '7px sans-serif'; c.textAlign = 'center'; c.fillText(v.label, 0, -part.h / 2 - 3); }
    }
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
  // 穴輪として描く: 円盤を塗り潰さない（中身の詰まった茶色い円盤に見えた対策）。
  // 薄い下地 + 太いリム + 内周 + ハブだけ。穴はこの後 bg 色で抜く。
  c.fillStyle = 'rgba(255,180,60,0.08)'; c.beginPath(); c.arc(0, 0, rx, 0, PC_TAU); c.fill();
  c.strokeStyle = v.stroke || '#ffb43c'; c.lineWidth = (v.lineWidth || 2) + 3;
  c.beginPath(); c.arc(0, 0, rx, 0, PC_TAU); c.stroke();
  c.lineWidth = 1; c.strokeStyle = 'rgba(255,180,60,0.55)';
  c.beginPath(); c.arc(0, 0, rx * r.holeDist - (r.holeR != null ? r.holeR : 6), 0, PC_TAU); c.stroke();
  c.beginPath(); c.arc(0, 0, rx * r.holeDist + (r.holeR != null ? r.holeR : 6), 0, PC_TAU); c.stroke();
  c.fillStyle = 'rgba(12,16,38,0.9)'; c.beginPath(); c.arc(0, 0, 9, 0, PC_TAU); c.fill();
  c.strokeStyle = 'rgba(255,180,60,0.7)'; c.beginPath(); c.arc(0, 0, 9, 0, PC_TAU); c.stroke();
  c.restore();
  const cr = Math.cos(visRot), sr = Math.sin(visRot);
  const hr = r.holeR != null ? r.holeR : 4;      // 穴の実半径(板JSON holeR)。等間隔・等寸の穴輪
  for (let i = 0; i < r.holes; i++) {
    const th = i * PC_TAU / r.holes;
    const lx = Math.cos(th) * rx * r.holeDist, ly = Math.sin(th) * ry * r.holeDist;
    const sx = r.x + lx * cr - ly * sr, sy = r.y + lx * sr + ly * cr;
    const isStart = r.orange.indexOf(i) >= 0;
    c.fillStyle = isStart ? 'rgba(255,209,102,0.85)' : '#161024';   // 穴は bg 色で「抜く」
    c.beginPath(); c.arc(sx, sy, hr * 0.6, 0, PC_TAU); c.fill();
    c.strokeStyle = isStart ? '#ffb43c' : 'rgba(255,180,60,0.5)'; c.lineWidth = isStart ? 1.5 : 1;
    c.beginPath(); c.arc(sx, sy, hr * 0.6, 0, PC_TAU); c.stroke();
    if (isStart) { c.strokeStyle = '#ffb43c'; c.lineWidth = 1; c.beginPath(); c.arc(sx, sy, hr, 0, PC_TAU); c.stroke(); }
  }
  c.restore();
  if (v.label) { c.fillStyle = 'rgba(207,228,255,.4)'; c.font = '8px sans-serif'; c.textAlign = 'center'; c.fillText(v.label, r.x, r.y + ry + 12); }
}
function easeOutQuad(t) { return t * (2 - t); }


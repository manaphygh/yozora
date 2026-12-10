'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑤ バックグラウンド 1Hz 計算（フォアグラウンド非稼働層・オフラインで共用）
      - 進行中の層(activeLayer)は物理演算側が担当 → ここではスキップ
      - ピンボールはバックグラウンドで進行しない（spec）
   ════════════════════════════════════════════════════════════════ */
function tickSmartBall(ticks, r) {
  r = r || rng;
  const e = getSmartEcon();
  let out = 0;
  for (let i = 0; i < ticks; i++) {
    const fires = poisson(e.fireRate, r);
    state.stats.sbFired += fires;
    for (let f = 0; f < fires; f++) {
      // パイプ表から幅加重でサンプリング（台上の物理結果と統計的に一致）
      let x = r(), acc = 0, pipe = null;
      for (const p of CONFIG.smartball.pipes) { acc += p.width; if (x < acc) { pipe = p; break; } }
      if (!pipe) pipe = CONFIG.smartball.pipes[0];
      out += stochasticRound(pipe.out * e.payoutMult, r);
    }
  }
  state.resources.smartBall += out;
  state.stats.sbProduced += out;
}
// 発射1玉分の経済判定（bg 1Hz / fg物理 / オフラインで共用。grant はこの関数が唯一の実装地点）
// e SAO夜空フロー: 通常(HEART 1/33) → LAST FLOOR / CODE:871 / EPILOGUE → SWORD RUSH(ST53) → WoU(ST70)
// 戻り値 { fired, route, win, floorHit, rankId, payoutBalls, fxLabel, fxKey, mbGain, scoreGain, tele }
// route: 'heso' = HEARTチャネルへ / 'free' = 流し。fgでは物理玉の目標ゾーンをこれで決める → 視覚＝統計
function rollPachFire(foreground, r) {
  r = r || rng;
  if (!CONFIG.pachinko.enabled) return null;
  const P = CONFIG.pachinko, s = state.pachinko.session;
  const out = { fired: false, route: 'free', hesoVia: 'center', win: false, floorHit: false, rankId: null, payoutBalls: 0, fxLabel: null, fxKey: null, mbGain: {}, scoreGain: 0, tele: [] };
  if (state.resources.smartBall < 1) { state.pachinko.idle = true; return out; } // 投資玉切れ → 待機
  state.pachinko.idle = false;
  state.resources.smartBall -= 1; // スマボ玉 → パチンコ（投資）
  state.pachinko.totalRotations++;
  out.fired = true;
  const e = getPachEcon(foreground);
  const mult = foreground ? P.foreground.payoutMult : 1; // fg小ボーナス（出玉+10%）
  const m0 = { bronze: state.resources.multiball.bronze, silver: state.resources.multiball.silver, gold: state.resources.multiball.gold, rainbow: state.resources.multiball.rainbow };
  const sc0 = state.resources.score;
  const payDelta = upgradeDelta('pcHitPayout'); // 出玉強化Δ（LT範囲に付与。payout300/payoutRush は getPachEcon 側でΔ込み）
  const grant = (balls, type, viaQueue) => {
    const b = Math.max(1, Math.round(balls * mult));
    const rankId = P.sessionRank[type];
    grantPachinkoPayout(b, rankId, viaQueue);
    out.payoutBalls += b;
    out.rankId = rankId;
  };

  if (s.mode === 'sr' || s.mode === 'wou') {
    rollPachRight(out, s, e, r, grant, payDelta); // 右打ち経済判定を共有関数へ（§⑥-b 定義）
    if (!out.win) return out; // 非当選: 元来の quirk 維持（miss の tele は flush しない）
  } else {
    // ── 通常時（HEARTのみ。右打ちは存在しない = 実機特図1）──
    state.pachinko.rotation++;
    if (state.pachinko.rotation >= P.floor) {
      out.route = 'heso'; out.win = true; out.floorHit = true; out.hesoVia = 'center'; // 天井 = 大当り保証（HEART）
    } else {
      // フェアスタート: 5玉に1玉が回転体 → 1/3でHEART。残りは Plus Start（強化・fg釘読み）
      const fair = r() < P.fair.spinner;
      const viaSpin = fair ? (r() < P.fair.hesoFromSpinner) : false;
      const viaPlus = fair ? false : (r() < e.plusEff);
      out.route = (viaSpin || viaPlus) ? 'heso' : 'free';
      out.hesoVia = 'center';
      out.win = out.route === 'heso' && r() < e.hitProb; // HEART入賞 → 大当り 1/33
      if (out.win) out.tele.push({ text: 'HEART 1/33', tier: 'normal' });
    }
    if (!out.win) return out;
    state.pachinko.rotation = 0;
    state.pachinko.totalHits++;
    s.wins++;
    // 大当りの振り分け（実機: 300-A(SR) 48.5% / 300-B 50% / Epi 1.5%。天井命中時も同一振り分け）
    applyPachWin(out, e, r, grant, payDelta); // 振り分けを共有関数へ（§⑥-b 定義）
  }
  // 倍率玉差分の確定（複数grant対応: m0スナップショットとの差分）
  for (const rk of P.ranks) { const d = state.resources.multiball[rk.id] - m0[rk.id]; if (d > 0) out.mbGain[rk.id] = (out.mbGain[rk.id] || 0) + d; }
  out.scoreGain = state.resources.score - sc0; // スコア増（溢れ換算など）
  // テロップ反映（bg発生は pushTele の active ガードで破棄）
  for (const t of out.tele) pushTele(t.text, t.tier);
  return out;
}
function tickPachinko(ticks, r, foreground) {
  r = r || rng;
  if (!CONFIG.pachinko.enabled) return;
  for (let i = 0; i < ticks; i++) {
    const fires = poisson(CONFIG.pachinko.fireRate, r);
    for (let f = 0; f < fires; f++) rollPachFire(foreground, r);
  }
}
function tickBackground(ticks, activeLayer, foregroundLayer, r) {
  for (let i = 0; i < ticks; i++) {
    if (activeLayer !== 'smartball') tickSmartBall(1, r);
    if (activeLayer !== 'pachinko') { // パチンコ fg(60fps)が前景の時だけ bg は待機（二重発射回避）
      if (activeLayer === null) tickPachinko(1, r, false);   // オフライン8h = 旧 rollPachFire 確率近似（高速パス）
      else tickPachinkoPhys(1, r);                           // 他タブアクティブ = 新実物理 1Hz
    }
    // ピンボールはバックグラウンドで進行しない（spec）
  }
}
// オフライン進行（読み込み時・上限8h）。同一関数を共用料
function runOfflineProgress() {
  const away = (Date.now() - state.ts) / 1000;
  if (away < 5) return null;
  const ticks = Math.min(Math.floor(away), CONFIG.meta.offlineCapSec);
  const before = {
    sb: state.resources.smartBall,
    mb: Object.assign({}, state.resources.multiball),
    score: state.resources.score,
    rot: state.pachinko.totalRotations,
    hits: state.pachinko.totalHits,
  };
  const offRng = makeRng((Date.now() ^ 0x5EED) >>> 0);
  tickBackground(ticks, null, null, offRng);
  return {
    ticks: ticks,
    sb: state.resources.smartBall - before.sb,
    mb: {
      bronze: state.resources.multiball.bronze - before.mb.bronze,
      silver: state.resources.multiball.silver - before.mb.silver,
      gold: state.resources.multiball.gold - before.mb.gold,
      rainbow: state.resources.multiball.rainbow - before.mb.rainbow,
    },
    score: state.resources.score - before.score,
    rot: state.pachinko.totalRotations - before.rot,
    hits: state.pachinko.totalHits - before.hits,
  };
}

/* ── ピンボール用フック（task3: 実体は ⑥-c セクション。薄い委譲を残す） ──
   入力を引数で受ける設計にすることで、将来的なオートフリッパー
   (CONFIG.pinball.autoFlipper) の差し替え可能にする。 */
function updatePinball(dt, input) {
  pinballStep(dt, input);
}
function consumeMultiballInBackground() {
  // TODO: バックグラウンド残機消化用の空実装（spec: ピンボールはbgで進行しない）
}

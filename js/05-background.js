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
/* ── task5: 発射(玉)と回転(保留)の分離 ──
   オフライン/他タブbg も実機と同じ単位で計算する:
     ① 毎秒 launchRate 玉を発射（投資。ここから回転は増えない）
     ② 玉が始動口に入る確率で始動 → 保留1個（最大 resMax。満杯なら resOverflow）
        左打ち = ヘソ+プラス始動率 getPachEcon().hesoProb（物理実測 6.7%+plus と対応）
        右打ち = 電チュー入賞率 P.chuckerProb（実機は右打ちコボシゼロ ≈1）
     ③ 保留消化は 09 の runRotation/tickReserves を共用（消化時間=演出時間 effectMs が律速）
   → 放置時の回転数は毎秒1回転にはならず、保留消化（≤ 1000/effectMs 回転/秒）と始動率で決まる。*/
function launchPachEcon(foreground, r) {
  const P = CONFIG.pachinko;
  if (!P.enabled) return null;
  if (!P.infiniteBalls && state.resources.smartBall < 1) { state.pachinko.idle = true; return null; } // 投資玉切れ → 待機
  const right = isRightSession();
  if (right && (state.pachinko.reserves || []).length >= P.resMax) return { fired: false, started: false }; // 電チュー満杯 → 打ち出し停止（玉節約）
  state.pachinko.idle = false;
  if (!P.infiniteBalls) state.resources.smartBall -= 1;    // スマボ玉 → パチンコ（投資）。産出側の数値は変更しない
  const e = getPachEcon(foreground);
  const startProb = right ? P.chuckerProb : e.hesoProb;
  const via = right ? 'chucker' : 'heso';
  const started = r() < startProb;
  if (started) pushReserve(via, foreground, null, null);
  return { fired: true, started: started, via: started ? via : null };
}
// 保留1個分の経済確定（＝1回転）。fg 物理と同一の runRotation を呼ぶだけの互換ラッパ。
function rollPachRotation(foreground, via, r) {
  if (!CONFIG.pachinko.enabled) return null;
  return runRotation({ via: via || 'heso', fg: !!foreground });
}
// 互換（__game / 旧テスト）: 1玉発射 → 始動すれば即消化して結果を返す。
function rollPachFire(foreground, r) {
  r = r || rng;
  const lk = launchPachEcon(foreground, r);
  if (!lk) return null;
  const R = state.pachinko.reserves;
  if (!lk.started || !R || !R.length) return { fired: true, started: false, win: false, route: 'free', payoutBalls: 0 };
  const en = R.shift();
  pc.resTimer += runRotation(en);
  return { fired: true, started: true, via: en.via, win: state.pachinko.totalHits >= 0, route: en.via };
}
function tickPachinko(ticks, r, foreground) {
  r = r || rng;
  if (!CONFIG.pachinko.enabled) return;
  for (let i = 0; i < ticks; i++) {
    const fires = poisson(CONFIG.pachinko.launchRate, r);
    for (let f = 0; f < fires; f++) launchPachEcon(foreground, r); // 玉の投資（回転は増えない）
    tickReserves(1);                                              // 保留消化（演出時間が律速）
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

'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑧ メインループ・入力・保存
   ════════════════════════════════════════════════════════════════ */
let gameTime = 0, tickCarry = 0, lastFrame = 0, lastSaveAt = 0;

function frame(now) {
  let dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (dt > 2) dt = 2; // 非表示復帰時はオフライン計算（ts差）で補完
  if (dt < 0) dt = 0;
  gameTime += dt;
  state.stats.playTime += dt;
  telex.active = (activeLayer === 'pachinko');
  syncTele(dt);
  LAYERS[activeLayer].update(dt, input);
  tickCarry += dt;
  const n = Math.floor(tickCarry);
  if (n > 0) {
    tickCarry -= n;
    tickBackground(n, activeLayer, activeLayer);
    updateUi();
    if (gameTime - lastSaveAt > 5) { lastSaveAt = gameTime; save(); }
  }
  LAYERS[activeLayer].render();
  renderTelex();
  requestAnimationFrame(frame);
}

function resizeCanvas() {
  if (!canvas) return;
  // task6: #boardWrap に枠パディング（カプセル額縁）を入れたため、**親の rect ではなく canvas 自身の
  // CSS 幅**（= 親のコンテンツ幅）でスケールを取る。こうすると boardH*scale の高さも元の比率のままになり、
  // pointerdown の (ev.clientX-rect.left)/rect.width*boardW は枠の分だけズレない（同一 rect を使う）。
  const w = canvas.getBoundingClientRect().width || canvas.parentElement.getBoundingClientRect().width;
  const scale = w / PHYS.boardW;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(PHYS.boardW * scale * dpr));
  canvas.height = Math.max(1, Math.round(PHYS.boardH * scale * dpr));
  canvas.style.height = (PHYS.boardH * scale) + 'px';
  viewScale = scale * dpr;
}

function initDom() {
  canvas = document.getElementById('gameCanvas');
  ctx = canvas.getContext('2d');
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  // タブ
  document.querySelectorAll('#tabs button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const layer = btn.dataset.layer;
      if (!LAYERS[layer] || !LAYERS[layer].unlocked) {
        toast(layer === 'pachinko' ? 'パチンコ台は task2 で実装予定です' : 'ピンボール台は task3 で実装予定です');
        return;
      }
      activeLayer = layer;
      document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.layer === layer); });
      document.getElementById('fireHint').style.display = 'block';
      document.getElementById('fireHint').textContent = layer === 'pachinko' ? '約4.2玉/秒で自動発射（回転はヘソ/電チュー入賞で増える・保留4個）・タップで演出スキップ'
        : layer === 'pinball' ? '中央タップで発射・左右タップ（左/右ボタン）でフリッパー' : 'タップで玉を発射（無料）';
      const pp = document.getElementById('pbPanel');
      if (pp) pp.style.display = layer === 'pinball' ? 'block' : 'none';
      updateUi();
    });
  });
  // ボードタップ（PC/スマホ共通）: スマボ=発射 / ピンボール=フリッパー / パチンコ=演出スキップ
  canvas.addEventListener('pointerdown', function (ev) {
    const rect = canvas.getBoundingClientRect();
    const lx = (ev.clientX - rect.left) / Math.max(1, rect.width) * PHYS.boardW;
    boardTap(lx);
  });
  canvas.addEventListener('pointerup', function () { input.left = false; input.right = false; });
  canvas.addEventListener('pointercancel', function () { input.left = false; input.right = false; });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a') input.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd') input.right = true;
    if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') && !e.repeat && activeLayer === 'pinball') launchPinball();
  });
  window.addEventListener('keyup', function (e) {
    if (e.key === 'ArrowLeft' || e.key === 'a') input.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd') input.right = false;
  });
  // 非表示／閉じる時に保存、復帰時にオフライン分を補完（rAFはhidden中に止まるため）
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { save(); return; }
    const off = runOfflineProgress();
    if (off && (off.sb > 0 || off.score > 0 || off.mb.bronze + off.mb.silver + off.mb.gold + off.mb.rainbow > 0)) showOfflineModal(off);
    updateUi();
  });
  window.addEventListener('beforeunload', save);
}

function showOfflineModal(d) {
  const body = document.getElementById('offBody');
  const cap = CONFIG.meta.offlineCapSec;
  const lines = [];
  if (d.sb) lines.push('スマートボール玉 <b>' + fmt(d.sb) + '</b> 玉');
  const mbParts = [];
  for (const r of CONFIG.pachinko.ranks) if (d.mb[r.id] > 0) mbParts.push(r.label + '×' + d.mb[r.id]);
  if (mbParts.length) lines.push('倍率玉 ' + mbParts.join(' '));
  if (d.score) lines.push('スコア +' + fmt(d.score));
  lines.push('<span class="muted">パチンコ ' + fmt(d.rot) + ' 回転（当たり ' + fmt(d.hits) + ' 回）</span>');
  if (d.ticks >= cap) lines.push('<span class="muted">上限 8 時間で計算しました</span>');
  body.innerHTML = (lines.length ? lines.join('<br>') : '特に変化なし') ;
  const ov = document.getElementById('overlay');
  ov.style.display = 'flex';
  document.getElementById('offClose').onclick = function () { ov.style.display = 'none'; };
}

function boot() {
  initDom();
  syncGeo(); // CONFIG → 台上の初回同期（初期値なので挙動不変）
  const loaded = loadSave();
  if (loaded) {
    state = loaded;
    const off = runOfflineProgress();
    if (off && (off.sb > 0 || off.score > 0 || off.mb.bronze + off.mb.silver + off.mb.gold + off.mb.rainbow > 0)) showOfflineModal(off);
    toast('セーブデータを読み込みました');
  } else {
    toast('新規スタート（初期 ' + CONFIG.meta.startup.smartBall + ' 玉）');
  }
  if (state.pinball && state.pinball.current) state.pinball.current = null; // 孤児プレイのガード（セーブはcurrent保持しない）
  telexEl = document.getElementById('telex');
  buildUpgradePanel();
  buildPbPanel();
  updateUi();
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}

/* テストフック（検証のみ。ゲームロジックは使用しない） */
globalThis.__game = {
  get state() { return state; },
  get config() { return CONFIG; },
  rebuild: syncGeo, // 配列系ジオメトリを CONFIG から再構築（スカラー系は即反映）
  get activeLayer() { return activeLayer; },
  setLayer: function (l) { if (LAYERS[l] && LAYERS[l].unlocked) activeLayer = l; },
  get pc() { return pc; },
  get phys() { return PC_PHYS; },
  get board() { return BOARD_PC; },
  get pb() { return pb; },
  rollPachFire: rollPachFire,
  rollPachRotation: rollPachRotation,
  launchPachEcon: launchPachEcon,
  pushReserve: pushReserve,
  runRotation: runRotation,
  tickReserves: tickReserves,
  rollPachRight: rollPachRight,
  applyPachWin: applyPachWin,
  launchPachPhys: launchPachPhys,
  resolvePachEvent: resolvePachEvent,
  tickPachinkoPhys: tickPachinkoPhys,
  pachinkoUpdate: pachinkoUpdate,
  pachinkoRender: pachinkoRender,
  get pachinko() { return state.pachinko; },
  getPachEcon: getPachEcon,
  grantPachinkoPayout: grantPachinkoPayout,
  pushTele: pushTele,
  syncTele: syncTele,
  renderTelex: renderTelex,
  get telex() { return telex; },
  get telexEl() { return telexEl; },
  boardTap: boardTap,
  launchPinball: launchPinball,
  updatePinball: updatePinball,
  setRng: function (s) { rng = makeRng(s >>> 0); },
  save: save,
  runOfflineProgress: runOfflineProgress,
};

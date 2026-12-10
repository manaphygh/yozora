'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑦ 層（タブ）と UI
   ════════════════════════════════════════════════════════════════ */
let activeLayer = 'smartball';
const input = { left: false, right: false };

// ボードタップ（PC/スマホ共通）: スマボ=発射 / ピンボール=フリッパー / パチンコ=演出スキップ
function boardTap(lx) {
  if (activeLayer === 'smartball') smartballFire(true);
  else if (activeLayer === 'pinball') {
    if (lx < PG.tapFlip.left) { input.left = true; input.right = false; }
    else if (lx > PG.tapFlip.right) { input.left = false; input.right = true; }
    else launchPinball(); // 中央タップ=発射（左右タップ=フリッパー）
  }
  else if (activeLayer === 'pachinko' && pc.fx) { pc.fx = null; pc.resTimer = 0; } // 当たり演出をスキップ（保留消化も次へ）
}

function renderPlaceholder(title, sub) {
  return function () {
    const c = ctx;
    c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    c.fillStyle = '#10142a';
    c.fillRect(0, 0, PHYS.boardW, PHYS.boardH);
    c.fillStyle = '#eef1fb';
    c.font = 'bold 30px sans-serif';
    c.textAlign = 'center';
    c.fillText(title, PHYS.boardW / 2, PHYS.boardH / 2 - 16);
    c.fillStyle = '#98a0c3';
    c.font = '14px sans-serif';
    c.fillText(sub, PHYS.boardW / 2, PHYS.boardH / 2 + 16);
  };
}
const LAYERS = {
  smartball: { name: 'スマートボール', unlocked: true, update: function (dt) { smartballUpdate(dt); }, render: function () { smartballRender(); } },
  pachinko: { name: 'パチンコ', unlocked: true, update: function (dt, input) { pachinkoUpdate(dt, input); }, render: function () { pachinkoRender(); } },
  pinball: { name: 'ピンボール', unlocked: true, update: updatePinball, render: pinballRender },
};

let toastTimer = 0;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.style.opacity = 0; }, 1800);
}

/* 強化パネル（smartBall通貨の非hiddenノード。task3でピンボール終了時にscoreノード同様の導線追加） */
function upgValueText(id) {
  const u = CONFIG.upgrades[id];
  const lv = upgLevel(id);
  if (id === 'sbFire') { const c = clamp(CONFIG.smartball.baseFireRate + lv * 0.5, 0, CONFIG.smartball.fireRateCap); const n = clamp(CONFIG.smartball.baseFireRate + (lv + 1) * 0.5, 0, CONFIG.smartball.fireRateCap); return c.toFixed(1) + ' → ' + n.toFixed(1) + ' 玉/s'; }
  if (id === 'sbPipe') { const base = CONFIG.smartball.pipes.reduce(function (a, p) { return a + p.width * p.out; }, 0); const c = base * clamp(CONFIG.smartball.basePayoutMult + lv * 0.1, 0, CONFIG.smartball.payoutMultCap); const n = base * clamp(CONFIG.smartball.basePayoutMult + (lv + 1) * 0.1, 0, CONFIG.smartball.payoutMultCap); return '平均払い ' + c.toFixed(2) + ' → ' + n.toFixed(2) + ' 玉'; }
  if (id === 'pcHeso') { const P = CONFIG.pachinko; const f = P.fair.spinner * P.fair.hesoFromSpinner; const c = (f + (1 - P.fair.spinner) * clamp(P.plus.prob + lv * 0.002, 0, 1)) * 100; const n = (f + (1 - P.fair.spinner) * clamp(P.plus.prob + (lv + 1) * 0.002, 0, 1)) * 100; return 'HEART入賞 ' + c.toFixed(2) + '% → ' + n.toFixed(2) + '%（fg釘読み +0.5%）'; }
  if (id === 'pcRight') { const P = CONFIG.pachinko; const c = clamp(P.rush.rightProb + lv * 0.001, 0, 1) * 100; const n = clamp(P.rush.rightProb + (lv + 1) * 0.001, 0, 1) * 100; return '右当選 ' + c.toFixed(2) + '% → ' + n.toFixed(2) + '%（1/' + (100 / c).toFixed(1) + ' → 1/' + (100 / n).toFixed(1) + '）'; }
  if (id === 'pcPayout') { const P = CONFIG.pachinko; return '当たり出玉 ' + (P.payout.lastFloor + lv * 50) + ' / ' + (P.payout.rush + lv * 50) + ' → ' + (P.payout.lastFloor + (lv + 1) * 50) + ' / ' + (P.payout.rush + (lv + 1) * 50) + ' 玉'; }
  if (id === 'pcContinue') { const P = CONFIG.pachinko; return 'ST継続 SR ' + ((P.rush.continue + lv * 0.05) * 100).toFixed(0) + '% → ' + ((P.rush.continue + (lv + 1) * 0.05) * 100).toFixed(0) + '% / WoU ' + ((P.wou.continue + lv * 0.05) * 100).toFixed(0) + '% → ' + ((P.wou.continue + (lv + 1) * 0.05) * 100).toFixed(0) + '%'; }
  if (id === 'pcWill') { const P = CONFIG.pachinko; const c = (P.rush.willBlade.fire + lv * 0.05) * (P.rush.willBlade.win + lv * 0.05) * 100; const n = (P.rush.willBlade.fire + (lv + 1) * 0.05) * (P.rush.willBlade.win + (lv + 1) * 0.05) * 100; return '決意の刃成功 ' + c.toFixed(1) + '% → ' + n.toFixed(1) + '%'; }
  if (id === 'pcDrive') { const P = CONFIG.pachinko; return 'SWORD DRIVE ' + ((P.wou.swordDrive + lv * 0.05) * 100).toFixed(0) + '% → ' + ((P.wou.swordDrive + (lv + 1) * 0.05) * 100).toFixed(0) + '%'; }
  if (id === 'pcConvert') { const P = CONFIG.pachinko; const c = Math.max(P.convertNeedMin, P.convertNeed - lv * 10); const n = Math.max(P.convertNeedMin, P.convertNeed - (lv + 1) * 10); return '変換 ' + c + ' → ' + n + ' 玉/個'; }
  if (id === 'pbMult') return '期待スコア +' + (lv * 5).toFixed(0) + '% → +' + ((lv + 1) * 5).toFixed(0) + '%';
  return '';
}
function buildUpgradePanel() {
  const list = document.getElementById('upgList');
  if (!list) return;
  list.innerHTML = '';
  for (const id in CONFIG.upgrades) {
    const u = CONFIG.upgrades[id];
    if (u.hidden || u.currency !== 'smartBall') continue;
    const row = document.createElement('div');
    row.className = 'upg';
    const info = document.createElement('div');
    info.className = 'info';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = u.name;
    const lv = document.createElement('span');
    lv.className = 'lv';
    lv.id = 'upg-lv-' + id;
    lv.textContent = 'Lv.' + upgLevel(id) + '/' + u.maxLevel;
    name.appendChild(lv);
    const desc = document.createElement('div');
    desc.className = 'desc';
    desc.id = 'upg-desc-' + id;
    desc.textContent = upgValueText(id);
    info.appendChild(name);
    info.appendChild(desc);
    row.appendChild(info);
    if (upgLevel(id) >= u.maxLevel) {
      const mx = document.createElement('div');
      mx.className = 'maxed';
      mx.textContent = 'MAX';
      row.appendChild(mx);
    } else {
      const btn = document.createElement('button');
      btn.id = 'upg-btn-' + id;
      btn.textContent = fmt(upgCost(id)) + ' 玉';
      btn.disabled = state.resources.smartBall < upgCost(id);
      (function (uid) { btn.addEventListener('click', function () { if (buyUpgrade(uid)) { refreshUpgradePanel(); toast(uid === 'sbFire' || uid === 'sbPipe' ? '強化した！' : 'パチンコを強化した！'); } }); })(id);
      row.appendChild(btn);
    }
    list.appendChild(row);
  }
}
function refreshUpgradePanel() {
  for (const id in CONFIG.upgrades) {
    const u = CONFIG.upgrades[id];
    if (u.hidden || u.currency !== 'smartBall') continue;
    const lvEl = document.getElementById('upg-lv-' + id);
    if (lvEl) lvEl.textContent = 'Lv.' + upgLevel(id) + '/' + u.maxLevel;
    const dEl = document.getElementById('upg-desc-' + id);
    if (dEl) dEl.textContent = upgValueText(id);
    const btn = document.getElementById('upg-btn-' + id);
    if (btn && upgLevel(id) < u.maxLevel) {
      btn.textContent = fmt(upgCost(id)) + ' 玉';
      btn.disabled = state.resources.smartBall < upgCost(id);
    }
  }
}

/* 1Hz UI更新 */
function updateUi() {
  const e = getSmartEcon();
  const pool = document.getElementById('poolNum');
  // 発射テスト用デバッグ: infiniteBalls=true のときは残数を出さない（∞）。state には手を入れないので save は壊れない
  if (pool) pool.textContent = CONFIG.pachinko.infiniteBalls ? '∞' : fmt(state.resources.smartBall);
  const rate = document.getElementById('poolRate');
  if (rate) rate.textContent = '+' + e.prodRate.toFixed(1) + '/s';
  const ts = document.getElementById('totalScore');
  if (ts) ts.innerHTML = 'スコア <b>' + fmt(state.resources.totalScore) + '</b>';
  // 倍率玉チップ
  const chips = document.getElementById('mbChips');
  if (chips) {
    chips.innerHTML = '';
    for (const r of CONFIG.pachinko.ranks) {
      const n = state.resources.multiball[r.id];
      if (n <= 0) continue;
      const c = document.createElement('span');
      c.className = 'chip c-' + r.id;
      c.innerHTML = r.label + '×' + n;
      chips.appendChild(c);
    }
  }
  // バックグラウンド条
  const l1 = document.getElementById('bgLine1');
  if (l1) l1.textContent = (CONFIG.pachinko.infiniteBalls ? '●∞玉（発射テスト: 消費なし）'
    : '●' + fmt(state.resources.smartBall) + '玉') + '  +' + e.prodRate.toFixed(1) + '/s';
  const l2 = document.getElementById('bgLine2');
  if (l2) {
    const P = CONFIG.pachinko;
    const ses = state.pachinko.session;
    const q = queueTotal();
    const rot = Math.min(state.pachinko.rotation, P.floor);
    const rv = (state.pachinko.reserves || []).length;
    const resv = '  保留 ' + rv + '/' + P.resMax + (state.pachinko.resOverflow > 0 ? ' <span class="idle">溢れ' + fmt(state.pachinko.resOverflow) + '</span>' : '');
    if (ses && (ses.mode === 'sr' || ses.mode === 'wou')) {
      l2.innerHTML = (ses.mode === 'sr' ? 'SWORD RUSH' : 'W O U') + ' ST' + ses.st + ' 当選' + ses.wins + resv + '  出玉 ' + fmt(q) + (state.pachinko.idle ? ' <span class="idle">（玉切れ）</span>' : '');
    } else {
      l2.innerHTML = state.pachinko.idle
        ? '回転 ' + rot + '/' + P.floor + resv + ' <span class="idle">（玉切れ）</span>'
        : '回転 ' + rot + '/' + P.floor + resv + '  出玉 ' + fmt(q);
    }
  }
  const l3 = document.getElementById('bgLine3');
  if (l3) {
    const cur = state.pinball.current;
    if (cur && pb.ball) {
      l3.textContent = 'プレイ中 ' + rankById(cur.rankId).label + '玉 ' + fmt(cur.score) + 'pt ×' + cur.mult.toFixed(2);
    } else {
      const m = state.resources.multiball;
      const parts = [];
      for (const r of CONFIG.pachinko.ranks) if (m[r.id] > 0) parts.push(r.label + '×' + m[r.id]);
      l3.textContent = parts.length
        ? '残機 ' + parts.join(' ') + '  bonus ×' + getPinballMult(totalMultiball()).toFixed(2)
        : '残機 なし（パチンコで稼げます）';
    }
  }
  updatePbPanel();
  refreshUpgradePanel();
}

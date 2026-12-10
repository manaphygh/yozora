'use strict';

/* ════════════════════════════════════════════════════════════════
   ③ 状態管理（保存データ構造）
   ════════════════════════════════════════════════════════════════ */
function newSaveState() {
  return {
    v: CONFIG.meta.saveVersion,
    ts: Date.now(),
    resources: {
      smartBall: CONFIG.meta.startup.smartBall, // スマボ玉（パチンコ投資用）
      score: 0,          // 使用可能スコア（ピンボール強化の通貨）
      totalScore: 0,     // 生涯スコア（統計）
      multiball: { bronze: 0, silver: 0, gold: 0, rainbow: 0 }, // 倍率玉＝ピンボール残機
    },
    pachinko: {
      rotation: 0,       // 当選からの回転数（天井用・通常時のみ。ST中は凍結）＝ヘソ/電チュー 入賞回数（玉数ではない）
      session: { mode: 'normal', st: 0, wins: 0 }, // e SAO夜空セッション: normal | sr | wou（st=ST残り回転、wins=セッション内大当り数）
      queue: [],         // [{b:玉数, r:ランクid}] 出玉の FIFO キュー（虹LTのみ。ランク混在防止）
      // ── task5: 実機の保留（最大4個）と FAIR START 機械式カウンタ（保存対象）──
      reserves: [],      // [{via:'heso'|'plus'|'chucker', fg:bool}] FIFO 消化。満杯時の入賞は resOverflow へ
      resOverflow: 0,    // 保留4個超過で無効になった入賞回数（UI 表示。実機の「玉が溢れる」相当）
      fairCycle: 0,      // GO を通った玉の機械式カウンタ 0..4。5の倍数目だけ回転体ルート（巻戻さない）
      totalRotations: 0, // 消化した回転数（保留消化単位。発射玉数ではない）
      totalHits: 0,
      idle: false,       // 玉切れで待機中か（UI表示用）
    },
    pinball: {
      plays: 0,          // 消化した残機数
      current: null,     // プレイ中データ（task3実装）
    },
    upgrades: {},        // { id: level }
    stats: {
      playTime: 0,
      sbFired: 0,
      sbProduced: 0,
      mbGained: { bronze: 0, silver: 0, gold: 0, rainbow: 0 },
      mbOverflow: { bronze: 0, silver: 0, gold: 0, rainbow: 0 },
    },
  };
}
let state = newSaveState();

function deepMerge(base, extra) {
  for (const k in base) {
    if (extra[k] === undefined) continue;
    if (typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k]) &&
        typeof extra[k] === 'object' && extra[k] !== null) {
      deepMerge(base[k], extra[k]);
    } else {
      base[k] = extra[k];
    }
  }
  return base;
}
function loadSave() {
  try {
    const raw = localStorage.getItem(CONFIG.meta.saveKey);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return null;
    if (d.v !== CONFIG.meta.saveVersion) {
      // バージョン差は deepMerge で吸収（v2→v3: SAO夜空化で shape 変更なし。旧セーブの欠落キーは newSaveState のデフォルトで補完）
      const fresh = newSaveState();
      deepMerge(fresh, d);
      fresh.v = CONFIG.meta.saveVersion;
      return fresh;
    }
    return d;
  } catch (e) { return null; }
}
let saveFlashTimer = 0;
function save() {
  state.ts = Date.now();
  // ピンボールプレイ中データは非永続 → 保存時にストリップ（リロード=そのプレイのみ喪失。bank済みスコアは保持）
  const cur = state.pinball ? state.pinball.current : null;
  if (state.pinball) state.pinball.current = null;
  try {
    const json = JSON.stringify(state);
    if (state.pinball) state.pinball.current = cur;
    localStorage.setItem(CONFIG.meta.saveKey, json);
  } catch (e) { if (state.pinball) state.pinball.current = cur; /* 容量等 */ }
  if (document) {
    const el = document.getElementById('saveFlash');
    if (el) { el.style.opacity = 1; clearTimeout(saveFlashTimer); saveFlashTimer = setTimeout(function () { el.style.opacity = 0; }, 900); }
  }
}

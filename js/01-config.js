'use strict';
/* ════════════════════════════════════════════════════════════════
   ① CONFIG — 全調整ノブの単一データソース（task2以降で config.js へ分離可）
   ════════════════════════════════════════════════════════════════ */
const CONFIG = {
  meta: {
    title: 'インクリスマパチピンボール',
    saveKey: 'incrementalPachinPinball_v1',
    saveVersion: 4,
    tickHz: 1,                 // バックグラウンド処理の周波数
    offlineCapSec: 8 * 3600,   // オフライン進行上限 8時間
    startup: { smartBall: 60 },// 新規データ初期所持（パチンコ投資バッファ用。打ち出しは毎秒1玉で消費されるため）
  },

  // 共有物理定数（3台共用。PHYS getter 経由で参照 → コンソールで変更すると物理に即反映）
  physics: {
    boardW: 450, boardH: 720,          // 台サイズ（論理px。task8: 胶囊盤は 450x720。板JSONの w/h と必ず一致させる）
    ballR: 9, pegR: 8,                 // 玉半径 / 釘半径
    gravity: 1500,                     // 重力 px/s²
    pegRest: 0.55, wallRest: 0.5,      // 反発係数（釘 / 外壁）
    airDrag: 0.9992,                   // 空気抵抗（1/120s 当りに適用）
    pegJitter: 10,                     // 釘バウンドの乱流（スマボ/パチ共用。ピンは12 = pinball.geo）
    dragRefFps: 120,                   // 空気抵抗の基準フレームレート
    subStep: 0.008, maxSubSteps: 8,    // 物理積分の固定サブステップ
    stall: { yBelow: 130, speedBelow: 25, after: 2, kickVx: 130, kickVy: 60 }, // 滞留対策（スマボ/パチ。ピンは pinball.geo 独自）
    spawn: { y: 26, vy: 60, aimTime: 0.85, jitter: 8, clampX: 18 }, // 発射（スマボ/パチが共有）
  },

  smartball: {
    baseFireRate: 1.0,         // 打ち出し 玉/秒
    fireRateCap: 8.0,          // 発射速度の上限
    basePayoutMult: 1.0,       // 平均払い出し倍率（パイプ期待値 1.0玉 × この倍率）
    payoutMultCap: 3.0,
    maxBalls: 12,              // 台上の最大玉数（超過時は発射保留＝スロットル）
    // 底面のパイプ表: width=幅比率, out=払い出し玉数。期待値 = Σ(width×out) = 1.0
    pipes: [
      { id: 'waste', width: 0.06, out: 0, label: '',     color: '#3a1220' },
      { id: 'miss',  width: 0.34, out: 0, label: 'MISS', color: '#232a45' },
      { id: 'one',   width: 0.40, out: 1, label: '×1',   color: '#0f3d33' },
      { id: 'three', width: 0.20, out: 3, label: '×3',   color: '#4a3a10' },
    ],
    // 台レイアウト（見た目専用: 経済は pipes 表サンプリングで独立 → rawExpect再キャリブ不要）
    geo: {
      pegs: { rows: [150, 225, 300], cols: 5, x0: 52.5, spacing: 87.5, offset: 43.75, margin: 32.5 }, // x は 450x720 準拠（旧360幅の1.25倍）
      pipeTop: 490,
      resolveY: 555,                   // 玉の消滅ライン（y - ballR > resolveY）
      maxLife: 15,
      topRest: 0.3,                    // 天板反発
      pop: { y: 552, rise: 28, life: 1, clamp: 24 }, // 払い出しポップ
      manualCooldown: 0.35,            // 手動発射クールダウン
    },
  },

  pachinko: {
    enabled: true,             // false にするとスマートボール玉を消費しない（デバッグ用）
    // ══ 実機の投資構造（task5: 発射と回転の分離）══════════════════════════
    // launchRate = 打ち出し 玉/秒（実機 ≈4.15玉/s = 約250玉/分）。玉は物理を流れるだけで、
    //   それ自体は回転を増やさない。回転 = ヘソ(左)/電チュー(右) 入賞1回 = 保留1個。
    // resMax = 保留上限（実機 4個）。満杯時の入賞は無効（玉を溢れさせる）→ resOverflow に計上。
    // 保留消化の律速 = effectMs（normal 1600ms）。消化時に当否ロールと演出が走る。
    launchRate: 4.2,
    resMax: 4,
    // デバッグフラグ（task6）: true で発射は玉を消費せず残数チェックもしない。
    //   状態(state)ではなく設定側に置く → state.resources.smartBall に Infinity を入れず save は壊れない。
    //   産出側（スマートボール層）・オフライン経済の数値は変えない。
    infiniteBalls: true,
    // ═ e SAO アリシゼーション 夜空（京楽・実機構造を継承。確率は本ゲームテンポへ再キャリブ）══
    // 実機: 通常時1/199.9・フェアスタート(5玉に1玉が回転体→1/3ヘソ)・右打ち1/51.6・
    //       300-A(SRへ)48.5% / 300-B 50% / 3000〜9000(Epilogue)1.5%・SR ST53・WoU ST70・天井なし。
    // 本ゲーム（ユーザー承認済みの方針）:
    //   テンポ B: 構造は実機風、当選確率は初当たり≈8分(≈480回転)へ再調整（実機だと35〜50分）
    //   倍率玉 A: セッション種別でランク化（LAST FLOOR=銅 / SR=銀 / WoU=金 / LT=虹）
    //   天井: 実機は天井なしだが配分保証として floor を維持（8hオフライン上限との整合）
    fair: {
      spinner: 0.2,            // フェアスタート回転体率（実機 5玉に1玉）
      hesoFromSpinner: 0.33,   // 回転体のヘソ入賞率（実機 1/3）→ 実効 1/15
    },
    plus: { prob: 0.012 },     // Plus Start アシスト（実機より太め=テンポ補正）
    chuckerProb: 0.92,         // 右打ち中の電チュー入賞率（実機は右打ちコボシゼロ≈全玉入賞。オフライン側の始動率）
    baseHesoProb: 0.066,       // ヘソ(HEART)入賞率（実機実効 1/15）。fair/plus の乗算効果込みの目安
    hesoProbCap: 0.20,         // HEART入賞率の上限（pcHeso強化・fg釘読み込み）
    baseHitProb: 1 / 33,       // ヘソ入賞時の大当り率（実機 1/199.9 → 8分テンポダイヤ: 1/15×1/33≈1/500/玉 → 初当たり≈8.3分）
    hitProbCap: 0.06,
    battleWin: 0.473,          // LAST FLOOR BATTLE 勝利率 → SWORD RUSH（実機48.5%≈47.3+1.5）
    battleWinCap: 0.70,
    winSplit: {                // 大当りの振り分け（実機: 300-A 48.5 / 300-B 50 / Epilogue 1.5）
      epilogue: 0.015,         // EPILOGUE（LT=虹）。バト勝率から差し引き
      lastFloor: 0.485,        // LAST FLOOR（銅）
      code871: 0.5,            // CODE:871（銅）
    },
    payout: {
      lastFloor: 300,          // 実機 2R≈300（実機比16枚 = 本ゲーム出玉100=5個換算に等しい値）
      code871: 300,
      rush: 1500,              // SWORD RUSH / WoU の右打ち当選（実機 10R≈1500）
      epilogueRange: [1500, 4500],   // EPILOGUE LT（実機 3000〜9000 → 本ゲームテンポで引き下げ）
      swordDriveRange: [1500, 7500], // WoU の SWORD DRIVE LT（実機 1500〜7500+α、3000以上が9割超）
    },
    rush: {
      st: 53,                  // SWORD RUSH 回転数（実機 ST53）
      rightProb: 1 / 51.6,     // 右打ち当選率（実機値。8分ダイヤは hitProb 側で補正済み）
      continue: 0.65,          // ST継続率（実機公式値。振分け表との矛盾時は公式値優先）
      willBlade: { fire: 0.55, win: 0.4, decide: 0.65 }, // 決意の刃: 発生55%×成功40%→WoU / 決戦65%→EPILOGUE(LT)
    },
    wou: {
      st: 70,                  // WOU 回転数（実機 ST70）
      rightProb: 1 / 51.6,
      continue: 0.75,          // ST継続率（実機公式値）
      swordDrive: 0.4,         // SWORD DRIVE 発生率（実機約40% = 虹LT）
      driveMin: 0.10,
    },
    sessionRank: {             // セッション種別 → 倍率玉ランク（方針A: 連荘数方式は全廃）
      lastFloor: 'bronze', code871: 'bronze', sr: 'silver', wou: 'gold',
      epilogue: 'rainbow', swordDrive: 'rainbow',
    },
    floor: 1500,               // 天井「回転」数（=ヘソ入賞回数。玉数ではない。実機は天井なし。配分保証として維持）
    returnRateCap: 3.0,        // 還元率の上限（実機≈101%だが成長経路として余裕を持たせた値）
    convertNeed: 500,          // 出玉500 = 倍率玉1個（実機 10R=3個に整合: 1500/500=3。スロット53個の飽和抑制）
    convertNeedMin: 200,       // 強化で200まで低下
    foreground: {              // フォアグラウンドで打つと小ボーナス（task2使用）
      payoutMult: 1.10,
      startProbBonus: 0.005,
    },
    effectMs: { normal: 1600, rush: 2600, big: 3400 }, // 保留1個の消化時間＝1回転の演出時間（normal=LF/871 / rush=SR・WoU右 / big=EPI・SWORD DRIVE。タップでスキップ可）
    renderBallCap: 200,        // 出玉トレー描画の玉数上限（超過分は ×N 表示）
    maxBalls: 24,              // 台上の最大玉数（超過時に発射保留＝セーフティ）
    ranks: [                   // min/max（連荘数方式）は廃止 → セッション種別から付与（sessionRank 参照）
      { id: 'bronze',  label: '銅', mult: 1,  color: '#cd7f32' },
      { id: 'silver',  label: '銀', mult: 3,  color: '#c8d0e0' },
      { id: 'gold',    label: '金', mult: 10, color: '#ffd700' },
      { id: 'rainbow', label: '虹', mult: 30, color: '#b28dff' },
    ],
    // 台レイアウト（実機風: 下中央発射 → 上中央 FAIR START回転体 → 直下 HEART。視覚のみ・経済=rollPachFire確率。
    // guide/lip・2口dest を大きく変えると「見た目=統計」の収束が変わるので、変更後は必ず smoke-test-sao.js §8/§14(flight) で検証）
    // 台レイアウト（実機風: 下中央発射 → 上 FAIR START回転体 → 直下 HEART。実物理 PachinkoPhysics + SAO夜空板が経済を駆動。
    // guide/lip・2口dest は実機構造で表現 → 座標は板 JSON(SAO_BOARD_V2) 管理。見た目変更は __game で検証）
    geo: {
      // task7: 上部の大型LCDを撤去。上端は胶囊弧に沿ったリターン帯（玉の通り道）なので
      //        screen / fieldTop は廃止（盤全体の地色は単一。上部=道・中部=釘盤・下部=戻り/アウト）。
      trayTop: 704,              // 出玉トレー帯 = 胶囊の下部弧の直下（盤端 712..720 と重なる薄帯）
      tray: { margin: 60, bandH: 16, dots: { cols: 24, dx: 6.8, ox: 112, oy: 6, rowH: 8, r: 2.2, maxRow: 12 } },
      pop: { rise: 26, life: 1.1 },
    },
  },

  pinball: {
    baseScorePerBall: 3000,    // 銅玉1個あたり期待スコア（銀=×3、金=×10、虹=×30）
    stockBonusPer: 0.01,       // 基礎倍率 +1% / 残機1個
    stockBonusCap: 0.30,       // ストック消化ボーナス上限 +30%
    slots: { bronze: 30, silver: 15, gold: 5, rainbow: 3 },
    overflowPerMult: 300,      // 仮置き：スロット超過分 = 300pt × ランク倍率 としてスコア換算（プレイ期待値の約1/10）
    scorePerLevel: 0.05,       // スコア強化ノードごとの期待スコア +5%（足し算）
    perGate: 2,                // 生ポイント: ゲート入賞
    perPeg: 1,                 // 生ポイント: 釘ヒット
    perSling: 10,              // 生ポイント: スリングポップ
    perSaver: 50,              // 生ポイント: セーバーが玉を戻した時
    rawExpect: 241,            // キャリブレーション: 手動フリッパーあり(そこそこ上達・プレイ90s)の期待生ポイント実測値。1プレイスコア = Σraw × (baseScorePerBall/rawExpect) × 倍率 → 上達プレイ≒3000pt、放置≒700pt
    playMaxLifeSec: 90,        // 安全弁: プレイ90秒超で強制失玉
    flipSpeed: 13,             // フリッパー回転速度 rad/s（手動のみ・難度は固定 = spec）
    autoFlipper: {             // 将来の自動操作用（spec: 現状OFF・非公開）
      enabled: false,
      efficiency: 0.3,
    },
    ballSaver: {               // ボールセーバー（数秒だけ玉を戻す）
      enabled: true,
      durationSec: 5,
      maxPerPlay: 1,
    },
    // 台レイアウト（実物理: フリッパー/釘/スリング/ゲートが期待スコアに影響 → 変更後は rawExpect 再キャリブ必須）
    // ★x 座標は 450x720 準拠（旧 360x720 から x を 1.25 倍。パチンコ盤と同一比率に合わせた）
    geo: {
      pegs: { rows: [250, 295, 340, 385, 430, 475], cols: 5, x0: 52.5, spacing: 87.5, offset: 43.75, margin: 32.5 },
      channel: { x0: 212.5, x1: 237.5, top: 26, bottom: 532 }, // 発射チャネル（チャネル内釘は装飾・非衝突）
      enterY: 430, enterPad: 4,        // launching → メインフィールド入口判定
      pocket: { y: 572, x0: 187.5, x1: 262.5, centerDepth: 60 }, // ギャター線 + 中央ドレインの描画深さ
      drainY: 20,                      // 中央ドレイン = boardH + drainY（画面外落下）
      airDrag: 0.9995, maxSpeed: 2200,
      top: { y: 35, rest: 0.42, vxDamp: 0.5 }, // 天板
      pegJitter: 12, pegCd: 0.15,
      gates: [ { x: 140, y: 440 }, { x: 225, y: 440 }, { x: 310, y: 440 } ],
      gate: { sensor: 6, cd: 0.15 },
      slings: [ { x: 75, y: 505, r: 22 }, { x: 375, y: 505, r: 22 } ],
      sling: { rest: 1.6, boost: 420, cd: 0.25 },
      flip: {
        len: 75, r: 8, restitution: 0.35, upThresh: 0.35,
        flippers: [                      // 角度は度（コード側でラジアン変換）
          { x: 160, y: 548, rest: 30, active: -14 },
          { x: 290, y: 548, rest: 150, active: 194 },
        ],
      },
      saverKick: { vyK: 0.6, vyAdd: 180, vxK: 0.6, vxAdd: 60 }, // セーバー回収のブースト
      stall: { yBelow: 130, yAbove: 580, speedBelow: 40, after: 2, kickVx: 140, kickVxVar: 120, kickVy: 120, kickVyVar: 100 }, // 滞留対策（フィールド域）
      launch: { yOff: 8, vx: 6, vy: 1600, vyVar: 60 }, // プランジャー発射
      tapFlip: { left: 200, right: 250 }, // タップ領域（左 < left / 右 > right / 中央=発射）
      pop: { rise: 26, life: 1, clamp: 22 },
      endFx: 1.4,                        // プレイ終了演出の時間（秒）
    },
  },

  upgrades: {
    // 効果はすべて足し算（乗算の重なりによる暴走を避ける方針）
    sbFire:    { layer:'smartball', currency:'smartBall', name:'打ち出し速度', baseCost:40,  growth:1.5, maxLevel:12, effects:{ sbFireRate: 0.5 } },
    sbPipe:    { layer:'smartball', currency:'smartBall', name:'パイプ補強',   baseCost:100, growth:1.6, maxLevel:20, effects:{ sbPayoutMult: 0.1 } },
    // SAO夜空系（実機構造への再マッピング）
    pcHeso:    { layer:'pachinko',  currency:'smartBall', name:'HEART釘読み',    baseCost:120, growth:1.55, maxLevel:15, effects:{ pcHesoProb: 0.002 } },
    pcRight:   { layer:'pachinko',  currency:'smartBall', name:'右釘読み',       baseCost:150, growth:1.6,  maxLevel:10, effects:{ pcRightProb: 0.001 } },
    pcPayout:  { layer:'pachinko',  currency:'smartBall', name:'出玉強化',       baseCost:200, growth:1.7,  maxLevel:10, effects:{ pcHitPayout: 50 } },
    pcContinue:{ layer:'pachinko',  currency:'smartBall', name:'RUSH継続強化',   baseCost:250, growth:1.8,  maxLevel:6,  effects:{ pcContinueProb: 0.05 } },
    pcWill:    { layer:'pachinko',  currency:'smartBall', name:'決意の刃強化',   baseCost:300, growth:1.8,  maxLevel:4,  effects:{ pcWillProb: 0.05 } },
    pcDrive:   { layer:'pachinko',  currency:'smartBall', name:'SWORD DRIVE強化', baseCost:350, growth:1.8, maxLevel:6,  effects:{ pcDriveProb: 0.05 } },
    pcConvert: { layer:'pachinko',  currency:'smartBall', name:'変換強化',       baseCost:400, growth:1.8,  maxLevel:20, effects:{ pcConvertReduce: 10 } },
    pbMult:    { layer:'pinball',   currency:'score',     name:'スコア倍率',     baseCost:1000, growth:1.5, maxLevel:50, effects:{ pbScoreMult: 0.05 } },
    // オートフリッパー解放ノード（spec: hidden で後から追加する構造）
    pbAutoFlip:{ layer:'pinball',   currency:'score',     hidden:true, name:'オートフリッパー解放', baseCost:1e7, growth:1, maxLevel:1, effects:{} },
  },
};

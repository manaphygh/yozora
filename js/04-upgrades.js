'use strict';

/* ════════════════════════════════════════════════════════════════
   ④ 強化（足し算効果の集計・購入）
   ════════════════════════════════════════════════════════════════ */
function upgLevel(id) { return state.upgrades[id] || 0; }
function upgradeDelta(key) {
  let d = 0;
  for (const id in CONFIG.upgrades) {
    const u = CONFIG.upgrades[id];
    const e = u.effects && u.effects[key];
    if (e) d += upgLevel(id) * e;
  }
  return d;
}
function upgCost(id) {
  const u = CONFIG.upgrades[id];
  return Math.round(u.baseCost * Math.pow(u.growth, upgLevel(id)));
}
function buyUpgrade(id) {
  const u = CONFIG.upgrades[id];
  if (!u || u.hidden) return false;
  if (upgLevel(id) >= u.maxLevel) return false;
  const cost = upgCost(id);
  const wallet = u.currency === 'smartBall' ? state.resources.smartBall
               : u.currency === 'score' ? state.resources.score : 0;
  if (wallet < cost) return false;
  if (u.currency === 'smartBall') state.resources.smartBall -= cost;
  else if (u.currency === 'score') state.resources.score -= cost;
  state.upgrades[id] = upgLevel(id) + 1;
  save();
  return true;
}

/* 導出経済値（各層の現在の性能） */
function getSmartEcon() {
  const S = CONFIG.smartball;
  const fireRate = clamp(S.baseFireRate + upgradeDelta('sbFireRate'), 0, S.fireRateCap);
  const payoutMult = clamp(S.basePayoutMult + upgradeDelta('sbPayoutMult'), 0, S.payoutMultCap);
  const baseAvg = S.pipes.reduce(function (a, p) { return a + p.width * p.out; }, 0);
  return { fireRate: fireRate, payoutMult: payoutMult, avgPayout: baseAvg * payoutMult, prodRate: fireRate * baseAvg * payoutMult };
}
function getPachEcon(foreground) {
  const P = CONFIG.pachinko;
  // [HEART入賞] フェア回転体(1/5→1/3) + Plus Start。pcHeso強化・fg釘読みは Plus 側に乗算（実機の機構に対応）
  const plusEff = clamp(P.plus.prob + upgradeDelta('pcHesoProb') + (foreground ? P.foreground.startProbBonus : 0), 0, 1);
  const hesoProb = clamp(P.fair.spinner * P.fair.hesoFromSpinner + (1 - P.fair.spinner) * plusEff, 0, P.hesoProbCap);
  const hitProb = clamp(P.baseHitProb, 0, P.hitProbCap); // 1/33 = 8分テンポダイヤ（固定。実機1/199.9だと初当たり35〜50分になるため再キャリブ）
  const battleWin = clamp(P.battleWin, 0, P.battleWinCap);
  const rightProb = clamp(P.rush.rightProb + (foreground ? P.foreground.startProbBonus : 0) + upgradeDelta('pcRightProb'), 0, 1);
  const srContinue = clamp(P.rush.continue + upgradeDelta('pcContinueProb'), 0, 0.98);
  const wouContinue = clamp(P.wou.continue + upgradeDelta('pcContinueProb'), 0, 0.98);
  const willFire = clamp(P.rush.willBlade.fire + upgradeDelta('pcWillProb'), 0, 1);
  const willWin = clamp(P.rush.willBlade.win + upgradeDelta('pcWillProb'), 0, 1);
  const swordDrive = clamp(P.wou.swordDrive + upgradeDelta('pcDriveProb'), 0, 1);
  const payout300 = P.payout.lastFloor + upgradeDelta('pcHitPayout');
  const payoutRush = P.payout.rush + upgradeDelta('pcHitPayout');
  // perRotation = 「発射玉1発あたり」の大当り率（= 始動率 hesoProb × 大当り率 hitProb）。
  //   注意: 本ゲームの「1回転」は ヘソ/電チュー 入賞1回（保留1個）で、発射玉1本ではない。
  //   玉→回転の換算は launchRate(4.2玉/s) × hesoProb で決まり、回転の律速は保留消化(effectMs)。
  const perRotation = hesoProb * hitProb; // 発射玉1発あたり大当り率（通常時・玉1回転あたりではない）
  // ── 還元率（表示用）: 実機構造の期待値を閉形式で評価（初期 bg≈2.3 球/球・fg≈2.9）。
  //    倍率玉の生産はセッション構造(直接付与)で決まり、スロット溢れ→スコア→pbMult幾何コストで
  //    自己制限されるため、出玉の自動スケールは行わない（実機値 300/1500/LT を維持）。cap は表示の天井のみ。
  const epi = (P.payout.epilogueRange[0] + P.payout.epilogueRange[1]) / 2 + upgradeDelta('pcHitPayout');
  const lo = P.payout.swordDriveRange[0], hi = P.payout.swordDriveRange[1], mid = 3000;
  const drive = (1 - P.wou.driveMin) * (mid + hi) / 2 + P.wou.driveMin * (lo + mid) / 2 + upgradeDelta('pcHitPayout');
  // 閉形式セッション期待値（rollPachFire の分岐構造と一致）:
  //   STセッション = 「ブロック」(最長 st 回転: 各回転 w=rightProb で当選、不落で st 減少、当選でブロック終了+st リセット)
  //   当選後に確率 c で次のブロックへ継続、そうでない場合はセッション終了。
  //   E[フェーズ回転数] = S / ((1-c) + c·d^st)  [S=(1-d^st)/w = ブロックあたり期待回転数, d=1-w] → E[勝利数] = ×w
  const dR = 1 - rightProb;
  const S53 = (1 - Math.pow(dR, P.rush.st)) / rightProb;
  const S70 = (1 - Math.pow(dR, P.wou.st)) / rightProb;
  // SR 当選後: 決意の刃 — 発生55%×(成功40%→WoU / 失敗65%→EPI終了)。残りのみが SR 継続ブロックへ
  const pSrNext = (1 - willFire + willFire * (1 - willWin) * (1 - P.rush.willBlade.decide)) * srContinue;
  const srWins = (S53 / ((1 - pSrNext) + pSrNext * Math.pow(dR, P.rush.st))) * rightProb;
  const wouWins = (S70 / ((1 - wouContinue) + wouContinue * Math.pow(dR, P.wou.st))) * rightProb;
  // SRフェーズが WoU に到達する確率 / SR 勝利あたりの EPI 付与確率（=決意の刃 EPI 決戦）
  const pWouFromSr = (1 - Math.pow(dR, P.rush.st)) * willFire * willWin / (1 - (1 - Math.pow(dR, P.rush.st)) * pSrNext);
  const pEpiSR = willFire * (1 - willWin) * P.rush.willBlade.decide;
  const eWou = wouWins * (payoutRush + swordDrive * drive);
  const eSr = srWins * (payoutRush + pEpiSR * epi) + pWouFromSr * eWou;
  // 大当りの振り分け（実機）: EPILOGUE は終端付与(SRなし) / LAST FLOOR は battleWin 確率で SR 継続 / CODE:871 は終了
  const hitExp = P.winSplit.epilogue * epi
    + P.winSplit.lastFloor * (payout300 + battleWin * eSr)
    + P.winSplit.code871 * payout300;
  // 天井寄与: floor「回転」(=ヘソ/電チュー入賞回数)到達で大当り保証。1回転の外れ率 (1-hitProb) で評価
  const pFloor = Math.pow(1 - hitProb, P.floor - 1) / P.floor;
  const rr = (perRotation + pFloor) * hitExp;
  return {
    plusEff: plusEff, hesoProb: hesoProb, hitProb: hitProb, battleWin: battleWin,
    rightProb: rightProb, srContinue: srContinue, wouContinue: wouContinue,
    willFire: willFire, willWin: willWin, swordDrive: swordDrive,
    payout300: payout300, payoutRush: payoutRush, perRotation: perRotation,
    returnRate: Math.min(rr, P.returnRateCap), rawReturn: rr,
  };
}
function getConvertNeed() {
  const P = CONFIG.pachinko;
  return Math.max(P.convertNeedMin, P.convertNeed - upgradeDelta('pcConvertReduce'));
}
function getPinballMult(totalReserve) {
  const Pb = CONFIG.pinball;
  const stock = clamp(totalReserve * Pb.stockBonusPer, 0, Pb.stockBonusCap);
  return (1 + stock) * (1 + upgradeDelta('pbScoreMult'));
}

/* 倍率玉（スロット上限 + 超過はスコア換算） */
function totalMultiball() {
  const m = state.resources.multiball;
  return m.bronze + m.silver + m.gold + m.rainbow;
}
function addMultiball(rankId) {
  const m = state.resources.multiball;
  const cap = CONFIG.pinball.slots[rankId] || 0;
  if (m[rankId] < cap) {
    m[rankId]++;
    state.stats.mbGained[rankId]++;
  } else {
    const pts = Math.round(CONFIG.pinball.overflowPerMult * rankById(rankId).mult);
    state.resources.score += pts;
    state.resources.totalScore += pts;
    state.stats.mbOverflow[rankId]++;
  }
}
function queueTotal() {
  let t = 0;
  for (const e of state.pachinko.queue) t += e.b;
  return t;
}
function grantPachinkoPayout(balls, rankId, viaQueue) {
  const q = state.pachinko.queue;
  if (viaQueue) {
    // LT（EPILOGUE / SWORD DRIVE）= キューへ蓄積 → convertNeed ごとに虹へ変換（FIFO）
    q.push({ b: balls, r: rankId });
    while (queueTotal() >= getConvertNeed() && q.length > 0) {
      const useRank = q[0].r; // 変換時のランクはキュー先頭（v1レガシーの混合キューに対応）
      let take = getConvertNeed();
      while (take > 0 && q.length > 0) {
        const head = q[0];
        if (head.b >= take) { head.b -= take; take = 0; if (head.b <= 0) q.shift(); }
        else { take -= head.b; q.shift(); }
      }
      if (take === 0) addMultiball(useRank);
    }
  } else {
    // 300/1500バッチ = 直接変換（出玉÷convertNeedで個数。max(1)保証=最強化 need200 でも 300玉=1個を維持）
    const n = Math.max(1, Math.round(balls / getConvertNeed()));
    for (let i = 0; i < n; i++) addMultiball(rankId);
  }
}

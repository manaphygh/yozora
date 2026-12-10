'use strict';

/* ════════════════════════════════════════════════════════════════
   ② RNG・サンプリング
   ════════════════════════════════════════════════════════════════ */
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = makeRng((Date.now() ^ 0xA5F1C3) >>> 0);

// ポアソン乱数（Knuth法。λが大きい時は正規近似）
function poisson(lambda, r) {
  r = r || rng;
  if (lambda <= 0) return 0;
  if (lambda > 30) {
    const u1 = Math.max(r(), 1e-9), u2 = r();
    const g = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(0, Math.round(lambda + g * Math.sqrt(lambda)));
  }
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L && k < 100);
  return Math.min(k - 1, Math.ceil(lambda * 6 + 10));
}
// 確率的丸め: 3.4 → 3(60%) / 4(40%)
function stochasticRound(x, r) {
  r = r || rng;
  const f = Math.floor(x);
  return f + (r() < x - f ? 1 : 0);
}
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function stochasticRange(lo, hi, r) { r = r || rng; return lo + Math.round(r() * (hi - lo)); } // [lo,hi]乱数（LT出玉範囲用）
function fmt(n) { return Math.floor(n).toLocaleString('ja-JP'); }
function rankById(id) {
  for (const r of CONFIG.pachinko.ranks) if (r.id === id) return r;
  return CONFIG.pachinko.ranks[0];
}

'use strict';

/* ════════════════════════════════════════════════════════════════
   ⑥-d ジオメトリ同期（CONFIG → 台上）
   スカラー・オブジェクト参照はライブ反映（PHYS getter / let 参照）。
   配列系（PEGS, pipeZones, PB_GATES, flippers…）はこの rebuild で反映。
   boot で初回呼出（=初期値なので見た目不変）+ __game.rebuild() で公開。
   ════════════════════════════════════════════════════════════════ */
function syncGeo() {
  PIPE_TOP = SG.pipeTop;
  buildPegs(); buildPipes();
  PC_TRAY_TOP = CG.trayTop;
  rebuildPcPhys();   // task7: 上部LCD廃止 → buildPcStars は削除（星は描かない）
  PB_CHANNEL = PG.channel; PB_ENTER_Y = PG.enterY;
  PB_POCKET_Y = PG.pocket.y; PB_POCKET_X0 = PG.pocket.x0; PB_POCKET_X1 = PG.pocket.x1; PB_POCKET_CD = PG.pocket.centerDepth;
  PB_DRAIN_Y = PHYS.boardH + PG.drainY; FLIP_LEN = PG.flip.len; FLIP_R = PG.flip.r;
  buildPegsPb();
  PB_GATES = PG.gates; PB_SLINGS = PG.slings;
  PB_SEGS_CHANNEL = buildPbSegs();
  syncFlippers();
  if (canvas) resizeCanvas(); // boardW/H 変更対応
}

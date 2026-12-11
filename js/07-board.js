// board data — 実機「e SAO アリシゼーション 夜空」再現 (task7: スタジアム=胶囊 盤 + 上部LCD撤去)
// 枠形状（task7: 盤そのものの形を胶囊にする。360x720、R/W=168/360=0.467、平坦部24px）
//   弧(中心線 fw=8 の帯): kT1/kT2 = 中心(180,180) R168 t8, a270-360 / a0-90
//                        kB1/kB2 = 中心(180,540) R168 t8, a90-180 / a180-270
//   直壁: w1 左 x=12 y180..540 / w2 右 x=348 y180..540（上下は弧で閉じる）
//         + 裏受け w3 y=4 / w4 y=716（弧が玉を外側へ退避させたとき枠内に留めるための受け。盤端の死蔵域を作らない）
//   リターン帯内側レール: kD1/kD2 = 中心(180,180) R118 t6（上端弧と同心 → 幅29の帯が一周道になる）
//   弧は各90°に分割（同一円の連続弧なので接線は途切れない。継ぎ目=盤頂/盤底の正上/真正下）
//
// 玉筋（5本の道 / 論理 360x720）
//   [1 発射レーン] launcher(28,594 の発射フリッパー)で打ち出された玉が、左舷の直壁 w1(x=12) と
//                  wj(x=42) の間の幅~23 レールを y594 → y200 まで上る（発射点は 28,520）。
//                  上がり損ないは dq(28,570) で戻り、レーン底へ落ちる
//   [2 射出口]     レール上端で wg(34,178 rot-45 の跳ね上げ板)に当たり、上端弧 kT1/kT2 に沿って右へ回る
//                  （玉中心は盤頂 y≈25 まで上がる）。kD2 の終端(294,149) でリターン帯を離れ、
//                  wq(285,185 rot-20) の傾床で左下へ落ち、go(268,238 136x64 盤面入口ゲート) へ。
//                  render 側に「射出口」の目印と矢印（09-pachinko.js）
//   [3 左打ちの道] go(268,238 GO通過) → fair(188,290 FAIR START) → 5玉に1玉だけ
//                  rotor(180,355 R44) 捕捉 → 1/3 で mc HEARTヘソ(180,443 / wa,wb が案内)
//                  残り4玉は plus(70,355) または釘盤を経由して [5 戻り道]
//   [4 右打ちの道] 釘盤を抜けた玉が rgL(272,575 rot+18)/rgR(320,575 rot-18) の導き壁で
//                  ch 電チュー(296,620) へ。左打ち中は closedLeft で閉 → 口で跳ね返る
//   [5 戻り道]     入賞しなかった玉は下部弧 kB1/kB2 に沿って下に集まり do(105,640) / dn(185,655) で出る
//                  （両アウト口は下部弧 R164 の内側に収める。枠を跨いだ口にすると玉が枠外へ逃げる）
// このファイルが真実のソース。data/board.json は tools/sync-board.ps1 で同一内容に生成する。
// 生成: tools/stadium-board.py（釘は旧盤の水平ミラー x'=360-x, y'=y+45。除去: 0 本）
const SAO_BOARD_V2 = {
  "version": 1,
  "tool": "sao-v2-builder/3-stadium",
  "active": "pachinko",
  "boards": {
    "pachinko": {
      "name": "sao-yozora-v6-stadium",
      "w": 360,
      "h": 720,
      "parts": [
        {"id": "kT1", "kind": "curve", "x": 180, "y": 180, "w": 336, "h": 336, "rot": 0, "visual": {"fill": "none", "stroke": "#8fa0c8", "lineWidth": 2, "opacity": 1, "label": ""}, "physics": {"shape": "arc", "radius": 168, "thickness": 8, "a0": 270, "a1": 360, "restitution": 0.35, "active": true, "keepInner": true}},
        {"id": "kT2", "kind": "curve", "x": 180, "y": 180, "w": 336, "h": 336, "rot": 0, "visual": {"fill": "none", "stroke": "#8fa0c8", "lineWidth": 2, "opacity": 1, "label": ""}, "physics": {"shape": "arc", "radius": 168, "thickness": 8, "a0": 0, "a1": 90, "restitution": 0.35, "active": true, "keepInner": true}},
        {"id": "kB1", "kind": "curve", "x": 180, "y": 540, "w": 336, "h": 336, "rot": 0, "visual": {"fill": "none", "stroke": "#8fa0c8", "lineWidth": 2, "opacity": 1, "label": ""}, "physics": {"shape": "arc", "radius": 168, "thickness": 8, "a0": 90, "a1": 180, "restitution": 0.35, "active": true, "keepInner": true}},
        {"id": "kB2", "kind": "curve", "x": 180, "y": 540, "w": 336, "h": 336, "rot": 0, "visual": {"fill": "none", "stroke": "#8fa0c8", "lineWidth": 2, "opacity": 1, "label": ""}, "physics": {"shape": "arc", "radius": 168, "thickness": 8, "a0": 180, "a1": 270, "restitution": 0.35, "active": true, "keepInner": true}},
        {"id": "w1", "kind": "wall", "x": 12, "y": 360, "w": 8, "h": 360, "rot": 0, "visual": {"fill": "#454f6b", "stroke": "#8fa0c8", "lineWidth": 1, "opacity": 1, "label": "Frame"}, "physics": {"shape": "rect", "w": 8, "h": 360, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "w2", "kind": "wall", "x": 348, "y": 360, "w": 8, "h": 360, "rot": 0, "visual": {"fill": "#454f6b", "stroke": "#8fa0c8", "lineWidth": 1, "opacity": 1, "label": "Frame"}, "physics": {"shape": "rect", "w": 8, "h": 360, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "kD1", "kind": "curve", "x": 180, "y": 180, "w": 236, "h": 236, "rot": 0, "visual": {"fill": "none", "stroke": "#6f86ad", "lineWidth": 2, "opacity": 1, "label": ""}, "physics": {"shape": "arc", "radius": 118, "thickness": 6, "a0": 285, "a1": 360, "restitution": 0.35, "active": true, "keepInner": false}},
        {"id": "kD2", "kind": "curve", "x": 180, "y": 180, "w": 236, "h": 236, "rot": 0, "visual": {"fill": "none", "stroke": "#6f86ad", "lineWidth": 2, "opacity": 1, "label": ""}, "physics": {"shape": "arc", "radius": 118, "thickness": 6, "a0": 0, "a1": 75, "restitution": 0.35, "active": true, "keepInner": false}},
        {"id": "wj", "kind": "wall", "x": 42, "y": 390, "w": 5, "h": 380, "rot": 0, "visual": {"fill": "#454f6b", "stroke": "#8fa0c8", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 5, "h": 380, "restitution": 0.15, "sensor": false, "active": true}},
        {"id": "launcher", "kind": "flipper", "x": 28, "y": 594, "w": 18, "h": 4, "rot": 0, "visual": {"fill": "rgba(255,143,90,0.7)", "stroke": "#a34d24", "lineWidth": 1, "opacity": 1, "label": "LAUNCH"}, "physics": {"shape": "rect", "length": 18, "height": 4, "pivot": 0.5, "baseAngle": 0, "maxAngle": 60, "dir": -1, "state": 0, "restitution": 0.5, "oneway": null, "maxRate": 14, "active": true}},
        {"id": "dq", "kind": "hole", "x": 28, "y": 570, "w": 18, "h": 16, "rot": 0, "visual": {"fill": "rgba(20,20,30,0.7)", "stroke": "#333", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 18, "h": 16, "drainTag": "drain", "sensor": true, "active": true}},
        {"id": "wg", "kind": "wall", "x": 34, "y": 178, "w": 52, "h": 5, "rot": -45, "visual": {"fill": "#6f86ad", "stroke": "#8fa0c8", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 52, "h": 5, "restitution": 0.5, "sensor": false, "active": true}},
        {"id": "wq", "kind": "wall", "x": 285, "y": 185, "w": 100, "h": 6, "rot": -20, "visual": {"fill": "#5a6c8a", "stroke": "#8fa0c8", "lineWidth": 1, "opacity": 1, "label": "EXIT floor"}, "physics": {"shape": "rect", "w": 100, "h": 6, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "go", "kind": "mouth", "x": 268, "y": 238, "w": 136, "h": 64, "rot": 0, "visual": {"fill": "rgba(127,212,255,0.22)", "stroke": "#7fd4ff", "lineWidth": 2, "opacity": 1, "label": "GO"}, "physics": {"shape": "rect", "w": 136, "h": 64, "sensor": true, "active": true, "startTag": "go", "passthrough": true}},
        {"id": "fair", "kind": "mouth", "x": 188, "y": 290, "w": 46, "h": 16, "rot": 0, "visual": {"fill": "rgba(255,209,102,0.30)", "stroke": "#ffd166", "lineWidth": 1, "opacity": 1, "label": "FAIR"}, "physics": {"shape": "rect", "w": 46, "h": 16, "sensor": true, "active": true, "startTag": "fair", "passthrough": true}},
        {"id": "rotor", "kind": "rotor", "x": 180, "y": 355, "w": 88, "h": 88, "rot": 0, "visual": {"fill": "rgba(255,180,60,0.30)", "stroke": "#ffb43c", "lineWidth": 2, "opacity": 1, "label": "ROTOR"}, "physics": {"shape": "ellipse", "rx": 44, "ry": 44, "holes": 8, "orange": [0, 3, 5], "holeR": 8, "holeDist": 0.85, "slotW": 20, "slotTop": 40, "pOrange": 0.3333333333333333, "omega": 9, "fric": 0.35, "restitution": 0.3, "active": true}},
        {"id": "mc", "kind": "mouth", "x": 180, "y": 443, "w": 24, "h": 22, "rot": 0, "visual": {"fill": "rgba(80,220,120,0.45)", "stroke": "#3fae66", "lineWidth": 1, "opacity": 1, "label": "HEART"}, "physics": {"shape": "rect", "w": 24, "h": 22, "sensor": true, "active": true, "startTag": "heso"}},
        {"id": "wa", "kind": "wall", "x": 152, "y": 415, "w": 4, "h": 34, "rot": -10, "visual": {"fill": "#4f5a78", "stroke": "rgba(0,0,0,0)", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 4, "h": 34, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "wb", "kind": "wall", "x": 208, "y": 415, "w": 4, "h": 34, "rot": 10, "visual": {"fill": "#4f5a78", "stroke": "rgba(0,0,0,0)", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 4, "h": 34, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "plus", "kind": "plus", "x": 70, "y": 355, "w": 20, "h": 12, "rot": 0, "visual": {"fill": "rgba(150,120,255,0.4)", "stroke": "#8a6cff", "lineWidth": 1, "opacity": 1, "label": "PLUS"}, "physics": {"shape": "rect", "w": 20, "h": 12, "sensor": true, "active": true}},
        {"id": "rgL", "kind": "wall", "x": 272, "y": 575, "w": 4, "h": 30, "rot": 18, "visual": {"fill": "#4f5a78", "stroke": "rgba(0,0,0,0)", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 4, "h": 30, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "rgR", "kind": "wall", "x": 320, "y": 575, "w": 4, "h": 30, "rot": -18, "visual": {"fill": "#4f5a78", "stroke": "rgba(0,0,0,0)", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "rect", "w": 4, "h": 30, "restitution": 0.35, "sensor": false, "active": true}},
        {"id": "ch", "kind": "mouth", "x": 296, "y": 620, "w": 26, "h": 22, "rot": 0, "visual": {"fill": "rgba(76,201,240,0.45)", "stroke": "#4cc9f0", "lineWidth": 1, "opacity": 1, "label": "電チュー"}, "physics": {"shape": "rect", "w": 26, "h": 22, "sensor": true, "active": true, "startTag": "chucker", "closedLeft": true}},
        {"id": "dn", "kind": "hole", "x": 180, "y": 680, "w": 100, "h": 20, "rot": 0, "visual": {"fill": "rgba(20,20,30,0.8)", "stroke": "#333", "lineWidth": 1, "opacity": 1, "label": "drain"}, "physics": {"shape": "rect", "w": 100, "h": 20, "drainTag": "drain", "sensor": true, "active": true}},
        {"id": "do", "kind": "hole", "x": 105, "y": 640, "w": 70, "h": 24, "rot": 0, "visual": {"fill": "rgba(20,20,30,0.8)", "stroke": "#333", "lineWidth": 1, "opacity": 1, "label": "drain"}, "physics": {"shape": "rect", "w": 70, "h": 24, "drainTag": "drain", "sensor": true, "active": true}},
        {"id": "p1", "kind": "peg", "x": 246.0, "y": 327, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p2", "kind": "peg", "x": 250.0, "y": 363, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p3", "kind": "peg", "x": 244.0, "y": 397, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p4", "kind": "peg", "x": 270.0, "y": 345, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p5", "kind": "peg", "x": 292.0, "y": 321, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p6", "kind": "peg", "x": 296.0, "y": 367, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p7", "kind": "peg", "x": 272.0, "y": 387, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p8", "kind": "peg", "x": 290.0, "y": 411, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p9", "kind": "peg", "x": 138.0, "y": 437, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#cfc6a0", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p10", "kind": "peg", "x": 222.0, "y": 437, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#cfc6a0", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p13", "kind": "peg", "x": 98.0, "y": 317, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#b9a4ff", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p15", "kind": "peg", "x": 74.0, "y": 301, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#b9a4ff", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p41", "kind": "peg", "x": 70.0, "y": 325, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#b9a4ff", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 5, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p43", "kind": "peg", "x": 122.0, "y": 295, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#b9a4ff", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 5, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p16", "kind": "peg", "x": 112.0, "y": 363, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#b9a4ff", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p18", "kind": "peg", "x": 104.0, "y": 405, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#b9a4ff", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p19", "kind": "peg", "x": 120.0, "y": 475, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p20", "kind": "peg", "x": 240.0, "y": 475, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p21", "kind": "peg", "x": 80.0, "y": 495, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p22", "kind": "peg", "x": 280.0, "y": 495, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p23", "kind": "peg", "x": 160.0, "y": 497, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p24", "kind": "peg", "x": 200.0, "y": 497, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p26", "kind": "peg", "x": 302.0, "y": 445, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p27", "kind": "peg", "x": 110.0, "y": 535, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p28", "kind": "peg", "x": 150.0, "y": 557, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p29", "kind": "peg", "x": 210.0, "y": 557, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p30", "kind": "peg", "x": 252.0, "y": 535, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p31", "kind": "peg", "x": 70.0, "y": 565, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p32", "kind": "peg", "x": 288.0, "y": 565, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p33", "kind": "peg", "x": 130.0, "y": 601, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p34", "kind": "peg", "x": 182.0, "y": 617, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p35", "kind": "peg", "x": 232.0, "y": 601, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p36", "kind": "peg", "x": 92.0, "y": 605, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p37", "kind": "peg", "x": 316.0, "y": 497, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}},
        {"id": "p38", "kind": "peg", "x": 314.0, "y": 597, "w": 8, "h": 8, "rot": 0, "visual": {"fill": "#e8b45a", "stroke": "#8a6a2f", "lineWidth": 1, "opacity": 1, "label": ""}, "physics": {"shape": "circle", "radius": 4, "restitution": 0.3, "jitter": 6, "active": true}}
      ]
    }
  }
};

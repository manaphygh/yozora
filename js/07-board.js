// board data (from original line 980). same content as data/board.json
const SAO_BOARD_V2 = {
    "version":  1,
    "tool":  "sao-v2-builder/1",
    "active":  "pachinko",
    "boards":  {
                   "pachinko":  {
                                    "name":  "sao-yozora-v2",
                                    "w":  360,
                                    "h":  640,
                                    "parts":  [
                                                  {
                                                      "id":  "w1",
                                                      "kind":  "wall",
                                                      "x":  4,
                                                      "y":  320,
                                                      "w":  8,
                                                      "h":  640,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  8,
                                                                      "h":  640,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w2",
                                                      "kind":  "wall",
                                                      "x":  356,
                                                      "y":  320,
                                                      "w":  8,
                                                      "h":  640,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  8,
                                                                      "h":  640,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w3",
                                                      "kind":  "wall",
                                                      "x":  180,
                                                      "y":  4,
                                                      "w":  360,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  360,
                                                                      "h":  8,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w4",
                                                      "kind":  "wall",
                                                      "x":  180,
                                                      "y":  636,
                                                      "w":  360,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  360,
                                                                      "h":  8,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w5",
                                                      "kind":  "wall",
                                                      "x":  180,
                                                      "y":  370,
                                                      "w":  273,
                                                      "h":  407,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(80,200,120,0.10)",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "field"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  273,
                                                                      "h":  407,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  false
                                                                  }
                                                  },
                                                  {
                                                      "id":  "c6",
                                                      "kind":  "curve",
                                                      "x":  180,
                                                      "y":  210,
                                                      "w":  380,
                                                      "h":  380,
                                                      "rot":  -60,
                                                      "visual":  {
                                                                     "fill":  "none",
                                                                     "stroke":  "#7fd4ff",
                                                                     "lineWidth":  5,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "arc",
                                                                      "radius":  190,
                                                                      "thickness":  5,
                                                                      "a0":  0,
                                                                      "a1":  120,
                                                                      "restitution":  0.35,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w7",
                                                      "kind":  "wall",
                                                      "x":  94,
                                                      "y":  94,
                                                      "w":  5,
                                                      "h":  39,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  5,
                                                                      "h":  39,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w8",
                                                      "kind":  "wall",
                                                      "x":  77,
                                                      "y":  150,
                                                      "w":  138,
                                                      "h":  6,
                                                      "rot":  1.5,
                                                      "visual":  {
                                                                     "fill":  "#5a6c8a",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  138,
                                                                      "h":  6,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "w9",
                                                      "kind":  "wall",
                                                      "x":  283,
                                                      "y":  150,
                                                      "w":  138,
                                                      "h":  6,
                                                      "rot":  -1.5,
                                                      "visual":  {
                                                                     "fill":  "#5a6c8a",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  138,
                                                                      "h":  6,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "gate",
                                                      "kind":  "flipper",
                                                      "x":  166,
                                                      "y":  330,
                                                      "w":  30,
                                                      "h":  18,
                                                      "rot":  12,
                                                      "visual":  {
                                                                     "fill":  "rgba(255,143,90,0.9)",
                                                                     "stroke":  "#a34d24",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "GATE"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "length":  30,
                                                                      "height":  18,
                                                                      "pivot":  0,
                                                                      "baseAngle":  12,
                                                                      "maxAngle":  90,
                                                                      "dir":  1,
                                                                      "state":  0,
                                                                      "restitution":  0.5,
                                                                      "oneway":  "bottom",
                                                                      "maxRate":  130,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "launcher",
                                                      "kind":  "flipper",
                                                      "x":  180,
                                                      "y":  629,
                                                      "w":  34,
                                                      "h":  5,
                                                      "rot":  15,
                                                      "visual":  {
                                                                     "fill":  "rgba(255,143,90,0.7)",
                                                                     "stroke":  "#a34d24",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "LAUNCH"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "length":  34,
                                                                      "height":  5,
                                                                      "pivot":  0.5,
                                                                      "baseAngle":  15,
                                                                      "maxAngle":  75,
                                                                      "dir":  -1,
                                                                      "state":  0,
                                                                      "restitution":  0.5,
                                                                      "oneway":  null,
                                                                      "maxRate":  14,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "rotor",
                                                      "kind":  "rotor",
                                                      "x":  180,
                                                      "y":  112,
                                                      "w":  48,
                                                      "h":  32,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(255,180,60,0.35)",
                                                                     "stroke":  "#ffb43c",
                                                                     "lineWidth":  2,
                                                                     "opacity":  1,
                                                                     "label":  "ROTOR"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "ellipse",
                                                                      "rx":  24,
                                                                      "ry":  16,
                                                                      "holes":  6,
                                                                      "orange":  [
                                                                                     1,
                                                                                     4
                                                                                 ],
                                                                      "holeR":  11,
                                                                      "holeDist":  0.8,
                                                                      "slotW":  18,
                                                                      "slotTop":  56,
                                                                      "pOrange":  0.3333333333333333,
                                                                      "omega":  9,
                                                                      "fric":  0.35,
                                                                      "restitution":  0.3,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "wa",
                                                      "kind":  "wall",
                                                      "x":  163,
                                                      "y":  600,
                                                      "w":  6,
                                                      "h":  80,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  6,
                                                                      "h":  80,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "wb",
                                                      "kind":  "wall",
                                                      "x":  199,
                                                      "y":  600,
                                                      "w":  6,
                                                      "h":  80,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  6,
                                                                      "h":  80,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "mc",
                                                      "kind":  "mouth",
                                                      "x":  180,
                                                      "y":  600,
                                                      "w":  20,
                                                      "h":  20,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(80,220,120,0.45)",
                                                                     "stroke":  "#3fae66",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "heso"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  20,
                                                                      "h":  20,
                                                                      "startTag":  "heso",
                                                                      "sensor":  true,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "wd",
                                                      "kind":  "wall",
                                                      "x":  180,
                                                      "y":  588,
                                                      "w":  28,
                                                      "h":  4,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#cfc6a0",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  28,
                                                                      "h":  4,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true,
                                                                      "oneway":  "top"
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pe",
                                                      "kind":  "peg",
                                                      "x":  160,
                                                      "y":  598,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#cfc6a0",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pf",
                                                      "kind":  "peg",
                                                      "x":  200,
                                                      "y":  598,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#cfc6a0",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "plus",
                                                      "kind":  "plus",
                                                      "x":  85,
                                                      "y":  430,
                                                      "w":  30,
                                                      "h":  22,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(150,120,255,0.4)",
                                                                     "stroke":  "#8a6cff",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "PLUS"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  30,
                                                                      "h":  22,
                                                                      "sensor":  true,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pg",
                                                      "kind":  "peg",
                                                      "x":  60,
                                                      "y":  385,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#b9a4ff",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "ph",
                                                      "kind":  "peg",
                                                      "x":  110,
                                                      "y":  385,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#b9a4ff",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pi",
                                                      "kind":  "peg",
                                                      "x":  85,
                                                      "y":  405,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#b9a4ff",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "wj",
                                                      "kind":  "wall",
                                                      "x":  325,
                                                      "y":  399.75,
                                                      "w":  5,
                                                      "h":  480.5,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  5,
                                                                      "h":  480.5,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "wk",
                                                      "kind":  "wall",
                                                      "x":  350,
                                                      "y":  399.75,
                                                      "w":  5,
                                                      "h":  480.5,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  5,
                                                                      "h":  480.5,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "wl",
                                                      "kind":  "wall",
                                                      "x":  337.5,
                                                      "y":  157,
                                                      "w":  30,
                                                      "h":  18,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#454f6b",
                                                                     "stroke":  "#8fa0c8",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  30,
                                                                      "h":  18,
                                                                      "restitution":  0.35,
                                                                      "sensor":  false,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "mm",
                                                      "kind":  "mouth",
                                                      "x":  338,
                                                      "y":  620,
                                                      "w":  15,
                                                      "h":  15,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(255,220,80,0.5)",
                                                                     "stroke":  "#3fae66",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "in"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  15,
                                                                      "h":  15,
                                                                      "startTag":  "in",
                                                                      "sensor":  true,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "dn",
                                                      "kind":  "hole",
                                                      "x":  88,
                                                      "y":  614,
                                                      "w":  150,
                                                      "h":  28,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(20,20,30,0.8)",
                                                                     "stroke":  "#333",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "drain"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  150,
                                                                      "h":  28,
                                                                      "drainTag":  "drain",
                                                                      "sensor":  true,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "do",
                                                      "kind":  "hole",
                                                      "x":  258,
                                                      "y":  614,
                                                      "w":  124,
                                                      "h":  28,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "rgba(20,20,30,0.8)",
                                                                     "stroke":  "#333",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  "drain"
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "rect",
                                                                      "w":  124,
                                                                      "h":  28,
                                                                      "drainTag":  "drain",
                                                                      "sensor":  true,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pp",
                                                      "kind":  "peg",
                                                      "x":  70,
                                                      "y":  210,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pq",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  210,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pr",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  210,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "ps",
                                                      "kind":  "peg",
                                                      "x":  290,
                                                      "y":  210,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pt",
                                                      "kind":  "peg",
                                                      "x":  95,
                                                      "y":  250,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pu",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  250,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pv",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  250,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pw",
                                                      "kind":  "peg",
                                                      "x":  265,
                                                      "y":  250,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "px",
                                                      "kind":  "peg",
                                                      "x":  70,
                                                      "y":  290,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "py",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  290,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "pz",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  290,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p10",
                                                      "kind":  "peg",
                                                      "x":  290,
                                                      "y":  290,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p11",
                                                      "kind":  "peg",
                                                      "x":  95,
                                                      "y":  330,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p12",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  330,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p13",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  330,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p14",
                                                      "kind":  "peg",
                                                      "x":  265,
                                                      "y":  330,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p15",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  370,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p16",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  370,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p17",
                                                      "kind":  "peg",
                                                      "x":  265,
                                                      "y":  370,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p18",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  410,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p19",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  410,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1a",
                                                      "kind":  "peg",
                                                      "x":  265,
                                                      "y":  410,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1b",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  450,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1c",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  450,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1d",
                                                      "kind":  "peg",
                                                      "x":  290,
                                                      "y":  450,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1e",
                                                      "kind":  "peg",
                                                      "x":  95,
                                                      "y":  490,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1f",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  490,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1g",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  490,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1h",
                                                      "kind":  "peg",
                                                      "x":  265,
                                                      "y":  490,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1i",
                                                      "kind":  "peg",
                                                      "x":  130,
                                                      "y":  530,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1j",
                                                      "kind":  "peg",
                                                      "x":  230,
                                                      "y":  530,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  },
                                                  {
                                                      "id":  "p1k",
                                                      "kind":  "peg",
                                                      "x":  290,
                                                      "y":  530,
                                                      "w":  8,
                                                      "h":  8,
                                                      "rot":  0,
                                                      "visual":  {
                                                                     "fill":  "#e8b45a",
                                                                     "stroke":  "#8a6a2f",
                                                                     "lineWidth":  1,
                                                                     "opacity":  1,
                                                                     "label":  ""
                                                                 },
                                                      "physics":  {
                                                                      "shape":  "circle",
                                                                      "radius":  4,
                                                                      "restitution":  0.3,
                                                                      "jitter":  6,
                                                                      "active":  true
                                                                  }
                                                  }
                                              ]
                                }
               }
};

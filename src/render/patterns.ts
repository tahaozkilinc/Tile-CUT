import * as THREE from 'three';
import type { PatternId } from '../meta/patterns';
import { palette } from '../ui/tokens';

/** Texture pixels per tile edge. Small enough for low-end GPUs, sharp enough on a phone. */
const TEXTURE_SIZE = 256;

type Draw = (ctx: CanvasRenderingContext2D, s: number) => void;

function fill(ctx: CanvasRenderingContext2D, color: string, s: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, s, s);
}

function petal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  width: number,
  angle: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(width, -len * 0.5, 0, -len);
  ctx.quadraticCurveTo(-width, -len * 0.5, 0, 0);
  ctx.fill();
  ctx.restore();
}

function star(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points: number,
  rotation = 0,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rotation + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** Deterministic pseudo-random numbers so a texture looks the same on every device. */
function seeded(start: number): () => number {
  let seed = start;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Runs a draw call once per tile corner so motifs meet seamlessly across neighbouring tiles. */
function corners(s: number, draw: (x: number, y: number, angle: number) => void): void {
  draw(0, 0, 0);
  draw(s, 0, Math.PI / 2);
  draw(s, s, Math.PI);
  draw(0, s, (Math.PI * 3) / 2);
}

function lemon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = palette.gold;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(r * 0.98, 0, r * 0.16, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.28, r * 0.32, r * 0.14, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- World tiles: original designs in the spirit of nine tile traditions -------------------------

/** Draws a motif in the top-left quarter and mirrors it into the other three, so tiles meet seamlessly. */
function mirror4(ctx: CanvasRenderingContext2D, s: number, draw: () => void): void {
  for (const [sx, sy] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.scale(sx, sy);
    ctx.translate(-s / 2, -s / 2);
    draw();
    ctx.restore();
  }
}

/** Repeats a draw call around the tile centre. */
function around(ctx: CanvasRenderingContext2D, s: number, count: number, draw: (k: number) => void): void {
  for (let k = 0; k < count; k++) {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate((k * Math.PI * 2) / count);
    draw(k);
    ctx.restore();
  }
}

function poly(ctx: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

/** A curling leaf: a fat curved blade from (0,0) along +y, bent to one side. */
function scrollLeaf(ctx: CanvasRenderingContext2D, len: number, width: number, bend: number): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(width, len * 0.3, width + bend, len * 0.75, bend, len);
  ctx.bezierCurveTo(bend - width * 0.4, len * 0.7, -width * 0.3, len * 0.35, 0, 0);
  ctx.fill();
}

/** Aged glaze: a soft vignette and a few hairline crackles, drawn last. */
function glaze(ctx: CanvasRenderingContext2D, s: number, seed: number, crackle = 0.18): void {
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s * 0.75);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(120,96,60,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const r = seeded(seed);
  ctx.strokeStyle = `rgba(90,70,40,${crackle})`;
  ctx.lineWidth = Math.max(0.6, s * 0.003);
  for (let i = 0; i < 6; i++) {
    let x = r() * s;
    let y = r() * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (r() - 0.5) * s * 0.16;
      y += (r() - 0.5) * s * 0.16;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

/** Morocco: a zellige star of cut glazed pieces, cobalt and teal with saffron kites. */
const moroccoStar: Draw = (ctx, s) => {
  fill(ctx, '#f2e8d2', s);
  const c = s / 2;
  // Saffron kites radiating from the centre.
  around(ctx, s, 8, () => {
    ctx.fillStyle = '#d98b1e';
    poly(ctx, [
      [0, -s * 0.12],
      [s * 0.07, -s * 0.27],
      [0, -s * 0.44],
      [-s * 0.07, -s * 0.27],
    ]);
    ctx.fill();
  });
  // Teal darts between them.
  around(ctx, s, 8, () => {
    ctx.save();
    ctx.rotate(Math.PI / 8);
    ctx.fillStyle = palette.turquoiseDeep;
    poly(ctx, [
      [0, -s * 0.15],
      [s * 0.045, -s * 0.24],
      [0, -s * 0.33],
      [-s * 0.045, -s * 0.24],
    ]);
    ctx.fill();
    ctx.restore();
  });
  ctx.fillStyle = palette.cobalt;
  star(ctx, c, c, s * 0.15, s * 0.08, 8, Math.PI / 8);
  ctx.fillStyle = '#d98b1e';
  star(ctx, c, c, s * 0.06, s * 0.035, 8);
  // Quarter stars at the corners make a full star where four tiles meet.
  corners(s, (x, y) => {
    ctx.fillStyle = palette.turquoise;
    star(ctx, x, y, s * 0.2, s * 0.11, 8, Math.PI / 8);
    ctx.fillStyle = '#1d2a52';
    star(ctx, x, y, s * 0.1, s * 0.055, 8);
  });
  // Navy bow-ties at the edge middles.
  for (const [x, y, a] of [
    [c, 0, 0],
    [c, s, 0],
    [0, c, Math.PI / 2],
    [s, c, Math.PI / 2],
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = '#1d2a52';
    poly(ctx, [
      [-s * 0.09, -s * 0.05],
      [0, 0],
      [-s * 0.09, s * 0.05],
    ]);
    ctx.fill();
    poly(ctx, [
      [s * 0.09, -s * 0.05],
      [0, 0],
      [s * 0.09, s * 0.05],
    ]);
    ctx.fill();
    ctx.restore();
  }
  // Grout lines between the pieces.
  ctx.strokeStyle = 'rgba(242,232,210,0.9)';
  ctx.lineWidth = s * 0.008;
  around(ctx, s, 16, () => {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.06);
    ctx.lineTo(0, -s * 0.46);
    ctx.stroke();
  });
  glaze(ctx, s, 11, 0.1);
};

/** Turkiye: Iznik saz leaves and tulips sweeping from a cobalt rosette, red on cream. */
const turkiyeTulip: Draw = (ctx, s) => {
  fill(ctx, '#f8f3e7', s);
  const c = s / 2;
  around(ctx, s, 4, () => {
    ctx.save();
    ctx.rotate(Math.PI / 4);
    // Saz leaves curling out to both sides of the diagonal.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.fillStyle = palette.turquoiseDeep;
      ctx.translate(s * 0.03, -s * 0.08);
      ctx.rotate(Math.PI + 0.55);
      scrollLeaf(ctx, s * 0.36, s * 0.05, s * 0.1);
      ctx.restore();
    }
    // The tulip on the diagonal.
    ctx.translate(0, -s * 0.3);
    ctx.fillStyle = palette.cobaltDeep;
    petal(ctx, 0, s * 0.02, s * 0.16, s * 0.09, 0);
    ctx.fillStyle = palette.tulip;
    petal(ctx, 0, 0, s * 0.14, s * 0.07, 0);
    petal(ctx, 0, 0, s * 0.12, s * 0.05, -0.45);
    petal(ctx, 0, 0, s * 0.12, s * 0.05, 0.45);
    ctx.fillStyle = '#f8f3e7';
    petal(ctx, 0, -s * 0.02, s * 0.06, s * 0.015, 0);
    ctx.restore();
  });
  // Small blue flowers on the axes.
  around(ctx, s, 4, () => {
    ctx.fillStyle = palette.cobalt;
    for (let k = 0; k < 5; k++) petal(ctx, 0, -s * 0.3, s * 0.05, s * 0.025, (k * Math.PI * 2) / 5);
    ctx.fillStyle = palette.tulip;
    disc(ctx, 0, -s * 0.3, s * 0.012);
  });
  // Central rosette.
  ctx.fillStyle = palette.cobalt;
  for (let k = 0; k < 8; k++) petal(ctx, c, c, s * 0.09, s * 0.035, (k * Math.PI) / 4);
  ctx.fillStyle = palette.tulip;
  disc(ctx, c, c, s * 0.03);
  // Quarter rosettes at the corners.
  corners(s, (x, y) => {
    ctx.fillStyle = palette.cobalt;
    for (let k = 0; k < 8; k++) petal(ctx, x, y, s * 0.1, s * 0.04, (k * Math.PI) / 4);
    ctx.fillStyle = palette.turquoise;
    disc(ctx, x, y, s * 0.035);
  });
  glaze(ctx, s, 23, 0.08);
};

/** Japan: an indigo landscape on a pale glaze, a bent pine over far mountains. */
const japanPine: Draw = (ctx, s) => {
  fill(ctx, '#f1ede2', s);
  // Far mountains in washes of indigo.
  const ridge = (base: number, amp: number, color: string, phase: number): void => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s);
    for (let x = 0; x <= s; x += s / 24)
      ctx.lineTo(x, base - Math.abs(Math.sin((x / s) * Math.PI * 1.5 + phase)) * amp);
    ctx.lineTo(s, s);
    ctx.fill();
  };
  ridge(s * 0.8, s * 0.16, 'rgba(98,122,168,0.45)', 0.4);
  ridge(s * 0.88, s * 0.1, 'rgba(46,72,128,0.7)', 1.7);
  ctx.fillStyle = 'rgba(46,72,128,0.85)';
  ctx.fillRect(0, s * 0.93, s, s * 0.07);
  // Trunk and branches.
  ctx.strokeStyle = '#3b3f52';
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.05;
  ctx.beginPath();
  ctx.moveTo(s * 0.86, s);
  ctx.bezierCurveTo(s * 0.7, s * 0.75, s * 0.95, s * 0.5, s * 0.66, s * 0.3);
  ctx.stroke();
  ctx.lineWidth = s * 0.02;
  const branches: readonly (readonly [number, number, number, number])[] = [
    [0.78, 0.58, 0.4, 0.46],
    [0.7, 0.36, 0.3, 0.22],
    [0.8, 0.46, 0.96, 0.32],
  ];
  for (const [x1, y1, x2, y2] of branches) {
    ctx.beginPath();
    ctx.moveTo(s * x1, s * y1);
    ctx.quadraticCurveTo(s * ((x1 + x2) / 2), s * (Math.min(y1, y2) - 0.08), s * x2, s * y2);
    ctx.stroke();
  }
  // Needle clusters.
  const clump = (x: number, y: number, w: number): void => {
    ctx.fillStyle = palette.emeraldDeep;
    ctx.beginPath();
    ctx.ellipse(x * s, y * s, w * s, w * s * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(111,214,154,0.55)';
    ctx.beginPath();
    ctx.ellipse(x * s, (y - 0.015) * s, w * s * 0.7, w * s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const [x, y, w] of [
    [0.4, 0.44, 0.12],
    [0.52, 0.4, 0.1],
    [0.3, 0.2, 0.11],
    [0.44, 0.17, 0.09],
    [0.66, 0.27, 0.1],
    [0.94, 0.3, 0.09],
  ] as const)
    clump(x, y, w);
  // A plum branch with white blossoms on the left.
  ctx.strokeStyle = '#4a4458';
  ctx.lineWidth = s * 0.012;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.7);
  ctx.quadraticCurveTo(s * 0.12, s * 0.55, s * 0.18, s * 0.6);
  ctx.stroke();
  for (const [x, y] of [
    [0.05, 0.63],
    [0.12, 0.57],
    [0.18, 0.6],
  ] as const) {
    ctx.fillStyle = palette.white;
    for (let k = 0; k < 5; k++) petal(ctx, x * s, y * s, s * 0.025, s * 0.014, (k * Math.PI * 2) / 5);
    ctx.fillStyle = palette.tulipLight;
    disc(ctx, x * s, y * s, s * 0.006);
  }
  glaze(ctx, s, 37, 0.12);
};

/** Portugal: cobalt acanthus scrolls around a four-petal flower, painted on white. */
const portugalScroll: Draw = (ctx, s) => {
  fill(ctx, '#fbfaf5', s);
  const blue = '#1f4fb8';
  const wash = 'rgba(107,152,242,0.5)';
  mirror4(ctx, s, () => {
    // Two fat acanthus leaves from the centre, curling into the quarter.
    for (const [rot, len, width, bend] of [
      [Math.PI * 1.25 - 0.32, 0.4, 0.11, -0.12],
      [Math.PI * 1.25 + 0.32, 0.4, 0.11, 0.12],
    ] as const) {
      ctx.save();
      ctx.translate(s * 0.5, s * 0.5);
      ctx.rotate(rot);
      ctx.fillStyle = blue;
      scrollLeaf(ctx, s * len, s * width, s * bend);
      ctx.fillStyle = wash;
      scrollLeaf(ctx, s * len * 0.8, s * width * 0.4, s * bend * 0.8);
      ctx.restore();
    }
    // Curls where the leaves end.
    ctx.strokeStyle = blue;
    ctx.lineWidth = s * 0.035;
    for (const [x, y, a0] of [
      [0.12, 0.3, -0.4],
      [0.3, 0.12, 1.2],
    ] as const) {
      ctx.beginPath();
      ctx.arc(s * x, s * y, s * 0.06, a0, a0 + Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = blue;
      disc(ctx, s * x, s * y, s * 0.022);
    }
  });
  // Quarter flowers at the corners and half flowers on the edges join neighbouring tiles.
  corners(s, (x, y) => {
    ctx.fillStyle = blue;
    for (let k = 0; k < 4; k++) petal(ctx, x, y, s * 0.12, s * 0.05, (k * Math.PI) / 2 + Math.PI / 4);
  });
  // Centre flower.
  around(ctx, s, 4, () => {
    ctx.fillStyle = blue;
    petal(ctx, 0, 0, s * 0.19, s * 0.08, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    petal(ctx, 0, -s * 0.03, s * 0.1, s * 0.022, 0);
  });
  ctx.fillStyle = palette.cobaltDeep;
  disc(ctx, s / 2, s / 2, s * 0.04);
  ctx.fillStyle = palette.white;
  disc(ctx, s / 2, s / 2, s * 0.015);
  glaze(ctx, s, 41, 0.16);
};

/** Iran: arabesques on deep cobalt round a saffron and turquoise medallion. */
const iranMedallion: Draw = (ctx, s) => {
  fill(ctx, '#1b347e', s);
  const c = s / 2;
  // Turquoise arabesque stems.
  ctx.strokeStyle = palette.turquoise;
  ctx.lineWidth = s * 0.018;
  mirror4(ctx, s, () => {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.18);
    ctx.bezierCurveTo(s * 0.3, s * 0.2, s * 0.15, s * 0.3, s * 0.18, s * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.22, s * 0.22, s * 0.08, 0, Math.PI * 1.5);
    ctx.stroke();
    ctx.fillStyle = palette.turquoiseLight;
    petal(ctx, s * 0.3, s * 0.22, s * 0.07, s * 0.03, -2.2);
    petal(ctx, s * 0.22, s * 0.3, s * 0.07, s * 0.03, 2.6);
    // Little white flowers.
    ctx.fillStyle = '#f4f1e6';
    for (const [x, y] of [
      [0.08, 0.08],
      [0.38, 0.1],
      [0.1, 0.38],
    ] as const) {
      for (let k = 0; k < 6; k++) petal(ctx, x * s, y * s, s * 0.035, s * 0.018, (k * Math.PI) / 3);
      ctx.fillStyle = palette.gold;
      disc(ctx, x * s, y * s, s * 0.01);
      ctx.fillStyle = '#f4f1e6';
    }
  });
  // Lobed medallion.
  around(ctx, s, 8, () => {
    ctx.fillStyle = '#f4f1e6';
    disc(ctx, 0, -s * 0.2, s * 0.07);
  });
  ctx.fillStyle = '#f4f1e6';
  disc(ctx, c, c, s * 0.2);
  around(ctx, s, 8, () => {
    ctx.fillStyle = palette.turquoiseDeep;
    disc(ctx, 0, -s * 0.2, s * 0.05);
  });
  ctx.fillStyle = palette.turquoiseDeep;
  disc(ctx, c, c, s * 0.18);
  ctx.fillStyle = palette.gold;
  star(ctx, c, c, s * 0.15, s * 0.09, 8, Math.PI / 8);
  ctx.fillStyle = palette.cobaltDeep;
  for (let k = 0; k < 8; k++) petal(ctx, c, c, s * 0.08, s * 0.03, (k * Math.PI) / 4);
  ctx.fillStyle = palette.tulip;
  disc(ctx, c, c, s * 0.025);
  glaze(ctx, s, 53, 0.08);
};

/** India: a gilded ogee lattice with red and teal blossoms on ivory. */
const indiaOgee: Draw = (ctx, s) => {
  fill(ctx, '#f7efdc', s);
  const c = s / 2;
  // Ogee frame: four bulging arcs meeting in points.
  ctx.strokeStyle = '#c4902a';
  ctx.lineWidth = s * 0.028;
  ctx.beginPath();
  ctx.moveTo(c, s * 0.06);
  ctx.bezierCurveTo(s * 0.78, s * 0.12, s * 0.62, s * 0.4, s * 0.94, c);
  ctx.bezierCurveTo(s * 0.62, s * 0.6, s * 0.78, s * 0.88, c, s * 0.94);
  ctx.bezierCurveTo(s * 0.22, s * 0.88, s * 0.38, s * 0.6, s * 0.06, c);
  ctx.bezierCurveTo(s * 0.38, s * 0.4, s * 0.22, s * 0.12, c, s * 0.06);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(196,144,42,0.45)';
  ctx.lineWidth = s * 0.01;
  ctx.stroke();
  // Central blossom.
  ctx.fillStyle = '#b8332c';
  for (let k = 0; k < 8; k++) petal(ctx, c, c, s * 0.13, s * 0.05, (k * Math.PI) / 4);
  ctx.fillStyle = '#e39a3a';
  for (let k = 0; k < 8; k++) petal(ctx, c, c, s * 0.08, s * 0.03, ((k + 0.5) * Math.PI) / 4);
  ctx.fillStyle = palette.turquoiseDeep;
  disc(ctx, c, c, s * 0.03);
  // Buds on the axes inside the frame.
  around(ctx, s, 4, () => {
    ctx.fillStyle = palette.turquoiseDeep;
    petal(ctx, 0, -s * 0.2, s * 0.09, s * 0.04, 0);
    ctx.fillStyle = '#b8332c';
    disc(ctx, 0, -s * 0.3, s * 0.025);
    ctx.fillStyle = palette.emerald;
    petal(ctx, 0, -s * 0.2, s * 0.06, s * 0.02, 1.1);
    petal(ctx, 0, -s * 0.2, s * 0.06, s * 0.02, -1.1);
  });
  // Quarter flowers outside the frame at the corners.
  corners(s, (x, y) => {
    ctx.fillStyle = '#e39a3a';
    for (let k = 0; k < 8; k++) petal(ctx, x, y, s * 0.12, s * 0.045, (k * Math.PI) / 4);
    ctx.fillStyle = '#b8332c';
    disc(ctx, x, y, s * 0.05);
  });
  glaze(ctx, s, 67, 0.06);
};

/** Mexico: bold Talavera petals in cobalt with saffron leaves on a warm cream glaze. */
const mexicoTalavera: Draw = (ctx, s) => {
  fill(ctx, '#f6ecd6', s);
  mirror4(ctx, s, () => {
    ctx.save();
    ctx.translate(s * 0.5, s * 0.5);
    ctx.rotate(Math.PI * 1.25);
    ctx.fillStyle = '#1e3f9e';
    scrollLeaf(ctx, s * 0.48, s * 0.14, -s * 0.06);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    scrollLeaf(ctx, s * 0.36, s * 0.03, -s * 0.05);
    ctx.fillStyle = '#e3a51e';
    ctx.rotate(0.7);
    scrollLeaf(ctx, s * 0.32, s * 0.08, s * 0.06);
    ctx.rotate(-1.4);
    scrollLeaf(ctx, s * 0.32, s * 0.08, -s * 0.06);
    ctx.restore();
    ctx.fillStyle = palette.emeraldDeep;
    petal(ctx, s * 0.06, s * 0.06, s * 0.1, s * 0.04, Math.PI * 0.75);
  });
  ctx.fillStyle = '#1e3f9e';
  disc(ctx, s / 2, s / 2, s * 0.07);
  ctx.fillStyle = '#e3a51e';
  disc(ctx, s / 2, s / 2, s * 0.035);
  // Worn, chipped edge typical of hand-made tiles.
  const r = seeded(79);
  ctx.fillStyle = 'rgba(176,140,90,0.35)';
  for (let i = 0; i < 14; i++) {
    const t = r() * s;
    const side = Math.floor(r() * 4);
    const x = side === 0 ? t : side === 1 ? s : side === 2 ? t : 0;
    const y = side === 0 ? 0 : side === 1 ? t : side === 2 ? s : t;
    disc(ctx, x, y, s * (0.008 + r() * 0.018));
  }
  glaze(ctx, s, 83, 0.2);
};

/** Italy: Sicilian lemons inside a blue and yellow baroque frame. */
const italyLemons: Draw = (ctx, s) => {
  fill(ctx, '#fbfbf7', s);
  // Frame band.
  ctx.fillStyle = '#2a5bc0';
  ctx.fillRect(0, 0, s, s * 0.12);
  ctx.fillRect(0, s * 0.88, s, s * 0.12);
  ctx.fillRect(0, 0, s * 0.12, s);
  ctx.fillRect(s * 0.88, 0, s * 0.12, s);
  // Yellow scrolls along the frame.
  ctx.strokeStyle = '#f0c03a';
  ctx.lineWidth = s * 0.02;
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.rotate((k * Math.PI) / 2);
    for (const x of [-0.3, -0.1, 0.1, 0.3]) {
      ctx.beginPath();
      ctx.arc(x * s, -s * 0.44, s * 0.04, Math.PI * 0.1, Math.PI * 1.7);
      ctx.stroke();
    }
    ctx.restore();
  }
  corners(s, (x, y) => {
    ctx.fillStyle = '#f0c03a';
    disc(ctx, x, y, s * 0.12);
    ctx.fillStyle = '#2a5bc0';
    disc(ctx, x, y, s * 0.06);
  });
  ctx.strokeStyle = '#f0c03a';
  ctx.lineWidth = s * 0.012;
  ctx.strokeRect(s * 0.13, s * 0.13, s * 0.74, s * 0.74);
  // Leaves, blossoms and three lemons.
  ctx.fillStyle = palette.emerald;
  petal(ctx, s * 0.5, s * 0.3, s * 0.2, s * 0.06, -1.9);
  petal(ctx, s * 0.5, s * 0.3, s * 0.2, s * 0.06, 1.9);
  ctx.fillStyle = palette.emeraldDeep;
  petal(ctx, s * 0.5, s * 0.3, s * 0.15, s * 0.05, -0.9);
  petal(ctx, s * 0.5, s * 0.3, s * 0.15, s * 0.05, 0.9);
  ctx.fillStyle = palette.white;
  for (let k = 0; k < 5; k++) petal(ctx, s * 0.5, s * 0.27, s * 0.04, s * 0.022, (k * Math.PI * 2) / 5);
  lemon(ctx, s * 0.4, s * 0.52, s * 0.12, -0.6);
  lemon(ctx, s * 0.6, s * 0.5, s * 0.12, 0.5);
  lemon(ctx, s * 0.5, s * 0.66, s * 0.12, 0.1);
  glaze(ctx, s, 89, 0.05);
};

/** Uzbekistan: a twelve-point girih star in cobalt and turquoise, outlined in cream. */
const uzbekStar: Draw = (ctx, s) => {
  fill(ctx, '#0f6f8a', s);
  const c = s / 2;
  // Turquoise ring of kites around the star.
  around(ctx, s, 12, () => {
    ctx.fillStyle = '#26b3c4';
    poly(ctx, [
      [0, -s * 0.2],
      [s * 0.06, -s * 0.32],
      [0, -s * 0.46],
      [-s * 0.06, -s * 0.32],
    ]);
    ctx.fill();
  });
  ctx.fillStyle = '#183f9a';
  star(ctx, c, c, s * 0.3, s * 0.18, 12);
  ctx.fillStyle = '#f1e6cf';
  star(ctx, c, c, s * 0.2, s * 0.12, 12, Math.PI / 12);
  ctx.fillStyle = '#183f9a';
  star(ctx, c, c, s * 0.12, s * 0.07, 6);
  ctx.fillStyle = palette.gold;
  disc(ctx, c, c, s * 0.03);
  // Cream girih lines.
  ctx.strokeStyle = '#f1e6cf';
  ctx.lineWidth = s * 0.012;
  around(ctx, s, 12, () => {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.2);
    ctx.lineTo(s * 0.06, -s * 0.32);
    ctx.lineTo(0, -s * 0.46);
    ctx.lineTo(-s * 0.06, -s * 0.32);
    ctx.closePath();
    ctx.stroke();
  });
  // Quarter stars at the corners.
  corners(s, (x, y) => {
    ctx.fillStyle = '#183f9a';
    star(ctx, x, y, s * 0.16, s * 0.09, 8);
    ctx.fillStyle = '#f1e6cf';
    star(ctx, x, y, s * 0.08, s * 0.045, 8, Math.PI / 8);
  });
  glaze(ctx, s, 97, 0.06);
};

const DRAW: Readonly<Record<PatternId, Draw>> = {
  plain: (ctx, s) => {
    fill(ctx, '#f6f0e4', s);
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(190,176,150,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
    // Glaze pooled along a soft inner frame, like a hand-made tile.
    ctx.strokeStyle = 'rgba(200,186,160,0.45)';
    ctx.lineWidth = s * 0.018;
    ctx.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
  },
  cobalt: (ctx, s) => {
    fill(ctx, palette.cobalt, s);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84);
  },
  checker: (ctx, s) => {
    fill(ctx, '#fbf8f2', s);
    ctx.fillStyle = palette.ink;
    ctx.fillRect(0, 0, s / 2, s / 2);
    ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
  },
  iznikTulip: (ctx, s) => {
    fill(ctx, '#fbf7ee', s);
    ctx.fillStyle = palette.cobalt;
    for (const dx of [-0.18, 0, 0.18]) petal(ctx, s * (0.5 + dx), s * 0.86, s * 0.5, s * 0.1, dx * 2.4);
    ctx.fillStyle = palette.tulip;
    petal(ctx, s * 0.5, s * 0.42, s * 0.28, s * 0.12, 0);
    ctx.fillStyle = palette.turquoise;
    petal(ctx, s * 0.5, s * 0.86, s * 0.2, s * 0.14, -1.2);
    petal(ctx, s * 0.5, s * 0.86, s * 0.2, s * 0.14, 1.2);
    ctx.strokeStyle = palette.cobaltDeep;
    ctx.lineWidth = s * 0.03;
    ctx.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96);
  },
  iznikStar: (ctx, s) => {
    fill(ctx, '#fbf7ee', s);
    ctx.fillStyle = palette.turquoise;
    star(ctx, s / 2, s / 2, s * 0.42, s * 0.2, 8, Math.PI / 8);
    ctx.fillStyle = palette.cobalt;
    star(ctx, s / 2, s / 2, s * 0.24, s * 0.12, 8);
    ctx.fillStyle = palette.tulip;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.cobalt;
    for (const [x, y] of [
      [0, 0],
      [s, 0],
      [0, s],
      [s, s],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  seljukStar: (ctx, s) => {
    fill(ctx, palette.turquoiseDeep, s);
    ctx.fillStyle = palette.turquoiseLight;
    star(ctx, s / 2, s / 2, s * 0.46, s * 0.3, 8);
    ctx.fillStyle = palette.cobaltDeep;
    star(ctx, s / 2, s / 2, s * 0.3, s * 0.2, 8, Math.PI / 8);
    ctx.fillStyle = palette.goldLight;
    ctx.fillRect(s * 0.46, s * 0.3, s * 0.08, s * 0.4);
    ctx.fillRect(s * 0.3, s * 0.46, s * 0.4, s * 0.08);
  },
  kilim: (ctx, s) => {
    fill(ctx, '#f6e7cf', s);
    const band = (y: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let i = 0; i <= 4; i++) {
        ctx.lineTo((i + 0.5) * (s / 4), y - s * 0.14);
        ctx.lineTo((i + 1) * (s / 4), y);
      }
      ctx.lineTo(s, y + s * 0.1);
      ctx.lineTo(0, y + s * 0.1);
      ctx.fill();
    };
    band(s * 0.3, palette.tulip);
    band(s * 0.62, palette.orange);
    band(s * 0.94, palette.tulipDeep);
    ctx.fillStyle = palette.ink;
    for (let i = 0; i < 4; i++) star(ctx, (i + 0.5) * (s / 4), s * 0.12, s * 0.06, s * 0.025, 4);
  },
  triangles: (ctx, s) => {
    fill(ctx, '#fbf8f2', s);
    ctx.fillStyle = palette.emerald;
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.lineTo(s / 2, s / 2);
    ctx.lineTo(s, s);
    ctx.fill();
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s / 2, s / 2);
    ctx.lineTo(0, s);
    ctx.fill();
  },
  artDeco: (ctx, s) => {
    fill(ctx, palette.emeraldDeep, s);
    ctx.strokeStyle = palette.goldLight;
    ctx.lineWidth = s * 0.03;
    for (let r = s * 0.15; r <= s * 0.95; r += s * 0.16) {
      ctx.beginPath();
      ctx.arc(s / 2, s, r, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = palette.gold;
    ctx.beginPath();
    ctx.arc(s / 2, s, s * 0.1, Math.PI, 0);
    ctx.fill();
  },
  scandi: (ctx, s) => {
    fill(ctx, '#f4f4f1', s);
    ctx.strokeStyle = '#9aa3ad';
    ctx.lineWidth = s * 0.02;
    ctx.strokeRect(s * 0.18, s * 0.18, s * 0.64, s * 0.64);
    ctx.fillStyle = '#9aa3ad';
    for (const [x, y] of [
      [0.18, 0.18],
      [0.82, 0.18],
      [0.18, 0.82],
      [0.82, 0.82],
    ]) {
      ctx.beginPath();
      ctx.arc(x * s, y * s, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  terrazzo: (ctx, s) => {
    fill(ctx, '#f1ece4', s);
    const colors = [palette.tulipLight, palette.turquoise, palette.goldLight, '#8a8f99', palette.orangeLight];
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = colors[i % colors.length];
      const x = rnd() * s;
      const y = rnd() * s;
      const r = s * (0.012 + rnd() * 0.03);
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.6 + rnd() * 0.4), rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  hexagon: (ctx, s) => {
    fill(ctx, '#fbf8f2', s);
    ctx.strokeStyle = palette.cobaltLight;
    ctx.lineWidth = s * 0.025;
    const r = s / 4;
    const h = Math.sqrt(3) * r;
    for (let row = -1; row < 4; row++) {
      for (let col = -1; col < 4; col++) {
        const cx = col * r * 1.5;
        const cy = row * h + (col % 2 === 0 ? 0 : h / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const x = cx + Math.cos(a) * r * 0.92;
          const y = cy + Math.sin(a) * r * 0.92;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  },
  marble: (ctx, s) => {
    fill(ctx, '#f7f5f2', s);
    const rnd = seeded(11);
    const vein = (width: number, color: string): void => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      let x = -s * 0.1;
      let y = rnd() * s;
      ctx.moveTo(x, y);
      while (x < s * 1.1) {
        x += s * (0.08 + rnd() * 0.1);
        y += s * (rnd() - 0.45) * 0.22;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    for (let i = 0; i < 3; i++) vein(s * 0.012, 'rgba(150,150,160,0.55)');
    for (let i = 0; i < 4; i++) vein(s * 0.005, 'rgba(120,124,140,0.45)');
    vein(s * 0.008, 'rgba(201,160,92,0.55)');
  },
  mosaic: (ctx, s) => {
    fill(ctx, '#e9f3f2', s);
    const colors = [
      palette.turquoise,
      palette.turquoiseLight,
      palette.cobaltLight,
      palette.cobalt,
      '#bfeee8',
    ];
    const rnd = seeded(5);
    const n = 6;
    const cell = s / n;
    const gap = s * 0.012;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = colors[Math.floor(rnd() * colors.length)];
        ctx.fillRect(i * cell + gap, j * cell + gap, cell - gap * 2, cell - gap * 2);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 0, s, s * 0.45);
  },
  kutahya: (ctx, s) => {
    fill(ctx, '#fbf5e8', s);
    // Carnation: a fan of red petals on a green stem, with blue leaves.
    ctx.fillStyle = palette.emerald;
    ctx.fillRect(s * 0.485, s * 0.45, s * 0.03, s * 0.45);
    ctx.fillStyle = palette.cobalt;
    petal(ctx, s * 0.5, s * 0.78, s * 0.3, s * 0.08, -1.0);
    petal(ctx, s * 0.5, s * 0.78, s * 0.3, s * 0.08, 1.0);
    ctx.fillStyle = palette.tulip;
    for (let k = -2; k <= 2; k++) petal(ctx, s * 0.5, s * 0.46, s * 0.3, s * 0.07, k * 0.38);
    ctx.fillStyle = palette.goldLight;
    disc(ctx, s * 0.5, s * 0.46, s * 0.045);
    ctx.fillStyle = palette.turquoise;
    corners(s, (x, y) => disc(ctx, x, y, s * 0.1));
    ctx.strokeStyle = palette.cobaltDeep;
    ctx.lineWidth = s * 0.02;
    ctx.strokeRect(s * 0.02, s * 0.02, s * 0.96, s * 0.96);
  },
  zellige: (ctx, s) => {
    fill(ctx, '#f4efe2', s);
    ctx.fillStyle = palette.emerald;
    star(ctx, s / 2, s / 2, s * 0.44, s * 0.3, 8, Math.PI / 8);
    ctx.fillStyle = '#f4efe2';
    star(ctx, s / 2, s / 2, s * 0.32, s * 0.22, 8, Math.PI / 8);
    ctx.fillStyle = palette.cobalt;
    star(ctx, s / 2, s / 2, s * 0.2, s * 0.09, 4, Math.PI / 4);
    ctx.fillStyle = palette.goldDeep;
    corners(s, (x, y) => star(ctx, x, y, s * 0.16, s * 0.07, 4));
  },
  cementRose: (ctx, s) => {
    fill(ctx, '#efe6d6', s);
    ctx.fillStyle = palette.inkSoft;
    corners(s, (x, y) => disc(ctx, x, y, s * 0.22));
    ctx.fillStyle = '#efe6d6';
    corners(s, (x, y) => disc(ctx, x, y, s * 0.14));
    ctx.fillStyle = palette.tulipDeep;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.ellipse(
        s / 2 + Math.cos(a) * s * 0.14,
        s / 2 + Math.sin(a) * s * 0.14,
        s * 0.13,
        s * 0.08,
        a,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = palette.goldLight;
    disc(ctx, s / 2, s / 2, s * 0.06);
  },
  azulejo: (ctx, s) => {
    fill(ctx, '#f8fbff', s);
    ctx.strokeStyle = palette.cobalt;
    ctx.fillStyle = palette.cobalt;
    ctx.lineWidth = s * 0.025;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) petal(ctx, s / 2, s / 2, s * 0.2, s * 0.05, (k * Math.PI) / 4);
    corners(s, (x, y, a) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.2, 0, Math.PI / 2);
      ctx.stroke();
      petal(ctx, 0, 0, s * 0.14, s * 0.04, (Math.PI * 3) / 4);
      ctx.restore();
    });
    ctx.fillStyle = palette.cobaltLight;
    disc(ctx, s / 2, s / 2, s * 0.05);
  },
  wave: (ctx, s) => {
    fill(ctx, '#eaf6fb', s);
    const band = (y: number, color: string, amp: number): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += s / 32) ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 4) * amp);
      ctx.lineTo(s, s);
      ctx.lineTo(0, s);
      ctx.fill();
    };
    band(s * 0.3, palette.turquoiseLight, s * 0.05);
    band(s * 0.55, palette.turquoise, s * 0.05);
    band(s * 0.8, palette.cobalt, s * 0.05);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let x = s / 16; x < s; x += s / 4) disc(ctx, x, s * 0.25, s * 0.02);
  },
  lemon: (ctx, s) => {
    fill(ctx, '#f9fbf3', s);
    ctx.fillStyle = palette.emerald;
    petal(ctx, s * 0.5, s * 0.2, s * 0.22, s * 0.07, -2.2);
    petal(ctx, s * 0.5, s * 0.2, s * 0.22, s * 0.07, 2.2);
    ctx.fillStyle = palette.emeraldDeep;
    ctx.fillRect(s * 0.49, s * 0.12, s * 0.02, s * 0.12);
    lemon(ctx, s * 0.36, s * 0.55, s * 0.16, -0.5);
    lemon(ctx, s * 0.64, s * 0.62, s * 0.16, 0.4);
    ctx.strokeStyle = palette.cobaltLight;
    ctx.lineWidth = s * 0.02;
    ctx.strokeRect(s * 0.03, s * 0.03, s * 0.94, s * 0.94);
  },
  herringbone: (ctx, s) => {
    fill(ctx, palette.woodDeep, s);
    const woods = [palette.wood, '#d79a63', '#b97a45', '#e0aa72'];
    // Staircases of one long and one standing plank, repeated every half tile: seamless both ways.
    const w = s / 8;
    ctx.lineWidth = s * 0.008;
    ctx.strokeStyle = 'rgba(70,40,20,0.6)';
    let k = 0;
    const plank = (x: number, y: number, pw: number, ph: number): void => {
      ctx.fillStyle = woods[k++ % woods.length];
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeRect(x, y, pw, ph);
    };
    for (let c = -3; c <= 2; c++) {
      for (let n = -2; n <= 9; n++) {
        const x = n * w + (c * s) / 2;
        const y = n * w;
        plank(x, y, w * 2, w);
        plank(x, y + w, w, w * 2);
      }
    }
  },
  moroccoStar,
  turkiyeTulip,
  japanPine,
  portugalScroll,
  iranMedallion,
  indiaOgee,
  mexicoTalavera,
  italyLemons,
  uzbekStar,
};

const cache = new Map<PatternId, THREE.CanvasTexture>();

function makeCanvas(size: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** Texture for one tile unit; UVs in tile units make cut pieces keep the part of the motif they came from. */
export function patternTexture(id: PatternId): THREE.CanvasTexture | null {
  const cached = cache.get(id);
  if (cached) return cached;
  const canvas = makeCanvas(TEXTURE_SIZE);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return null;
  DRAW[id](ctx, TEXTURE_SIZE);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  cache.set(id, texture);
  return texture;
}

/** Small preview for the collection screen (data URL), drawn with the same code as the texture. */
export function patternPreview(id: PatternId, size = 96): string {
  const canvas = makeCanvas(size);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return '';
  DRAW[id](ctx, size);
  return canvas.toDataURL('image/png');
}

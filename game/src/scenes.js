'use strict';
/*
 * Lantern Lane — original procedural scenes for a spot-the-difference game.
 * Every picture is drawn with canvas paths at runtime; no image assets.
 * Each level draws the same scene twice: draw(ctx, false) is the original,
 * draw(ctx, true) is the altered copy. The `diffs` list names every change,
 * with the centre a player must click. Panel-local coordinates: 720 x 560.
 */

// ---------- tiny drawing helpers ----------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function circ(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function ell(ctx, x, y, rx, ry, fill, rot) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function line(ctx, x1, y1, x2, y2, stroke, width) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = stroke; ctx.lineWidth = width || 2; ctx.lineCap = 'round'; ctx.stroke();
}
function grad(ctx, x, y, w, h, stops) {
  const g = ctx.createLinearGradient(x, y, x, y + h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
// Deterministic scatter so both panels share identical texture.
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function glow(ctx, x, y, r, colour, alpha) {
  const n = parseInt(colour.slice(1), 16);
  const rgb = ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
  g.addColorStop(1, 'rgba(' + rgb + ',0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
function lantern(ctx, x, y, r, body, trim) {
  glow(ctx, x, y, r * 2.6, body, 0.35);
  ell(ctx, x, y, r, r * 0.82, body);
  ctx.strokeStyle = 'rgba(60,20,20,0.35)'; ctx.lineWidth = 1.4;
  for (const f of [-0.62, -0.32, 0, 0.32, 0.62]) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(2, r * Math.sqrt(1 - f * f) * 0.98), r * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  rr(ctx, x - r * 0.42, y - r * 0.98, r * 0.84, r * 0.24, 3); ctx.fillStyle = trim; ctx.fill();
  rr(ctx, x - r * 0.42, y + r * 0.74, r * 0.84, r * 0.24, 3); ctx.fillStyle = trim; ctx.fill();
  line(ctx, x, y + r * 0.98, x, y + r * 1.45, trim, 2.4);
  circ(ctx, x, y + r * 1.52, 3.2, trim);
}
function tiledRoof(ctx, x, y, w, h, colour, ridge) {
  poly(ctx, [[x - 14, y + h], [x + 26, y], [x + w - 26, y], [x + w + 14, y + h]], colour);
  ctx.strokeStyle = 'rgba(10,14,34,0.35)'; ctx.lineWidth = 2;
  for (let i = 1; i < 5; i++) {
    const yy = y + (h * i) / 5;
    line(ctx, x - 14 + i * 8, yy, x + w + 14 - i * 8, yy, 'rgba(10,14,34,0.30)', 2);
  }
  rr(ctx, x + 18, y - 7, w - 36, 10, 5); ctx.fillStyle = ridge; ctx.fill();
}
function windowPane(ctx, x, y, w, h, lit) {
  rr(ctx, x - 3, y - 3, w + 6, h + 6, 4); ctx.fillStyle = '#2c2440'; ctx.fill();
  rr(ctx, x, y, w, h, 3); ctx.fillStyle = lit ? '#ffd98a' : '#33406e'; ctx.fill();
  if (lit) glow(ctx, x + w / 2, y + h / 2, w * 1.5, '#ffca6a', 0.30);
  line(ctx, x + w / 2, y, x + w / 2, y + h, 'rgba(44,36,64,0.8)', 3);
  line(ctx, x, y + h / 2, x + w, y + h / 2, 'rgba(44,36,64,0.8)', 3);
  if (lit) { // curtain
    poly(ctx, [[x, y], [x + w * 0.34, y], [x + w * 0.2, y + h], [x, y + h]], 'rgba(214,90,90,0.75)');
  }
}
function catSilhouette(ctx, x, y, s, colour) {
  ctx.fillStyle = colour;
  ell(ctx, x, y, 26 * s, 15 * s, colour);                 // body
  circ(ctx, x + 24 * s, y - 13 * s, 12 * s, colour);      // head
  poly(ctx, [[x + 15 * s, y - 21 * s], [x + 19 * s, y - 34 * s], [x + 25 * s, y - 22 * s]], colour);
  poly(ctx, [[x + 27 * s, y - 22 * s], [x + 34 * s, y - 33 * s], [x + 36 * s, y - 19 * s]], colour);
  ctx.beginPath();                                        // tail curling up
  ctx.moveTo(x - 24 * s, y + 4 * s);
  ctx.quadraticCurveTo(x - 44 * s, y - 6 * s, x - 38 * s, y - 30 * s);
  ctx.strokeStyle = colour; ctx.lineWidth = 7 * s; ctx.lineCap = 'round'; ctx.stroke();
  circ(ctx, x + 28 * s, y - 15 * s, 2.1 * s, '#ffd98a');  // one amber eye
}
function birdOnWire(ctx, x, y, s, colour) {
  ell(ctx, x, y, 13 * s, 9 * s, colour, -0.25);
  circ(ctx, x + 12 * s, y - 7 * s, 6.5 * s, colour);
  poly(ctx, [[x + 18 * s, y - 8 * s], [x + 27 * s, y - 5 * s], [x + 18 * s, y - 3 * s]], '#e8a33d');
  poly(ctx, [[x - 11 * s, y + 2 * s], [x - 26 * s, y + 10 * s], [x - 9 * s, y + 9 * s]], colour);
  circ(ctx, x + 14 * s, y - 8 * s, 1.6 * s, '#fff6e0');
  line(ctx, x - 2 * s, y + 8 * s, x - 2 * s, y + 14 * s, colour, 2);
  line(ctx, x + 4 * s, y + 8 * s, x + 4 * s, y + 14 * s, colour, 2);
}
function flowerPot(ctx, x, y, s, bloom, leaf) {
  poly(ctx, [[x - 20 * s, y], [x + 20 * s, y], [x + 14 * s, y + 30 * s], [x - 14 * s, y + 30 * s]], '#a8552f');
  rr(ctx, x - 23 * s, y - 8 * s, 46 * s, 11 * s, 4); ctx.fillStyle = '#c2663a'; ctx.fill();
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const fx = x + (r() - 0.5) * 52 * s, fy = y - 16 * s - r() * 26 * s;
    line(ctx, x, y - 6 * s, fx, fy, leaf, 2.4);
    ell(ctx, (x + fx) / 2 + 5, (y + fy) / 2, 8 * s, 4 * s, leaf, -0.6);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      circ(ctx, fx + Math.cos(a) * 5.4 * s, fy + Math.sin(a) * 5.4 * s, 4.6 * s, bloom);
    }
    circ(ctx, fx, fy, 3.4 * s, '#ffe9a8');
  }
}

// ---------- Level 1: Lantern Lane (night market street) ----------
function drawLanternLane(ctx, alt) {
  grad(ctx, 0, 0, 720, 560, [[0, '#141f45'], [0.45, '#2c3a6e'], [0.72, '#6b4d78'], [1, '#3a2c50']]);
  const stars = rng(1234);
  for (let i = 0; i < 110; i++) {
    ctx.globalAlpha = 0.35 + stars() * 0.65;
    circ(ctx, stars() * 720, stars() * 250, stars() * 1.7 + 0.5, '#fff3d6');
  }
  ctx.globalAlpha = 1;
  // moon — DIFFERENCE: full moon vs crescent
  glow(ctx, 612, 86, 84, '#ffe9b0', 0.5);
  circ(ctx, 612, 86, 34, '#ffedb8');
  circ(ctx, 600, 76, 6, 'rgba(214,186,120,0.55)');
  circ(ctx, 624, 98, 4.5, 'rgba(214,186,120,0.55)');
  if (alt) circ(ctx, 632, 74, 30, '#232f5c');
  // distant rooftops
  ctx.fillStyle = '#232a52';
  poly(ctx, [[0, 300], [90, 238], [190, 300], [270, 252], [380, 300], [470, 244], [580, 300], [660, 258], [720, 300], [720, 360], [0, 360]]);
  // distant gate at the end of the street
  ctx.fillStyle = '#3d3468'; ctx.fillRect(322, 330, 116, 66);
  tiledRoof(ctx, 314, 302, 132, 32, '#2b2e57', '#3d4070');
  windowPane(ctx, 342, 346, 26, 34, true);
  windowPane(ctx, 392, 346, 26, 34, true);
  lantern(ctx, 380, 322, 13, '#e2543e', '#7a2e35');
  // street
  poly(ctx, [[238, 560], [330, 372], [430, 372], [540, 560]], '#4a3d63');
  const cob = rng(55);
  ctx.strokeStyle = 'rgba(255,220,170,0.16)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = 392 + i * 26, spread = 26 + i * 17;
    ctx.beginPath(); ctx.moveTo(380 - spread, y); ctx.lineTo(380 + spread, y); ctx.stroke();
  }
  for (let i = 0; i < 40; i++) ell(ctx, 300 + cob() * 180, 390 + cob() * 160, 9, 4, 'rgba(255,225,180,0.10)');
  glow(ctx, 380, 470, 190, '#ffb35c', 0.20);
  // left building
  ctx.fillStyle = '#5d4468'; ctx.fillRect(28, 300, 212, 220);
  ctx.fillStyle = '#6d5178'; ctx.fillRect(28, 300, 212, 26);
  tiledRoof(ctx, 16, 252, 236, 52, '#33355e', '#45487c');
  windowPane(ctx, 58, 344, 44, 58, true);
  windowPane(ctx, 150, 344, 44, 58, false);
  // door with wreath
  rr(ctx, 96, 440, 56, 80, 8); ctx.fillStyle = '#3d2b4d'; ctx.fill();
  ctx.beginPath(); ctx.arc(124, 472, 15, 0, Math.PI * 2);
  ctx.strokeStyle = '#4e9a5f'; ctx.lineWidth = 7; ctx.stroke();
  circ(ctx, 124, 458, 4.5, '#e2543e'); circ(ctx, 112, 482, 4, '#e2543e'); circ(ctx, 137, 482, 4, '#e2543e');
  circ(ctx, 142, 484, 4, '#e8b64c');
  // cat on the right roof, silhouetted against the sky — DIFFERENCE: cat present vs gone
  if (!alt) catSilhouette(ctx, 548, 228, 1.05, '#14172e');
  // right building
  ctx.fillStyle = '#54406b'; ctx.fillRect(492, 288, 204, 232);
  ctx.fillStyle = '#644e7d'; ctx.fillRect(492, 288, 204, 26);
  tiledRoof(ctx, 480, 238, 228, 54, '#2e3059', '#42467a');
  windowPane(ctx, 524, 330, 44, 58, false);
  // DIFFERENCE: this window is lit vs dark
  windowPane(ctx, 616, 330, 44, 58, !alt);
  rr(ctx, 566, 448, 58, 72, 8); ctx.fillStyle = '#382a4c'; ctx.fill();
  circ(ctx, 614, 486, 4, '#e8b64c');
  // hanging sign between buildings — DIFFERENCE: round emblem vs diamond
  line(ctx, 356, 232, 356, 256, '#1d2142', 4);
  rr(ctx, 322, 256, 68, 86, 10); ctx.fillStyle = '#7a2e35'; ctx.fill();
  rr(ctx, 330, 264, 52, 70, 7); ctx.fillStyle = '#93393f'; ctx.fill();
  if (!alt) {
    ctx.beginPath(); ctx.arc(356, 299, 19, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 5; ctx.stroke();
    circ(ctx, 356, 299, 6, '#ffd98a');
  } else {
    poly(ctx, [[356, 276], [378, 299], [356, 322], [334, 299]], '#ffd98a');
    circ(ctx, 356, 299, 6, '#93393f');
  }
  // market stall, right foreground — DIFFERENCE: awning colour
  const awn = alt ? '#3e6fb8' : '#c94f43';
  for (let i = 0; i < 6; i++) {
    poly(ctx, [[486 + i * 38, 402], [524 + i * 38, 402], [516 + i * 38, 438], [478 + i * 38, 438]],
      i % 2 ? '#f2e3c8' : awn);
  }
  ctx.fillStyle = '#6b4a35'; ctx.fillRect(492, 438, 206, 16);
  ctx.fillStyle = '#54382a'; ctx.fillRect(500, 454, 14, 66); ctx.fillRect(676, 454, 14, 66);
  // jars and bowls on the counter
  const jarCols = ['#d98e4a', '#7fb069', '#c94f43', '#e8b64c', '#5b8e7d'];
  jarCols.forEach((c, i) => {
    const jx = 524 + i * 38;
    ell(ctx, jx, 424, 14, 12, c);
    rr(ctx, jx - 8, 406, 16, 8, 3); ctx.fillStyle = '#3d2b4d'; ctx.fill();
  });
  // teapot with steam, left foreground stall table
  ctx.fillStyle = '#6b4a35'; ctx.fillRect(36, 470, 150, 14);
  ctx.fillStyle = '#54382a'; ctx.fillRect(46, 484, 12, 44); ctx.fillRect(162, 484, 12, 44);
  ell(ctx, 104, 452, 30, 20, '#38618c');
  poly(ctx, [[128, 444], [152, 432], [154, 444], [130, 456]], '#38618c');
  ctx.beginPath(); ctx.arc(76, 450, 13, Math.PI * 0.6, Math.PI * 1.7);
  ctx.strokeStyle = '#38618c'; ctx.lineWidth = 6; ctx.stroke();
  circ(ctx, 104, 430, 6, '#2c4a6e');
  ctx.strokeStyle = 'rgba(255,246,230,0.75)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (const sx of [92, 108, 124]) {
    ctx.beginPath(); ctx.moveTo(sx, 420);
    ctx.bezierCurveTo(sx - 8, 404, sx + 8, 394, sx, 378); ctx.stroke();
  }
  ell(ctx, 158, 462, 13, 7, '#f2e3c8'); ell(ctx, 158, 459, 10, 5, '#8a5a33');
  // crates
  rr(ctx, 250, 492, 52, 44, 5); ctx.fillStyle = '#7a5638'; ctx.fill();
  line(ctx, 250, 514, 302, 514, '#5d4028', 4); line(ctx, 276, 492, 276, 536, '#5d4028', 4);
  circ(ctx, 262, 490, 10, '#e2543e'); circ(ctx, 282, 488, 10, '#e8a33d'); circ(ctx, 272, 478, 10, '#d94f6a');
  // flower pot, bottom left — DIFFERENCE: pink blooms vs yellow
  flowerPot(ctx, 84, 516, 1, alt ? '#f2c94c' : '#ef7fa8', '#4e9a5f');
  flowerPot(ctx, 660, 522, 0.85, '#b388eb', '#47855a');
  // lantern strings across the street
  const strings = [
    { y0: 128, sag: 58, n: 7, cols: ['#e2543e', '#e8a33d', '#ef7fa8', '#e2543e', '#7fb069', '#e8a33d', '#e2543e'] },
    { y0: 196, sag: 46, n: 6, cols: ['#e8a33d', '#5b8e7d', '#e2543e', '#ef7fa8', '#e8a33d', '#5b8e7d'] },
  ];
  strings.forEach((s, si) => {
    ctx.beginPath(); ctx.moveTo(-10, s.y0);
    ctx.quadraticCurveTo(360, s.y0 + s.sag * 2, 730, s.y0 - 14);
    ctx.strokeStyle = 'rgba(16,18,40,0.85)'; ctx.lineWidth = 3; ctx.stroke();
    for (let i = 0; i < s.n; i++) {
      const t = (i + 0.5) / s.n;
      const x = -10 + t * 740;
      const y = (1 - t) * (1 - t) * s.y0 + 2 * (1 - t) * t * (s.y0 + s.sag * 2) + t * t * (s.y0 - 14);
      let col = s.cols[i];
      // DIFFERENCE: one lantern on the top string turns teal
      if (si === 0 && i === 1) col = alt ? '#2bb3a3' : '#e8a33d';
      line(ctx, x, y, x, y + 12, '#1d2142', 2.6);
      lantern(ctx, x, y + 12 + 17, 19, col, '#7a2e35');
    }
  });
  // wire with a bird — DIFFERENCE: bird present vs gone
  ctx.beginPath(); ctx.moveTo(180, 96); ctx.quadraticCurveTo(360, 140, 560, 92);
  ctx.strokeStyle = 'rgba(16,18,40,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  if (!alt) birdOnWire(ctx, 292, 102, 1.2, '#3d4176');
  birdOnWire(ctx, 452, 98, 0.95, '#464b82');
  // ground shadow vignette
  grad(ctx, 0, 500, 720, 60, [[0, 'rgba(10,8,26,0)'], [1, 'rgba(10,8,26,0.45)']]);
}

// ---------- Level 2: Harbor Dawn ----------
function sailBoat(ctx, x, y, s, sail, hull, flagCol) {
  ell(ctx, x, y + 34 * s, 62 * s, 9 * s, 'rgba(255,240,214,0.35)');
  line(ctx, x, y - 118 * s, x, y + 22 * s, '#5d4028', 5 * s);
  poly(ctx, [[x + 6 * s, y - 112 * s], [x + 6 * s, y + 8 * s], [x + 58 * s, y + 8 * s]], sail);
  poly(ctx, [[x - 6 * s, y - 96 * s], [x - 6 * s, y + 8 * s], [x - 44 * s, y + 8 * s]], '#f7ecd4');
  ctx.strokeStyle = 'rgba(120,80,50,0.35)'; ctx.lineWidth = 2 * s;
  for (let i = 1; i < 4; i++) line(ctx, x + 6 * s, y + (8 - i * 30) * s, x + (58 - i * 13) * s, y + (8 - i * 30) * s, 'rgba(120,80,50,0.35)', 2 * s);
  if (flagCol) poly(ctx, [[x, y - 118 * s], [x + 30 * s, y - 108 * s], [x, y - 98 * s]], flagCol);
  poly(ctx, [[x - 58 * s, y + 14 * s], [x + 62 * s, y + 14 * s], [x + 42 * s, y + 40 * s], [x - 38 * s, y + 40 * s]], hull);
  rr(ctx, x - 58 * s, y + 8 * s, 120 * s, 10 * s, 4 * s); ctx.fillStyle = '#8a5a33'; ctx.fill();
  circ(ctx, x - 24 * s, y + 26 * s, 5 * s, '#ffe9a8');
  circ(ctx, x + 2 * s, y + 26 * s, 5 * s, '#ffe9a8');
  circ(ctx, x + 28 * s, y + 26 * s, 5 * s, '#ffe9a8');
}
function gull(ctx, x, y, s, colour) {
  ctx.beginPath();
  ctx.moveTo(x - 20 * s, y);
  ctx.quadraticCurveTo(x - 8 * s, y - 11 * s, x, y);
  ctx.quadraticCurveTo(x + 8 * s, y - 11 * s, x + 20 * s, y);
  ctx.strokeStyle = colour; ctx.lineWidth = 3.4 * s; ctx.lineCap = 'round'; ctx.stroke();
}
function drawHarborDawn(ctx, alt) {
  grad(ctx, 0, 0, 720, 330, [[0, '#7fb2d9'], [0.5, '#f2c48d'], [1, '#ffd9a0']]);
  // sun — DIFFERENCE: clear sun vs sun behind a cloud band
  glow(ctx, 128, 104, 96, '#ffdf9e', 0.65);
  circ(ctx, 128, 104, 38, '#ffe9a8');
  circ(ctx, 128, 104, 30, '#fff3c4');
  if (alt) {
    ell(ctx, 128, 112, 58, 17, '#fdf0dd'); ell(ctx, 96, 102, 34, 14, '#fdf0dd'); ell(ctx, 162, 104, 36, 15, '#fdf0dd');
  }
  // clouds
  for (const [cx, cy, s] of [[330, 74, 1], [520, 52, 0.8], [648, 116, 0.7], [228, 150, 0.6]]) {
    ell(ctx, cx, cy, 52 * s, 16 * s, 'rgba(255,244,226,0.9)');
    ell(ctx, cx - 30 * s, cy + 6 * s, 34 * s, 12 * s, 'rgba(255,244,226,0.9)');
    ell(ctx, cx + 32 * s, cy + 6 * s, 36 * s, 13 * s, 'rgba(255,244,226,0.9)');
  }
  // gulls — DIFFERENCE: one extra gull
  gull(ctx, 262, 118, 1, '#4a5a74'); gull(ctx, 420, 92, 0.8, '#4a5a74'); gull(ctx, 566, 150, 0.9, '#54657f');
  if (!alt) gull(ctx, 168, 176, 0.95, '#42536e');
  // distant hills
  poly(ctx, [[0, 318], [120, 262], [260, 318]], '#7d9bb5');
  poly(ctx, [[180, 318], [330, 276], [470, 318]], '#8fabc2');
  // sea
  grad(ctx, 0, 318, 720, 242, [[0, '#5e93b8'], [0.4, '#3f74a0'], [1, '#2c5a84']]);
  const spark = rng(909);
  for (let i = 0; i < 90; i++) {
    const sx = spark() * 720, sy = 330 + spark() * 200, len = 8 + spark() * 26;
    ctx.globalAlpha = 0.18 + spark() * 0.4;
    line(ctx, sx, sy, sx + len, sy, spark() > 0.6 ? '#ffd9a0' : '#cfe8f7', 2.6);
  }
  ctx.globalAlpha = 1;
  // sun glitter path
  for (let i = 0; i < 16; i++) {
    const gy = 334 + i * 13, gw = 16 + i * 4;
    ctx.globalAlpha = 0.5 - i * 0.02;
    line(ctx, 128 - gw / 2 + (i % 3 - 1) * 8, gy, 128 + gw / 2 + (i % 3 - 1) * 8, gy, '#ffe1a0', 3.4);
  }
  ctx.globalAlpha = 1;
  // small boat, left
  sailBoat(ctx, 128, 356, 0.62, '#f7ecd4', '#7a4a35', '#5b8e7d');
  // main boat — DIFFERENCE: sail colour, and DIFFERENCE: mast flag colour
  sailBoat(ctx, 322, 372, 1.06, alt ? '#e2725b' : '#fdf3da', '#8c3b34', alt ? '#3e6fb8' : '#e8a33d');
  // lighthouse on rocks, right
  poly(ctx, [[540, 470], [586, 404], [668, 404], [706, 470], [706, 500], [540, 500]], '#5a6274');
  poly(ctx, [[566, 470], [600, 420], [648, 420], [682, 470]], '#6b7488');
  // tower with bands — DIFFERENCE: middle band colour
  const bands = ['#f4efe4', alt ? '#2bb3a3' : '#d94f43', '#f4efe4', '#d94f43', '#f4efe4'];
  bands.forEach((c, i) => {
    const yTop = 176 + i * 46, wTop = 30 + i * 3.4, wBot = 30 + (i + 1) * 3.4;
    poly(ctx, [[624 - wTop, yTop], [624 + wTop, yTop], [624 + wBot, yTop + 46], [624 - wBot, yTop + 46]], c);
  });
  rr(ctx, 612, 300, 24, 34, 9); ctx.fillStyle = '#33405c'; ctx.fill(); // door
  circ(ctx, 624, 252, 8, '#33405c'); circ(ctx, 624, 252, 4.6, '#ffe9a8');
  rr(ctx, 588, 162, 72, 14, 5); ctx.fillStyle = '#33405c'; ctx.fill();  // gallery
  // lamp room — DIFFERENCE: lamp lit vs dark
  rr(ctx, 600, 122, 48, 42, 5); ctx.fillStyle = alt ? '#46536e' : '#ffd98a'; ctx.fill();
  if (!alt) glow(ctx, 624, 143, 74, '#ffca6a', 0.55);
  line(ctx, 612, 122, 612, 164, '#33405c', 4); line(ctx, 636, 122, 636, 164, '#33405c', 4);
  poly(ctx, [[594, 124], [624, 92], [654, 124]], '#33405c');
  circ(ctx, 624, 88, 5, '#33405c');
  // buoy — DIFFERENCE: red vs yellow
  ell(ctx, 508, 486, 34, 8, 'rgba(255,240,214,0.35)');
  poly(ctx, [[492, 486], [524, 486], [516, 448], [500, 448]], alt ? '#f2c94c' : '#d94f43');
  rr(ctx, 496, 462, 24, 9, 3); ctx.fillStyle = '#f4efe4'; ctx.fill();
  circ(ctx, 508, 442, 6, '#33405c');
  // dock foreground
  poly(ctx, [[0, 560], [0, 492], [330, 492], [392, 560]], '#7a5638');
  ctx.strokeStyle = 'rgba(60,38,22,0.55)'; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) line(ctx, 0, 504 + i * 11, 338 + i * 9, 504 + i * 11, 'rgba(60,38,22,0.45)', 3);
  for (const px of [36, 150, 268]) { ctx.fillStyle = '#5d4028'; ctx.fillRect(px, 486, 14, 52); }
  // crates and barrel on the dock — DIFFERENCE: starfish on the crate
  rr(ctx, 56, 438, 62, 54, 5); ctx.fillStyle = '#96683f'; ctx.fill();
  line(ctx, 56, 465, 118, 465, '#6e4a2b', 4); line(ctx, 87, 438, 87, 492, '#6e4a2b', 4);
  rr(ctx, 74, 398, 48, 42, 5); ctx.fillStyle = '#a97848'; ctx.fill();
  line(ctx, 74, 419, 122, 419, '#7a5638', 4);
  if (!alt) {
    ctx.save(); ctx.translate(87, 465); ctx.rotate(0.4);
    ctx.fillStyle = '#ef8f5a'; ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rad = i % 2 ? 7 : 16;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  ell(ctx, 168, 470, 24, 26, '#7a4a35');
  ctx.strokeStyle = '#54382a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(168, 458, 23, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(168, 484, 23, 7, 0, 0, Math.PI * 2); ctx.stroke();
  // coiled rope + lantern post
  ctx.strokeStyle = '#d9b380'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(238, 502, 20, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(238, 502, 12, 0, Math.PI * 2); ctx.stroke();
  line(ctx, 306, 492, 306, 404, '#33405c', 6);
  line(ctx, 306, 404, 338, 404, '#33405c', 6);
  lantern(ctx, 344, 432, 15, '#e8a33d', '#7a2e35');
  // fishing net draped on a rail
  ctx.strokeStyle = 'rgba(244,239,228,0.55)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    line(ctx, 196 + i * 14, 452, 206 + i * 14, 492, 'rgba(244,239,228,0.5)', 1.6);
    line(ctx, 196, 452 + i * 10, 262, 462 + i * 8, 'rgba(244,239,228,0.5)', 1.6);
  }
}

// ---------- Level 3: Blossom Garden ----------
function koi(ctx, x, y, s, body, patch, flip) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -s : s, s);
  ell(ctx, 0, 0, 30, 11, body);
  poly(ctx, [[-28, 0], [-46, -13], [-42, 0], [-46, 13]], body);
  ell(ctx, 8, -2, 11, 6, patch);
  ell(ctx, -12, 3, 8, 5, patch);
  circ(ctx, 22, -3, 2.6, '#26303e');
  ctx.restore();
}
function drawBlossomGarden(ctx, alt) {
  grad(ctx, 0, 0, 720, 560, [[0, '#a8d8ea'], [0.42, '#d8efdc'], [1, '#b7dcb0']]);
  circ(ctx, 648, 70, 30, '#fff3c4'); glow(ctx, 648, 70, 76, '#ffdf9e', 0.5);
  for (const [cx, cy, s] of [[300, 62, 0.9], [492, 96, 0.65]]) {
    ell(ctx, cx, cy, 50 * s, 15 * s, 'rgba(255,255,255,0.92)');
    ell(ctx, cx + 34 * s, cy + 5 * s, 34 * s, 12 * s, 'rgba(255,255,255,0.92)');
  }
  // bamboo fence
  for (let x = 6; x < 720; x += 26) {
    rr(ctx, x, 196 + ((x * 7) % 13), 15, 128, 6);
    ctx.fillStyle = x % 52 ? '#9db877' : '#8cab66'; ctx.fill();
  }
  ctx.fillStyle = 'rgba(90,110,60,0.55)'; ctx.fillRect(0, 236, 720, 7); ctx.fillRect(0, 292, 720, 7);
  // lawn
  grad(ctx, 0, 318, 720, 242, [[0, '#8fce7e'], [1, '#5da85e']]);
  const blades = rng(31);
  ctx.strokeStyle = 'rgba(46,110,52,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 130; i++) {
    const bx = blades() * 720, by = 330 + blades() * 220;
    line(ctx, bx, by, bx + 3, by - 9, 'rgba(46,110,52,0.45)', 2);
  }
  // cherry tree, left — DIFFERENCE: blossom colour on the high branch
  ctx.strokeStyle = '#5d4030'; ctx.lineCap = 'round';
  ctx.lineWidth = 26; ctx.beginPath(); ctx.moveTo(96, 380); ctx.quadraticCurveTo(104, 280, 132, 196); ctx.stroke();
  ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(122, 238); ctx.quadraticCurveTo(196, 196, 268, 188); ctx.stroke();
  ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(116, 262); ctx.quadraticCurveTo(52, 226, 22, 176); ctx.stroke();
  const blossom = (cx, cy, r, col, seed) => {
    const br = rng(seed);
    for (let i = 0; i < 26; i++) {
      const a = br() * Math.PI * 2, d = br() * r;
      circ(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.62, 13 + br() * 15, col);
    }
  };
  blossom(86, 168, 86, '#f6b8cd', 5);
  blossom(238, 172, 66, '#f9c9d8', 6);
  blossom(150, 116, 58, alt ? '#fdf6ee' : '#f6b8cd', 7);
  // falling petals
  const petals = rng(88);
  for (let i = 0; i < 26; i++) ell(ctx, 40 + petals() * 330, 180 + petals() * 190, 5, 3, 'rgba(249,201,216,0.9)', petals() * 3);
  // pond
  ell(ctx, 330, 486, 302, 72, '#4f9db8');
  ell(ctx, 330, 478, 288, 64, '#63b4cc');
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.4;
  for (const [rx, ry, rw] of [[180, 462, 44], [420, 512, 58], [540, 466, 36], [268, 522, 40]]) {
    ctx.beginPath(); ctx.ellipse(rx, ry, rw, rw * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // koi — DIFFERENCE: orange koi vs white-and-red koi
  koi(ctx, 240, 478, 1, alt ? '#fdf6ee' : '#ef8f3c', alt ? '#d94f43' : '#fdf6ee', false);
  koi(ctx, 452, 504, 0.8, '#fdf6ee', '#ef8f3c', true);
  koi(ctx, 150, 512, 0.66, '#d94f43', '#fdf6ee', false);
  // lily pads + lotus; frog — DIFFERENCE: frog present vs gone
  for (const [lx, ly, lr] of [[520, 486, 30], [96, 466, 24], [356, 452, 20]]) {
    ctx.beginPath(); ctx.moveTo(lx, ly);
    ctx.arc(lx, ly, lr, 0.5, Math.PI * 2 - 0.4); ctx.closePath();
    ctx.fillStyle = '#4e9a5f'; ctx.fill();
  }
  for (let p = 0; p < 5; p++) {
    const a = -Math.PI / 2 + (p - 2) * 0.5;
    ell(ctx, 356 + Math.cos(a) * 10, 442 + Math.sin(a) * 8, 7, 11, '#f6b8cd', a + Math.PI / 2);
  }
  circ(ctx, 356, 446, 5, '#ffe9a8');
  if (!alt) {
    ell(ctx, 520, 478, 17, 12, '#5da85e');
    circ(ctx, 510, 466, 6.5, '#5da85e'); circ(ctx, 530, 466, 6.5, '#5da85e');
    circ(ctx, 510, 465, 3, '#fff'); circ(ctx, 530, 465, 3, '#fff');
    circ(ctx, 510, 465, 1.6, '#26303e'); circ(ctx, 530, 465, 1.6, '#26303e');
    ctx.beginPath(); ctx.arc(520, 476, 8, 0.25, Math.PI - 0.25);
    ctx.strokeStyle = '#38663c'; ctx.lineWidth = 2.4; ctx.stroke();
    circ(ctx, 503, 476, 3.4, 'rgba(239,127,168,0.8)'); circ(ctx, 537, 476, 3.4, 'rgba(239,127,168,0.8)');
  }
  // arched bridge over the pond's narrow end
  ctx.strokeStyle = '#b5523c'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(330, 500, 128, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
  ctx.strokeStyle = '#8c3b2e'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(330, 486, 128, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.22 + i * 0.093);
    const bx = 330 + Math.cos(a) * 128, by = 500 + Math.sin(a) * 128;
    line(ctx, bx, by - 4, bx, by - 30, '#8c3b2e', 6);
    circ(ctx, bx, by - 33, 4.6, '#e8b64c');
  }
  // stone lantern — DIFFERENCE: lit vs unlit
  const slx = 116, sly = 392;
  poly(ctx, [[slx - 26, sly + 58], [slx + 26, sly + 58], [slx + 18, sly + 40], [slx - 18, sly + 40]], '#8b93a1');
  rr(ctx, slx - 9, sly + 8, 18, 34, 4); ctx.fillStyle = '#9aa2b1'; ctx.fill();
  rr(ctx, slx - 24, sly - 26, 48, 36, 6); ctx.fillStyle = '#8b93a1'; ctx.fill();
  rr(ctx, slx - 14, sly - 18, 28, 20, 4); ctx.fillStyle = alt ? '#5a6274' : '#ffd98a'; ctx.fill();
  if (!alt) glow(ctx, slx, sly - 8, 58, '#ffca6a', 0.55);
  poly(ctx, [[slx - 34, sly - 24], [slx, sly - 52], [slx + 34, sly - 24]], '#767f8f');
  circ(ctx, slx, sly - 56, 7, '#8b93a1');
  // tea table + umbrella, right — DIFFERENCE: umbrella colour; DIFFERENCE: teapot colour
  line(ctx, 584, 408, 584, 300, '#5d4030', 6);
  const umb = alt ? '#8b6cc9' : '#d94f43';
  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI + (i / 6) * Math.PI, a1 = Math.PI + ((i + 1) / 6) * Math.PI;
    poly(ctx, [[584, 296], [584 + Math.cos(a0) * 104, 296 + Math.sin(a0) * 62],
               [584 + Math.cos(a1) * 104, 296 + Math.sin(a1) * 62]], i % 2 ? '#fdf3da' : umb);
  }
  circ(ctx, 584, 230, 6, '#e8b64c');
  rr(ctx, 516, 398, 136, 14, 5); ctx.fillStyle = '#7a5638'; ctx.fill();
  ctx.fillStyle = '#5d4028'; ctx.fillRect(528, 412, 12, 40); ctx.fillRect(628, 412, 12, 40);
  ell(ctx, 560, 382, 24, 16, alt ? '#38618c' : '#c94f43');
  poly(ctx, [[580, 376], [600, 366], [601, 376], [582, 386]], alt ? '#38618c' : '#c94f43');
  circ(ctx, 560, 364, 5, '#33405c');
  ell(ctx, 612, 390, 12, 6.4, '#fdf6ee'); ell(ctx, 612, 388, 9, 4.4, '#8a5a33');
  ell(ctx, 634, 390, 12, 6.4, '#fdf6ee'); ell(ctx, 634, 388, 9, 4.4, '#8a5a33');
  // stepping stones + tulip bed — DIFFERENCE: tulip colour
  for (const [sx, sy, sr] of [[636, 522, 30], [560, 540, 34], [468, 548, 30]]) ell(ctx, sx, sy, sr, 11, '#a9b2bf');
  const tulip = alt ? '#f2c94c' : '#ef7fa8';
  const tr = rng(64);
  for (let i = 0; i < 14; i++) {
    const tx = 622 + tr() * 86, ty = 452 + tr() * 34;
    line(ctx, tx, ty + 18, tx, ty, '#47855a', 3);
    poly(ctx, [[tx - 7, ty - 12], [tx - 2, ty - 4], [tx, ty - 14], [tx + 3, ty - 4], [tx + 7, ty - 12], [tx + 5, ty + 2], [tx - 5, ty + 2]], tulip);
  }
  flowerPot(ctx, 676, 392, 0.8, '#b388eb', '#47855a');
  // butterfly — DIFFERENCE: present vs gone
  if (!alt) {
    const bx = 392, by = 210;
    ell(ctx, bx - 13, by - 6, 14, 9, '#8b6cc9', -0.6);
    ell(ctx, bx + 13, by - 6, 14, 9, '#8b6cc9', 0.6);
    ell(ctx, bx - 10, by + 8, 10, 7, '#b388eb', 0.5);
    ell(ctx, bx + 10, by + 8, 10, 7, '#b388eb', -0.5);
    ell(ctx, bx, by, 3.4, 13, '#33405c');
    line(ctx, bx, by - 12, bx - 9, by - 24, '#33405c', 2);
    line(ctx, bx, by - 12, bx + 9, by - 24, '#33405c', 2);
    circ(ctx, bx - 9, by - 25, 3, '#e8b64c'); circ(ctx, bx + 9, by - 25, 3, '#e8b64c');
  }
  // shrubs
  for (const [sx, sy, sr] of [[238, 356, 40], [470, 348, 34], [36, 372, 36]]) {
    circ(ctx, sx, sy, sr * 0.62, '#5da85e');
    circ(ctx, sx - sr * 0.55, sy + 8, sr * 0.45, '#6cb96a');
    circ(ctx, sx + sr * 0.55, sy + 8, sr * 0.45, '#549c58');
    const srng = rng(sx);
    for (let i = 0; i < 7; i++) circ(ctx, sx + (srng() - 0.5) * sr * 1.5, sy + (srng() - 0.5) * sr * 0.7, 4, '#fdf6ee');
  }
}

const LEVELS = [
  {
    name: 'Lantern Lane', sub: 'A night-market street, just after dusk', time: 180, draw: drawLanternLane,
    diffs: [
      { x: 612, y: 86, r: 40, label: 'The moon changed phase' },
      { x: 148, y: 195, r: 30, label: 'A lantern turned teal' },
      { x: 548, y: 224, r: 44, label: 'The roof cat slipped away' },
      { x: 638, y: 359, r: 36, label: 'A window went dark' },
      { x: 356, y: 299, r: 38, label: 'The sign emblem changed' },
      { x: 600, y: 420, r: 52, label: 'The stall awning changed colour' },
      { x: 292, y: 108, r: 34, label: 'A bird left the wire' },
      { x: 84, y: 492, r: 40, label: 'The flowers changed colour' },
    ],
  },
  {
    name: 'Harbor Dawn', sub: 'First light over the fishing boats', time: 180, draw: drawHarborDawn,
    diffs: [
      { x: 128, y: 104, r: 46, label: 'A cloud crossed the sun' },
      { x: 168, y: 176, r: 36, label: 'A gull flew off' },
      { x: 352, y: 318, r: 56, label: 'The big sail changed colour' },
      { x: 336, y: 258, r: 34, label: 'The mast flag changed colour' },
      { x: 624, y: 245, r: 40, label: 'A lighthouse band changed colour' },
      { x: 624, y: 143, r: 36, label: 'The lighthouse lamp went out' },
      { x: 508, y: 466, r: 36, label: 'The buoy changed colour' },
      { x: 87, y: 465, r: 36, label: 'The starfish vanished' },
    ],
  },
  {
    name: 'Blossom Garden', sub: 'Tea by the koi pond, petals falling', time: 210, draw: drawBlossomGarden,
    diffs: [
      { x: 150, y: 116, r: 58, label: 'Blossom turned white' },
      { x: 392, y: 210, r: 36, label: 'The butterfly fluttered away' },
      { x: 116, y: 384, r: 42, label: 'The stone lantern went out' },
      { x: 584, y: 268, r: 62, label: 'The umbrella changed colour' },
      { x: 560, y: 382, r: 36, label: 'The teapot changed colour' },
      { x: 240, y: 478, r: 44, label: 'A koi changed its colours' },
      { x: 520, y: 476, r: 36, label: 'The frog hopped off' },
      { x: 664, y: 468, r: 48, label: 'The tulips changed colour' },
    ],
  },
];

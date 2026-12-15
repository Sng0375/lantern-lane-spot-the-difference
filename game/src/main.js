'use strict';
/*
 * Lantern Lane — a spot-the-difference game.
 * Click (or move the keyboard cursor and press Enter) on either picture
 * where the two scenes disagree. Find every difference before time runs out.
 * Keys: arrows move the cursor, Tab switches picture, Enter marks,
 * H hint, R restart, M sound, 1-3 choose a level.
 */
const W = 1600, H = 900;
const PANEL = { w: 720, h: 560, y: 142, leftX: 56, rightX: 824 };
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');           // 1..4: deterministic screenshot states
const startLevel = Math.min(2, Math.max(0, (parseInt(params.get('level') || '1', 10) || 1) - 1));

let levelIndex = startLevel;
let found = new Set();
let score = 0, mistakes = 0, hintsLeft = 3, hintsUsed = 0;
let timeLeft = LEVELS[0].time, playing = false, finished = false, won = false;
let message = '', messageUntil = 0;
let hintDiff = null, hintUntil = 0;
let marks = [];        // transient wrong-click crosses {x,y,panel,until}
let particles = [];    // celebration sparks
let mouse = { x: -999, y: -999, panel: -1 };
let cursor = { panel: 0, x: 360, y: 280, visible: false };
let soundOn = true, audio = null;
let sceneCache = [null, null];
let lastTick = performance.now();
let shakeUntil = 0;
const starsByLevel = loadStars();

function loadStars() {
  try { return JSON.parse(localStorage.getItem('lantern-lane-stars') || '{}'); }
  catch (e) { return {}; }
}
function saveStars() {
  try { localStorage.setItem('lantern-lane-stars', JSON.stringify(starsByLevel)); } catch (e) { /* offline file */ }
}

// ---------- sound: tiny synthesized chimes, no audio files ----------
function beep(freq, dur, type, gain, when) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + (when || 0);
    const osc = audio.createOscillator(), g = audio.createGain();
    osc.type = type || 'sine'; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audio.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (e) { /* sound is optional */ }
}
const sndFound = () => { beep(880, 0.18, 'sine', 0.14); beep(1318, 0.26, 'sine', 0.12, 0.09); };
const sndWrong = () => beep(196, 0.22, 'triangle', 0.14);
const sndWin = () => [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.34, 'sine', 0.13, i * 0.13));
const sndHint = () => beep(1568, 0.2, 'sine', 0.08);

// ---------- level flow ----------
function renderScenes() {
  sceneCache = [false, true].map((alt) => {
    const c = document.createElement('canvas');
    c.width = PANEL.w; c.height = PANEL.h;
    LEVELS[levelIndex].draw(c.getContext('2d'), alt);
    return c;
  });
}
function startLevelGame(i) {
  levelIndex = i;
  found = new Set(); mistakes = 0; hintsLeft = 3; hintsUsed = 0;
  timeLeft = LEVELS[i].time; playing = true; finished = false; won = false;
  hintDiff = null; marks = []; particles = [];
  renderScenes();
  say(LEVELS[i].name + ' — find ' + LEVELS[i].diffs.length + ' differences.');
  announce(LEVELS[i].name + '. Find ' + LEVELS[i].diffs.length + ' differences.');
}
function say(text, ms) { message = text; messageUntil = performance.now() + (ms || 2600); }
function announce(text) { if (statusEl) statusEl.textContent = text; }
function remaining() { return LEVELS[levelIndex].diffs.length - found.size; }

function finish(win) {
  finished = true; playing = false; won = win;
  if (win) {
    const bonus = Math.round(timeLeft) * 5;
    score += bonus;
    const stars = mistakes === 0 && hintsUsed === 0 ? 3 : (mistakes <= 3 ? 2 : 1);
    if (!starsByLevel[levelIndex] || stars > starsByLevel[levelIndex]) {
      starsByLevel[levelIndex] = stars; saveStars();
    }
    sndWin();
    burst(PANEL.leftX + 360, PANEL.y + 240); burst(PANEL.rightX + 360, PANEL.y + 240);
    say('Level complete! Time bonus +' + bonus);
    announce('Level complete. ' + stars + ' stars.');
  } else {
    sndWrong();
    say('Time up — ' + remaining() + ' still hiding. Press R to retry.');
    announce('Time up. ' + remaining() + ' differences remain.');
  }
}
function burst(x, y) {
  const cols = ['#ffd98a', '#ef7fa8', '#7fb069', '#5b8e7d', '#f2c94c'];
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, v = 1.4 + Math.random() * 4.4;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.2, life: 1, col: cols[i % cols.length] });
  }
}

// ---------- marking a difference ----------
function mark(panel, lx, ly) {
  if (!playing) return;
  const diffs = LEVELS[levelIndex].diffs;
  let best = -1, bestDist = 1e9;
  diffs.forEach((d, i) => {
    if (found.has(i)) return;
    const dist = Math.hypot(lx - d.x, ly - d.y);
    if (dist < d.r + 16 && dist < bestDist) { best = i; bestDist = dist; }
  });
  if (best >= 0) {
    found.add(best);
    const gained = 100 + Math.max(0, 40 - Math.floor(bestDist / 2));
    score += gained;
    if (hintDiff === best) hintDiff = null;
    sndFound();
    const px = (panel === 0 ? PANEL.leftX : PANEL.rightX) + diffs[best].x;
    burst(px, PANEL.y + diffs[best].y);
    say(diffs[best].label + '  +' + gained + '   ·   ' + remaining() + ' to go');
    announce('Found. ' + remaining() + ' remaining.');
    if (remaining() === 0) finish(true);
  } else {
    mistakes++;
    timeLeft = Math.max(0, timeLeft - 5);
    shakeUntil = performance.now() + 280;
    marks.push({ panel, x: lx, y: ly, until: performance.now() + 750 });
    sndWrong();
    say('Not there — minus 5 seconds.');
    announce('Wrong spot. Minus 5 seconds.');
    if (timeLeft <= 0) finish(false);
  }
}
function useHint() {
  if (!playing || hintsLeft <= 0) { if (playing) say('No hints left this level.'); return; }
  const open = LEVELS[levelIndex].diffs.map((d, i) => i).filter((i) => !found.has(i));
  if (!open.length) return;
  hintDiff = open[Math.floor(Math.random() * open.length)];
  hintUntil = performance.now() + 1600;
  hintsLeft--; hintsUsed++;
  sndHint();
  say('Hint: watch the pulsing ring…');
}

// ---------- drawing ----------
function pill(x, y, w, label, value, accent) {
  rr(ctx, x, y, w, 52, 14); ctx.fillStyle = 'rgba(255,248,232,0.10)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#cdbfe0'; ctx.font = '600 15px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(label.toUpperCase(), x + 16, y + 21);
  ctx.fillStyle = accent || '#fff6e0'; ctx.font = '700 25px Georgia, serif';
  ctx.fillText(value, x + 16, y + 46);
}
function button(x, y, w, label, active) {
  rr(ctx, x, y, w, 52, 14);
  ctx.fillStyle = active ? '#e8a33d' : 'rgba(255,248,232,0.12)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = active ? '#33241a' : '#fff6e0';
  ctx.font = '700 20px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + 34);
  return { x, y, w, h: 52 };
}
let buttons = [];
function draw(now) {
  const shake = now < shakeUntil ? Math.sin(now / 18) * 5 : 0;
  ctx.save(); ctx.translate(shake, 0);
  grad(ctx, 0, 0, W, H, [[0, '#241a3d'], [0.55, '#33234f'], [1, '#1d1430']]);
  // faint paper lanterns in the page background
  const bg = rng(2026);
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.05 + bg() * 0.06;
    circ(ctx, bg() * W, bg() * H, 14 + bg() * 30, '#ffb35c');
  }
  ctx.globalAlpha = 1;
  // header
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 46px Georgia, serif';
  ctx.fillText('Lantern Lane', 56, 62);
  ctx.fillStyle = '#cdbfe0'; ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('spot the difference · ' + LEVELS[levelIndex].name + ' — ' + LEVELS[levelIndex].sub, 58, 96);
  const mins = Math.floor(timeLeft / 60), secs = Math.floor(timeLeft % 60);
  pill(892, 34, 150, 'Remaining', String(remaining()) + ' / ' + LEVELS[levelIndex].diffs.length, '#ffd98a');
  pill(1058, 34, 140, 'Time', mins + ':' + String(secs).padStart(2, '0'), timeLeft <= 30 && playing ? '#ff9d8a' : '#fff6e0');
  pill(1214, 34, 140, 'Score', String(score));
  pill(1370, 34, 174, 'Mistakes', '✕'.repeat(Math.min(mistakes, 6)) || '—', mistakes ? '#ff9d8a' : '#fff6e0');
  // panels
  for (let p = 0; p < 2; p++) {
    const px = p === 0 ? PANEL.leftX : PANEL.rightX;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    rr(ctx, px - 6, PANEL.y - 6, PANEL.w + 12, PANEL.h + 12, 20);
    ctx.fillStyle = '#f2e3c8'; ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, px, PANEL.y, PANEL.w, PANEL.h, 14); ctx.clip();
    ctx.drawImage(sceneCache[p], px, PANEL.y);
    drawMarkers(p, now);
    ctx.restore();
    ctx.fillStyle = '#8a7a5c'; ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(p === 0 ? 'ORIGINAL' : 'CHANGED COPY', px + PANEL.w / 2, PANEL.y + PANEL.h + 34);
  }
  drawMagnifier();
  drawCursor(now);
  // footer: progress dots, message, buttons
  const diffs = LEVELS[levelIndex].diffs;
  diffs.forEach((d, i) => {
    const dx = 76 + i * 44, dy = 792;
    circ(ctx, dx, dy, 15, found.has(i) ? '#7fb069' : 'rgba(255,248,232,0.14)');
    ctx.strokeStyle = 'rgba(255,217,138,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(dx, dy, 15, 0, Math.PI * 2); ctx.stroke();
    if (found.has(i)) {
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(dx - 7, dy); ctx.lineTo(dx - 2, dy + 6); ctx.lineTo(dx + 8, dy - 7); ctx.stroke();
    }
  });
  ctx.textAlign = 'left'; ctx.fillStyle = '#cdbfe0'; ctx.font = '600 16px Georgia, serif';
  ctx.fillText('FOUND', 60, 756);
  if (now < messageUntil) {
    ctx.fillStyle = '#fff6e0'; ctx.font = 'italic 24px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(message, 800, 800);
  } else {
    ctx.fillStyle = 'rgba(205,191,224,0.75)'; ctx.font = 'italic 20px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('Click either picture where they disagree · hover for the magnifier · H hint · R restart', 800, 800);
  }
  buttons = [
    { id: 'hint', ...button(1096, 762, 150, 'Hint ×' + hintsLeft + '  (H)', false) },
    { id: 'restart', ...button(1262, 762, 130, 'Restart', false) },
    { id: 'sound', ...button(1408, 762, 136, soundOn ? 'Sound on' : 'Muted', false) },
  ];
  // level tabs
  LEVELS.forEach((lv, i) => {
    const label = (i + 1) + ' · ' + lv.name + (starsByLevel[i] ? '  ' + '★'.repeat(starsByLevel[i]) : '');
    buttons.push({ id: 'level' + i, ...button(56 + i * 252, 828, 238, label, i === levelIndex) });
  });
  ctx.fillStyle = 'rgba(205,191,224,0.7)'; ctx.font = 'italic 18px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText('Wrong clicks cost 5 seconds. Finish clean for three stars.', 1544, 862);
  drawParticles();
  if (finished) drawEndCard();
  ctx.restore();
}
function drawMarkers(panel, now) {
  const px = panel === 0 ? PANEL.leftX : PANEL.rightX;
  LEVELS[levelIndex].diffs.forEach((d, i) => {
    const x = px + d.x, y = PANEL.y + d.y;
    if (found.has(i)) {
      const pulse = 1 + Math.sin(now / 320 + i) * 0.05;
      ctx.beginPath(); ctx.arc(x, y, (d.r + 8) * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 6; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, (d.r + 8) * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = '#e8a33d'; ctx.lineWidth = 3; ctx.stroke();
      circ(ctx, x + d.r * 0.78, y - d.r * 0.78, 13, '#7fb069');
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + d.r * 0.78 - 6, y - d.r * 0.78);
      ctx.lineTo(x + d.r * 0.78 - 1.5, y - d.r * 0.78 + 5);
      ctx.lineTo(x + d.r * 0.78 + 7, y - d.r * 0.78 - 6);
      ctx.stroke();
    } else if (hintDiff === i && now < hintUntil) {
      const r = d.r + 16 + Math.sin(now / 130) * 7;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#6ee7e0'; ctx.lineWidth = 4.4;
      ctx.setLineDash([12, 9]); ctx.stroke(); ctx.setLineDash([]);
    }
  });
  marks.filter((m) => m.panel === panel && now < m.until).forEach((m) => {
    const x = px + m.x, y = PANEL.y + m.y, s = 15;
    ctx.strokeStyle = '#ff6b57'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
    ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
    ctx.stroke();
  });
}
function drawMagnifier() {
  if (mouse.panel < 0 || finished) return;
  const px = mouse.panel === 0 ? PANEL.leftX : PANEL.rightX;
  const lx = mouse.x - px, ly = mouse.y - PANEL.y;
  const R = 92, zoom = 1.9;
  ctx.save();
  ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(sceneCache[mouse.panel],
    lx - R / zoom, ly - R / zoom, (R * 2) / zoom, (R * 2) / zoom,
    mouse.x - R, mouse.y - R, R * 2, R * 2);
  // markers inside the lens, at zoomed positions
  LEVELS[levelIndex].diffs.forEach((d, i) => {
    if (!found.has(i)) return;
    const zx = mouse.x + (d.x - lx) * zoom, zy = mouse.y + (d.y - ly) * zoom;
    ctx.beginPath(); ctx.arc(zx, zy, (d.r + 8) * zoom, 0, Math.PI * 2);
    ctx.strokeStyle = '#e8a33d'; ctx.lineWidth = 4; ctx.stroke();
  });
  ctx.restore();
  ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath(); ctx.arc(mouse.x, mouse.y, R + 4, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(51,36,26,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  line(ctx, mouse.x + R * 0.72, mouse.y + R * 0.72, mouse.x + R * 1.12, mouse.y + R * 1.12, '#8a5a33', 13);
  circ(ctx, mouse.x, mouse.y, 3, 'rgba(255,246,224,0.9)');
}
function drawCursor(now) {
  if (!cursor.visible || finished) return;
  const px = cursor.panel === 0 ? PANEL.leftX : PANEL.rightX;
  const x = px + cursor.x, y = PANEL.y + cursor.y;
  const r = 26 + Math.sin(now / 240) * 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#6ee7e0'; ctx.lineWidth = 3.6; ctx.stroke();
  line(ctx, x - r - 9, y, x - 8, y, '#6ee7e0', 3.4);
  line(ctx, x + 8, y, x + r + 9, y, '#6ee7e0', 3.4);
  line(ctx, x, y - r - 9, x, y - 8, '#6ee7e0', 3.4);
  line(ctx, x, y + 8, x, y + r + 9, '#6ee7e0', 3.4);
}
function drawParticles() {
  particles = particles.filter((p) => p.life > 0);
  particles.forEach((p) => {
    ctx.globalAlpha = Math.max(0, p.life);
    circ(ctx, p.x, p.y, 4.2, p.col);
    p.x += p.vx; p.y += p.vy; p.vy += 0.09; p.life -= 0.016;
  });
  ctx.globalAlpha = 1;
}
function drawEndCard() {
  ctx.fillStyle = 'rgba(20,12,36,0.62)'; ctx.fillRect(0, 0, W, H);
  const cw = 620, ch = 380, cx = (W - cw) / 2, cy = (H - ch) / 2;
  rr(ctx, cx, cy, cw, ch, 26); ctx.fillStyle = '#fff6e0'; ctx.fill();
  ctx.strokeStyle = '#e8a33d'; ctx.lineWidth = 4; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#33241a'; ctx.font = '700 52px Georgia, serif';
  ctx.fillText(won ? 'Every difference found!' : 'The lanterns dim…', W / 2, cy + 92);
  if (won) {
    const stars = starsByLevel[levelIndex] || 1;
    ctx.font = '64px Georgia, serif';
    ctx.fillStyle = '#e8a33d';
    ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), W / 2, cy + 168);
  }
  ctx.fillStyle = '#5d4a63'; ctx.font = 'italic 25px Georgia, serif';
  ctx.fillText(won
    ? LEVELS[levelIndex].name + ' complete · score ' + score + ' · ' + mistakes + ' mistakes'
    : remaining() + ' differences were still hiding in ' + LEVELS[levelIndex].name + '.',
    W / 2, cy + 224);
  const next = levelIndex < LEVELS.length - 1;
  buttons.push({ id: won && next ? 'next' : 'again', ...button(W / 2 - 150, cy + 262, 300, won && next ? 'Next level  →' : 'Play again  (R)', true) });
}

// ---------- input ----------
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
}
canvas.addEventListener('pointermove', (e) => {
  const p = toGame(e); mouse.x = p.x; mouse.y = p.y; mouse.panel = -1;
  for (let i = 0; i < 2; i++) {
    const px = i === 0 ? PANEL.leftX : PANEL.rightX;
    if (p.x >= px && p.x <= px + PANEL.w && p.y >= PANEL.y && p.y <= PANEL.y + PANEL.h) mouse.panel = i;
  }
});
canvas.addEventListener('pointerleave', () => { mouse.panel = -1; });
canvas.addEventListener('pointerdown', (e) => {
  const p = toGame(e);
  for (const b of buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.id === 'hint') useHint();
      else if (b.id === 'restart' || b.id === 'again') startLevelGame(levelIndex);
      else if (b.id === 'next') startLevelGame(levelIndex + 1);
      else if (b.id === 'sound') { soundOn = !soundOn; say(soundOn ? 'Sound on.' : 'Sound off.'); }
      else if (b.id.startsWith('level')) startLevelGame(parseInt(b.id.slice(5), 10));
      return;
    }
  }
  for (let i = 0; i < 2; i++) {
    const px = i === 0 ? PANEL.leftX : PANEL.rightX;
    if (p.x >= px && p.x <= px + PANEL.w && p.y >= PANEL.y && p.y <= PANEL.y + PANEL.h) {
      cursor.panel = i; cursor.x = p.x - px; cursor.y = p.y - PANEL.y;
      mark(i, p.x - px, p.y - PANEL.y);
      return;
    }
  }
});
window.addEventListener('keydown', (e) => {
  const step = e.shiftKey ? 42 : 16;
  if (e.key === 'ArrowLeft') { cursor.x = Math.max(0, cursor.x - step); cursor.visible = true; e.preventDefault(); }
  else if (e.key === 'ArrowRight') { cursor.x = Math.min(PANEL.w, cursor.x + step); cursor.visible = true; e.preventDefault(); }
  else if (e.key === 'ArrowUp') { cursor.y = Math.max(0, cursor.y - step); cursor.visible = true; e.preventDefault(); }
  else if (e.key === 'ArrowDown') { cursor.y = Math.min(PANEL.h, cursor.y + step); cursor.visible = true; e.preventDefault(); }
  else if (e.key === 'Tab') { cursor.panel = 1 - cursor.panel; cursor.visible = true; e.preventDefault(); }
  else if (e.key === 'Enter' || e.key === ' ') { cursor.visible = true; mark(cursor.panel, cursor.x, cursor.y); e.preventDefault(); }
  else if (e.key === 'h' || e.key === 'H') useHint();
  else if (e.key === 'r' || e.key === 'R') startLevelGame(levelIndex);
  else if (e.key === 'm' || e.key === 'M') soundOn = !soundOn;
  else if (e.key >= '1' && e.key <= '3') startLevelGame(parseInt(e.key, 10) - 1);
});

// ---------- main loop ----------
function frame(now) {
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (playing && !shotMode) {
    timeLeft -= dt;
    if (timeLeft <= 0) { timeLeft = 0; finish(false); }
  }
  draw(now);
  requestAnimationFrame(frame);
}

// ---------- boot / screenshot states ----------
function boot() {
  if (shotMode) {
    // Deterministic mid-game states for the entry screenshots: three found,
    // several still hiding, the remaining counter on show.
    const shot = parseInt(shotMode, 10) || 1;
    startLevelGame(Math.min(2, shot - 1));
    found = new Set([0, 1, 3]);
    score = 340; mistakes = shot === 4 ? 1 : 0; hintsLeft = 2;
    timeLeft = shot === 3 ? 154 : 134;
    say(LEVELS[levelIndex].diffs[3].label + '  +120   ·   ' + remaining() + ' to go', 1e12);
    if (shot === 4) {
      startLevelGame(0);
      found = new Set([0, 1, 3, 4]); score = 470; mistakes = 1; hintsLeft = 2; timeLeft = 121;
      hintDiff = 5; hintUntil = performance.now() + 1e12;
      mouse = { x: PANEL.rightX + 392, y: PANEL.y + 322, panel: 1 };
      say('Hint: watch the pulsing ring…', 1e12);
    }
    playing = true;
  } else {
    startLevelGame(startLevel);
  }
  requestAnimationFrame(frame);
}
boot();

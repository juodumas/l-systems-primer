/* ===========================================================================
   L-SYSTEM PRIMER
   ---------------------------------------------------------------------------
   A retro three-monitor teaching machine. This file is deliberately built as
   a set of flat sections so it can be extended without archaeology:

     1. CONFIG      dimensions, palette, world geometry
     2. FONT        a 5x7 bitmap font and text helpers
     3. UTIL        small maths, wrapping, time
     4. AUDIO       procedural, no assets
     5. LSYS        pure functions: expansion + turtle geometry
     6. PROGRAM     the editable state and the preset library
     7. PLANT       the world-space phosphor canvases
     8. ROOM        backdrop, monitors, light, HUD chrome
     9. APPS        what each monitor's screen shows
    10. CAMERA      fly-to, follow, clamped pan/zoom
    11. UI          cards, lesson flow, pointer + keyboard
    12. LOOP        the frame

   To add a lesson: append to LESSONS. Each needs a preset, a focus monitor,
   body text, a task line, and a check(program). To add a preset: append to
   PRESETS. To add a symbol: extend LSYS.turtle and the reference card in one
   place each.
   =========================================================================== */
(() => {
'use strict';

/* ---------------------------------------------------------------------------
   1. CONFIG
   --------------------------------------------------------------------------- */
const W = 640, H = 360;
const WORLD = { w: 760, h: 1100 };
const FLOOR_Y = 886;
// The plant leaves the top of the middle monitor, wherever that monitor is.
function p3Origin() {
  const m = MONITORS.p3;
  return { x: m.cx, y: m.screen.y };
}

const PHOS = {
  p1: { id: 'p1', name: '', role: 'GRAMMAR', main: '#3dff88', dim: '#1a5c33', bright: '#c8ffdd', glass: '#04160c', bloom: 'rgba(60,255,140,' },
  p3: { id: 'p3', name: '', role: 'RESULT',  main: '#ffb648', dim: '#6b4415', bright: '#ffe6b8', glass: '#160d02', bloom: 'rgba(255,170,60,' },
  p4: { id: 'p4', name: '', role: 'TRACE',   main: '#dfe9ff', dim: '#43506b', bright: '#ffffff', glass: '#080b12', bloom: 'rgba(200,220,255,' }
};

const MONITORS = {
  p1: { phos: PHOS.p1, screen: { x: 40,  y: 712, w: 176, h: 112 }, bezel: 18 },
  p3: { phos: PHOS.p3, screen: { x: 272, y: 686, w: 196, h: 128 }, bezel: 20 },
  p4: { phos: PHOS.p4, screen: { x: 520, y: 712, w: 176, h: 112 }, bezel: 18 }
};
for (const m of Object.values(MONITORS)) {
  m.cx = m.screen.x + m.screen.w / 2;
  m.cy = m.screen.y + m.screen.h / 2;
}

// Each screen is drawn straight into the scene, in world coordinates, at the
// full backing-store resolution. Text snaps its glyph pixels to the device
// grid, so legibility is the same at every camera zoom instead of depending on
// which integer upscale the monitor happens to be at.
function beginScreen(m) {
  const s = m.screen;
  ctx.save();
  ctx.beginPath();
  ctx.rect(s.x, s.y, s.w, s.h);
  ctx.clip();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = m.phos.glass;
  ctx.fillRect(0, 0, s.w, s.h);
  screenScanlines(m);
  // Vignette and reflection belong to the glass, painted before the content.
  // On top they would dim exactly the text the reader is trying to read.
  const v = ctx.createRadialGradient(s.w / 2, s.h / 2, Math.min(s.w, s.h) * .30,
    s.w / 2, s.h / 2, s.w * .64);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(.72, 'rgba(0,0,0,.10)');
  v.addColorStop(1, 'rgba(0,0,0,.46)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, s.w, s.h); ctx.clip();
  ctx.fillStyle = 'rgba(190,220,255,.02)';
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.lineTo(s.w, -4);
  ctx.lineTo(s.w, 22);
  ctx.lineTo(0, 46);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  return ctx;
}

// Scanlines belong to the glass, so they are painted under the phosphor text.
// Over the text they would chop every glyph into dashes at some zoom levels.
function screenScanlines(m) {
  const s = m.screen;
  const dr = {
    x: (s.x - camera.x) * camera.zoom * viewScale + canvas.width / 2,
    y: (s.y - camera.y) * camera.zoom * viewScale + canvas.height / 2,
    w: s.w * camera.zoom * viewScale,
    h: s.h * camera.zoom * viewScale
  };
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,.13)';
  for (let yy = Math.round(dr.y); yy < dr.y + dr.h; yy += 3) {
    ctx.fillRect(Math.round(dr.x), yy, Math.round(dr.w), 1);
  }
  ctx.restore();
}
function endScreen() { ctx.restore(); }
function lodActive() {
  return viewScale * camera.zoom * 6 < 10;
}
function drawLodScreen(m, status) {
  const g = beginScreen(m), p = m.phos;
  const w = m.screen.w, h = m.screen.h;
  if (p.name) text(g, p.name, w / 2, h / 2 - 24, p.main, 2, 'center');
  text(g, p.role, w / 2, p.name ? h / 2 - 4 : h / 2 - 14, p.main, 2, 'center');
  if (status) text(g, status, w / 2, h - 16, p.main, 2, 'center');
  endScreen();
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;

const canvasEl = canvas;
const live = document.getElementById('live');

// The page draws in a 640x360 world; the backing store follows the viewport so
// text and linework are sharp at any window size. `viewScale` is device pixels
// per world unit.
let viewScale = 1;
function fitCanvas() {
  const r = canvasEl.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.round(r.width * dpr));
  const h = Math.max(180, Math.round(r.height * dpr));
  if (canvasEl.width !== w || canvasEl.height !== h) {
    canvasEl.width = w; canvasEl.height = h;
  }
  viewScale = w / W;
}
window.addEventListener('resize', fitCanvas);

/* ---------------------------------------------------------------------------
   2. FONT
   --------------------------------------------------------------------------- */
// 5x7 bitmap font
// ---------------------------------------------------------------------------
const FONT_SRC = {
  'A': '01110/10001/10001/11111/10001/10001/10001',
  'B': '11110/10001/10001/11110/10001/10001/11110',
  'C': '01110/10001/10000/10000/10000/10001/01110',
  'D': '11110/10001/10001/10001/10001/10001/11110',
  'E': '11111/10000/10000/11110/10000/10000/11111',
  'F': '11111/10000/10000/11110/10000/10000/10000',
  'G': '01110/10001/10000/10111/10001/10001/01110',
  'H': '10001/10001/10001/11111/10001/10001/10001',
  'I': '11111/00100/00100/00100/00100/00100/11111',
  'J': '00111/00010/00010/00010/10010/10010/01100',
  'K': '10001/10010/10100/11000/10100/10010/10001',
  'L': '10000/10000/10000/10000/10000/10000/11111',
  'M': '10001/11011/10101/10101/10001/10001/10001',
  'N': '10001/11001/10101/10011/10001/10001/10001',
  'O': '01110/10001/10001/10001/10001/10001/01110',
  'P': '11110/10001/10001/11110/10000/10000/10000',
  'Q': '01110/10001/10001/10001/10101/10010/01101',
  'R': '11110/10001/10001/11110/10100/10010/10001',
  'S': '01111/10000/10000/01110/00001/00001/11110',
  'T': '11111/00100/00100/00100/00100/00100/00100',
  'U': '10001/10001/10001/10001/10001/10001/01110',
  'V': '10001/10001/10001/10001/10001/01010/00100',
  'W': '10001/10001/10001/10101/10101/11011/10001',
  'X': '10001/10001/01010/00100/01010/10001/10001',
  'Y': '10001/01010/00100/00100/00100/00100/00100',
  'Z': '11111/00001/00010/00100/01000/10000/11111',
  '0': '01110/10001/10011/10101/11001/10001/01110',
  '1': '00100/01100/00100/00100/00100/00100/01110',
  '2': '01110/10001/00001/00010/00100/01000/11111',
  '3': '11110/00001/00001/01110/00001/00001/11110',
  '4': '00010/00110/01010/10010/11111/00010/00010',
  '5': '11111/10000/10000/11110/00001/00001/11110',
  '6': '01110/10000/10000/11110/10001/10001/01110',
  '7': '11111/00001/00010/00100/01000/01000/01000',
  '8': '01110/10001/10001/01110/10001/10001/01110',
  '9': '01110/10001/10001/01111/00001/00001/01110',
  '.': '00000/00000/00000/00000/00000/00110/00110',
  ',': '00000/00000/00000/00000/00110/00110/00100',
  ':': '00000/00110/00110/00000/00110/00110/00000',
  ';': '00000/00110/00110/00000/00110/00110/00100',
  '!': '00100/00100/00100/00100/00100/00000/00100',
  '?': '01110/10001/00001/00010/00100/00000/00100',
  '-': '00000/00000/00000/11111/00000/00000/00000',
  "'": '00100/00100/00000/00000/00000/00000/00000',
  '"': '01010/01010/00000/00000/00000/00000/00000',
  '/': '00001/00010/00010/00100/01000/01000/10000',
  '(': '00010/00100/01000/01000/01000/00100/00010',
  ')': '01000/00100/00010/00010/00010/00100/01000',
  '+': '00000/00100/00100/11111/00100/00100/00000',
  '=': '00000/11111/00000/11111/00000/00000/00000',
  '[': '01110/01000/01000/01000/01000/01000/01110',
  ']': '01110/00010/00010/00010/00010/00010/01110',
  '<': '00010/00100/01000/10000/01000/00100/00010',
  '>': '01000/00100/00010/00001/00010/00100/01000',
  ' ': '00000/00000/00000/00000/00000/00000/00000'
};
const FONT = {};
for (const [ch, rows] of Object.entries(FONT_SRC)) FONT[ch] = rows.split('/').map(r => r.split('').map(c => c === '1'));

// 3x5 bitmap font for lecture cards. Half the pitch of the screen font, so a
// card covers much less of the room; the monitors keep the 5x7 face.
const FONT3_SRC = {
  'A': '010/101/111/101/101',
  'B': '110/101/110/101/110',
  'C': '011/100/100/100/011',
  'D': '110/101/101/101/110',
  'E': '111/100/110/100/111',
  'F': '111/100/110/100/100',
  'G': '011/100/101/101/011',
  'H': '101/101/111/101/101',
  'I': '111/010/010/010/111',
  'J': '001/001/001/101/010',
  'K': '101/101/110/101/101',
  'L': '100/100/100/100/111',
  'M': '101/111/111/101/101',
  'N': '110/101/101/101/101',
  'O': '010/101/101/101/010',
  'P': '110/101/110/100/100',
  'Q': '010/101/101/110/011',
  'R': '110/101/110/101/101',
  'S': '011/100/010/001/110',
  'T': '111/010/010/010/010',
  'U': '101/101/101/101/111',
  'V': '101/101/101/101/010',
  'W': '101/101/111/111/101',
  'X': '101/101/010/101/101',
  'Y': '101/101/010/010/010',
  'Z': '111/001/010/100/111',
  '0': '111/101/101/101/111',
  '1': '010/110/010/010/111',
  '2': '110/001/010/100/111',
  '3': '111/001/011/001/111',
  '4': '101/101/111/001/001',
  '5': '111/100/110/001/110',
  '6': '011/100/111/101/111',
  '7': '111/001/010/010/010',
  '8': '111/101/111/101/111',
  '9': '111/101/111/001/110',
  '.': '000/000/000/000/010',
  ',': '000/000/000/010/100',
  ':': '000/010/000/010/000',
  ';': '000/010/000/010/100',
  '!': '010/010/010/000/010',
  '?': '110/001/010/000/010',
  '-': '000/000/111/000/000',
  "'": '010/010/000/000/000',
  '"': '101/101/000/000/000',
  '/': '001/001/010/100/100',
  '(': '001/010/010/010/001',
  ')': '100/010/010/010/100',
  '+': '000/010/111/010/000',
  '=': '000/111/000/111/000',
  '[': '011/010/010/010/011',
  ']': '110/010/010/010/110',
  '<': '001/010/100/010/001',
  '>': '100/010/001/010/100',
  ' ': '000/000/000/000/000'
};
const FONT3 = {};
for (const [ch, rows] of Object.entries(FONT3_SRC)) FONT3[ch] = rows.split('/').map(r => r.split('').map(c => c === '1'));

function textWidth3(s) {
  const n = String(s).length;
  return n ? n * 4 - 1 : 0;
}
function text3(g, s, x, y, color = '#dcebe2', align = 'left', alpha = 1) {
  s = String(s).toUpperCase();
  if (!s.length) return;
  let ox = Math.round(x);
  if (align === 'center') ox = Math.round(x - textWidth3(s) / 2);
  else if (align === 'right') ox = Math.round(x - textWidth3(s));
  const oy = Math.round(y);
  const m = g.getTransform();
  const path = new Path2D();
  for (let i = 0; i < s.length; i++) {
    const rows = FONT3[s[i]] || FONT3['?'];
    for (let r = 0; r < 5; r++) {
      const row = rows[r];
      let c = 0;
      while (c < 3) {
        if (!row[c]) { c++; continue; }
        let c2 = c;
        while (c2 + 1 < 3 && row[c2 + 1]) c2++;
        const dx = Math.round(m.a * (ox + c) + m.e);
        const dx2 = Math.round(m.a * (ox + (c2 + 1)) + m.e);
        const dy = Math.round(m.d * (oy + r) + m.f);
        const dy2 = Math.round(m.d * (oy + (r + 1)) + m.f);
        path.rect(dx, dy, Math.max(1, dx2 - dx), Math.max(1, dy2 - dy));
        c = c2 + 1;
      }
    }
    ox += 4;
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fill(path);
  g.restore();
}

function textWidth(s, scale = 1) {
  const n = String(s).length;
  return n ? n * 6 * scale - scale : 0;
}
function text(g, s, x, y, color = '#c8ffdd', scale = 1, align = 'left', alpha = 1) {
  s = String(s).toUpperCase();
  if (!s.length) return;
  let ox = Math.round(x);
  if (align === 'center') ox = Math.round(x - textWidth(s, scale) / 2);
  else if (align === 'right') ox = Math.round(x - textWidth(s, scale));
  const oy = Math.round(y);
  const m = g.getTransform();
  const path = new Path2D();
  for (let i = 0; i < s.length; i++) {
    const rows = FONT[s[i]] || FONT['?'];
    for (let r = 0; r < 7; r++) {
      const row = rows[r];
      let c = 0;
      while (c < 5) {
        if (!row[c]) { c++; continue; }
        let c2 = c;
        while (c2 + 1 < 5 && row[c2 + 1]) c2++;
        const dx = Math.round(m.a * (ox + c * scale) + m.e);
        const dx2 = Math.round(m.a * (ox + (c2 + 1) * scale) + m.e);
        const dy = Math.round(m.d * (oy + r * scale) + m.f);
        const dy2 = Math.round(m.d * (oy + (r + 1) * scale) + m.f);
        path.rect(dx, dy, Math.max(1, dx2 - dx), Math.max(1, dy2 - dy));
        c = c2 + 1;
      }
    }
    ox += 6 * scale;
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fill(path);
  g.restore();
}
/* ---------------------------------------------------------------------------
   3. UTIL
   --------------------------------------------------------------------------- */
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const now = () => performance.now() / 1000;
function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 2) + '..' : s; }

/* ---------------------------------------------------------------------------
   4. AUDIO  (procedural, created on first gesture)
   --------------------------------------------------------------------------- */
let ac = null, master = null, muted = false, noiseBuf = null;
function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = muted ? 0 : .55;
  master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // room hum
  const g = ac.createGain(); g.gain.value = .028;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
  const o1 = ac.createOscillator(); o1.type = 'sine'; o1.frequency.value = 50;
  const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = 100.3;
  const og = ac.createGain(); og.gain.value = .5;
  o1.connect(og); o2.connect(og); og.connect(lp); lp.connect(g); g.connect(master);
  o1.start(); o2.start();
  const ns = ac.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
  const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 1800; nf.Q.value = .5;
  const ng = ac.createGain(); ng.gain.value = .006;
  ns.connect(nf); nf.connect(ng); ng.connect(master); ns.start();
}
function tone(t0, dur, f0, f1, gain, type = 'sine') {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(.02, dur * .2));
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + .02);
}
function noise(t0, dur, f0, f1, gain, type = 'bandpass', q = 1) {
  if (!ac) return;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t0); s.stop(t0 + dur + .02);
}
function sClick() { if (!ac) return; const t0 = ac.currentTime; noise(t0, .04, 3200, 1200, .05, 'bandpass', 2); tone(t0, .05, 900, 700, .01, 'square'); }
function sThunk() { if (!ac) return; const t0 = ac.currentTime; tone(t0, .18, 90, 55, .08); noise(t0, .12, 700, 200, .06, 'lowpass'); }
function sExecute() { if (!ac) return; const t0 = ac.currentTime; tone(t0, .3, 120, 480, .05, 'square'); noise(t0, .4, 400, 2400, .03, 'bandpass', 1.6); }
function sDone() { if (!ac) return; const t0 = ac.currentTime; tone(t0, .5, 300, 300, .02); tone(t0 + .06, .6, 450, 450, .015); }
function toggleMute() {
  initAudio(); muted = !muted;
  if (master) master.gain.linearRampToValueAtTime(muted ? 0 : .55, ac.currentTime + .1);
}

/* ---------------------------------------------------------------------------
   5. LSYS  — pure. Everything the machine knows about rewriting lives here.
   --------------------------------------------------------------------------- */
const LSYS = (() => {
  const CAP = 160000;

  // Single parallel rewrite pass. Undefined symbols stand for themselves;
  // an empty rule erases its symbol (standard D0L erasure).
  function step(s, rules, cap) {
    const limit = cap || CAP;
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const r = rules[s[i]];
      out += (r !== undefined) ? r : s[i];
      if (out.length > limit) throw new Error('TOO BIG');
    }
    return out;
  }

  // Turtle interpretation. Returns unit-space segments and a bounding box.
  // Action set (the whole vocabulary):
  //   F G  forward, drawing
  //   + -  turn by the angle
  //   [ ]  push / pop the pen      everything else: rewrite-only variable
  // TAPER is a property of the interpreter: each bracket level shortens the
  // step. Set it to 1 for pure geometry.
  function turtle(str, angleDeg, taper) {
    const rad = angleDeg * Math.PI / 180;
    const t = (taper === undefined) ? 1 : taper;
    let x = 0, y = 0, a = -Math.PI / 2, len = 1;
    const stack = [];
    const segs = [];
    let minX = 0, minY = 0, maxX = 0, maxY = 0;
    let drew = 0;
    for (let i = 0; i < str.length; i++) {
      const c = str[i];
      if (c === 'F' || c === 'G') {
        const nx = x + Math.cos(a) * len;
        const ny = y + Math.sin(a) * len;
        segs.push({ x1: x, y1: y, x2: nx, y2: ny, i });
        x = nx; y = ny;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
        drew++;
      } else if (c === '+') {
        a -= rad;
      } else if (c === '-') {
        a += rad;
      } else if (c === '[') {
        stack.push({ x, y, a, len });
        len *= t;
      } else if (c === ']') {
        const s = stack.pop();
        if (s) { x = s.x; y = s.y; a = s.a; len = s.len; }
      }
    }
    return { segs, drew, bbox: { minX, minY, maxX, maxY } };
  }

  // Unit geometry -> world pixels. The drawing hangs from the middle monitor.
  function place(geo, origin) {
    const b = geo.bbox;
    const w = Math.max(b.maxX - b.minX, 1);
    const h = Math.max(b.maxY - b.minY, 1);
    const scale = Math.min(520 / w, 560 / h, 1e4);
    const ox = origin.x - ((b.minX + b.maxX) / 2) * scale;
    const oy = origin.y - b.maxY * scale;
    const segs = geo.segs.map(s => ({
      x1: ox + s.x1 * scale, y1: oy + s.y1 * scale,
      x2: ox + s.x2 * scale, y2: oy + s.y2 * scale,
      i: s.i
    }));
    const box = {
      x1: ox + b.minX * scale, y1: oy + b.minY * scale,
      x2: ox + b.maxX * scale, y2: oy + b.maxY * scale
    };
    return { segs, box, scale };
  }

  return { step, turtle, place, CAP };
})();

/* ---------------------------------------------------------------------------
   6. PROGRAM — one editable system, plus the preset library.
   --------------------------------------------------------------------------- */
const program = {
  axiom: 'X',
  rules: { X: 'F[+X][-X]FX', F: 'FF' },
  angle: 25,
  iter: 5,
  step: 6,
  glow: 1.6,
  taper: .82
};

function cloneProgram(p) {
  return { ...p, rules: { ...p.rules } };
}
function loadProgram(p) {
  const c = cloneProgram(p);
  Object.assign(program, c);
  editor.field = null;
  editor.scroll = 0;
  trace.gen = 0;
  trace.scroll = 0;
  trace.pin = -1;
  invalidate();
}
const PRESETS = {
  tree:     { axiom: 'X', rules: { X: 'F[+X][-X]FX', F: 'FF' }, angle: 25, iter: 6, step: 1, glow: 2.0, taper: .95 },
  line:     { axiom: 'F', rules: {}, angle: 25, iter: 0, step: 6, glow: 1.2, taper: .82 },
  square:   { axiom: 'F+F+F+F+', rules: {}, angle: 90, iter: 0, step: 7, glow: 1.2, taper: 1 },
  koch:     { axiom: 'F--F--F', rules: { F: 'F+F--F+F' }, angle: 60, iter: 3, step: 2, glow: 1.5, taper: 1 },
  branch:   { axiom: 'F', rules: { F: 'F[+F]F[-F]F' }, angle: 25, iter: 4, step: 2, glow: 1.5, taper: .85 },
  fern:     { axiom: 'X', rules: { X: 'F[+X]F[-X]+X', F: 'FF' }, angle: 20, iter: 6, step: 1, glow: 2.2, taper: .8 },
  sierp:    { axiom: 'F-G-G', rules: { F: 'F-G+F+G-F', G: 'GG' }, angle: 120, iter: 4, step: 3, glow: 1.4, taper: 1 },
  hilbert:  { axiom: 'A', rules: { A: '-BF+AFA+FB-', B: '+AF-BFB-FA+' }, angle: 90, iter: 4, step: 3, glow: 1.4, taper: 1 },
  dragon:   { axiom: 'FX', rules: { X: 'X+YF+', Y: '-FX-Y' }, angle: 90, iter: 10, step: 2, glow: 1.6, taper: 1 },
  bush:     { axiom: 'F', rules: { F: 'FF-[-F+F+F]+[+F-F-F]' }, angle: 22.5, iter: 4, step: 4, glow: 1.6, taper: .9 }
};

/* ---------------------------------------------------------------------------
   7. PLANT — two world-space phosphor layers.
   base: every segment at its settled brightness.
   glow: the most recent segments, decaying. This is the afterglow parameter.
   --------------------------------------------------------------------------- */
// A generous margin around the room: the camera can pan a little beyond it,
// the plant travels with it.
const PLANT_PAD = { x: 340, y: 180 };
function makeLayer() {
  const c = document.createElement('canvas');
  c.width = WORLD.w + PLANT_PAD.x * 2;
  c.height = WORLD.h + PLANT_PAD.y * 2;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.translate(PLANT_PAD.x, PLANT_PAD.y);
  return { c, g };
}
const plantBase = makeLayer();
const plantGlow = makeLayer();

function clearLayer(layer) {
  const g = layer.g;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, layer.c.width, layer.c.height);
  g.restore();
}
function clearPlant() {
  clearLayer(plantBase);
  clearLayer(plantGlow);
}

function drawSegment(layer, s, color, width, alpha) {
  const g = layer.g;
  g.strokeStyle = color;
  g.globalAlpha = alpha;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(s.x1, s.y1);
  g.lineTo(s.x2, s.y2);
  g.stroke();
  g.globalAlpha = 1;
}

function fadeGlow(dt) {
  const g = plantGlow.g;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = `rgba(0,0,0,${clamp(dt / Math.max(.2, program.glow), 0, 1)})`;
  g.fillRect(-PLANT_PAD.x, -PLANT_PAD.y, plantGlow.c.width, plantGlow.c.height);
  g.restore();
}

/* ---------------------------------------------------------------------------
   Run state
   --------------------------------------------------------------------------- */
const run = {
  active: false, done: false, error: '', liveLimit: false,
  str: '', total: 0, t0: 0, dur: 1, p: 0,
  placed: null, drawnIdx: -1, tip: { x: p3Origin().x, y: p3Origin().y }, top: p3Origin().y,
  executions: 0, doneAt: 0, glowDirty: false,
  origin: { x: 0, y: 0 }, scroll: 0, wrap: null,
  last: null
};

// Any edit invalidates the drawing on the growth screen: the final string is
// kept until the program changes, then the screen goes back to EXECUTE.
function invalidate() {
  trace.pin = -1;
  trace.hover = -1;
  trace.win = null;
  if (trace.gen > 0 && program.iter === 0) trace.gen = 0;
  run.error = '';
  run.liveLimit = false;
  run.active = false;
  run.done = false;
  run.last = null;
  run.str = '';
  run.total = 0;
  run.placed = null;
  run.scroll = 0;
  run.wrap = null;
  clearPlant();
  camera.box = null;
  if (ui.live) renderInstant();
  saveSessionSoon();
}

// LIVE mode: redraw the current program with no animation and no camera move.
// It never counts as an execution, so it cannot complete a lesson.
function renderInstant() {
  if (run.active) return false;
  run.liveLimit = false;
  const ex = expanded();
  if (ex.big) return false;
  if (ex.str.length > 20000) { run.liveLimit = true; return false; }
  const geo = LSYS.turtle(ex.str, program.angle, program.taper);
  if (!geo.drew) return false;
  clearPlant();
  const placed = LSYS.place(geo, p3Origin());
  for (const s of placed.segs) {
    drawSegment(plantBase, s, MONITORS.p3.phos.main, 1.7, .95);
    drawSegment(plantGlow, s, MONITORS.p3.phos.bright, 3.6, .50);
  }
  run.str = ex.str; run.total = ex.str.length;
  run.placed = placed; run.origin = p3Origin(); run.scroll = 0; run.wrap = null;
  run.last = { symbols: ex.str.length, segments: geo.drew, length: 0 };
  run.done = true; run.active = false; run.doneAt = now(); run.glowDirty = true;
  camera.box = run.placed && run.placed.box;
  return true;
}

// One derivation shared by EXECUTE, the P1 readout and TRACE. Every step is
// kept, so nothing below can disagree about what S3 is. `complete` says the
// last kept step really is generation ITER; when the string blows the cap the
// derivation stops early and the run reports TOO BIG.
const trace = { gen: 0, scroll: 0, hover: -1, pin: -1, win: null };
let derivCache = { key: '', steps: [], stats: [], complete: false };
function traceRule(ch) {
  return ch !== undefined && Object.prototype.hasOwnProperty.call(program.rules, ch);
}
function ruleCounts(step) {
  const counts = {};
  for (let i = 0; i < step.length; i++) {
    const ch = step[i];
    if (traceRule(ch)) counts[ch] = (counts[ch] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
function derivations() {
  const key = program.axiom + '|' + JSON.stringify(program.rules) + '|' + program.iter;
  if (derivCache.key === key) return derivCache;
  const steps = [String(program.axiom || '').toUpperCase()];
  for (let i = 0; i < program.iter; i++) {
    let next;
    try { next = LSYS.step(steps[steps.length - 1], program.rules, 160000); }
    catch (e) { break; }
    steps.push(next);
  }
  const stats = steps.map(ruleCounts);
  derivCache = { key, steps, stats, complete: steps.length === program.iter + 1 };
  if (trace.gen > steps.length - 1) trace.gen = steps.length - 1;
  if (trace.gen < 0) trace.gen = 0;
  trace.win = null;
  return derivCache;
}
function expanded() {
  const d = derivations();
  return { key: d.key, str: d.complete ? d.steps[d.steps.length - 1] : '', big: !d.complete };
}
function runSeconds() {
  const e = expanded();
  if (e.big) return null;
  if (program.step === 0) return .12;
  return clamp(e.str.length * program.step / 1000, .25, 12);
}

function execute() {
  initAudio();
  sExecute();
  clearPlant();
  run.active = false; run.done = false; run.error = ''; run.liveLimit = false;
  run.drawnIdx = -1; run.p = 0;
  run.str = ''; run.total = 0; run.placed = null; run.scroll = 0; run.wrap = null;
  run.origin = p3Origin();
  run.tip = { x: run.origin.x, y: run.origin.y };
  run.top = run.origin.y;
  run.scroll = 0;
  run.executions++;
  const ex = expanded();
  if (ex.big) {
    run.error = 'TOO BIG';
    run.last = { symbols: 0, segments: 0, length: 0, error: 'TOO BIG' };
    return false;
  }
  let str = ex.str;
  const draws = (str.match(/[FG]/g) || []).length;
  if (!draws) {
    run.error = 'NOTHING TO DRAW';
    run.last = { symbols: str.length, segments: 0, length: 0, error: 'NOTHING TO DRAW' };
    return false;
  }
  const geo = LSYS.turtle(str, program.angle, program.taper);
  run.str = str;
  run.total = str.length;
  run.placed = LSYS.place(geo, p3Origin());
  camera.box = run.placed && run.placed.box;
  run.dur = clamp(str.length * program.step / 1000, .25, 12);
  if (program.step === 0) run.dur = .12;
  run.t0 = now();
  run.active = true;
  run.glowDirty = true;
  run.last = { symbols: str.length, segments: geo.drew, length: run.dur };
  // The camera performs only once: the intro. It lands on the growth screen
  // first, lets the string be seen, then pans up and follows the tip. Every
  // later run grows where the reader is already looking and leaves the view.
  const intro = ui.stage === 'intro';
  camera.follow = false;
  run.followAt = 0;
  if (intro) {
    camera.set(MONITORS.p3.cx, MONITORS.p3.cy + 4, 1.65, .85);
    run.followAt = now() + 1.25;
  }
  return true;
}

function updateRun(dt) {
  if (run.active) {
    const t = now();
    run.p = clamp((t - run.t0) / run.dur, 0, 1);
    const target = run.p * run.total;
    const segs = run.placed.segs;
    while (run.drawnIdx + 1 < segs.length && segs[run.drawnIdx + 1].i <= target) {
      run.drawnIdx++;
      const s = segs[run.drawnIdx];
      drawSegment(plantBase, s, MONITORS.p3.phos.main, 1.7, .95);
      drawSegment(plantGlow, s, MONITORS.p3.phos.bright, 3.6, .50);
      run.tip.x = s.x2; run.tip.y = s.y2;
      run.top = Math.min(run.top, s.y1, s.y2);
    }
    if (run.followAt && !camera.follow && t >= run.followAt) {
      camera.follow = true;
      camera.followAt = t;
    }
    if (camera.follow) {
      camera.tip = { x: run.tip.x, y: run.tip.y };
      camera.top = run.top;
    }
    if (run.p >= 1) {
      run.active = false; run.done = true; run.doneAt = now();
      run.scroll = 0;
      const framed = camera.follow;
      camera.follow = false;
      if (framed) {
        const fb = { ...run.placed.box };
        fb.y2 = Math.max(fb.y2, p3Origin().y + 96);
        camera.fitBox(fb);
      }
      sDone();
      onRunComplete();
    }
  }
  if (run.glowDirty) {
    fadeGlow(dt);
    if (!run.active && run.done && now() - run.doneAt > program.glow * 3 + 1) {
      clearLayer(plantGlow);
      run.glowDirty = false;
    }
  }
}

/* ---------------------------------------------------------------------------
   10. CAMERA  (placed before the room so the room can use it)
   --------------------------------------------------------------------------- */
const camera = {
  x: 368, y: 792, zoom: .9,
  tx: 368, ty: 792, tz: .9,
  follow: false, followAt: 0,
  tip: { x: p3Origin().x, y: p3Origin().y }, top: p3Origin().y,
  box: null, anim: null,
  bounds: { x1: 10, y1: 20, x2: WORLD.w - 10, y2: 960 },
  set(x, y, z, dur) {
    this.tx = x; this.ty = y; this.tz = z;
    this.anim = { x0: this.x, y0: this.y, z0: this.zoom, t0: now(), dur: dur || .62 };
  },
  jump() {
    this.anim = null;
    this.x = this.tx; this.y = this.ty; this.zoom = this.tz;
  },
  overview() {
    this.follow = false;
    this.bounds = { x1: -160, y1: -120, x2: WORLD.w + 160, y2: WORLD.h };
    const room = { x1: 18, y1: 654, x2: 722, y2: 902 };
    const b = (run.placed && run.placed.box) || this.box;
    if (b) {
      this.fitBox({
        x1: Math.min(room.x1, b.x1), y1: Math.min(room.y1, b.y1),
        x2: Math.max(room.x2, b.x2), y2: Math.max(room.y2, b.y2)
      }, 22, H - 14);
      return;
    }
    this.box = null;
    this.set(370, 796, .88);
  },
  focus(id) {
    const m = MONITORS[id];
    this.follow = false;
    this.box = null;
    this.bounds = { x1: -200, y1: -160, x2: WORLD.w + 200, y2: WORLD.h };
    this.set(m.cx, m.cy + 5, id === 'p3' ? 1.65 : 1.8);
  },
  fitBox(box, topInset, bottomInset) {
    const w = Math.max(60, box.x2 - box.x1);
    const h = Math.max(60, box.y2 - box.y1);
    const top = topInset || 24, bottom = bottomInset || H - 14;
    const z = clamp(Math.min((W - 90) / w, (bottom - top) / h), .34, 2.2);
    this.box = box;
    this.follow = false;
    const lift = (H / 2 - (top + bottom) / 2) / z;
    this.set((box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2 + lift, z);
    this.bounds = {
      x1: box.x1 - 360, y1: box.y1 - 360,
      x2: box.x2 + 360, y2: box.y2 + 360
    };
  },
  update(dt) {
    if (this.follow) {
      this.anim = null;
      const k = 1 - Math.exp(-dt * 7);
      this.tz = lerp(this.tz, 1.12, k * .4);
      if (now() - this.followAt > .4 && this.tip.y < p3Origin().y - 84) {
        this.tx = lerp(this.tx, this.tip.x, k * .7);
        this.ty = lerp(this.ty, this.tip.y + 46 / this.zoom, k * .7);
      }
      this.x = lerp(this.x, this.tx, k);
      this.y = lerp(this.y, this.ty, k);
      this.zoom = lerp(this.zoom, this.tz, k);
    } else if (this.anim) {
      const a = this.anim;
      const k = clamp((now() - a.t0) / a.dur);
      const e = easeInOut(k);
      this.x = lerp(a.x0, this.tx, e);
      this.y = lerp(a.y0, this.ty, e);
      this.zoom = lerp(a.z0, this.tz, e);
      if (k >= 1) { this.anim = null; this.x = this.tx; this.y = this.ty; this.zoom = this.tz; }
    } else {
      this.x = this.tx; this.y = this.ty; this.zoom = this.tz;
    }
    this.zoom = clamp(this.zoom, .34, 2.6);
    const hw = W / 2 / this.zoom, hh = H / 2 / this.zoom;
    const b = this.bounds;
    if (b.x2 - b.x1 > hw * 2) this.x = clamp(this.x, b.x1 + hw, b.x2 - hw);
    else this.x = (b.x1 + b.x2) / 2;
    if (b.y2 - b.y1 > hh * 2) this.y = clamp(this.y, b.y1 + hh, b.y2 - hh);
    else this.y = (b.y1 + b.y2) / 2;
    if (!this.anim && !this.follow) { this.tx = this.x; this.ty = this.y; }
  },
  apply() {
    ctx.translate(W / 2, H / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  },
  toWorld(sx, sy) {
    return {
      x: (sx - W / 2) / this.zoom + this.x,
      y: (sy - H / 2) / this.zoom + this.y
    };
  },
  panBy(dx, dy) {
    this.anim = null;
    this.tx -= dx / this.zoom;
    this.ty -= dy / this.zoom;
    this.x = this.tx; this.y = this.ty;
  },
  zoomAt(sx, sy, f) {
    const before = this.toWorld(sx, sy);
    const z = clamp(this.tz * f, .42, 2.6);
    this.tz = z;
    this.tx = before.x - (sx - W / 2) / z;
    this.ty = before.y - (sy - H / 2) / z;
    this.anim = { x0: this.x, y0: this.y, z0: this.zoom, t0: now(), dur: .22 };
  }
};

/* ---------------------------------------------------------------------------
   8. ROOM — dark void, floor, three machines, dust.
   --------------------------------------------------------------------------- */
const dust = [];
(function () {
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 90; i++) {
    dust.push({
      x: 30 + rnd() * 700, y: 200 + rnd() * 700,
      s: .3 + rnd() * 1.1, ph: rnd() * TAU, sp: .1 + rnd() * .3
    });
  }
})();

function drawBackdrop(t) {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  g.addColorStop(0, '#010202');
  g.addColorStop(.55, '#030505');
  g.addColorStop(.85, '#050807');
  g.addColorStop(1, '#020303');
  ctx.fillStyle = g;
  ctx.fillRect(-1600, 0, WORLD.w + 3200, WORLD.h);

  // the faintest suggestion of a back wall
  const wg = ctx.createRadialGradient(370, 520, 40, 370, 520, 520);
  wg.addColorStop(0, 'rgba(18,30,25,.10)');
  wg.addColorStop(1, 'rgba(18,30,25,0)');
  ctx.fillStyle = wg;
  ctx.fillRect(-1600, 60, WORLD.w + 3200, 780);
  // floor
  const fg = ctx.createLinearGradient(0, FLOOR_Y - 10, 0, WORLD.h);
  fg.addColorStop(0, 'rgba(10,16,14,0)');
  fg.addColorStop(.25, 'rgba(9,14,12,.55)');
  fg.addColorStop(1, 'rgba(3,5,4,.9)');
  ctx.fillStyle = fg;
  ctx.fillRect(-1600, FLOOR_Y - 10, WORLD.w + 3200, WORLD.h - FLOOR_Y + 10);
  ctx.fillStyle = 'rgba(90,130,110,.05)';
  ctx.fillRect(-1600, FLOOR_Y, WORLD.w + 3200, 1);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(-1600, FLOOR_Y + 1, WORLD.w + 3200, 2);
}

function drawPool(m, power) {
  const s = m.screen, p = m.phos;
  ctx.save();
  ctx.translate(m.cx, FLOOR_Y + 12);
  ctx.scale(1, .18);
  const r = s.w * .95;
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
  g.addColorStop(0, p.bloom + (.13 * power) + ')');
  g.addColorStop(.5, p.bloom + (.05 * power) + ')');
  g.addColorStop(1, p.bloom + '0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawMonitorBody(m, power, t) {
  const s = m.screen, b = m.bezel, p = m.phos;
  const x = s.x - b, y = s.y - b, w = s.w + b * 2, h = s.h + b * 2;
  const side = (m.phos.id === 'p1') ? -7 : (m.phos.id === 'p4') ? 7 : 0;

  // contact shadow
  ctx.save();
  ctx.translate(m.cx, Math.min(FLOOR_Y + 4, y + h + 8));
  ctx.scale(1, .12);
  const sh = ctx.createRadialGradient(0, 0, 10, 0, 0, w * .72);
  sh.addColorStop(0, 'rgba(0,0,0,.7)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh;
  ctx.beginPath(); ctx.arc(0, 0, w * .72, 0, TAU); ctx.fill();
  ctx.restore();

  // side cheek (the arc)
  if (side) {
    const sx = side < 0 ? x : x + w;
    ctx.fillStyle = '#050807';
    ctx.beginPath();
    ctx.moveTo(sx, y + 6);
    ctx.lineTo(sx + side, y + 12);
    ctx.lineTo(sx + side, y + h - 2);
    ctx.lineTo(sx, y + h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(70,100,86,.10)';
    ctx.fillRect(side < 0 ? sx - 1 : sx + 1, y + 14, 1, h - 18);
  }

  // feet: only when the casing is near the floor; a floating monitor keeps none
  const fy = y + h;
  const gap = FLOOR_Y - fy;
  const foot = clamp(gap, 0, 64);
  if (gap > 2 && gap < 90) {
    ctx.fillStyle = '#040605';
    ctx.fillRect(x + 18, fy - 2, 26, foot + 2);
    ctx.fillRect(x + w - 44, fy - 2, 26, foot + 2);
    ctx.fillStyle = 'rgba(60,90,76,.10)';
    ctx.fillRect(x + 18, fy - 2, 26, 1);
    ctx.fillRect(x + w - 44, fy - 2, 26, 1);
  }

  // casing
  ctx.fillStyle = '#070a09';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#111714';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = 'rgba(255,255,255,.02)';
  ctx.fillRect(x + 2, y + 2, w - 4, 1);
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(x + 2, y + h - 3, w - 4, 2);
  ctx.fillStyle = '#0a0f0c';
  ctx.fillRect(x + b - 5, y + b - 5, s.w + 10, s.h + 10);

  // phosphor spill on the bezel
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = p.bloom + (.05 * power) + ')';
  ctx.fillRect(x + b - 7, y + b - 7, s.w + 14, 3);
  ctx.fillRect(x + b - 7, y + b - 7, 3, s.h + 14);
  ctx.restore();

  // screen glass, contents rendered live at device resolution
  if (m.phos.id === 'p1') drawP1(t);
  else if (m.phos.id === 'p3') drawP3(t);
  else drawP4(t);

  // power led
  const led = .55 + .45 * Math.sin(t * 2 + m.cx);
  ctx.fillStyle = p.main;
  ctx.globalAlpha = .25 + .6 * led * power;
  ctx.fillRect(x + w - 14, y + h - 9, 2, 2);
  ctx.globalAlpha = 1;

  // chin label
  const chin = p.name ? p.name + ' ' + p.role : p.role;
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.fillRect(x + 10, y + h - 13, textWidth(chin) + 4, 9);
  text(ctx, chin, x + 12, y + h - 12, p.dim, 1);
}

// Screen-space falloff. Keeps the corners of the room in the dark.
let vignetteC = null;
function drawVignette() {
  if (!vignetteC) {
    vignetteC = document.createElement('canvas');
    vignetteC.width = W; vignetteC.height = H;
    const g = vignetteC.getContext('2d');
    const rg = g.createRadialGradient(W / 2, H * .46, H * .44, W / 2, H * .46, H * 1.02);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, 'rgba(0,0,0,.52)');
    g.fillStyle = rg;
    g.fillRect(0, 0, W, H);
  }
  ctx.drawImage(vignetteC, 0, 0);
}

function drawDust(t) {
  ctx.save();
  for (const d of dust) {
    const tw = .25 + .75 * (.5 + .5 * Math.sin(t * d.sp * 2 + d.ph));
    let best = 0;
    for (const m of Object.values(MONITORS)) {
      const dx = (d.x - m.cx) / (m.screen.w * .8);
      const dy = (d.y - m.cy) / (m.screen.h * 1.4);
      best = Math.max(best, 1 - Math.sqrt(dx * dx + dy * dy));
    }
    if (best <= 0) continue;
    ctx.fillStyle = `rgba(180,220,200,${.05 + .22 * best * tw})`;
    ctx.fillRect(d.x + Math.sin(t * d.sp + d.ph) * 3, d.y - (t * 4 * d.sp) % 40, 1, 1);
  }
  ctx.restore();
}

/* ---------------------------------------------------------------------------
   9. APPS — what each monitor's screen shows.
   --------------------------------------------------------------------------- */
const screenPower = { p1: 0, p3: 0, p4: 0 };
const editor = { field: null, caret: 0, scroll: 0, hover: null };

// One row per parameter: a label, then [ -  value  + ]. Button x positions are
// derived from valueX/valW so a wider value can never collide with them.
const EDIT_LAYOUT = {
  axiom: { x: 4, y: 13, valueX: 40, cols: 22 },
  ruleY: i => 24 + i * 8,
  ruleValueX: 24,
  ruleCols: 24,
  rulesMax: 5,
  params: [
    { key: 'angle', label: 'ANGLE', x: 2, y: 68, valueX: 66, valW: 34, step: 5, min: -180, max: 180, fmt: v => String(v) },
    { key: 'iter', label: 'ITER', x: 96, y: 68, valueX: 150, valW: 24, step: 1, min: 0, max: 12, fmt: v => String(v) },
    { key: 'step', label: 'STEP', x: 2, y: 77, valueX: 66, valW: 34, step: 1, min: 0, max: 40, fmt: v => v + 'MS' },
    { key: 'glow', label: 'GLOW', x: 96, y: 77, valueX: 150, valW: 24, step: .2, min: 0, max: 5, fmt: v => v.toFixed(1) },
    { key: 'taper', label: 'TAPER', x: 2, y: 86, valueX: 66, valW: 34, step: .05, min: .2, max: 1, fmt: v => v.toFixed(2) }
  ],
  execute: { x: 22, y: 96, w: 96, h: 12 },
  live: { x: 124, y: 96, w: 48, h: 12 }
};
function fieldCols(field) {
  return field === 'axiom' ? EDIT_LAYOUT.axiom.cols : EDIT_LAYOUT.ruleCols;
}
function syncEditorScroll(str, cols) {
  const maxStart = Math.max(0, str.length - cols + 1);
  if (editor.caret < editor.scroll) editor.scroll = editor.caret;
  else if (editor.caret > editor.scroll + cols - 1) editor.scroll = editor.caret - cols + 1;
  editor.scroll = clamp(editor.scroll, 0, maxStart);
}
function drawFieldText(g, str, x, y, cols, focused, p) {
  str = str || '';
  if (focused) {
    syncEditorScroll(str, cols);
    const vis = str.slice(editor.scroll, editor.scroll + cols);
    text(g, vis, x, y, p.bright, 1);
    drawCaret(g, x + (editor.caret - editor.scroll) * 6, y, p);
    if (editor.scroll > 0) text(g, '<', x - 6, y, p.dim, 1);
    if (editor.scroll + cols < str.length) text(g, '>', x + cols * 6 - 2, y, p.dim, 1);
  } else if (str.length > cols) {
    text(g, str.slice(0, cols - 1), x, y, p.main, 1);
    text(g, '>', x + (cols - 1) * 6, y, p.dim, 1);
  } else {
    text(g, str, x, y, p.main, 1);
  }
}
function paramButtons(prm) {
  return { minus: prm.valueX - prm.valW / 2 - 9, plus: prm.valueX + prm.valW / 2 + 1 };
}

function ruleList() { return Object.keys(program.rules); }

function drawArrowScreen(m, dir, t) {
  const g = beginScreen(m), p = m.phos, w = m.screen.w, h = m.screen.h;
  g.save();
  g.translate(w / 2, h / 2 - 4);
  if (dir === 'left') g.scale(-1, 1);
  const pulse = .6 + .4 * Math.sin(t * 2);
  g.fillStyle = p.main;
  g.globalAlpha = pulse;
  g.fillRect(-34, -3, 44, 6);
  for (let i = 0; i < 12; i++) {
    const hh = (12 - i) * 1.9;
    g.fillRect(6 + i * 2, -hh / 2, 2, hh);
  }
  g.globalAlpha = 1;
  g.restore();
  endScreen();
}

const INTRO_EXECUTE = { x: 12, y: 42, w: 152, h: 34 };
function drawP1(t) {
  const m = MONITORS.p1, p = m.phos;
  if (!ui.appsLive) {
    // The dark room teaches one thing: this is where a run starts. The grammar
    // is already on screen, so the first EXECUTE is pressed next to the axiom.
    const g = beginScreen(m);
    const w = m.screen.w;
    g.fillStyle = 'rgba(20,80,45,.18)'; g.fillRect(0, 0, w, 12);
    text(g, 'GRAMMAR', 4, 3, p.main, 1);
    text(g, 'AXIOM', 4, 19, p.dim, 1);
    text(g, 'F', 40, 19, p.bright, 1);
    const b = INTRO_EXECUTE;
    const hot = editor.hover === 'execute';
    g.strokeStyle = hot ? p.bright : p.main;
    g.lineWidth = 1;
    g.strokeRect(b.x + .5, b.y + .5, b.w - 1, b.h - 1);
    if (hot) { g.fillStyle = 'rgba(200,255,221,.08)'; g.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); }
    text(g, 'EXECUTE', b.x + b.w / 2, b.y + 10, hot ? p.bright : p.main, 2, 'center');
    text(g, 'PRESS IT', w / 2, b.y + b.h + 8, p.dim, 1, 'center');
    endScreen();
    return;
  }
  if (lodActive()) { drawLodScreen(m, 'EDIT'); return; }
  const g = beginScreen(m);
  g.fillStyle = 'rgba(20,80,45,.18)'; g.fillRect(0, 0, m.screen.w, 12);
  text(g, 'GRAMMAR', 4, 3, p.main, 1);
  const secs = runSeconds();
  const head = run.error ? run.error
    : run.liveLimit ? 'LIVE LIMIT'
    : (secs === null ? 'BIG' : 'RUN ' + secs.toFixed(1) + 'S');
  text(g, head, 172, 3, (run.error || run.liveLimit) ? p.bright : p.dim, 1, 'right');

  // axiom
  const axFocus = editor.field === 'axiom';
  text(g, 'AXIOM', 4, 13, axFocus ? p.bright : p.dim, 1);
  drawFieldText(g, program.axiom, EDIT_LAYOUT.axiom.valueX, 13, EDIT_LAYOUT.axiom.cols, axFocus, p);
  g.fillStyle = p.dim; g.fillRect(4, 22, 168, 1);

  // rules
  const keys = ruleList();
  for (let i = 0; i < EDIT_LAYOUT.rulesMax; i++) {
    const y = EDIT_LAYOUT.ruleY(i);
    const k = keys[i];
    if (k) {
      const focus = editor.field === 'rule:' + k;
      text(g, k + '=', 4, y, focus ? p.bright : p.dim, 1);
      drawFieldText(g, program.rules[k], EDIT_LAYOUT.ruleValueX, y, EDIT_LAYOUT.ruleCols, focus, p);
    } else if (i === keys.length) {
      // the empty slot
      const focus = editor.field === 'new';
      text(g, '?=', 4, y, focus ? p.bright : p.dim, 1);
      if (focus) drawCaret(g, 4, y, p);
      text(g, focus ? 'TYPE A-Z' : 'NEW', 24, y, p.dim, 1);
    }
  }

  // key legend in the dead space, only when no rules yet fill it
  if (keys.length === 0) {
    text(g, 'ENTER RUNS  TAB NEXT FIELD', 6, 44, p.dim, 1);
  }

  // parameters
  for (const prm of EDIT_LAYOUT.params) {
    const bt = paramButtons(prm);
    text(g, prm.label, prm.x, prm.y, p.dim, 1);
    drawStepBox(g, bt.minus, prm.y - 1, '-', p, editor.hover === prm.key + '-');
    text(g, prm.fmt(program[prm.key]), prm.valueX, prm.y, p.main, 1, 'center');
    drawStepBox(g, bt.plus, prm.y - 1, '+', p, editor.hover === prm.key + '+');
  }

  // execute
  const b = EDIT_LAYOUT.execute;
  const hot = editor.hover === 'execute';
  g.strokeStyle = hot ? p.bright : p.main;
  g.lineWidth = 1;
  g.strokeRect(b.x + .5, b.y + .5, b.w - 1, b.h - 1);
  if (hot) { g.fillStyle = 'rgba(200,255,221,.08)'; g.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); }
  text(g, 'EXECUTE', b.x + b.w / 2, b.y + 3, hot ? p.bright : p.main, 1, 'center');

  const lv = EDIT_LAYOUT.live;
  const lhot = editor.hover === 'live';
  g.strokeStyle = ui.live ? p.bright : (lhot ? p.main : p.dim);
  g.strokeRect(lv.x + .5, lv.y + .5, lv.w - 1, lv.h - 1);
  if (ui.live) { g.fillStyle = p.main; g.fillRect(lv.x + 4, lv.y + 4, 3, 3); }
  text(g, 'LIVE', lv.x + 12, lv.y + 3, ui.live ? p.bright : (lhot ? p.main : p.dim), 1);
  endScreen();
}

function drawCaret(g, x, y, p) {
  // An underline, not a block: a block hides the character under it.
  if (Math.sin(now() * 6) > -.2) {
    g.fillStyle = p.bright;
    g.fillRect(Math.round(x), Math.round(y) + 7, 5, 1);
  }
}

function drawStepBox(g, x, y, label, p, hot) {
  g.strokeStyle = hot ? p.bright : p.dim;
  g.lineWidth = 1;
  g.strokeRect(x + .5, y + .5, 8, 8);
  text(g, label, x + 2, y + 1, hot ? p.bright : p.main, 1);
}

// ---- P3: the growth screen -------------------------------------------------
const P3_COLS = 30, P3_ROWS = 10;

function wrappedRun() {
  if (run.wrap && run.wrap.str === run.str) return run.wrap.lines;
  const lines = [];
  for (let i = 0; i < run.str.length; i += P3_COLS) lines.push(run.str.slice(i, i + P3_COLS));
  run.wrap = { str: run.str, lines };
  return lines;
}
function p3MaxScroll() {
  return Math.max(0, wrappedRun().length - P3_ROWS);
}
function drawP3String(g, p, w, h, cursor) {
  const lines = wrappedRun();
  const max = Math.max(0, lines.length - P3_ROWS);
  run.scroll = clamp(run.scroll, 0, max);
  for (let r = 0; r < P3_ROWS; r++) {
    const y = 17 + r * 9;
    const idx = run.scroll + r;
    if (idx >= lines.length) break;
    text(g, lines[idx], 4, y, p.main, 1);
    if (cursor !== null) {
      const pos = Math.floor(cursor);
      const line = Math.floor(pos / P3_COLS), col = pos % P3_COLS;
      if (line === idx && pos < run.str.length) {
        g.fillStyle = p.bright;
        g.fillRect(4 + col * 6, y - 1, 5, 9);
        g.fillStyle = p.glass;
        text(g, run.str[pos] || ' ', 4 + col * 6, y, p.glass, 1);
      }
    }
  }
  // scrollbar
  if (max > 0) {
    const trackY = 17, trackH = 88, trackX = w - 5;
    g.fillStyle = p.dim;
    g.fillRect(trackX, trackY, 1, trackH);
    const span = P3_ROWS / lines.length;
    const thumbH = Math.max(6, Math.round(trackH * span));
    const thumbY = trackY + Math.round((trackH - thumbH) * (run.scroll / max));
    g.fillStyle = p.main;
    g.fillRect(trackX - 1, thumbY, 3, thumbH);
  }
}

function drawP3(t) {
  const m = MONITORS.p3, p = m.phos;
  if (!ui.appsLive && !run.active && !run.done) { drawArrowScreen(m, 'left', t); return; }
  if (lodActive()) {
    drawLodScreen(m, run.error ? 'ERROR' : run.active ? Math.round(run.p * 100) + 'PCT' : (run.done && run.str) ? 'DONE' : 'READY');
    return;
  }
  const g = beginScreen(m);
  const w = m.screen.w, h = m.screen.h;
  g.fillStyle = 'rgba(90,55,10,.20)'; g.fillRect(0, 0, w, 12);
  const done = run.done && run.str && run.last && !run.last.error;
  text(g, 'RESULT', 4, 3, p.main, 1);
  text(g, done ? 'DONE' : (run.str ? run.str.length + ' SYM' : 'ITER ' + program.iter), w - 4, 3, p.dim, 1, 'right');

  if (run.active) {
    const pos = run.p * run.total;
    const line = Math.floor(pos / P3_COLS);
    const max = Math.max(0, wrappedRun().length - P3_ROWS);
    run.scroll = clamp(line - 4, 0, max);
    drawP3String(g, p, w, h, pos);
    const barW = w - 24;
    g.strokeStyle = p.dim;
    g.strokeRect(12.5, h - 14.5, barW, 5);
    g.fillStyle = p.main;
    g.fillRect(14, h - 13, Math.round((barW - 3) * run.p), 2);
    endScreen();
    return;
  }

  if (done) {
    drawP3String(g, p, w, h, null);
    if (p3MaxScroll() > 0) text(g, 'SCROLL', 4, h - 9, p.dim, 1);
    endScreen();
    return;
  }

  if (run.error) {
    text(g, run.error, w / 2, 22, p.bright, 1, 'center');
    text(g, 'CHECK THE RULES', w / 2, 33, p.dim, 1, 'center');
  }

  if (!run.error) text(g, 'READY  ' + ruleList().length + ' RULES', w / 2, 88, p.dim, 1, 'center');
  endScreen();
}

// ---- P4: generation inspector ---------------------------------------------
// Two panes: generation k above, generation k+1 below. Symbols that carry a
// rule are bright, literals dim, so a complex grammar's alphabet and its
// rewriting are visible at a glance. Hovering or clicking a symbol shows its
// rule and the exact span it becomes in the next generation.
const TRACE = { cols: 28, rowsSk: 3, rowsNext: 4, pitch: 6, line: 8, skY: 24, divY: 51, nextY: 62 };

function traceSlice() {
  const d = derivations();
  const gen = clamp(trace.gen, 0, d.steps.length - 1);
  trace.gen = gen;
  const cur = d.steps[gen];
  return { d, gen, cur, maxGen: d.steps.length - 1 };
}

function traceWindow() {
  const { d, gen, cur } = traceSlice();
  const next = d.steps[gen + 1];
  const vis = TRACE.cols * TRACE.rowsSk;
  const scroll = trace.scroll;
  const key = d.key + '|' + gen + '|' + scroll;
  if (trace.win && trace.win.key === key) return trace.win;
  let out = '';
  const spans = [];
  if (next !== undefined) {
    const count = Math.min(vis, Math.max(0, cur.length - scroll));
    for (let i = 0; i < count; i++) {
      const ch = cur[scroll + i];
      const rep = traceRule(ch) ? program.rules[ch] : ch;
      spans.push({ start: out.length, end: out.length + rep.length });
      out += rep;
    }
  }
  trace.win = { key, out, spans, scroll };
  return trace.win;
}

function traceMaxScroll() {
  const { cur } = traceSlice();
  return Math.max(0, cur.length - TRACE.cols * TRACE.rowsSk);
}

function drawP4(t) {
  const m = MONITORS.p4, p = m.phos;
  if (!ui.appsLive && !run.active && !run.done) { drawArrowScreen(m, 'left', t); return; }
  if (lodActive()) { drawLodScreen(m, 'S' + Math.min(trace.gen, program.iter) + '/' + program.iter); return; }
  const { d, gen, cur, maxGen } = traceSlice();
  const g = beginScreen(m);
  const w = m.screen.w;

  // header: TRACE and a generation stepper
  g.fillStyle = 'rgba(50,60,80,.25)'; g.fillRect(0, 0, w, 12);
  text(g, 'TRACE', 4, 3, p.main, 1);
  const label = 'S' + gen + '/' + program.iter;
  const lw = textWidth(label);
  ui.p4Prev = { x: w - 22 - lw - 20, y: 0, w: 16, h: 12 };
  ui.p4Next = { x: w - 20, y: 0, w: 16, h: 12 };
  text(g, '<', ui.p4Prev.x + 5, 3, gen > 0 ? p.main : p.dim, 1);
  text(g, label, w - 22 - lw, 3, p.main, 1);
  text(g, '>', ui.p4Next.x + 5, 3, gen < maxGen ? p.main : p.dim, 1);

  // length and the rule symbols this generation contains
  const lenLabel = 'S' + gen + ' (' + cur.length + ')';
  text(g, lenLabel, 4, 14, p.dim, 1);
  const stats = d.stats[gen] || [];
  let counts = '';
  for (const [ch, n] of stats) {
    const attempt = counts ? counts + ' ' + ch + ':' + n : ch + ':' + n;
    if (4 + textWidth(lenLabel) + 8 + textWidth(attempt) > w - 4) break;
    counts = attempt;
  }
  if (counts) text(g, counts, w - 4, 14, p.main, 1, 'right');

  // generation k
  trace.scroll = clamp(trace.scroll, 0, traceMaxScroll());
  const vis = TRACE.cols * TRACE.rowsSk;
  const slice = cur.slice(trace.scroll, trace.scroll + vis);
  for (let i = 0; i < slice.length; i++) {
    const row = Math.floor(i / TRACE.cols), col = i % TRACE.cols;
    const x = 4 + col * TRACE.pitch, y = TRACE.skY + row * TRACE.line;
    const idx = trace.scroll + i;
    const invert = idx === trace.hover || idx === trace.pin;
    if (invert) { g.fillStyle = p.main; g.fillRect(x - 1, y - 1, 7, 8); }
    const color = invert ? '#04070c' : (traceRule(slice[i]) ? p.bright : p.dim);
    text(g, slice[i], x, y, color, 1);
  }

  // divider: what generation k becomes
  g.fillStyle = p.dim; g.fillRect(4, TRACE.divY - 2, w - 8, 1);
  if (gen < maxGen) {
    text(g, '-> S' + (gen + 1) + ' (' + d.steps[gen + 1].length + ')', 4, TRACE.divY, p.dim, 1);
  }

  // generation k+1, aligned to the visible slice of k
  const win = traceWindow();
  const viewLen = TRACE.cols * TRACE.rowsNext;
  const focus = trace.hover >= 0 ? trace.hover : trace.pin;
  const span = (focus >= trace.scroll && focus < trace.scroll + slice.length)
    ? win.spans[focus - trace.scroll] : null;
  // A long replacement can push the focused symbol's output past the pane.
  // Re-base the pane on it rather than silently highlighting nothing.
  let base = 0;
  if (span && span.start >= viewLen && win.out.length > viewLen) {
    base = Math.max(0, Math.min(span.start - TRACE.cols, win.out.length - viewLen));
  }
  if (gen < maxGen) {
    if (base > 0) text(g, '..', w - 4, TRACE.divY, p.dim, 1, 'right');
    for (let i = 0; i < viewLen && base + i < win.out.length; i++) {
      const row = Math.floor(i / TRACE.cols), col = i % TRACE.cols;
      const x = 4 + col * TRACE.pitch, y = TRACE.nextY + row * TRACE.line;
      const hot = span && base + i >= span.start && base + i < span.end;
      if (hot) { g.fillStyle = p.main; g.fillRect(x - 1, y - 1, 7, 8); }
      text(g, win.out[base + i], x, y, hot ? '#04070c' : p.main, 1);
    }
  } else {
    text(g, d.complete ? 'FINAL STRING' : 'TOO BIG TO FINISH', 4, TRACE.nextY, p.bright, 1);
    text(g, d.complete ? 'EXECUTE DRAWS IT' : 'LOWER ITER OR SIMPLIFY', 4, TRACE.nextY + TRACE.line + 3, p.dim, 1);
  }

  // footer: the hovered/pinned symbol's rule
  g.fillStyle = p.dim; g.fillRect(4, 95, w - 8, 1);
  let foot = traceMaxScroll() > 0 ? 'WHEEL SCROLLS  ? LEGEND' : '? LEGEND';
  let footColor = p.dim;
  if (focus >= 0 && focus < cur.length) {
    const ch = cur[focus];
    const r = program.rules[ch];
    foot = traceRule(ch) ? ch + ' -> ' + (r === '' ? '(ERASE)' : r) : ch + ' KEEPS ITSELF';
    footColor = p.bright;
  }
  text(g, short(foot, 27), 4, 99, footColor, 1);
  endScreen();
}

function hitP4(local) {
  if (!ui.appsLive || lodActive()) return null;
  if (ui.p4Prev && inRect(ui.p4Prev, local)) return 'prev';
  if (ui.p4Next && inRect(ui.p4Next, local)) return 'next';
  if (local.y >= TRACE.skY && local.y < TRACE.skY + TRACE.rowsSk * TRACE.line) {
    const col = Math.floor((local.x - 4) / TRACE.pitch);
    const row = Math.floor((local.y - TRACE.skY) / TRACE.line);
    if (col < 0 || col >= TRACE.cols || row < 0 || row >= TRACE.rowsSk) return null;
    const { cur } = traceSlice();
    const idx = trace.scroll + row * TRACE.cols + col;
    return idx < cur.length ? 'sym:' + idx : null;
  }
  return null;
}

function handleP4(local) {
  const hit = hitP4(local);
  if (!hit) { trace.pin = -1; return; }
  if (hit === 'prev' || hit === 'next') {
    stepTrace(hit === 'next' ? 1 : -1);
    return;
  }
  if (hit.startsWith('sym:')) {
    const idx = +hit.slice(4);
    trace.pin = trace.pin === idx ? -1 : idx;
    sClick();
  }
}

function stepTrace(dir) {
  const { gen, maxGen } = traceSlice();
  const next = clamp(gen + dir, 0, maxGen);
  if (next === gen) return;
  trace.gen = next;
  trace.scroll = 0;
  trace.pin = -1;
  trace.hover = -1;
  trace.win = null;
  sClick();
}

/* ---------------------------------------------------------------------------
   11. UI — the lesson script, HUD, cards and input.
   --------------------------------------------------------------------------- */
const ui = {
  card: null, pending: null,
  focus: null,
  mouse: { x: W / 2, y: H / 2, down: false, visible: false, drag: null },
  hover: null,
  lesson: -1,
  stage: 'intro',       // intro | play | free
  execBase: 0,
  appsLive: false,
  live: false,
  passed: [],
  cardHover: -1
};

const LESSONS = [
  {
    title: 'A LINE',
    preset: PRESETS.line,
    focus: 'p1',
    body: 'AN L-SYSTEM IS A ~GRAMMAR~: AN AXIOM PLUS RULES THAT REWRITE SYMBOLS.\n' +
          'THIS LESSON HAS AXIOM ~F~ AND NO RULES, SO THE RESULT IS ~F~.\n' +
          '\n' +
          'A PEN READS THE RESULT, ONE SYMBOL AT A TIME.\n' +
          '~F~ MEANS: STEP FORWARD AND DRAW ONE STRAIGHT LINE.',
    task: 'PRESS EXECUTE AND WATCH THE RESULT',
    check: () => true
  },
  {
    title: 'TURNS',
    preset: PRESETS.square,
    focus: 'p1',
    body: 'A TURN CHANGES THE PEN HEADING WITHOUT DRAWING.\n' +
          '~+~ TURNS LEFT BY ~ANGLE~; ~-~ TURNS RIGHT.\n' +
          '\n' +
          'FOUR TURNS OF 90 SUM TO 360, SO ~F+F+F+F+~ CLOSES A SQUARE.\n' +
          'AT 60 THE FOUR TURNS SUM TO 240 AND THE PATH STAYS OPEN.',
    task: 'SET ANGLE TO 60, THEN EXECUTE',
    check: p => p.angle === 60
  },
  {
    title: 'REWRITING',
    preset: { ...PRESETS.koch, iter: 1 },
    focus: 'p1',
    body: 'A RULE REPLACES ONE SYMBOL WITH A STRING OF SYMBOLS.\n' +
          'EACH ITERATION REWRITES EVERY SYMBOL ONCE, ALL AT THE SAME TIME.\n' +
          '\n' +
          'RULE ~F=F+F--F+F~ SWAPS EACH STRAIGHT EDGE FOR A SPIKED EDGE.\n' +
          '~TRACE~ STEPS FROM ~S0~ THROUGH EVERY GENERATION; IT SHOWS EACH REWRITE.',
    task: 'RAISE ITER TO 3+, THEN EXECUTE',
    check: p => p.iter >= 3
  },
  {
    title: 'BRANCHES',
    preset: { ...PRESETS.branch, rules: { F: 'F[+F]F' } },
    focus: 'p1',
    body: '~[~ SAVES THE PEN POSITION AND HEADING TO START A SIDE BRANCH.\n' +
          '~]~ RESTORES THAT SAVED PEN, SO NOTHING INSIDE DISTURBS WHAT FOLLOWS.\n' +
          '\n' +
          'RULE ~F=F[+F]F~ BRANCHES ONLY LEFT.\n' +
          'ADD ~[-F]~ TO RULE ~F~ ON ~GRAMMAR~ TO ADD A RIGHT BRANCH.',
    task: 'ADD [-F] TO RULE F, THEN EXECUTE',
    check: p => (p.rules.F || '').includes('[-F]')
  },
  {
    title: 'VARIABLES',
    preset: { ...PRESETS.tree, rules: { X: PRESETS.tree.rules.X } },
    focus: 'p1',
    body: 'A VARIABLE IS A SYMBOL THE PEN IGNORES; IT IS ONLY REWRITTEN.\n' +
          'HERE ~X~ IS A GROWING BUD WHILE ~F~ DRAWS EACH STEM.\n' +
          '\n' +
          'THE TREE GROWS BUDS, BUT EVERY STEM STAYS ONE STEP LONG.\n' +
          'CLICK ~?= NEW~ ON ~GRAMMAR~ TO ADD ~F=FF~ SO STEMS DOUBLE EACH ITERATION.',
    task: 'ADD F=FF VIA ?= NEW, THEN EXECUTE',
    check: p => p.rules.F === 'FF'
  },
  {
    title: 'SCULPTING',
    preset: { ...PRESETS.fern, taper: 1 },
    focus: 'p1',
    body: '~TAPER~ SHORTENS THE PEN STEP AT EACH BRACKET LEVEL.\n' +
          'IT CHANGES HOW THE STRING IS DRAWN, NOT THE STRING ITSELF.\n' +
          '\n' +
          'AT 1.00 BRANCHES STAY EQUAL; AT 0.80 EACH LEVEL SHRINKS BY A FIFTH.\n' +
          '~LIVE~ ON ~GRAMMAR~ PREVIEWS EDITS; ~EXECUTE~ COMPLETES THE RUN.',
    task: 'TURN ON LIVE, SET TAPER <= 0.85, EXECUTE',
    check: p => p.taper <= .85
  }
];

const FREE_HINT = '1-6 PRESETS  ENTER EXECUTE  ? HELP  R REDRAW';

function currentLesson() { return LESSONS[ui.lesson] || null; }
function currentHint() {
  const esc = (ui.appsLive && (ui.focus !== null || camera.zoom > 1.05)) ? '  ESC ROOM' : '';
  if (ui.stage === 'free') return FREE_HINT + esc;
  const l = currentLesson();
  if (!l) return '';
  if (!run.active && ui.passed[ui.lesson]) {
    return 'EXERCISE DONE' + (run.done && run.str && p3MaxScroll() > 0 ? '  SCROLL' : '') + esc + '  L LECTURE';
  }
  if (run.done && run.str && p3MaxScroll() > 0) return 'SCROLL STRING' + esc + '  L LECTURE';
  return l.task.replace(/~/g, '') + esc + '  L LECTURE';
}

/* ---- cards ---------------------------------------------------------------
   A card is a lecture, not a reward: it stays until the reader closes it,
   and every lesson card carries BACK / NEXT / CLOSE. Enter never dismisses a
   card, so the reader cannot skip it by reflex.
   -------------------------------------------------------------------------- */
function showCard(title, body, color, buttons, opts) {
  const list = (buttons && buttons.length) ? buttons : [{ label: 'HIDE', fn: null }];
  ui.card = {
    title, body, color: color || '#3dff88',
    buttons: list,
    onClose: opts && opts.onClose ? opts.onClose : null
  };
  ui.cardHover = -1;
  sClick();
}
function showCardSoon(title, body, color, buttons, delay, opts) {
  ui.pending = { title, body, color, buttons, at: now() + (delay || 1.4), opts };
}
function dismissCard() {
  if (!ui.card) return;
  const c = ui.card;
  ui.card = null;
  ui.cardHover = -1;
  sClick();
  if (c.onClose) c.onClose();
}

function startLesson(i, opts) {
  if (i >= LESSONS.length) { startFree(); return; }
  if (i < 0) i = 0;
  ui.lesson = i;
  const l = LESSONS[i];
  loadProgram(l.preset);
  run.done = false; run.active = false; run.str = ''; run.last = null; run.error = '';
  run.placed = null; run.scroll = 0; run.wrap = null;
  clearPlant();
  ui.execBase = run.executions;
  ui.stage = 'play';
  ui.appsLive = true;
  ui.focus = null;
  camera.box = null;
  camera.overview();
  if (!opts || opts.card !== false) openLessonCard(i);
  live.textContent = 'Lesson ' + (i + 1) + ': ' + l.title;
  saveSessionSoon();
}
function openLessonCard(i) {
  const l = LESSONS[i];
  const buttons = [];
  if (i > 0) buttons.push({ label: '< BACK', fn: () => startLesson(i - 1) });
  buttons.push(i < LESSONS.length - 1
    ? { label: 'NEXT >', fn: () => startLesson(i + 1) }
    : { label: 'FREE PLAY >', fn: () => startFree() });
  buttons.push({ label: 'HIDE', fn: null });
  // The card stays short enough to leave P1's EXECUTE visible above it: one
  // task line, no blank line, no DONE. The top bar already reports DONE.
  showCard(l.title, l.body + '\n\n~TASK:~ ' + l.task, MONITORS[l.focus].phos.main, buttons);
}
function openReferenceCard() {
  showCard('REFERENCE',
    'GRAMMAR: AN AXIOM AND RULES. EACH ITERATION REWRITES EVERY SYMBOL AT ONCE.\n' +
    'TURTLE: F AND G DRAW, + AND - TURN BY ANGLE, [ ] SAVE AND RESTORE THE PEN.\n' +
    'ANY OTHER CAPITAL LETTER IS A VARIABLE. AN EMPTY RULE ERASES ITS SYMBOL.\n' +
    'TAPER SHORTENS THE STEP AT EACH BRACKET LEVEL.\n' +
    'STEP IS MILLISECONDS PER SYMBOL. GLOW IS AFTERGLOW DECAY TIME.\n' +
    'TRACE: < > STEP THROUGH GENERATIONS. BRIGHT SYMBOLS HAVE RULES.\n' +
    'HOVER OR CLICK ONE TO SEE ITS RULE AND ITS OUTPUT BELOW.\n' +
    'ESC RETURNS TO THE ROOM.\n' +
    'A FINISHED DRAWING IS SCALED TO FIT THE ROOM; NOTHING ELSE IS ADDED.',
    '#dfe9ff', [{ label: 'HIDE', fn: null }]);
}
function openFreeCard() {
  showCard('FREE PLAY',
    'PRESETS:  1 TREE  2 KOCH  3 SIERPINSKI  4 HILBERT  5 DRAGON  6 BUSH\n' +
    'RECIPES TO BUILD ON ~GRAMMAR~:\n' +
    '~F=F+F--F+F~     EDGE FRACTAL (BALANCED TURNS REPLACE EACH SIDE)\n' +
    '~F=F[+F]F[-F]F~  BUSH (PAIRED BRACKETS GROW SYMMETRIC SHOOTS)\n' +
    '~X=F[+X][-X]FX~  TREE (BUD VARIABLE + ~F=FF~ STRETCHES OLD STEMS)\n' +
    'CLICK A SCREEN TO ZOOM IN. ESC RETURNS TO THE ROOM. ? REFERENCE.',
    '#dfe9ff', [{ label: 'HIDE', fn: null }]);
}
function startFree() {
  ui.lesson = LESSONS.length;
  ui.stage = 'free';
  ui.appsLive = true;
  ui.focus = null;
  ui.live = false;
  camera.box = null;
  camera.overview();
  openFreeCard();
  saveSessionSoon();
}

/* ---- session -------------------------------------------------------------
   Reloading should not cost the reader their place. The program, lesson and
   exercise marks survive a refresh; R only clears the current drawing.
   Shift+R starts over.
   -------------------------------------------------------------------------- */
const SESSION_KEY = 'lsys-primer-v3';
let saveTimer = 0;
function saveSession() {
  if (ui.stage === 'intro' || ui.stage === 'introDone' || ui.lesson < 0) return;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      v: 3,
      program: cloneProgram(program),
      lesson: ui.lesson,
      passed: ui.passed.slice(0, LESSONS.length),
      stage: ui.stage === 'free' ? 'free' : 'play',
      live: !!ui.live
    }));
  } catch (e) { /* private mode, quota, file:// quirks: not worth a dialog */ }
}
function saveSessionSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveSession, 250);
}
function restoreSession() {
  let d;
  try { d = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return false; }
  if (!d || d.v !== 3 || !d.program) return false;
  Object.assign(program, cloneProgram(d.program));
  ui.passed = Array.isArray(d.passed) ? d.passed.slice(0, LESSONS.length) : [];
  ui.lesson = Number.isInteger(d.lesson) ? d.lesson : 0;
  ui.stage = (d.stage === 'free' || ui.lesson >= LESSONS.length) ? 'free' : 'play';
  ui.appsLive = true;
  ui.live = !!d.live;
  ui.execBase = run.executions;
  camera.overview();
  if (ui.live) renderInstant();
  return true;
}

function onRunComplete() {
  if (ui.stage === 'intro') {
    ui.stage = 'introDone';
    showCardSoon('THE MACHINE',
      'THAT WAS AN L-SYSTEM: A STRING REWRITTEN BY RULES, THEN WALKED LIKE A PEN.\n' +
      'SIX GENERATIONS TURNED A SINGLE LETTER INTO A TREE.\n' +
      'NOW LET US TAKE IT APART.',
      '#ffb648', [{ label: 'CONTINUE', fn: () => startLesson(0) }], 1.6, { onClose: () => startLesson(0) });
    return;
  }
  if (ui.stage !== 'play') return;
  const l = currentLesson();
  if (!l) return;
  if (run.executions > ui.execBase && !run.error && l.check(program)) {
    if (!ui.passed[ui.lesson]) {
      ui.passed[ui.lesson] = true;
      saveSessionSoon();
    }
  }
}

/* ---- room chrome ---------------------------------------------------------- */
function drawHUD(t) {
  if (!ui.appsLive) return;
  ctx.save();
  // top strip
  ctx.fillStyle = 'rgba(2,4,3,.8)';
  ctx.fillRect(0, 0, W, 15);
  ctx.fillStyle = 'rgba(90,140,115,.16)';
  ctx.fillRect(0, 15, W, 1);
  text(ctx, 'L-SYSTEM PRIMER', 8, 4, '#5f8f78', 1);
  const l = currentLesson();
  const label = ui.stage === 'free' ? 'FREE PLAY'
    : (l ? 'LESSON ' + (ui.lesson + 1) + '/' + LESSONS.length + '  ' + l.title + (ui.passed[ui.lesson] ? '  DONE' : '') : '');
  const lw = textWidth(label);
  ui.lessonRect = { x: W - 8 - lw, y: 1, w: lw + 4, h: 13 };
  if (ui.hoverLesson) {
    ctx.fillStyle = 'rgba(95,143,120,.18)';
    ctx.fillRect(ui.lessonRect.x, ui.lessonRect.y, ui.lessonRect.w, ui.lessonRect.h);
  }
  text(ctx, label, W - 8, 4, ui.hoverLesson ? '#c8e6d5' : '#5f8f78', 1, 'right');

  // hint floats over the floor; no bar, no inventory
  if (ui.card) { ctx.restore(); return; }
  const hint = currentHint();
  if (hint) text(ctx, hint, W - 10, H - 10, '#5f8f78', 1, 'right');
  ctx.restore();
}

function drawEmergence(t) {
  const p = MONITORS.p3.phos;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const o = p3Origin();
  const g = ctx.createRadialGradient(o.x, o.y, 2, o.x, o.y, 70);
  g.addColorStop(0, p.bloom + '.10)');
  g.addColorStop(1, p.bloom + '0)');
  ctx.fillStyle = g;
  ctx.fillRect(o.x - 70, o.y - 70, 140, 140);
  ctx.restore();
}

/* ---- card ---------------------------------------------------------------- */
function cardLines(c) {
  return String(c.body).split('\n');
}
function cardMetrics(c) {
  const lines = cardLines(c);
  let bw = textWidth(c.title || '');
  for (const ln of lines) bw = Math.max(bw, textWidth3(String(ln).replace(/~/g, '')));
  const w = clamp(bw + 28, 260, 470);
  const h = 27 + lines.length * 8 + 20;
  return { lines, w, h, x: 14, y: H - h - 14 };
}
function cardButtonRects(c, met) {
  const rects = [];
  let x = met.x + met.w - 14;
  for (let i = c.buttons.length - 1; i >= 0; i--) {
    const b = c.buttons[i];
    const bw = textWidth3(b.label) + 12;
    x -= bw;
    rects[i] = { x, y: met.y + met.h - 21, w: bw, h: 12 };
    x -= 6;
  }
  return rects;
}
function drawRichLine3(g, line, x, y, base, hot) {
  let px = x, on = false;
  const dark = '#04160c';
  for (const ch of line) {
    if (ch === '~') { on = !on; continue; }
    if (on) {
      g.fillStyle = hot;
      g.fillRect(px - 1, y - 1, 5, 7);
      text3(g, ch, px, y, dark);
    } else {
      text3(g, ch, px, y, base);
    }
    px += 4;
  }
}
function drawCard(t) {
  const c = ui.card;
  if (!c) return;
  const met = cardMetrics(c);
  const { lines, w, h, x, y } = met;
  const pad = 14;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(x + 5, y + 5, w, h);
  ctx.fillStyle = 'rgba(3,6,5,.97)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = c.color;
  ctx.globalAlpha = .75;
  ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.color;
  ctx.globalAlpha = .18;
  ctx.fillRect(x + 1, y + 1, w - 2, 1);
  ctx.globalAlpha = 1;
  text(ctx, c.title, x + pad, y + 9, c.color, 1);
  lines.forEach((ln, i) => drawRichLine3(ctx, ln, x + pad, y + 22 + i * 8, '#dcebe2', c.color));
  const rects = cardButtonRects(c, met);
  c.buttons.forEach((b, i) => {
    const r = rects[i];
    const hot = ui.cardHover === i;
    ctx.strokeStyle = hot ? c.color : 'rgba(120,150,135,.5)';
    ctx.strokeRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1);
    if (hot) {
      ctx.fillStyle = c.color;
      ctx.globalAlpha = .12;
      ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      ctx.globalAlpha = 1;
    }
    text3(ctx, b.label, r.x + 6, r.y + 4, hot ? c.color : '#a8c0b2');
  });
  ctx.restore();
}

/* ---- cursor -------------------------------------------------------------- */
const CURSOR = ['X.......', 'XX......', 'X#X.....', 'X##X....', 'X###X...', 'X####X..', 'X##XXX..', 'X#X.X#X.', 'XX..X#X.', '.....XX.'];
const CURSOR_HAND = ['..XX....', '.X##X...', '.X##X...', 'XX##XX..', 'X#####X.', '.X####X.', '.X####X.', '..X##X..', '...XX...'];
function drawCursor() {
  if (!ui.mouse.visible) return;
  const hand = !!ui.hover;
  const rows = hand ? CURSOR_HAND : CURSOR;
  const x = Math.round(ui.mouse.x) - 1, y = Math.round(ui.mouse.y) - 1;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c];
      if (ch === '.') continue;
      ctx.fillStyle = ch === 'X' ? '#050807' : (hand ? '#c8ffdd' : '#d6c9a3');
      ctx.fillRect(x + c, y + r, 1, 1);
    }
  }
}

/* ---- hit testing --------------------------------------------------------- */
function inRect(r, p) { return p.x >= r.x && p.y >= r.y && p.x <= r.x + r.w && p.y <= r.y + r.h; }
function screenLocal(m, world) {
  return { x: world.x - m.screen.x, y: world.y - m.screen.y };
}
function screenHit(m, world) {
  return world.x >= m.screen.x && world.x <= m.screen.x + m.screen.w &&
         world.y >= m.screen.y && world.y <= m.screen.y + m.screen.h;
}
function monitorAt(world) {
  for (const m of Object.values(MONITORS)) {
    if (screenHit(m, world)) return m.phos.id;
  }
  return null;
}

function hitP1(local) {
  if (!ui.appsLive) return (!run.active && inRect(INTRO_EXECUTE, local)) ? 'execute' : null;
  if (lodActive()) return null;
  if (local.y >= 12 && local.y < 21) return 'axiom';
  const keys = ruleList();
  for (let i = 0; i < EDIT_LAYOUT.rulesMax; i++) {
    const y = EDIT_LAYOUT.ruleY(i);
    if (local.y >= y - 1 && local.y < y + 7) {
      if (i < keys.length) return 'rule:' + keys[i];
      if (i === keys.length) return 'new';
    }
  }
  for (const prm of EDIT_LAYOUT.params) {
    if (local.y >= prm.y - 1 && local.y <= prm.y + 7) {
      const bt = paramButtons(prm);
      if (local.x >= bt.minus && local.x <= bt.minus + 8) return prm.key + '-';
      if (local.x >= bt.plus && local.x <= bt.plus + 8) return prm.key + '+';
    }
  }
  if (inRect(EDIT_LAYOUT.execute, local)) return 'execute';
  if (inRect(EDIT_LAYOUT.live, local)) return 'live';
  return null;
}
function hitP3(local) {
  return null;   // P3 is a display; the run button lives on P1
}
/* ---- pointer ------------------------------------------------------------- */
function updateHover(world) {
  ui.hover = null;
  editor.hover = null;
  ui.hoverLesson = false;
  trace.hover = -1;
  if (ui.card) {
    const p = { x: ui.mouse.x, y: ui.mouse.y };
    // Over the card itself only its buttons are live; the rest is inert.
    if (inRect(cardMetrics(ui.card), p)) {
      const rects = cardButtonRects(ui.card, cardMetrics(ui.card));
      ui.cardHover = -1;
      for (let i = 0; i < rects.length; i++) if (inRect(rects[i], p)) ui.cardHover = i;
      ui.hover = ui.cardHover >= 0 ? 'card' : null;
      return;
    }
    ui.cardHover = -1;
    // Outside the card the room still receives clicks, so it must also show
    // the hand over anything clickable: lesson label, monitors, controls.
  }
  if (ui.lessonRect && inRect(ui.lessonRect, { x: ui.mouse.x, y: ui.mouse.y }) &&
      (ui.stage === 'free' || (ui.stage === 'play' && ui.lesson >= 0))) {
    ui.hoverLesson = true;
    ui.hover = 'lesson';
    return;
  }
  const id = monitorAt(world);
  if (!id) return;
  if (!ui.appsLive && id !== 'p1') return;   // before the first run only P1 has a control
  const local = screenLocal(MONITORS[id], world);
  if (id === 'p1') editor.hover = hitP1(local);
  else if (id === 'p3') editor.hover = hitP3(local) === 'execute' ? 'grow' : null;
  else if (id === 'p4') {
    const hit = hitP4(local);
    trace.hover = (hit && hit.startsWith('sym:')) ? +hit.slice(4) : -1;
    ui.hover = (hit || ui.focus !== 'p4') ? 'monitor' : null;
    return;
  }
  ui.hover = 'monitor';
}

function handleCardClick(p) {
  if (!ui.card) return;
  const rects = cardButtonRects(ui.card, cardMetrics(ui.card));
  for (let i = 0; i < rects.length; i++) {
    if (inRect(rects[i], p)) {
      const fn = ui.card.buttons[i].fn;
      sClick();
      if (fn) fn(); else dismissCard();
      return;
    }
  }
}

function handlePointerDown(world, screenPt) {
  if (ui.card && inRect(cardMetrics(ui.card), screenPt)) {
    ui.mouse.drag.mode = 'none';
    handleCardClick(screenPt);
    return;
  }
  if (ui.lessonRect && inRect(ui.lessonRect, screenPt)) {
    if (ui.stage === 'free') {
      ui.mouse.drag.mode = 'none';
      openFreeCard(); return;
    }
    if (ui.stage === 'play' && ui.lesson >= 0 && ui.lesson < LESSONS.length) {
      ui.mouse.drag.mode = 'none';
      openLessonCard(ui.lesson); return;
    }
  }
  const id = monitorAt(world);
  if (id) {
    ui.mouse.drag.mode = 'screen';
    if (!ui.appsLive && id !== 'p1') return;
    initAudio();
    const local = screenLocal(MONITORS[id], world);
    // A legible control under the pointer acts immediately without re-framing;
    // bare glass (or an LOD screen) brings the monitor into focus.
    const control = id === 'p1' ? hitP1(local) : id === 'p3' ? hitP3(local) : id === 'p4' ? hitP4(local) : null;
    if (control) {
      if (id !== 'p1') editor.field = null;
      ui.focus = id;
      if (id === 'p1') handleP1(local);
      else if (id === 'p4') handleP4(local);
      else if (control === 'execute') execute();
      return;
    }
    if (id !== 'p1') editor.field = null;
    if (ui.focus !== id) { ui.focus = id; camera.focus(id); sClick(); return; }
    if (id === 'p1') handleP1(local);
    else if (id === 'p4') handleP4(local);
    return;
  }
  editor.field = null;
}

function handleP1(local) {
  const hit = hitP1(local);
  if (!hit) { editor.field = null; return; }
  if (hit === 'execute') { execute(); return; }
  if (hit === 'live') {
    ui.live = !ui.live;
    run.liveLimit = false;
    sClick();
    if (ui.live) renderInstant();
    saveSessionSoon();
    return;
  }
  if (hit === 'axiom') {
    const base = editor.field === 'axiom' ? editor.scroll : 0;
    editor.field = 'axiom';
    editor.scroll = base;
    editor.caret = clamp(base + Math.round((local.x - EDIT_LAYOUT.axiom.valueX) / 6), 0, program.axiom.length);
    syncEditorScroll(program.axiom, EDIT_LAYOUT.axiom.cols);
    sClick(); return;
  }
  if (hit === 'new') {
    editor.field = 'new';
    editor.scroll = 0;
    sClick(); return;
  }
  if (hit.startsWith('rule:')) {
    const k = hit.slice(5);
    const same = editor.field === 'rule:' + k;
    const base = same ? editor.scroll : 0;
    editor.field = 'rule:' + k;
    editor.scroll = base;
    editor.caret = clamp(base + Math.round((local.x - EDIT_LAYOUT.ruleValueX) / 6), 0, program.rules[k].length);
    syncEditorScroll(program.rules[k], EDIT_LAYOUT.ruleCols);
    sClick(); return;
  }
  const dir = hit.slice(-1), key = hit.slice(0, -1);
  const prm = EDIT_LAYOUT.params.find(x => x.key === key);
  if (prm) {
    let v = program[key] + (dir === '+' ? prm.step : -prm.step);
    v = Math.round(v * 100) / 100;
    v = clamp(v, prm.min, prm.max);
    sClick();
    if (v !== program[key]) {
      program[key] = v;
      invalidate();
    }
  }
}

/* ---- keyboard ------------------------------------------------------------ */
const ALLOWED = /^[A-Za-z+\-\[\]]$/;
function editorKey(ev) {
  const e = editor;
  if (!e.field) {
    if (ev.key === 'Enter') { execute(); return true; }
    return false;
  }
  if (ev.key === 'Enter') { execute(); return true; }
  if (ev.key === 'Escape') { e.field = null; return true; }
  if (ev.key === 'Tab') { cycleField(ev.shiftKey ? -1 : 1); return true; }

  if (e.field === 'new') {
    if (ev.key.length === 1 && /^[A-Za-z]$/.test(ev.key)) {
      const k = ev.key.toUpperCase();
      if (program.rules[k] !== undefined) {
        e.field = 'rule:' + k;
        e.caret = program.rules[k].length;
        e.scroll = 0;
        syncEditorScroll(program.rules[k], EDIT_LAYOUT.ruleCols);
      } else if (ruleList().length < EDIT_LAYOUT.rulesMax) {
        program.rules[k] = '';
        e.field = 'rule:' + k;
        e.caret = 0;
        e.scroll = 0;
        invalidate();
      }
      return true;
    }
    if (ev.key === 'Backspace') { e.field = null; return true; }
    return true;
  }

  const isAxiom = e.field === 'axiom';
  const key = isAxiom ? null : e.field.slice(5);
  const value = isAxiom ? program.axiom : program.rules[key];

  if (ev.key === 'Backspace') {
    if (e.caret > 0) {
      const v = value.slice(0, e.caret - 1) + value.slice(e.caret);
      e.caret--;
      setValue(isAxiom, key, v);
    } else if (!isAxiom && value.length === 0) {
      delete program.rules[key];
      e.field = null;
      e.scroll = 0;
      derivCache.key = '';
      invalidate();
    }
    return true;
  }
  if (ev.key === 'Delete') {
    if (e.caret < value.length) setValue(isAxiom, key, value.slice(0, e.caret) + value.slice(e.caret + 1));
    return true;
  }
  if (ev.key === 'ArrowLeft') { e.caret = Math.max(0, e.caret - 1); return true; }
  if (ev.key === 'ArrowRight') { e.caret = Math.min(value.length, e.caret + 1); return true; }
  if (ev.key === 'Home') { e.caret = 0; return true; }
  if (ev.key === 'End') { e.caret = value.length; return true; }
  if (ev.key.length === 1 && ALLOWED.test(ev.key) && value.length < 40) {
    const ch = ev.key.toUpperCase();
    setValue(isAxiom, key, value.slice(0, e.caret) + ch + value.slice(e.caret));
    e.caret++;
    return true;
  }
  return true;
}
function setValue(isAxiom, key, v) {
  if (isAxiom) program.axiom = v;
  else program.rules[key] = v;
  derivCache.key = '';
  invalidate();
}
function cycleField(dir) {
  const fields = ['axiom', ...ruleList().map(k => 'rule:' + k)];
  const cur = fields.indexOf(editor.field);
  const next = fields[(cur + dir + fields.length) % fields.length];
  editor.field = next;
  editor.scroll = 0;
  const v = next === 'axiom' ? program.axiom : program.rules[next.slice(5)];
  editor.caret = dir > 0 ? 0 : v.length;
  syncEditorScroll(v, fieldCols(next));
}

/* ---- global input wiring ------------------------------------------------- */
function toCanvas(ev) {
  const r = canvasEl.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height };
}
canvasEl.addEventListener('pointermove', ev => {
  const p = toCanvas(ev);
  ui.mouse.x = p.x; ui.mouse.y = p.y; ui.mouse.visible = true;
  if (!ui.mouse.down) updateHover(camera.toWorld(p.x, p.y));
});
canvasEl.addEventListener('pointerleave', () => { ui.mouse.visible = false; });
canvasEl.addEventListener('pointerdown', ev => {
  if (ev.button !== 0) return;
  const p = toCanvas(ev);
  ui.mouse.x = p.x; ui.mouse.y = p.y; ui.mouse.visible = true;
  initAudio();
  const world = camera.toWorld(p.x, p.y);
  ui.mouse.down = true;
  ui.mouse.drag = { x: p.x, y: p.y, moved: false, mode: 'camera' };
  handlePointerDown(world, p);
});
window.addEventListener('pointerup', () => {
  ui.mouse.down = false;
  ui.mouse.drag = null;
});
window.addEventListener('pointermove', ev => {
  if (!ui.mouse.down || !ui.mouse.drag) return;
  const p = toCanvas(ev);
  const d = ui.mouse.drag;
  const dx = p.x - d.x, dy = p.y - d.y;
  if (!d.moved && Math.abs(dx) + Math.abs(dy) <= 3) return;
  d.moved = true;
  if (d.mode === 'camera') {
    camera.panBy(dx, dy);
  }
  d.x = p.x; d.y = p.y;
});
let lastWheelSound = 0;
canvasEl.addEventListener('wheel', ev => {
  ev.preventDefault();
  const p = toCanvas(ev);
  if (!ui.card) {
    const world = camera.toWorld(p.x, p.y);
    if (screenHit(MONITORS.p3, world) && !lodActive() && run.done && run.str) {
      run.scroll = clamp(run.scroll + (ev.deltaY < 0 ? -2 : 2), 0, p3MaxScroll());
      return;
    }
    if (screenHit(MONITORS.p4, world) && !lodActive() && ui.appsLive && traceMaxScroll() > 0) {
      trace.scroll = clamp(trace.scroll + (ev.deltaY < 0 ? -TRACE.cols : TRACE.cols), 0, traceMaxScroll());
      trace.win = null;
      return;
    }
  }
  camera.zoomAt(p.x, p.y, ev.deltaY < 0 ? 1.1 : 1 / 1.1);
  const t = now();
  if (t - lastWheelSound >= .08) { lastWheelSound = t; sClick(); }
}, { passive: false });
canvasEl.addEventListener('contextmenu', ev => ev.preventDefault());

window.addEventListener('keydown', ev => {
  if ((ev.key === 'm' || ev.key === 'M') && !(ui.focus === 'p1' && editor.field)) { toggleMute(); return; }
  if (ui.card) {
    if (ev.key === 'Escape') { dismissCard(); return; }
    // The room behind a card is live: clicks already pass through to GRAMMAR,
    // so the editor must keep its keys while the lecture is open.
    if (ui.focus === 'p1' && editor.field && editorKey(ev)) { ev.preventDefault(); return; }
    if ((ev.key === '?' || ev.key === 'h' || ev.key === 'H') && ui.appsLive) {
      if (ui.card.title === 'REFERENCE') dismissCard();
      else openReferenceCard();
      return;
    }
    return;
  }
  if (ui.focus === 'p1' && editor.field) {
    if (editorKey(ev)) { ev.preventDefault(); return; }
  }
  if (ui.focus === 'p4') {
    if (ev.key === 'ArrowLeft') { stepTrace(-1); ev.preventDefault(); return; }
    if (ev.key === 'ArrowRight') { stepTrace(1); ev.preventDefault(); return; }
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      const d = ev.key === 'ArrowUp' ? -TRACE.cols : TRACE.cols;
      trace.scroll = clamp(trace.scroll + d, 0, traceMaxScroll());
      trace.win = null;
      ev.preventDefault();
      return;
    }
  }
  if (ev.key === 'Enter') { if (!run.active) execute(); return; }
  if (ev.key === 'r' || ev.key === 'R') {
    if (ev.shiftKey) {
      try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
      location.reload();
      return;
    }
    if (ui.stage === 'intro' || ui.stage === 'introDone') beginIntro(); else resetRun();
    return;
  }
  if (ev.key === 'Escape') {
    if (editor.field) { editor.field = null; return; }
    if (ui.appsLive) { ui.focus = null; camera.overview(); }
    return;
  }
  if ((ev.key === 'l' || ev.key === 'L') && ui.appsLive) {
    if (ui.stage === 'free') { openFreeCard(); return; }
    if (ui.stage === 'play' && ui.lesson >= 0 && ui.lesson < LESSONS.length) {
      openLessonCard(ui.lesson);
      return;
    }
  }
  if ((ev.key === '?' || ev.key === 'h' || ev.key === 'H') && ui.appsLive) {
    openReferenceCard();
    return;
  }
  if (ui.stage === 'free' && ev.key >= '1' && ev.key <= '6') {
    const names = ['tree', 'koch', 'sierp', 'hilbert', 'dragon', 'bush'];
    loadProgram(PRESETS[names[+ev.key - 1]]);
    sClick();
    return;
  }
});
canvasEl.addEventListener('focus', () => { live.textContent = 'L-system primer. Click the glowing monitor.'; });

/* ---------------------------------------------------------------------------
   Intro, boot and the main loop
   --------------------------------------------------------------------------- */
function beginIntro() {
  loadProgram(PRESETS.tree);
  ui.stage = 'intro';
  ui.appsLive = false;
  ui.focus = 'p3';
  camera.box = null;
  camera.overview();
}

function resetRun() {
  run.active = false; run.done = false; run.error = ''; run.liveLimit = false;
  run.last = null; run.str = ''; run.total = 0; run.placed = null;
  run.scroll = 0; run.wrap = null;
  clearPlant();
  camera.box = null;
  camera.overview();
  saveSessionSoon();
  sThunk();
}
function updatePower(dt) {
  const k = 1 - Math.exp(-dt * 6);
  screenPower.p1 = lerp(screenPower.p1, 1, k);
  screenPower.p3 = lerp(screenPower.p3, 1, k);
  screenPower.p4 = lerp(screenPower.p4, 1, k);
}

let lastT = now();
function frame() {
  const t = now();
  const dt = Math.min(.05, t - lastT);
  lastT = t;
  camera.update(dt);
  updateRun(dt);
  updatePower(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  ctx.save();
  camera.apply();
  drawBackdrop(t);
  for (const m of Object.values(MONITORS)) drawPool(m, screenPower[m.phos.id]);
  if (run.placed) {
    ctx.imageSmoothingEnabled = camera.zoom < .95;
    ctx.save();
    ctx.drawImage(plantBase.c, -PLANT_PAD.x, -PLANT_PAD.y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .85;
    ctx.drawImage(plantGlow.c, -PLANT_PAD.x, -PLANT_PAD.y);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
  }
  drawDust(t);
  for (const m of Object.values(MONITORS)) drawMonitorBody(m, screenPower[m.phos.id], t);
  drawEmergence(t);
  ctx.restore();
  drawVignette();
  if (ui.pending && t >= ui.pending.at) {
    const p = ui.pending; ui.pending = null;
    showCard(p.title, p.body, p.color, p.buttons, p.opts);
  }
  drawHUD(t);
  drawCard(t);
  drawCursor();
  requestAnimationFrame(frame);
}

window.__P = { camera, run, program, ui, trace, MONITORS, p3Origin, screenPower, startLesson, startFree, execute, showCard, dismissCard, editor, PRESETS, loadProgram,
  clickWorld(wx, wy) {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const sx = (wx - camera.x) * camera.zoom + W / 2;
    const sy = (wy - camera.y) * camera.zoom + H / 2;
    c.dispatchEvent(new PointerEvent('pointerdown', { clientX: r.left + sx * r.width / W, clientY: r.top + sy * r.height / H, button: 0, bubbles: true }));
    c.dispatchEvent(new PointerEvent('pointerup', { clientX: r.left + sx * r.width / W, clientY: r.top + sy * r.height / H, button: 0, bubbles: true }));
  },
  clickScreen(mid, lx, ly) {
    const m = MONITORS[mid];
    this.clickWorld(m.screen.x + lx, m.screen.y + ly);
  }
};
fitCanvas();
if (!restoreSession()) beginIntro();
requestAnimationFrame(frame);
})();

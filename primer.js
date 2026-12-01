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

   To add a lesson: append to LESSONS. Each needs a preset (or null to keep the
   current program), a card, a focus monitor, and a check(program, run).
   To add a preset: append to PRESETS. To add a symbol: extend LSYS.turtle and
   the LEGEND array in one place each.
   =========================================================================== */
(() => {
'use strict';

/* ---------------------------------------------------------------------------
   1. CONFIG
   --------------------------------------------------------------------------- */
const W = 640, H = 360;
const WORLD = { w: 760, h: 1100 };
const FLOOR_Y = 886;
const ORIGIN = { x: 370, y: 677 };   // where the plant leaves the middle monitor

const PHOS = {
  p1: { id: 'p1', name: 'P1', role: 'GRAMMAR', main: '#3dff88', dim: '#1a5c33', bright: '#c8ffdd', glass: '#04160c', bloom: 'rgba(60,255,140,' },
  p3: { id: 'p3', name: 'P3', role: 'GROWTH',  main: '#ffb648', dim: '#6b4415', bright: '#ffe6b8', glass: '#160d02', bloom: 'rgba(255,170,60,' },
  p4: { id: 'p4', name: 'P4', role: 'TRACE',   main: '#dfe9ff', dim: '#43506b', bright: '#ffffff', glass: '#080b12', bloom: 'rgba(200,220,255,' }
};

const MONITORS = {
  p1: { phos: PHOS.p1, screen: { x: 40,  y: 712, w: 176, h: 112 }, bezel: 18, footY: FLOOR_Y },
  p3: { phos: PHOS.p3, screen: { x: 272, y: 686, w: 196, h: 128 }, bezel: 20, footY: FLOOR_Y },
  p4: { phos: PHOS.p4, screen: { x: 520, y: 712, w: 176, h: 112 }, bezel: 18, footY: FLOOR_Y }
};
for (const m of Object.values(MONITORS)) {
  m.cx = m.screen.x + m.screen.w / 2;
  m.cy = m.screen.y + m.screen.h / 2;
  m.canvas = document.createElement('canvas');
  m.canvas.width = m.screen.w;
  m.canvas.height = m.screen.h;
  m.g = m.canvas.getContext('2d');
  m.g.imageSmoothingEnabled = false;
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;

const canvasEl = canvas;
const live = document.getElementById('live');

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

function textWidth(s, scale = 1) {
  return String(s).length * 6 * scale - scale;
}
function text(g, s, x, y, color = '#c8ffdd', scale = 1, align = 'left', alpha = 1) {
  s = String(s).toUpperCase();
  if (!s.length) return;
  let ox = Math.round(x);
  if (align === 'center') ox = Math.round(x - textWidth(s, scale) / 2);
  else if (align === 'right') ox = Math.round(x - textWidth(s, scale));
  const oy = Math.round(y);
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  for (let i = 0; i < s.length; i++) {
    const rows = FONT[s[i]] || FONT['?'];
    for (let r = 0; r < 7; r++) {
      const row = rows[r];
      for (let c = 0; c < 5; c++) {
        if (row[c]) g.fillRect(ox + c * scale, oy + r * scale, scale, scale);
      }
    }
    ox += 6 * scale;
  }
  g.restore();
}
function wrap(s, cols) {
  const words = String(s).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > cols && line) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

/* ---------------------------------------------------------------------------
   3. UTIL
   --------------------------------------------------------------------------- */
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const now = () => performance.now() / 1000;

/* ---------------------------------------------------------------------------
   4. AUDIO  (procedural, created on first gesture)
   --------------------------------------------------------------------------- */
let ac = null, master = null, muted = false, noiseBuf = null, hum = null;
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
  hum = g;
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

  // Rewrite every symbol at once, once per iteration. Unknown symbols stand
  // for themselves. Throws TOO BIG rather than quietly truncating.
  function expand(axiom, rules, iterations) {
    let s = String(axiom || '').toUpperCase();
    for (let it = 0; it < iterations; it++) {
      let out = '';
      for (let i = 0; i < s.length; i++) {
        const r = rules[s[i]];
        out += (r && r.length) ? r : s[i];
        if (out.length > CAP) throw new Error('TOO BIG');
      }
      s = out;
    }
    return s;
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

  return { expand, turtle, place, CAP };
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
  invalidate();
}
const PRESETS = {
  tree:     { axiom: 'X', rules: { X: 'F[+X][-X]FX', F: 'FF' }, angle: 25, iter: 6, step: 1, glow: 2.0, taper: .95 },
  line:     { axiom: 'F', rules: {}, angle: 25, iter: 0, step: 6, glow: 1.2, taper: .82 },
  square:   { axiom: 'F+F+F+F', rules: {}, angle: 90, iter: 0, step: 7, glow: 1.2, taper: 1 },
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
function makeLayer() {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  return { c, g };
}
const plantBase = makeLayer();
const plantGlow = makeLayer();

function clearPlant() {
  plantBase.g.clearRect(0, 0, WORLD.w, WORLD.h);
  plantGlow.g.clearRect(0, 0, WORLD.w, WORLD.h);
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
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  g.restore();
}

/* ---------------------------------------------------------------------------
   Run state
   --------------------------------------------------------------------------- */
const run = {
  active: false, done: false, error: '',
  str: '', total: 0, t0: 0, dur: 1, p: 0,
  placed: null, drawnIdx: -1, tip: { x: ORIGIN.x, y: ORIGIN.y }, top: ORIGIN.y,
  executions: 0, doneAt: 0, glowDirty: false,
  last: null
};

function invalidate() {
  run.error = '';
  if (ui.live) renderInstant();
}

// LIVE mode: redraw the current program with no animation and no camera move.
// It never counts as an execution, so it cannot complete a lesson.
function renderInstant() {
  if (run.active) return false;
  const ex = expanded();
  if (ex.big || ex.str.length > 20000) return false;
  const geo = LSYS.turtle(ex.str, program.angle, program.taper);
  if (!geo.drew) return false;
  clearPlant();
  const placed = LSYS.place(geo, ORIGIN);
  for (const s of placed.segs) {
    drawSegment(plantBase, s, MONITORS.p3.phos.main, 1.7, .95);
    drawSegment(plantGlow, s, MONITORS.p3.phos.bright, 3.6, .50);
  }
  run.str = ex.str; run.total = ex.str.length;
  run.last = { symbols: ex.str.length, segments: geo.drew, length: 0 };
  run.done = true; run.active = false; run.doneAt = now(); run.glowDirty = true;
  camera.box = placed.box;
  return true;
}

// One expansion per distinct program, shared by EXECUTE and the P1 readout.
let expCache = { key: '', str: '', big: false };
function expanded() {
  const key = program.axiom + '|' + JSON.stringify(program.rules) + '|' + program.iter;
  if (expCache.key === key) return expCache;
  try {
    expCache = { key, str: LSYS.expand(program.axiom, program.rules, program.iter), big: false };
  } catch (e) {
    expCache = { key, str: '', big: true };
  }
  return expCache;
}
function runSeconds() {
  const e = expanded();
  if (e.big) return null;
  return clamp(e.str.length * program.step / 1000, .25, 12);
}

function execute() {
  initAudio();
  sExecute();
  clearPlant();
  run.active = false; run.done = false; run.error = '';
  run.drawnIdx = -1; run.p = 0;
  run.tip = { x: ORIGIN.x, y: ORIGIN.y };
  run.top = ORIGIN.y;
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
  run.placed = LSYS.place(geo, ORIGIN);
  run.dur = clamp(str.length * program.step / 1000, .25, 12);
  if (program.step === 0) run.dur = .12;
  run.t0 = now();
  run.active = true;
  run.glowDirty = true;
  run.last = { symbols: str.length, segments: geo.drew, length: run.dur };
  camera.follow = true;
  camera.followAt = now();
  camera.set(MONITORS.p3.cx, MONITORS.p3.cy - 4, 1.25);
  if (ui.appsLive) ui.focus = 'p3';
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
    camera.tip = run.tip;
    camera.top = run.top;
    if (run.p >= 1) {
      run.active = false; run.done = true; run.doneAt = now();
      camera.follow = false;
      const fb = { ...run.placed.box };
      fb.y2 = Math.max(fb.y2, ORIGIN.y + 96);
      camera.fitBox(fb);
      sDone();
      onRunComplete();
    }
  }
  if (run.glowDirty) {
    fadeGlow(dt);
    if (!run.active && run.done && now() - run.doneAt > program.glow * 3 + 1) run.glowDirty = false;
  }
}

/* ---------------------------------------------------------------------------
   10. CAMERA  (placed before the room so the room can use it)
   --------------------------------------------------------------------------- */
const camera = {
  x: 368, y: 792, zoom: .9,
  tx: 368, ty: 792, tz: .9,
  follow: false, followAt: 0,
  tip: { x: ORIGIN.x, y: ORIGIN.y }, top: ORIGIN.y,
  box: null,
  bounds: { x1: 10, y1: 20, x2: WORLD.w - 10, y2: 960 },
  set(x, y, z) { this.tx = x; this.ty = y; this.tz = z; },
  overview() {
    this.follow = false;
    this.bounds = { x1: -160, y1: -120, x2: WORLD.w + 160, y2: WORLD.h };
    const room = { x1: 18, y1: 654, x2: 722, y2: 902 };
    if (this.box) {
      this.fitBox({
        x1: Math.min(room.x1, this.box.x1), y1: Math.min(room.y1, this.box.y1),
        x2: Math.max(room.x2, this.box.x2), y2: Math.max(room.y2, this.box.y2)
      }, 22, H - 40);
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
    const top = topInset || 24, bottom = bottomInset || H - 42;
    const z = clamp(Math.min((W - 90) / w, (bottom - top) / h), .30, 2.2);
    this.box = box;
    this.follow = false;
    // nudge the subject up so the inventory bar does not cover its feet
    const lift = (H / 2 - (top + bottom) / 2) / z;
    this.set((box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2 + lift, z);
    this.bounds = {
      x1: box.x1 - 320, y1: box.y1 - 320,
      x2: box.x2 + 320, y2: box.y2 + 320
    };
  },
  update(dt) {
    const k = 1 - Math.exp(-dt * 7);
    if (this.follow) {
      this.tz = lerp(this.tz, 1.12, k * .4);
      if (now() - this.followAt > .4 && this.tip.y < ORIGIN.y - 84) {
        // once the sprout is clear of the machine, follow the pen itself
        this.tx = lerp(this.tx, this.tip.x, k * .7);
        this.ty = lerp(this.ty, this.tip.y + 46 / this.zoom, k * .7);
      }
    }
    this.x = lerp(this.x, this.tx, k);
    this.y = lerp(this.y, this.ty, k);
    this.zoom = lerp(this.zoom, this.tz, k);
    this.zoom = clamp(this.zoom, .28, 2.6);
    const hw = W / 2 / this.zoom, hh = H / 2 / this.zoom;
    const b = this.bounds;
    if (b.x2 - b.x1 > hw * 2) this.x = clamp(this.x, b.x1 + hw, b.x2 - hw);
    else this.x = (b.x1 + b.x2) / 2;
    if (b.y2 - b.y1 > hh * 2) this.y = clamp(this.y, b.y1 + hh, b.y2 - hh);
    else this.y = (b.y1 + b.y2) / 2;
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
    this.tx -= dx / this.zoom;
    this.ty -= dy / this.zoom;
    this.x = this.tx; this.y = this.ty;
  },
  zoomBy(f) {
    const z = clamp(this.tz * f, .4, 2.6);
    this.tz = z;
    this.x = this.tx; this.y = this.ty;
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
  ctx.translate(m.cx, FLOOR_Y + 4);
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

  // feet
  const fy = y + h;
  ctx.fillStyle = '#040605';
  ctx.fillRect(x + 18, fy - 2, 26, FLOOR_Y - fy + 2);
  ctx.fillRect(x + w - 44, fy - 2, 26, FLOOR_Y - fy + 2);
  ctx.fillStyle = 'rgba(60,90,76,.10)';
  ctx.fillRect(x + 18, fy - 2, 26, 1);
  ctx.fillRect(x + w - 44, fy - 2, 26, 1);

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

  // screen glass
  ctx.fillStyle = p.glass;
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.drawImage(m.canvas, s.x, s.y);

  // scanlines
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  for (let yy = s.y; yy < s.y + s.h; yy += 2) ctx.fillRect(s.x, yy, s.w, 1);

  // vignette on the tube
  const v = ctx.createRadialGradient(s.x + s.w / 2, s.y + s.h / 2, Math.min(s.w, s.h) * .25, s.x + s.w / 2, s.y + s.h / 2, s.w * .62);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(.72, 'rgba(0,0,0,.16)');
  v.addColorStop(1, 'rgba(0,0,0,.66)');
  ctx.fillStyle = v;
  ctx.fillRect(s.x, s.y, s.w, s.h);

  // a lazy reflection across the glass
  ctx.save();
  ctx.beginPath(); ctx.rect(s.x, s.y, s.w, s.h); ctx.clip();
  ctx.fillStyle = 'rgba(190,220,255,.022)';
  ctx.beginPath();
  ctx.moveTo(s.x, s.y + 18);
  ctx.lineTo(s.x + s.w, s.y - 4);
  ctx.lineTo(s.x + s.w, s.y + 22);
  ctx.lineTo(s.x, s.y + 46);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // power led
  const led = .55 + .45 * Math.sin(t * 2 + m.cx);
  ctx.fillStyle = p.main;
  ctx.globalAlpha = .25 + .6 * led * power;
  ctx.fillRect(x + w - 14, y + h - 9, 2, 2);
  ctx.globalAlpha = 1;

  // chin label
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.fillRect(x + 10, y + h - 13, 34, 6);
  ctx.fillStyle = p.dim;
  text(ctx, p.name + ' ' + p.role, x + 12, y + h - 12, p.dim, 1);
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

function drawRoom(t) {
  drawBackdrop(t);
  const power = { p1: screenPower.p1, p3: screenPower.p3, p4: screenPower.p4 };
  for (const m of Object.values(MONITORS)) drawPool(m, power[m.phos.id]);
  drawDust(t);
  // back to front: p1, p4, p3 sits slightly proud
  drawMonitorBody(MONITORS.p1, power.p1, t);
  drawMonitorBody(MONITORS.p4, power.p4, t);
  drawMonitorBody(MONITORS.p3, power.p3, t);
}

/* ---------------------------------------------------------------------------
   9. APPS — what each monitor's screen shows.
   --------------------------------------------------------------------------- */
const screenPower = { p1: 0, p3: 0, p4: 0 };
const editor = { field: null, caret: 0, pendingKey: false, hover: null };

// One row per parameter: a label, then [ -  value  + ]. Button x positions are
// derived from valueX/valW so a wider value can never collide with them.
const EDIT_LAYOUT = {
  axiom: { x: 4, y: 13, valueX: 40 },
  ruleY: i => 26 + i * 9,
  ruleValueX: 24,
  rulesMax: 5,
  params: [
    { key: 'angle', label: 'ANGLE', x: 2, y: 69, valueX: 52, valW: 18, step: 5, min: 0, max: 180, fmt: v => String(v) },
    { key: 'iter', label: 'ITER', x: 90, y: 69, valueX: 134, valW: 18, step: 1, min: 0, max: 12, fmt: v => String(v) },
    { key: 'step', label: 'STEP', x: 2, y: 78, valueX: 52, valW: 24, step: 1, min: 0, max: 40, fmt: v => v + 'MS' },
    { key: 'glow', label: 'GLOW', x: 90, y: 78, valueX: 134, valW: 18, step: .2, min: 0, max: 5, fmt: v => v.toFixed(1) },
    { key: 'taper', label: 'TAPER', x: 2, y: 87, valueX: 58, valW: 24, step: .05, min: .2, max: 1, fmt: v => v.toFixed(2) }
  ],
  execute: { x: 22, y: 95, w: 96, h: 12 },
  live: { x: 124, y: 95, w: 48, h: 12 }
};
function paramButtons(prm) {
  return { minus: prm.valueX - prm.valW / 2 - 9, plus: prm.valueX + prm.valW / 2 + 1 };
}

function ruleList() { return Object.keys(program.rules); }

function drawArrowScreen(m, dir, t) {
  const g = m.g, p = m.phos, w = m.screen.w, h = m.screen.h;
  g.fillStyle = p.glass; g.fillRect(0, 0, w, h);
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

}

function drawP1(t) {
  const m = MONITORS.p1, g = m.g, p = m.phos;
  if (!ui.appsLive) { drawArrowScreen(m, 'right', t); return; }
  g.fillStyle = p.glass; g.fillRect(0, 0, m.screen.w, m.screen.h);
  g.fillStyle = 'rgba(20,80,45,.18)'; g.fillRect(0, 0, m.screen.w, 12);
  text(g, 'GRAMMAR', 4, 3, p.main, 1);
  const secs = runSeconds();
  const head = run.error ? run.error
    : (secs === null ? 'BIG' : 'RUN ' + secs.toFixed(1) + 'S');
  text(g, head, 172, 3, run.error ? p.bright : p.dim, 1, 'right');

  // axiom
  const axFocus = editor.field === 'axiom';
  text(g, 'AXIOM', 4, 13, axFocus ? p.bright : p.dim, 1);
  text(g, program.axiom || '', 40, 13, axFocus ? p.bright : p.main, 1);
  if (axFocus) drawCaret(g, 40 + editor.caret * 6, 13, p);
  g.fillStyle = p.dim; g.fillRect(4, 21, 168, 1);

  // rules
  const keys = ruleList();
  for (let i = 0; i < EDIT_LAYOUT.rulesMax; i++) {
    const y = EDIT_LAYOUT.ruleY(i);
    const k = keys[i];
    if (k) {
      const focus = editor.field === 'rule:' + k;
      text(g, k + '=', 4, y, focus ? p.bright : p.dim, 1);
      text(g, program.rules[k], 24, y, focus ? p.bright : p.main, 1);
      if (focus) drawCaret(g, 24 + editor.caret * 6, y, p);
    } else if (i === keys.length) {
      // the empty slot
      const focus = editor.field === 'new';
      text(g, '?=', 4, y, focus ? p.bright : p.dim, 1);
      if (focus && Math.sin(t * 6) > 0) g.fillRect(4, y, 4, 7);
      text(g, 'NEW', 24, y, p.dim, 1);
    }
  }

  // key legend in the dead space, only when no rules yet fill it
  if (keys.length === 0) {
    text(g, 'ENTER RUNS', 6, 44, p.dim, 1);
    text(g, 'TAB NEXT FIELD', 6, 54, p.dim, 1);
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

}

function drawCaret(g, x, y, p) {
  if (Math.sin(now() * 6) > -.2) {
    g.fillStyle = p.bright;
    g.fillRect(Math.round(x), y, 3, 7);
  }
}

function drawStepBox(g, x, y, label, p, hot) {
  g.strokeStyle = hot ? p.bright : p.dim;
  g.lineWidth = 1;
  g.strokeRect(x + .5, y + .5, 8, 8);
  text(g, label, x + 2, y + 1, hot ? p.bright : p.main, 1);
}

// ---- P3: the growth screen -------------------------------------------------
function drawP3(t) {
  const m = MONITORS.p3, g = m.g, p = m.phos;
  const w = m.screen.w, h = m.screen.h;
  g.fillStyle = p.glass; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(90,55,10,.20)'; g.fillRect(0, 0, w, 12);
  text(g, 'GROWTH', 4, 3, p.main, 1);
  text(g, 'ITER ' + program.iter, w - 4, 3, p.dim, 1, 'right');

  if (run.error) {
    text(g, run.error, w / 2, h / 2 - 14, p.bright, 1, 'center');
    text(g, 'CHECK THE RULES', w / 2, h / 2 - 2, p.dim, 1, 'center');
    return;
  }

  if (run.active) {
    const cols = 30, rows = 5;
    const pos = Math.floor(run.p * run.total);
    const start = clamp(pos - Math.floor(cols * rows / 2), 0, Math.max(0, run.total - cols * rows));
    for (let r = 0; r < rows; r++) {
      const y = 24 + r * 9;
      const line = run.str.slice(start + r * cols, start + (r + 1) * cols);
      text(g, line, 6, y, p.main, 1);
      if (pos >= start + r * cols && pos < start + (r + 1) * cols) {
        const c = pos - (start + r * cols);
        g.fillStyle = p.bright;
        g.fillRect(6 + c * 6, y - 1, 5, 9);
        g.fillStyle = p.glass;
        text(g, run.str[pos] || ' ', 6 + c * 6, y, p.glass, 1);
      }
    }
    const barW = w - 24;
    g.strokeStyle = p.dim;
    g.strokeRect(12.5, 76.5, barW, 5);
    g.fillStyle = p.main;
    g.fillRect(14, 78, Math.round((barW - 3) * run.p), 2);
    text(g, pos + '/' + run.total, w / 2, 88, p.dim, 1, 'center');
    text(g, 'SYMBOLS', w / 2, 98, p.dim, 1, 'center');
    return;
  }

  // idle / done
  const done = run.done && run.last;
  const b = { x: 34, y: done ? 30 : (ui.appsLive ? 46 : 40), w: w - 68, h: done ? 16 : (ui.appsLive ? 24 : 30) };
  const hot = editor.hover === 'grow' || editor.hover === 'grow2';
  g.strokeStyle = hot ? p.bright : p.main;
  g.strokeRect(b.x + .5, b.y + .5, b.w - 1, b.h - 1);
  if (hot) { g.fillStyle = 'rgba(255,230,184,.08)'; g.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); }
  text(g, done ? 'RUN AGAIN' : 'EXECUTE', b.x + b.w / 2, b.y + (done ? 5 : (ui.appsLive ? 8 : 11)), hot ? p.bright : p.main, done ? 1 : 2, 'center');

  if (done) {
    text(g, run.last.symbols + ' SYMBOLS', w / 2, 56, p.main, 1, 'center');
    text(g, run.last.segments + ' SEGMENTS', w / 2, 68, p.dim, 1, 'center');
    text(g, 'DONE', w / 2, 84, p.bright, 1, 'center');
    text(g, 'CLICK TO RUN AGAIN', w / 2, 96, p.dim, 1, 'center');
  } else if (!ui.appsLive) {
    text(g, 'PRESS IT', w / 2, 86, p.dim, 1, 'center');
  } else {
    text(g, 'READY', w / 2, 86, p.dim, 1, 'center');
    text(g, program.axiom + '  ' + ruleList().length + ' RULES', w / 2, 98, p.dim, 1, 'center');
  }
}

// ---- P4: trace and legend -------------------------------------------------
let traceCache = { key: '', steps: [] };
function derivationSteps() {
  const key = program.axiom + '|' + JSON.stringify(program.rules) + '|' + program.iter;
  if (traceCache.key === key) return traceCache.steps;
  const steps = [];
  let s = program.axiom.toUpperCase();
  steps.push(s);
  const n = Math.min(program.iter, 3);
  for (let i = 0; i < n; i++) {
    let out = '';
    for (const ch of s) out += (program.rules[ch] && program.rules[ch].length) ? program.rules[ch] : ch;
    s = out;
    steps.push(s);
    if (s.length > 400) break;
  }
  traceCache = { key, steps };
  return steps;
}
function short(s, n) { return s.length > n ? s.slice(0, n - 2) + '..' : s; }

const LEGEND = [
  ['F G', 'DRAW'],
  ['+ -', 'TURN'],
  ['[ ]', 'BRANCH'],
  ['A-Z', 'VARIABLE']
];

function drawP4(t) {
  const m = MONITORS.p4, g = m.g, p = m.phos;
  if (!ui.appsLive) { drawArrowScreen(m, 'left', t); return; }
  const w = m.screen.w, h = m.screen.h;
  g.fillStyle = p.glass; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(50,60,80,.25)'; g.fillRect(0, 0, w, 12);
  text(g, 'TRACE', 4, 3, p.main, 1);
  text(g, 'S' + program.iter, w - 4, 3, p.dim, 1, 'right');

  const steps = derivationSteps();
  let y = 17;
  steps.forEach((s, i) => {
    text(g, 'S' + i, 4, y, p.dim, 1);
    text(g, short(s, 24), 24, y, i === steps.length - 1 ? p.bright : p.main, 1);
    y += 9;
  });

  g.fillStyle = p.dim; g.fillRect(4, 53, w - 8, 1);
  text(g, 'SYMBOLS ' + (run.str ? run.str.length : '-'), 4, 58, p.dim, 1);
  g.fillStyle = p.dim; g.fillRect(4, 67, w - 8, 1);

  LEGEND.forEach((row, i) => {
    const yy = 74 + i * 10;
    text(g, row[0], 4, yy, p.main, 1);
    text(g, row[1], 40, yy, p.dim, 1);
  });
}

function drawScreens(t) {
  drawP1(t); drawP3(t); drawP4(t);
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
  stage: 'intro',       // intro | play | done | free
  execBase: 0,
  appsLive: false,
  live: false,
  started: false
};

const LESSONS = [
  {
    title: 'ONE LETTER',
    preset: PRESETS.line,
    focus: 'p1',
    body: 'An L-system is a string plus a pen. The axiom is the string it starts with. F means: step forward and draw. Every other letter is just a symbol waiting to be rewritten.',
    task: 'PRESS EXECUTE',
    done: 'One step, one line. The pen begins at the foot of the monitor and points up. That string is the entire program.',
    check: () => true
  },
  {
    title: 'TURN',
    preset: PRESETS.square,
    focus: 'p1',
    body: '+ turns the pen left by the angle, - turns it right. Four steps and four 90 degree turns close a square. Nothing is remembered except position and heading.',
    task: 'PRESS EXECUTE',
    done: 'A closed shape is only steps and turns that balance out. Change the angle and it stops closing; change it back and the square returns.',
    check: () => true
  },
  {
    title: 'REWRITE',
    preset: { ...PRESETS.koch, iter: 1 },
    focus: 'p1',
    body: 'Now the trick. At every iteration, every symbol is replaced at once, simultaneously. The rule is applied to its own output, so detail appears at every scale. Here a triangle becomes a snowflake.',
    task: 'RAISE ITER TO 3 OR MORE, THEN EXECUTE',
    done: 'Same rule, applied to itself. That is self-similarity: the shape is built from smaller copies of the shape.',
    check: p => p.iter >= 3
  },
  {
    title: 'BRANCH',
    preset: PRESETS.branch,
    focus: 'p1',
    body: '[ saves the pen position and heading; ] puts them back. Whatever happens inside a bracket leaves the rest of the drawing untouched. That is all a branch is.',
    task: 'PRESS EXECUTE',
    done: 'Branches are saved pens. A tree is a line that keeps putting down copies of itself and walking away.',
    check: () => true
  },
  {
    title: 'VARIABLE',
    preset: PRESETS.tree,
    focus: 'p1',
    body: 'X draws nothing. It exists only to be rewritten, a bud that makes a new branch every generation. F draws. The split between what draws and what merely grows is the whole design.',
    task: 'PRESS EXECUTE',
    done: 'That is the tree from the beginning of the primer. You have just rebuilt it from one letter.',
    check: () => true
  },
  {
    title: 'TAPER',
    preset: { ...PRESETS.fern, taper: 1 },
    focus: 'p1',
    body: 'Real branches are shorter than their parents. TAPER shortens the step at every bracket level. It is not part of the grammar: it is a rule of the interpreter, and it is yours to set.',
    task: 'SET TAPER TO 0.85 OR LESS, THEN EXECUTE',
    done: 'The same string, a different plant. Grammar and interpretation are separate layers; this is the layer that makes it look alive.',
    check: p => p.taper <= .85
  }
];

const FREE_HINT = '1-6 PRESETS  ENTER EXECUTE  ? HELP  R RELOAD';

function currentLesson() { return LESSONS[ui.lesson] || null; }
function currentHint() {
  if (ui.stage === 'free') return FREE_HINT;
  if (ui.stage === 'done') return '';
  const l = currentLesson();
  return l ? l.task : '';
}

function showCard(title, body, cta, color, onClose) {
  ui.card = { title, body, cta, color: color || '#3dff88', onClose };
  if (ui.refitCard && camera.box) {
    const m = cardMetrics(ui.card);
    camera.fitBox(camera.box, null, m.y - 12);
  }
  sClick();
}
function showCardSoon(title, body, cta, color, onClose, delay) {
  ui.pending = { title, body, cta, color, onClose, at: now() + (delay || 1.4) };
}
function dismissCard() {
  if (!ui.card) return;
  const c = ui.card;
  ui.card = null;
  if (ui.refitCard && camera.box) camera.fitBox(camera.box);
  sClick();
  if (c.onClose) c.onClose();
}

function startLesson(i) {
  ui.lesson = i;
  if (i >= LESSONS.length) {
    ui.stage = 'free';
    ui.appsLive = true;
    camera.overview();
    showCard('FREE PLAY', 'The machine is yours. 1 TREE  2 KOCH  3 SIERPINSKI  4 HILBERT  5 DRAGON  6 BUSH. Or write your own rules on P1. Nothing is hidden: every symbol and every parameter is on the glass. Press ? for the reference.', 'CLOSE', '#dfe9ff', null);
    return;
  }
  const l = LESSONS[i];
  loadProgram(l.preset);
  run.done = false; run.active = false; run.str = ''; run.last = null; run.error = '';
  clearPlant();
  ui.execBase = run.executions;
  ui.stage = 'play';
  ui.appsLive = true;
  ui.focus = null;
  ui.refitCard = false;
  camera.box = null;
  camera.overview();
  showCard(l.title, l.body, 'BEGIN', MONITORS[l.focus].phos.main, () => {
    ui.focus = l.focus;
    camera.focus(l.focus);
  });
  live.textContent = 'Lesson ' + (i + 1) + ': ' + l.title;
}

function onRunComplete() {
  if (ui.stage === 'intro') {
    ui.stage = 'introDone';
    showCardSoon('THE MACHINE', 'That was an L-system: a string rewritten by rules, then walked like a pen. Six generations turned a single letter into a tree. Now let us take it apart.', 'CONTINUE', '#ffb648', () => {
      startLesson(0);
    }, 1.6);
    return;
  }
  if (ui.stage !== 'play') return;
  const l = currentLesson();
  if (!l) return;
  if (!l) return;
  if (run.executions > ui.execBase && !run.error && l.check(program)) {
    ui.stage = 'done';
    ui.refitCard = true;
    const last = ui.lesson >= LESSONS.length - 1;
    showCardSoon('GOOD', l.done, last ? 'FINISH' : 'NEXT', '#3dff88', () => {
      if (last) startLesson(LESSONS.length);
      else startLesson(ui.lesson + 1);
    }, 1.5);
  }
}

/* ---- room chrome ---------------------------------------------------------- */
const INV = {
  h: 34, w: 102, gap: 108, x0: 6, y: () => H - 34,
  ids: ['p1', 'p3', 'p4']
};
function inventoryAt(pt) {
  if (!ui.appsLive) return null;
  const y = INV.y();
  if (pt.y < y || pt.y > y + INV.h) return null;
  for (let i = 0; i < INV.ids.length; i++) {
    const x = INV.x0 + i * INV.gap;
    if (pt.x >= x && pt.x <= x + INV.w) return INV.ids[i];
  }
  return null;
}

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
  const label = ui.stage === 'free' ? 'FREE PLAY' : (l ? 'LESSON ' + (ui.lesson + 1) + '/' + LESSONS.length + '  ' + l.title : '');
  text(ctx, label, W - 8, 4, '#5f8f78', 1, 'right');

  // bottom inventory (hidden while a card is up)
  if (ui.card) { ctx.restore(); return; }
  const barH = INV.h;
  const y = INV.y();
  ctx.fillStyle = 'rgba(3,6,5,.97)';
  ctx.fillRect(0, y, W, barH);
  ctx.fillStyle = 'rgba(90,140,115,.16)';
  ctx.fillRect(0, y, W, 1);
  INV.ids.forEach((id, i) => {
    const m = MONITORS[id], p = m.phos;
    const bx = INV.x0 + i * INV.gap, bw = INV.w;
    const active = ui.focus === id;
    if (active) {
      ctx.fillStyle = p.bloom + '.08)';
      ctx.fillRect(bx, y + 3, bw, barH - 6);
      ctx.fillStyle = p.main;
      ctx.fillRect(bx, y + 3, bw, 1);
    }
    const ix = bx + 6, iy = y + 10;
    ctx.fillStyle = '#0a0f0c';
    ctx.fillRect(ix, iy, 20, 14);
    ctx.fillStyle = active ? p.glass : '#050807';
    ctx.fillRect(ix + 2, iy + 2, 16, 9);
    if (active) {
      ctx.fillStyle = p.main;
      ctx.globalAlpha = .45;
      ctx.fillRect(ix + 3, iy + 3, 14, 7);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = active ? p.main : '#3c5c4c';
    ctx.fillRect(ix + 7, iy + 12, 6, 1);
    text(ctx, p.name, bx + 32, y + 8, active ? p.main : '#3c5c4c', 1);
    text(ctx, p.role, bx + 32, y + 18, active ? p.dim : '#2a4036', 1);
  });
  // hint on the right of the bar
  const hint = currentHint();
  if (hint) text(ctx, hint, W - 10, y + 13, '#5f8f78', 1, 'right');
  ctx.restore();
}

function drawEmergence(t) {
  const p = MONITORS.p3.phos;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(ORIGIN.x, ORIGIN.y, 2, ORIGIN.x, ORIGIN.y, 70);
  g.addColorStop(0, p.bloom + '.10)');
  g.addColorStop(1, p.bloom + '0)');
  ctx.fillStyle = g;
  ctx.fillRect(ORIGIN.x - 70, ORIGIN.y - 70, 140, 140);
  ctx.restore();
}

/* ---- card ---------------------------------------------------------------- */
function cardMetrics(c) {
  const lines = wrap(c.body, 64);
  const h = 46 + lines.length * 11 + 20;
  return { lines, w: 430, h, x: 18, y: H - h - 16 };
}
function drawCard(t) {
  const c = ui.card;
  if (!c) return;
  const pad = 14;
  const { lines, w, h, x, y } = cardMetrics(c);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.fillRect(x + 4, y + 4, w, h);
  ctx.fillStyle = 'rgba(3,6,5,.95)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = c.color;
  ctx.globalAlpha = .75;
  ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.color;
  ctx.globalAlpha = .18;
  ctx.fillRect(x + 1, y + 1, w - 2, 1);
  ctx.globalAlpha = 1;
  text(ctx, c.title, x + pad, y + 11, c.color, 1);
  lines.forEach((ln, i) => text(ctx, ln, x + pad, y + 29 + i * 11, '#dcebe2', 1));
  const blink = Math.sin(t * 4) > -.2;
  if (blink) text(ctx, c.cta + '  >', x + w - pad, y + h - 14, c.color, 1, 'right');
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
  for (const id of ['p3', 'p1', 'p4']) {
    if (screenHit(MONITORS[id], world)) return id;
  }
  return null;
}

function hitP1(local) {
  if (local.y >= 11 && local.y < 20) return 'axiom';
  const keys = ruleList();
  for (let i = 0; i < EDIT_LAYOUT.rulesMax; i++) {
    const y = EDIT_LAYOUT.ruleY(i);
    if (local.y >= y - 2 && local.y < y + 8) {
      if (i < keys.length) return 'rule:' + keys[i];
      if (i === keys.length) return 'new';
    }
  }
  for (const prm of EDIT_LAYOUT.params) {
    if (local.y >= prm.y - 2 && local.y <= prm.y + 9) {
      const bt = paramButtons(prm);
      if (local.x >= bt.minus - 2 && local.x <= bt.minus + 9) return prm.key + '-';
      if (local.x >= bt.plus - 2 && local.x <= bt.plus + 9) return prm.key + '+';
    }
  }
  if (inRect(EDIT_LAYOUT.execute, local)) return 'execute';
  if (inRect(EDIT_LAYOUT.live, local)) return 'live';
  return null;
}
function hitP3() { return 'execute'; }
function hitP4() { return null; }

/* ---- pointer ------------------------------------------------------------- */
function updateHover(world) {
  ui.hover = null;
  editor.hover = null;
  if (ui.card) { ui.hover = 'card'; return; }
  const id = monitorAt(world);
  if (!id) return;
  if (!ui.appsLive && id !== 'p3') return;   // nothing to press on the side screens yet
  ui.hover = 'monitor';
  if (ui.focus !== id) return;
  const local = screenLocal(MONITORS[id], world);
  if (id === 'p1') editor.hover = hitP1(local);
  else if (id === 'p3') editor.hover = 'grow';
}

function handlePointerDown(world, screenPt) {
  if (ui.card) { dismissCard(); return; }
  const inv = inventoryAt(screenPt);
  if (inv) {
    if (ui.focus !== inv) { ui.focus = inv; camera.focus(inv); sClick(); }
    return;
  }
  const id = monitorAt(world);
  if (id) {
    if (!ui.appsLive && id !== 'p3') return;
    initAudio();
    if (ui.focus !== id) { ui.focus = id; camera.focus(id); sClick(); return; }
    const local = screenLocal(MONITORS[id], world);
    if (id === 'p1') handleP1(local);
    else if (id === 'p3') { if (!run.active) execute(); }
    return;
  }
}

function handleP1(local) {
  const hit = hitP1(local);
  if (!hit) { editor.field = null; return; }
  if (hit === 'execute') { execute(); return; }
  if (hit === 'live') {
    ui.live = !ui.live;
    sClick();
    if (ui.live) renderInstant();
    return;
  }
  if (hit === 'axiom') {
    editor.field = 'axiom';
    editor.caret = clamp(Math.round((local.x - EDIT_LAYOUT.axiom.valueX) / 6), 0, program.axiom.length);
    sClick(); return;
  }
  if (hit === 'new') {
    editor.field = 'new';
    sClick(); return;
  }
  if (hit.startsWith('rule:')) {
    const k = hit.slice(5);
    editor.field = 'rule:' + k;
    editor.caret = clamp(Math.round((local.x - EDIT_LAYOUT.ruleValueX) / 6), 0, program.rules[k].length);
    sClick(); return;
  }
  const dir = hit.slice(-1), key = hit.slice(0, -1);
  const prm = EDIT_LAYOUT.params.find(x => x.key === key);
  if (prm) {
    let v = program[key] + (dir === '+' ? prm.step : -prm.step);
    v = Math.round(v * 100) / 100;
    program[key] = clamp(v, prm.min, prm.max);
    invalidate();
    sClick();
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
      if (!program.rules[k] && ruleList().length < EDIT_LAYOUT.rulesMax) {
        program.rules[k] = '';
        e.field = 'rule:' + k;
        e.caret = 0;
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
      traceCache.key = '';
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
  traceCache.key = '';
  invalidate();
}
function cycleField(dir) {
  const fields = ['axiom', ...ruleList().map(k => 'rule:' + k)];
  const cur = fields.indexOf(editor.field);
  const next = fields[(cur + dir + fields.length) % fields.length];
  editor.field = next;
  const v = next === 'axiom' ? program.axiom : program.rules[next.slice(5)];
  editor.caret = dir > 0 ? 0 : v.length;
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
  ui.mouse.drag = { x: p.x, y: p.y, moved: false };
  handlePointerDown(world, p);
});
window.addEventListener('pointerup', () => { ui.mouse.down = false; ui.mouse.drag = null; });
window.addEventListener('pointermove', ev => {
  if (!ui.mouse.down || !ui.mouse.drag) return;
  const p = toCanvas(ev);
  const dx = p.x - ui.mouse.drag.x, dy = p.y - ui.mouse.drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) {
    ui.mouse.drag.moved = true;
    camera.panBy(dx, dy);
    ui.mouse.drag.x = p.x; ui.mouse.drag.y = p.y;
  }
});
canvasEl.addEventListener('wheel', ev => {
  ev.preventDefault();
  camera.zoomBy(ev.deltaY < 0 ? 1.08 : 1 / 1.08);
  sClick();
}, { passive: false });
canvasEl.addEventListener('contextmenu', ev => ev.preventDefault());

window.addEventListener('keydown', ev => {
  if (ev.key === 'm' || ev.key === 'M') { toggleMute(); return; }
  if (ui.card) {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); dismissCard(); }
    return;
  }
  if (ui.focus === 'p1' && editor.field) {
    if (editorKey(ev)) { ev.preventDefault(); return; }
  }
  if (ev.key === 'Enter') { if (!run.active) execute(); return; }
  if (ev.key === 'r' || ev.key === 'R') {
    if (ui.lesson >= 0 && ui.lesson < LESSONS.length) startLesson(ui.lesson);
    else location.reload();
    return;
  }
  if (ev.key === 'Escape') {
    if (editor.field) { editor.field = null; return; }
    if (ui.stage === 'free') { ui.focus = null; camera.overview(); }
    return;
  }
  if ((ev.key === '?' || ev.key === 'h' || ev.key === 'H') && ui.appsLive) {
    showCard('REFERENCE',
      'GRAMMAR: an axiom and rules. Each iteration rewrites every symbol at once. ' +
      'TURTLE: F and G draw, + and - turn by ANGLE, [ ] save and restore the pen. ' +
      'Any other capital letter is a variable. TAPER shortens the step at each bracket. ' +
      'STEP is milliseconds per symbol; GLOW is how long the bright trail takes to fade. ' +
      'A finished drawing is scaled to fit the room; nothing else is added.',
      'CLOSE', '#dfe9ff', null);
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
  camera.overview();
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
  drawScreens(t);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  camera.apply();
  drawBackdrop(t);
  for (const m of Object.values(MONITORS)) drawPool(m, screenPower[m.phos.id]);
  const smooth = camera.zoom < .95;
  ctx.imageSmoothingEnabled = smooth;
  ctx.drawImage(plantBase.c, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = .85;
  ctx.drawImage(plantGlow.c, 0, 0);
  ctx.restore();
  ctx.imageSmoothingEnabled = false;
  drawDust(t);
  drawMonitorBody(MONITORS.p1, screenPower.p1, t);
  drawMonitorBody(MONITORS.p4, screenPower.p4, t);
  drawMonitorBody(MONITORS.p3, screenPower.p3, t);
  drawEmergence(t);
  ctx.restore();
  drawVignette();
  if (ui.pending && t >= ui.pending.at) {
    const p = ui.pending; ui.pending = null;
    showCard(p.title, p.body, p.cta, p.color, p.onClose);
  }
  drawHUD(t);
  drawCard(t);
  drawCursor();
  requestAnimationFrame(frame);
}

window.__P = { camera, run, program, ui, MONITORS, ORIGIN, screenPower, startLesson, execute, showCard, dismissCard, editor, PRESETS, loadProgram,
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
beginIntro();
requestAnimationFrame(frame);
})();

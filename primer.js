// L-System Primer
(() => {
'use strict';

/* ---------------------------------------------------------------------------
   1. CONFIG
   --------------------------------------------------------------------------- */
const W = 640, H = 360;
const WORLD = { w: 760, h: 1100 };
const FLOOR_Y = 886, CASING_TOP = 694;
const STROKE_WIDTH = 1.7;
const MAX_ZOOM = 2.6;
// The plant leaves the top of the middle monitor, wherever that monitor is.
function p3Origin() {
  const m = MONITORS.p3;
  // The lower edge of the settled stroke touches the casing, not the glass.
  return { x: m.cx, y: m.screen.y - m.bezel - STROKE_WIDTH / 2 };
}

const PHOS = {
  p1: { id: 'p1', name: '', role: 'GRAMMAR', main: '#3dff88', dim: '#1a5c33', bright: '#c8ffdd', glass: '#04160c', bloom: 'rgba(60,255,140,' },
  p3: { id: 'p3', name: '', role: 'RESULT',  main: '#ffb648', dim: '#6b4415', bright: '#ffe6b8', glass: '#160d02', bloom: 'rgba(255,170,60,' },
  p4: { id: 'p4', name: '', role: 'TRACE',   main: '#dfe9ff', dim: '#43506b', bright: '#ffffff', glass: '#080b12', bloom: 'rgba(200,220,255,' }
};

const MONITORS = {
  p1: { phos: PHOS.p1, screen: { x: 40,  w: 176, h: 112 }, bezel: 18 },
  p3: { phos: PHOS.p3, screen: { x: 272, w: 196, h: 128 }, bezel: 20 },
  p4: { phos: PHOS.p4, screen: { x: 520, w: 176, h: 112 }, bezel: 18 }
};
const MONITOR_LIST = Object.values(MONITORS);
for (const m of MONITOR_LIST) {
  m.screen.y = CASING_TOP + m.bezel;
  m.cx = m.screen.x + m.screen.w / 2;
  m.cy = m.screen.y + m.screen.h / 2;
  m.glassCache = { c: null, g: null, x0: 0, y0: 0, w: 0, h: 0, cw: 0, ch: 0, cx: NaN, cy: NaN, zoom: NaN, vigGrad: null, pat: null };
}

let scanlineTile = null;
function scanlinePatternFor(g) {
  if (!scanlineTile) {
    scanlineTile = document.createElement('canvas');
    scanlineTile.width = 1; scanlineTile.height = 3;
    const sg = scanlineTile.getContext('2d');
    sg.fillStyle = 'rgba(0,0,0,.13)';
    sg.fillRect(0, 0, 1, 1);
  }
  return g.createPattern(scanlineTile, 'repeat');
}

// Cache each monitor's static glass layer (fill, scanlines, radial vignette,
// reflection) at exact device pixels for the current camera transform.
function ensureScreenGlass(m) {
  const s = m.screen;
  const sc = camera.zoom * viewScale;
  const rx = (s.x - camera.x) * sc + canvas.width / 2;
  const ry = (s.y - camera.y) * sc + canvas.height / 2;
  const rw = s.w * sc, rh = s.h * sc;
  const x0 = Math.max(0, Math.floor(rx));
  const y0 = Math.max(0, Math.floor(ry));
  const x1 = Math.min(canvas.width, Math.ceil(rx + rw));
  const y1 = Math.min(canvas.height, Math.ceil(ry + rh));
  const bw = x1 - x0, bh = y1 - y0;
  if (bw <= 0 || bh <= 0) return null;
  const gc = m.glassCache;
  if (gc.c && gc.cw === canvas.width && gc.ch === canvas.height &&
      gc.cx === camera.x && gc.cy === camera.y && gc.zoom === camera.zoom) {
    return gc;
  }
  if (!gc.c) {
    gc.c = document.createElement('canvas');
    gc.c.width = bw; gc.c.height = bh;
    gc.g = gc.c.getContext('2d', { alpha: false });
  } else if (gc.c.width !== bw || gc.c.height !== bh) {
    gc.c.width = bw; gc.c.height = bh;
  }
  const g = gc.g;
  if (!gc.pat) gc.pat = scanlinePatternFor(g);
  if (!gc.vigGrad) {
    const r0 = Math.min(s.w, s.h) * .30, r1 = s.w * .64;
    const v = g.createRadialGradient(s.w / 2, s.h / 2, 0, s.w / 2, s.h / 2, r1);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(r0 / r1, 'rgba(0,0,0,0)');
    v.addColorStop((r0 + .72 * (r1 - r0)) / r1, 'rgba(0,0,0,.10)');
    v.addColorStop(1, 'rgba(0,0,0,.46)');
    gc.vigGrad = v;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = m.phos.glass;
  g.fillRect(0, 0, bw, bh);
  // Scanlines belong to the glass, painted under the phosphor text.
  const scanY0 = Math.round(ry);
  const scanH = Math.ceil(ry + rh) - scanY0;
  if (scanH > 0) {
    g.setTransform(1, 0, 0, 1, 0, scanY0 - y0);
    g.fillStyle = gc.pat;
    g.fillRect(0, 0, bw, scanH);
  }
  // Vignette and reflection belong to the glass, painted before the content.
  g.setTransform(sc, 0, 0, sc, rx - x0, ry - y0);
  g.fillStyle = gc.vigGrad;
  g.fillRect(0, 0, s.w, s.h);
  g.fillStyle = 'rgba(190,220,255,.02)';
  g.beginPath();
  g.moveTo(0, 18);
  g.lineTo(s.w, -4);
  g.lineTo(s.w, 22);
  g.lineTo(0, 46);
  g.closePath(); g.fill();
  gc.x0 = x0; gc.y0 = y0; gc.w = bw; gc.h = bh;
  gc.cw = canvas.width; gc.ch = canvas.height;
  gc.cx = camera.x; gc.cy = camera.y; gc.zoom = camera.zoom;
  return gc;
}

// Each screen is drawn straight into the scene, in world coordinates, at the
// full backing-store resolution. Text snaps its glyph pixels to the device
// grid, so legibility is the same at every camera zoom instead of depending on
// which integer upscale the monitor happens to be at.
let screenGlassCached = true;
function drawScreenGlassDirect(m) {
  const s = m.screen;
  const sc = camera.zoom * viewScale;
  const rx = (s.x - camera.x) * sc + canvas.width / 2;
  const ry = (s.y - camera.y) * sc + canvas.height / 2;
  const rw = s.w * sc, rh = s.h * sc;
  const x0 = Math.max(0, Math.floor(rx));
  const y0 = Math.max(0, Math.floor(ry));
  const x1 = Math.min(canvas.width, Math.ceil(rx + rw));
  const y1 = Math.min(canvas.height, Math.ceil(ry + rh));
  const bw = x1 - x0, bh = y1 - y0;
  if (bw <= 0 || bh <= 0) return;
  ctx.fillStyle = m.phos.glass;
  ctx.fillRect(0, 0, s.w, s.h);
  const scanY0 = Math.round(ry);
  const scanH = Math.ceil(ry + rh) - scanY0;
  if (scanH > 0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, scanY0);
    ctx.fillStyle = getRoomGrads(ctx).scanPat;
    ctx.fillRect(x0, 0, bw, scanH);
    ctx.restore();
  }
  ctx.fillStyle = getRoomGrads(ctx).glassVig[m.phos.id];
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.fillStyle = 'rgba(190,220,255,.02)';
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.lineTo(s.w, -4);
  ctx.lineTo(s.w, 22);
  ctx.lineTo(0, 46);
  ctx.closePath(); ctx.fill();
}

function beginScreen(m) {
  const s = m.screen;
  ctx.save();
  ctx.beginPath();
  ctx.rect(s.x, s.y, s.w, s.h);
  ctx.clip();
  if (screenGlassCached) {
    const sg = ensureScreenGlass(m);
    if (sg) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(sg.c, sg.x0, sg.y0);
      ctx.restore();
    }
    ctx.translate(s.x, s.y);
  } else {
    ctx.translate(s.x, s.y);
    drawScreenGlassDirect(m);
  }
  return ctx;
}
function endScreen() { ctx.restore(); }
function lodActive() {
  // Even a narrow viewport can reach the editor at full manual zoom.
  return camera.zoom < MAX_ZOOM && viewScale * camera.zoom * 6 < 10;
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
const grammarTools = document.getElementById('grammar-tools');
const grammarDialog = document.getElementById('grammar-dialog');

// The page draws in a 640x360 world; the backing store follows the viewport so
// text and linework are sharp at any window size. `viewScale` is device pixels
// per world unit.
let viewScale = 1;
let canvasRect = null;
function fitCanvas() {
  const r = canvasEl.getBoundingClientRect();
  canvasRect = r;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = Math.max(320, Math.round(r.width * dpr));
  let h = Math.max(180, Math.round(r.height * dpr));
  // The backing store costs four bytes a pixel and the page keeps several.
  // On a 4K window at DPR 2 that is hundreds of megabytes before a line.
  const MAX_PIXELS = 8e6;
  if (w * h > MAX_PIXELS) {
    const k = Math.sqrt(MAX_PIXELS / (w * h));
    w = Math.max(320, Math.round(w * k));
    h = Math.max(180, Math.round(h * k));
  }
  if (canvasEl.width !== w || canvasEl.height !== h) {
    canvasEl.width = w; canvasEl.height = h;
    ctx.imageSmoothingEnabled = false;
  }
  viewScale = w / W;
  wake();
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
const FONT_RUNS = {};
for (const [ch, rows] of Object.entries(FONT_SRC)) {
  const runs = [];
  const lines = rows.split('/');
  for (let r = 0; r < 7; r++) {
    const row = lines[r];
    let c = 0;
    while (c < 5) {
      if (row[c] !== '1') { c++; continue; }
      let c2 = c;
      while (c2 + 1 < 5 && row[c2 + 1] === '1') c2++;
      runs.push(r, c, c2 + 1);
      c = c2 + 1;
    }
  }
  FONT_RUNS[ch] = runs;
}
const _rowY = new Int32Array(7);
const _rowH = new Int32Array(7);

function textWidth(s, scale = 1) {
  const n = String(s).length;
  return n ? n * 6 * scale - scale : 0;
}
function text(g, s, x, y, color = '#c8ffdd', scale = 1, align = 'left', alpha = 1) {
  s = String(s).toUpperCase();
  const len = s.length;
  if (!len) return;
  let ox = Math.round(x);
  if (align === 'center') ox = Math.round(x - textWidth(s, scale) / 2);
  else if (align === 'right') ox = Math.round(x - textWidth(s, scale));
  const oy = Math.round(y);
  const m = g.getTransform();
  const ma = m.a, md = m.d, me = m.e, mf = m.f;
  const sa = ma * scale;
  let py = Math.round(md * oy + mf);
  for (let r = 0; r < 7; r++) {
    const py2 = Math.round(md * (oy + (r + 1) * scale) + mf);
    _rowY[r] = py;
    _rowH[r] = Math.max(1, py2 - py);
    py = py2;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  const prevAlpha = alpha !== 1 ? g.globalAlpha : 1;
  if (alpha !== 1) g.globalAlpha = alpha;
  g.fillStyle = color;
  for (let i = 0; i < len; i++) {
    const ch = s[i];
    if (ch !== ' ') {
      const runs = FONT_RUNS[ch] || FONT_RUNS['?'];
      const bx = ma * ox + me;
      for (let k = 0; k < runs.length; k += 3) {
        const r = runs[k];
        const dx = Math.round(bx + runs[k + 1] * sa);
        const dx2 = Math.round(bx + runs[k + 2] * sa);
        g.fillRect(dx, _rowY[r], Math.max(1, dx2 - dx), _rowH[r]);
      }
    }
    ox += 6 * scale;
  }
  if (alpha !== 1) g.globalAlpha = prevAlpha;
  g.setTransform(ma, m.b, m.c, md, me, mf);
}
/* ---------------------------------------------------------------------------
   3. UTIL
   --------------------------------------------------------------------------- */
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
// The room clock stops in a hidden tab: a run, fly-to or delayed card resumes
// where the reader left it. Work slice budgets still use real elapsed time.
let hiddenAt = document.hidden ? performance.now() : null, hiddenMs = 0;
const now = () => ((hiddenAt ?? performance.now()) - hiddenMs) / 1000;
function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 2) + '..' : s; }

/* ---------------------------------------------------------------------------
   4. AUDIO  (procedural, created on first gesture)
   --------------------------------------------------------------------------- */
let ac = null, master = null, muted = false, noiseBuf = null, voices = 0;
function initAudio() {
  if (ac || document.hidden) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.gain.value = muted ? 0 : .55;
  master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  ac.suspend();  // A gesture may unlock audio without playing any sound.
}
// Only finite effects open the audio device. The last source puts it to sleep.
function playSource(source, start, end) {
  if (voices++ === 0) ac.resume();
  source.onended = () => { if (--voices === 0) ac.suspend(); };
  source.start(start); source.stop(end);
}
function tone(t0, dur, f0, f1, gain, type = 'sine') {
  if (!ac || muted || document.hidden) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(.02, dur * .2));
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g); g.connect(master);
  playSource(o, t0, t0 + dur + .02);
}
function noise(t0, dur, f0, f1, gain, type = 'bandpass', q = 1) {
  if (!ac || muted || document.hidden) return;
  const s = ac.createBufferSource(); s.buffer = noiseBuf;
  const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + .01);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master);
  playSource(s, t0, t0 + dur + .02);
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
  const CAP = 1000000;      // one generation, checked before appending a symbol
  const STACK = 16384;      // bracket depth; stops a string of '[' from eating memory

  // Resumable parallel rewrite. One generation is built from bounded chunks,
  // so a million-symbol step can be spread across frames.
  function stepStart(s, rules, cap, pieceCounts) {
    return { s: String(s), rules, pieceCounts: pieceCounts || null, limit: cap || CAP,
      i: 0, out: [], buf: '', len: 0, counts: Object.create(null), done: false, error: '', result: '' };
  }
  function stepAdvance(st, budget) {
    if (st.done) return true;
    const end = Math.min(st.s.length, st.i + budget);
    while (st.i < end) {
      const r = st.rules[st.s[st.i]];
      const piece = r !== undefined ? r : st.s[st.i];
      if (st.len + piece.length > st.limit) { st.error = 'TOO BIG'; st.done = true; return true; }
      st.buf += piece;
      st.len += piece.length;
      // Count the replacement's rule-bearing symbols from the per-rule table:
      // O(1) per input symbol, no matter how long the replacement is.
      const pc = st.pieceCounts && st.pieceCounts[st.s[st.i]];
      if (pc) for (const k in pc) st.counts[k] = (st.counts[k] || 0) + pc[k];
      if (st.buf.length >= 65536) { st.out.push(st.buf); st.buf = ''; }
      st.i++;
    }
    if (st.i >= st.s.length) {
      if (st.buf) { st.out.push(st.buf); st.buf = ''; }
      st.result = st.out.join('');
      st.done = true;
    }
    return st.done;
  }

  // Turtle cursor. One pass finds bounds and the F/G count; a second pass with
  // the same cursor draws at fitted coordinates. No segment array is kept.
  function cursorStart(str, angleDeg, taper) {
    return {
      str, rad: angleDeg * Math.PI / 180, taper: (taper === undefined) ? 1 : taper,
      i: 0, x: 0, y: 0, a: -Math.PI / 2, len: 1, stack: [],
      minX: 0, minY: 0, maxX: 0, maxY: 0, drew: 0, done: false, error: ''
    };
  }
  function cursorAdvance(cur, budget, onSeg) {
    if (cur.done) return true;
    const end = Math.min(cur.str.length, cur.i + budget);
    const rad = cur.rad, taper = cur.taper;
    for (; cur.i < end; cur.i++) {
      const c = cur.str[cur.i];
      if (c === 'F' || c === 'G') {
        const nx = cur.x + Math.cos(cur.a) * cur.len;
        const ny = cur.y + Math.sin(cur.a) * cur.len;
        if (onSeg) onSeg(cur.x, cur.y, nx, ny, cur.i);
        cur.x = nx; cur.y = ny;
        if (nx < cur.minX) cur.minX = nx; if (nx > cur.maxX) cur.maxX = nx;
        if (ny < cur.minY) cur.minY = ny; if (ny > cur.maxY) cur.maxY = ny;
        cur.drew++;
      } else if (c === '+') {
        cur.a -= rad;
      } else if (c === '-') {
        cur.a += rad;
      } else if (c === '[') {
        if (cur.stack.length >= STACK) { cur.error = 'TOO DEEP'; cur.done = true; return true; }
        cur.stack.push({ x: cur.x, y: cur.y, a: cur.a, len: cur.len });
        cur.len *= taper;
      } else if (c === ']') {
        const st = cur.stack.pop();
        if (st) { cur.x = st.x; cur.y = st.y; cur.a = st.a; cur.len = st.len; }
      }
    }
    if (cur.i >= cur.str.length) cur.done = true;
    return cur.done;
  }
  function fit(bounds, origin) {
    const w = Math.max(bounds.maxX - bounds.minX, 1);
    const h = Math.max(bounds.maxY - bounds.minY, 1);
    const scale = Math.min(520 / w, 560 / h, 1e4);
    const ox = origin.x - ((bounds.minX + bounds.maxX) / 2) * scale;
    const oy = origin.y - bounds.maxY * scale;
    return {
      box: { x1: ox + bounds.minX * scale, y1: oy + bounds.minY * scale,
             x2: ox + bounds.maxX * scale, y2: oy + bounds.maxY * scale },
      scale, ox, oy, drew: bounds.drew
    };
  }
  // Synchronous bounds for EXECUTE; the preview uses cursorAdvance in slices.
  function bounds(str, angleDeg, taper) {
    const c = cursorStart(str, angleDeg, taper);
    while (!cursorAdvance(c, 65536, null) && !c.error) {}
    return c;
  }

  return { stepStart, stepAdvance, cursorStart, cursorAdvance, bounds, fit, CAP, STACK };
})();

/* ---------------------------------------------------------------------------
   6. PROGRAM — one editable system, plus the preset library.
   --------------------------------------------------------------------------- */
const program = {
  axiom: 'X',
  rev: 0,
  rules: { X: 'F[+X][-X]FX', F: 'FF' },
  angle: 25,
  iter: 5,
  step: 6,
  glow: 1.6,
  taper: .82
};

// The portable program is grammar and interpreter settings, not runtime state.
function programData(p) {
  const { axiom, rules, angle, iter, step, glow, taper } = p;
  return { axiom, rules: { ...rules }, angle, iter, step, glow, taper };
}
function loadProgram(p) {
  Object.assign(program, programData(p));
  editor.field = null;
  editor.scroll = 0;
  editor.ruleScroll = 0;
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
  run.glowDirty = false;
  clearLayer(plantBase);
  clearLayer(plantGlow);
}

function drawSegment(layer, x1, y1, x2, y2, color, width, alpha) {
  const g = layer.g;
  g.strokeStyle = color;
  g.globalAlpha = alpha;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
  g.globalAlpha = 1;
}

// Scratch copies of the plant layers. LIVE draws into these and commits with a
// blit only when the whole preview is complete, so a cancelled preview cannot
// leave half a tree behind.
let liveBase = null, liveGlow = null;
function ensureLiveLayers() {
  if (!liveBase) { liveBase = makeLayer(); liveGlow = makeLayer(); }
}
function copyLayer(from, to) {
  const g = to.g;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  // `copy` replaces the destination in one pass; clearRect + drawImage is two
  // full-layer touches, and this runs on the frame that commits a preview.
  g.globalCompositeOperation = 'copy';
  g.drawImage(from.c, 0, 0);
  g.restore();
}

function plantCrop() {
  const b = run.placed.box;
  const pad = 6;
  const sx = clamp(Math.floor(b.x1 + PLANT_PAD.x - pad), 0, plantBase.c.width);
  const sy = clamp(Math.floor(b.y1 + PLANT_PAD.y - pad), 0, plantBase.c.height);
  const sx2 = clamp(Math.ceil(b.x2 + PLANT_PAD.x + pad), sx, plantBase.c.width);
  const sy2 = clamp(Math.ceil(b.y2 + PLANT_PAD.y + pad), sy, plantBase.c.height);
  return { sx, sy, sw: sx2 - sx, sh: sy2 - sy, dx: sx - PLANT_PAD.x, dy: sy - PLANT_PAD.y };
}

function fadeGlow(dt) {
  const g = plantGlow.g;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = `rgba(0,0,0,${clamp(dt / Math.max(.2, program.glow), 0, 1)})`;
  if (run.placed) {
    const c = plantCrop();
    if (c.sw > 0 && c.sh > 0) g.fillRect(c.dx, c.dy, c.sw, c.sh);
  } else {
    g.fillRect(-PLANT_PAD.x, -PLANT_PAD.y, plantGlow.c.width, plantGlow.c.height);
  }
  g.restore();
}

/* ---------------------------------------------------------------------------
   Run state
   --------------------------------------------------------------------------- */
const run = {
  active: false, done: false, error: '', liveLimit: false,
  str: '', total: 0, t0: 0, dur: 1, p: 0,
  placed: null, drawCur: null, shown: 0, tip: { x: p3Origin().x, y: p3Origin().y }, top: p3Origin().y,
  executions: 0, doneAt: 0, glowDirty: false, livePaused: false,
  origin: { x: 0, y: 0 }, scroll: 0,
  last: null
};

// One latest-revision job does all the expensive work in small slices. It is
// driven from frame(); editing, EXECUTE, a preset change or LIVE-off replaces
// it. This is what keeps a million-symbol preview from swallowing keystrokes.
const WORK_MS = 3.5;
const work = {
  rev: -1, phase: 'idle', startAt: 0,
  steps: [], gen: 0, step: null, complete: false, error: '',
  cursor: null, fit: null, drawCur: null, str: ''
};
function cancelWork() {
  work.phase = 'idle';
  work.step = null; work.cursor = null; work.drawCur = null;
  // The cache owns any strings still needed for TRACE; releasing these drops
  // abandoned derivations instead of keeping them alive with the job object.
  work.steps = [];
  work.str = '';
  work.stats = [];
  work.count = null;
  work.pieceCounts = null;
  work.pieceState = null;
  work.startAt = 0;
}
function requestWork(delay) {
  wake();
  cancelWork();
  work.rev = program.rev;
  work.steps = [String(program.axiom || '').toUpperCase()];
  work.gen = 0;
  work.error = work.steps[0].length > LSYS.CAP ? 'TOO BIG' : '';
  work.complete = program.iter === 0 && !work.error;
  work.fit = null;
  work.startAt = now() + (delay === undefined ? .1 : delay);
  work.phase = 'wait';
  work.stats = [null];
  derivCache = { rev: work.rev, steps: work.steps, stats: work.stats, complete: work.complete, pending: true };
  if (trace.gen > 0) trace.gen = 0;
  trace.win = null;
}
function beginLive() {
  wake();
  if (run.active) { cancelWork(); return false; }
  run.livePaused = false;
  if (derivCache.rev === program.rev && derivCache.complete && !derivCache.pending) {
    cancelWork();
    work.rev = program.rev;
    work.steps = derivCache.steps;
    work.complete = true;
    work.error = '';
    work.phase = 'preview';
    work.cursor = null; work.fit = null; work.drawCur = null;
  } else {
    requestWork(0);
  }
}
function finishDerivation() {
  work.step = null;              // drop any half-built generation
  derivCache.complete = work.complete;
  derivCache.pending = false;
  derivCache.rev = work.rev;
  if (work.error && ui.live) run.liveLimit = true;
  if (trace.gen > work.steps.length - 1) trace.gen = Math.max(0, work.steps.length - 1);
  trace.win = null;
  if (ui.live && work.complete && !run.livePaused) {
    work.phase = 'preview';
    work.cursor = null; work.fit = null; work.drawCur = null;
  } else {
    work.phase = 'idle';
  }
}
// Advance the shared derivation, not the drawing. LIVE yields at the deadline;
// EXECUTE can finish this same job before starting its animation.
function advanceDerivation(deadline) {
  if (work.phase === 'wait') {
    if (now() < work.startAt) return;
    if (work.error) { finishDerivation(); return; }
    work.phase = 'count';
  }
  if (work.phase === 'count') {
    if (!work.count) work.count = { counts: Object.create(null), i: 0 };
    const st = work.count;
    const str = work.steps[0];
    const end = Math.min(str.length, st.i + 65536);
    for (; st.i < end; st.i++) {
      const c = str[st.i];
      if (Object.prototype.hasOwnProperty.call(program.rules, c)) st.counts[c] = (st.counts[c] || 0) + 1;
    }
    if (st.i >= str.length) {
      work.stats[0] = countsToEntries(st.counts);
      work.count = null;
      if (work.complete) finishDerivation();
      else work.phase = 'rules';
    }
    return;
  }
  if (work.phase === 'rules') {
    if (!work.pieceState) {
      work.pieceState = { keys: Object.keys(program.rules), ri: 0, ci: 0, out: Object.create(null) };
    }
    const st = work.pieceState;
    let budget = 20000;
    while (st.ri < st.keys.length && budget > 0) {
      const key = st.keys[st.ri];
      const body = program.rules[key];
      const out = st.out[key] || (st.out[key] = Object.create(null));
      const from = st.ci;
      const take = Math.min(body.length - from, budget);
      for (let i = from; i < from + take; i++) {
        const ch = body[i];
        if (Object.prototype.hasOwnProperty.call(program.rules, ch)) out[ch] = (out[ch] || 0) + 1;
      }
      budget -= take;
      st.ci += take;
      if (st.ci >= body.length) { st.ri++; st.ci = 0; }
    }
    if (st.ri >= st.keys.length) {
      work.pieceCounts = st.out;
      work.pieceState = null;
      work.phase = 'derive';
    }
    return;
  }
  while (work.phase === 'derive' && performance.now() < deadline) {
    if (!work.step) work.step = LSYS.stepStart(work.steps[work.steps.length - 1], program.rules, LSYS.CAP, work.pieceCounts);
    LSYS.stepAdvance(work.step, 2048);
    if (work.step.done) {
      if (work.step.error) {
        work.error = work.step.error;
        work.complete = false;
        finishDerivation();
        return;
      }
      work.steps.push(work.step.result);
      work.stats.push(countsToEntries(work.step.counts));
      work.gen++;
      work.step = null;
      if (work.gen >= program.iter) { work.complete = true; finishDerivation(); return; }
    }
  }
}
function updateWork() {
  if (work.phase === 'idle') return;
  if (work.rev !== program.rev) { cancelWork(); return; }
  const end = performance.now() + WORK_MS;
  if (derivCache.pending) { advanceDerivation(end); return; }
  while (performance.now() < end) {
    if (work.phase === 'preview') {
      const str = work.steps[work.steps.length - 1];
      if (!work.cursor) {
        work.cursor = LSYS.cursorStart(str, program.angle, program.taper);
        work.str = str;
      }
      LSYS.cursorAdvance(work.cursor, 2048, null);
      if (work.cursor.done) {
        if (work.cursor.error) { run.error = work.cursor.error; work.phase = 'idle'; return; }
        if (!work.cursor.drew) { run.error = 'NOTHING TO DRAW'; work.phase = 'idle'; return; }
        work.fit = LSYS.fit(work.cursor, p3Origin());
        ensureLiveLayers();
        clearLayer(liveBase); clearLayer(liveGlow);
        work.drawCur = LSYS.cursorStart(str, program.angle, program.taper);
        work.phase = 'draw';
      }
      continue;
    }
    if (work.phase === 'draw') {
      const f = work.fit;
      const scale = f.scale, ox = f.ox, oy = f.oy;
      LSYS.cursorAdvance(work.drawCur, 256, (x1, y1, x2, y2) => {
        drawSegment(liveBase, ox + x1 * scale, oy + y1 * scale, ox + x2 * scale, oy + y2 * scale,
          MONITORS.p3.phos.main, STROKE_WIDTH, .95);
        drawSegment(liveGlow, ox + x1 * scale, oy + y1 * scale, ox + x2 * scale, oy + y2 * scale,
          MONITORS.p3.phos.bright, 3.6, .50);
      });
      if (work.drawCur.error) { run.error = work.drawCur.error; work.phase = 'idle'; return; }
      if (work.drawCur.done) {
        commitPreview();
        work.phase = 'idle';
      }
      continue;
    }
    break;
  }
}
function commitPreview() {
  if (work.rev !== program.rev || !ui.live || run.active) return;
  clearPlant();
  copyLayer(liveBase, plantBase);
  copyLayer(liveGlow, plantGlow);
  run.str = work.str;
  run.total = work.str.length;
  run.placed = work.fit;
  run.origin = p3Origin();
  run.scroll = 0;
  run.last = { symbols: work.str.length, segments: work.fit.drew, length: 0 };
  run.done = true;
  run.active = false;
  run.shown = run.total;
  run.doneAt = now();
  run.glowDirty = true;
  camera.box = run.placed.box;
}

// Any edit invalidates the drawing on the growth screen: the final string is
// kept until the program changes, then the screen goes back to EXECUTE.
function invalidate() {
  const wasRunning = run.active;
  program.rev++;
  cancelWork();
  run.livePaused = false;
  trace.pin = -1;
  trace.hover = -1;
  trace.win = null;
  if (trace.gen > 0 && program.iter === 0) trace.gen = 0;
  run.error = '';
  run.liveLimit = false;
  run.active = false;
  if (ui.live && !wasRunning) {
    // Keep the last committed preview on glass until the new one is ready.
    requestWork(.1);
  } else {
    run.done = false;
    run.last = null;
    run.str = '';
    run.total = 0;
    run.placed = null;
    run.drawCur = null;
    run.scroll = 0;
    clearPlant();
    run.glowDirty = false;
    camera.box = null;
    requestWork(.1);
  }
  saveSessionSoon();
}

// One derivation shared by EXECUTE, the P1 readout and TRACE. Every step is
// kept, so nothing below can disagree about what S3 is. `complete` says the
// last kept step really is generation ITER; when the string blows the cap the
// derivation stops early and the run reports TOO BIG.
const trace = { gen: 0, scroll: 0, hover: -1, pin: -1, win: null };
let derivCache = { rev: -1, steps: [], stats: [], complete: false, pending: true };

function traceRule(ch) {
  return ch !== undefined && Object.prototype.hasOwnProperty.call(program.rules, ch);
}
function countsToEntries(counts) {
  return Object.entries(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
function derivationsNow() {
  if (derivCache.rev !== program.rev || (derivCache.pending && work.phase === 'idle')) requestWork(0);
  work.startAt = 0; // A click needn't wait for the typing debounce.
  while (derivCache.pending) advanceDerivation(Infinity);
  cancelWork();     // EXECUTE now owns the display, not LIVE.
  return derivCache;
}
// Animation pace: STEP is the nominal timing, but drawing advances at most
// 4,096 symbols per frame, so a very large string takes longer than STEP says.
function runDuration(len) {
  if (program.step === 0) return Math.max(.12, Math.ceil(len / 4096) / 60);
  return clamp(len * program.step / 1000, .25, 12);
}
function runSeconds() {
  const d = derivCache;
  if (d.rev !== program.rev || d.pending || !d.steps.length) return undefined;
  if (!d.complete) return null;
  return runDuration(d.steps[d.steps.length - 1].length);
}
function execute() {
  wake();
  initAudio();
  sExecute();
  clearPlant();
  run.active = false; run.done = false; run.error = ''; run.liveLimit = false;
  run.glowDirty = false;
  run.drawCur = null;
  run.shown = 0;
  run.p = 0;
  run.str = ''; run.total = 0; run.placed = null; run.scroll = 0;
  run.origin = p3Origin();
  run.tip = { x: run.origin.x, y: run.origin.y };
  run.top = run.origin.y;
  run.executions++;
  const d = derivationsNow();
  if (!d.complete) {
    run.error = 'TOO BIG';
    run.last = { symbols: 0, segments: 0, length: 0, error: 'TOO BIG' };
    return false;
  }
  const str = d.steps[d.steps.length - 1];
  const b = LSYS.bounds(str, program.angle, program.taper);
  if (b.error) {
    run.error = b.error;
    run.last = { symbols: str.length, segments: 0, length: 0, error: b.error };
    return false;
  }
  if (!b.drew) {
    run.error = 'NOTHING TO DRAW';
    run.last = { symbols: str.length, segments: 0, length: 0, error: 'NOTHING TO DRAW' };
    return false;
  }
  const fit = LSYS.fit(b, p3Origin());
  run.str = str;
  run.total = str.length;
  run.placed = fit;
  run.drawCur = LSYS.cursorStart(str, program.angle, program.taper);
  camera.box = fit.box;
  run.dur = runDuration(str.length);
  run.t0 = now();
  run.active = true;
  run.glowDirty = true;
  run.last = { symbols: str.length, segments: fit.drew, length: run.dur };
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
    const f = run.placed;
    const cur = run.drawCur;
    if (cur && cur.i < target) {
      const scale = f.scale, ox = f.ox, oy = f.oy;
      LSYS.cursorAdvance(cur, Math.max(1, Math.min(4096, Math.ceil(target - cur.i))), (x1, y1, x2, y2) => {
        const ax = ox + x1 * scale, ay = oy + y1 * scale;
        const bx = ox + x2 * scale, by = oy + y2 * scale;
        drawSegment(plantBase, ax, ay, bx, by, MONITORS.p3.phos.main, STROKE_WIDTH, .95);
        drawSegment(plantGlow, ax, ay, bx, by, MONITORS.p3.phos.bright, 3.6, .50);
        run.tip.x = bx; run.tip.y = by;
        run.top = Math.min(run.top, ay, by);
      });
      run.shown = cur.i;
    }
    if (run.followAt && !camera.follow && t >= run.followAt) {
      camera.follow = true;
      camera.followAt = t;
    }
    if (camera.follow) {
      camera.tip = { x: run.tip.x, y: run.tip.y };
      camera.top = run.top;
    }
    if (run.p >= 1 && run.drawCur && run.drawCur.done) {
      run.active = false; run.done = true; run.doneAt = now();
      run.shown = run.total;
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
    wake();
    this.tx = x; this.ty = y; this.tz = z;
    this.anim = { x0: this.x, y0: this.y, z0: this.zoom, t0: now(), dur: dur || .62 };
  },
  jump() {
    wake();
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
    this.zoom = clamp(this.zoom, .34, MAX_ZOOM);
    const hw = W / 2 / this.zoom, hh = H / 2 / this.zoom;
    const b = this.bounds;
    if (b.x2 - b.x1 > hw * 2) this.x = clamp(this.x, b.x1 + hw, b.x2 - hw);
    else this.x = (b.x1 + b.x2) / 2;
    let maxY = b.y2 - hh;
    if (ui.card) {
      // A downward pan can centre GRAMMAR in the space between HUD and card,
      // even when the covered part of a zoomed-out viewport is past the floor.
      const mid = (16 + cardMetrics(ui.card).y) / 2;
      maxY = Math.max(maxY, MONITORS.p1.cy + (H / 2 - mid) / this.zoom);
    }
    const minY = b.y1 + hh;
    this.y = minY <= maxY ? clamp(this.y, minY, maxY) : (minY + maxY) / 2;
    if (!this.anim && !this.follow) { this.tx = this.x; this.ty = this.y; }
  },
  apply(g = ctx) {
    g.translate(W / 2, H / 2);
    g.scale(this.zoom, this.zoom);
    g.translate(-this.x, -this.y);
  },
  toWorld(sx, sy) {
    return {
      x: (sx - W / 2) / this.zoom + this.x,
      y: (sy - H / 2) / this.zoom + this.y
    };
  },
  panBy(dx, dy) {
    wake();
    this.anim = null;
    this.tx -= dx / this.zoom;
    this.ty -= dy / this.zoom;
    this.x = this.tx; this.y = this.ty;
  },
  zoomAt(sx, sy, f) {
    wake();
    const before = this.toWorld(sx, sy);
    const z = clamp(this.tz * f, .42, MAX_ZOOM);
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
    const x = 30 + rnd() * 700, y = 200 + rnd() * 700;
    const s = .3 + rnd() * 1.1, ph = rnd() * TAU, sp = .1 + rnd() * .3;
    let best = 0;
    for (const m of MONITOR_LIST) {
      const dx = (x - m.cx) / (m.screen.w * .8);
      const dy = (y - m.cy) / (m.screen.h * 1.4);
      best = Math.max(best, 1 - Math.sqrt(dx * dx + dy * dy));
    }
    if (best > 0) dust.push({ x, y, s, ph, sp, best });
  }
})();

// Precompute static gradients per target context (one-point concentric radial
// gradients with r0=0 avoid two-point conical shading in software Skia).
const roomGrads = new WeakMap();
function getRoomGrads(g) {
  let rg = roomGrads.get(g);
  if (rg) return rg;
  // Merged vertical sky + floor gradient (wg stops at y=840, floor starts at 876).
  const bg = g.createLinearGradient(0, 0, 0, WORLD.h);
  bg.addColorStop(0, '#010202');
  bg.addColorStop(.55, '#030505');
  bg.addColorStop((FLOOR_Y - 10) / WORLD.h, '#050707');
  bg.addColorStop((FLOOR_Y - 10 + (WORLD.h - FLOOR_Y + 10) * .25) / WORLD.h, '#070b0a');
  bg.addColorStop(.85, '#070b0a');
  bg.addColorStop(1, '#030504');

  const wg = g.createRadialGradient(370, 520, 0, 370, 520, 520);
  wg.addColorStop(0, 'rgba(18,30,25,.10)');
  wg.addColorStop(40 / 520, 'rgba(18,30,25,.10)');
  wg.addColorStop(1, 'rgba(18,30,25,0)');

  const pools = {}, shadows = {};
  for (const m of MONITOR_LIST) {
    const id = m.phos.id, p = m.phos, r = m.screen.w * .95;
    const pg = g.createRadialGradient(0, 0, 0, 0, 0, r);
    pg.addColorStop(0, p.bloom + '.13)');
    pg.addColorStop(4 / r, p.bloom + '.13)');
    pg.addColorStop((4 + .5 * (r - 4)) / r, p.bloom + '.05)');
    pg.addColorStop(1, p.bloom + '0)');
    pools[id] = pg;

    const sw = (m.screen.w + m.bezel * 2) * .72;
    const sh = g.createRadialGradient(0, 0, 0, 0, 0, sw);
    sh.addColorStop(0, 'rgba(0,0,0,.7)');
    sh.addColorStop(10 / sw, 'rgba(0,0,0,.7)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    shadows[id] = sh;
  }

  const o = p3Origin(), ep = MONITORS.p3.phos;
  const emerg = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, 70);
  emerg.addColorStop(0, ep.bloom + '.10)');
  emerg.addColorStop(2 / 70, ep.bloom + '.10)');
  emerg.addColorStop(1, ep.bloom + '0)');

  const glassVig = {};
  for (const m of MONITOR_LIST) {
    const s = m.screen, r0 = Math.min(s.w, s.h) * .30, r1 = s.w * .64;
    const v = g.createRadialGradient(s.w / 2, s.h / 2, 0, s.w / 2, s.h / 2, r1);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(r0 / r1, 'rgba(0,0,0,0)');
    v.addColorStop((r0 + .72 * (r1 - r0)) / r1, 'rgba(0,0,0,.10)');
    v.addColorStop(1, 'rgba(0,0,0,.46)');
    glassVig[m.phos.id] = v;
  }

  rg = { bg, wg, pools, shadows, emerg, glassVig, scanPat: scanlinePatternFor(g) };
  roomGrads.set(g, rg);
  return rg;
}

function drawBackdrop(g) {
  const rg = getRoomGrads(g);
  g.fillStyle = rg.bg;
  g.fillRect(-1600, 0, WORLD.w + 3200, WORLD.h);

  // the faintest suggestion of a back wall (zero outside radius 520)
  g.fillStyle = rg.wg;
  g.fillRect(370 - 520, 60, 1040, 780);

  // floor hairline
  g.fillStyle = 'rgba(90,130,110,.05)';
  g.fillRect(-1600, FLOOR_Y, WORLD.w + 3200, 1);
  g.fillStyle = 'rgba(0,0,0,.5)';
  g.fillRect(-1600, FLOOR_Y + 1, WORLD.w + 3200, 2);
}

function drawPool(g, m, power) {
  const r = m.screen.w * .95;
  g.save();
  g.translate(m.cx, FLOOR_Y + 12);
  g.scale(1, .18);
  g.globalAlpha = power;
  g.fillStyle = getRoomGrads(g).pools[m.phos.id];
  g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  g.restore();
}

function drawMonitorShell(g, m, power) {
  const s = m.screen, b = m.bezel, p = m.phos;
  const x = s.x - b, y = s.y - b, w = s.w + b * 2, h = s.h + b * 2;
  const side = (p.id === 'p1') ? -7 : (p.id === 'p4') ? 7 : 0;

  // contact shadow
  g.save();
  g.translate(m.cx, Math.min(FLOOR_Y + 4, y + h + 8));
  g.scale(1, .12);
  g.fillStyle = getRoomGrads(g).shadows[p.id];
  g.beginPath(); g.arc(0, 0, w * .72, 0, TAU); g.fill();
  g.restore();

  // side cheek (the arc)
  if (side) {
    const sx = side < 0 ? x : x + w;
    g.fillStyle = '#050807';
    g.beginPath();
    g.moveTo(sx, y + 6);
    g.lineTo(sx + side, y + 12);
    g.lineTo(sx + side, y + h - 2);
    g.lineTo(sx, y + h);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(70,100,86,.10)';
    g.fillRect(side < 0 ? sx - 1 : sx + 1, y + 14, 1, h - 18);
  }

  // feet: only when the casing is near the floor; a floating monitor keeps none
  const fy = y + h;
  const gap = FLOOR_Y - fy;
  const foot = clamp(gap, 0, 64);
  if (gap > 2 && gap < 90) {
    g.fillStyle = '#040605';
    g.fillRect(x + 18, fy - 2, 26, foot + 2);
    g.fillRect(x + w - 44, fy - 2, 26, foot + 2);
    g.fillStyle = 'rgba(60,90,76,.10)';
    g.fillRect(x + 18, fy - 2, 26, 1);
    g.fillRect(x + w - 44, fy - 2, 26, 1);
  }

  // casing
  g.fillStyle = '#070a09';
  g.fillRect(x, y, w, h);
  g.fillStyle = '#111714';
  g.fillRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = 'rgba(255,255,255,.02)';
  g.fillRect(x + 2, y + 2, w - 4, 1);
  g.fillStyle = 'rgba(0,0,0,.55)';
  g.fillRect(x + 2, y + h - 3, w - 4, 2);
  g.fillStyle = '#0a0f0c';
  g.fillRect(x + b - 5, y + b - 5, s.w + 10, s.h + 10);

  // phosphor spill on the bezel
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = p.bloom + (.05 * power) + ')';
  g.fillRect(x + b - 7, y + b - 7, s.w + 14, 3);
  g.fillRect(x + b - 7, y + b - 7, 3, s.h + 14);
  g.restore();

  // chin label
  const chin = p.name ? p.name + ' ' + p.role : p.role;
  g.fillStyle = 'rgba(0,0,0,.28)';
  g.fillRect(x + 10, y + h - 13, textWidth(chin) + 4, 9);
  text(g, chin, x + 12, y + h - 12, p.dim, 1);
}

function drawMonitorScreen(m, power, t, applyVig, useGlassCache) {
  const s = m.screen, b = m.bezel, p = m.phos;
  const sg = useGlassCache ? ensureScreenGlass(m) : null;
  if (!useGlassCache || sg) {
    if (p.id === 'p1') drawP1(t);
    else if (p.id === 'p3') drawP3(t);
    else drawP4(t);
    if (p.id === 'p3' && applyVig) drawEmergence(ctx, true);
    if (applyVig && sg) applyVignetteToScreen(m, sg);
  }
  // power led
  const x = s.x - b, y = s.y - b, w = s.w + b * 2, h = s.h + b * 2;
  const led = .55 + .45 * Math.sin(t * 2 + m.cx);
  ctx.fillStyle = p.main;
  ctx.globalAlpha = .25 + .6 * led * power;
  ctx.fillRect(x + w - 14, y + h - 9, 2, 2);
  ctx.globalAlpha = 1;
}

// Screen-space falloff at 1:1 device resolution so compositing never scales or
// filters. The inner inscribed square has alpha=0 and is skipped completely.
let vignetteC = null, vigInner = null;
function ensureVignette() {
  const cw = canvas.width, ch = canvas.height;
  if (vignetteC && vignetteC.width === cw && vignetteC.height === ch) return;
  if (!vignetteC) vignetteC = document.createElement('canvas');
  vignetteC.width = cw; vignetteC.height = ch;
  const g = vignetteC.getContext('2d');
  const cx = W / 2 * viewScale, cy = H * .46 * viewScale;
  const r0 = H * .44 * viewScale, r1 = H * 1.02 * viewScale;
  const rg = g.createRadialGradient(cx, cy, 0, cx, cy, r1);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(r0 / r1, 'rgba(0,0,0,0)');
  rg.addColorStop(1, 'rgba(0,0,0,.52)');
  g.fillStyle = rg;
  g.fillRect(0, 0, cw, ch);
  const half = Math.max(0, Math.floor(r0 * Math.SQRT1_2) - 2);
  vigInner = {
    x1: Math.max(0, Math.ceil(cx - half)),
    x2: Math.min(cw, Math.floor(cx + half)),
    y1: Math.max(0, Math.ceil(cy - half)),
    y2: Math.min(ch, Math.floor(cy + half))
  };
}
function drawVignette(g = ctx) {
  ensureVignette();
  const cw = canvas.width, ch = canvas.height;
  const { x1, x2, y1, y2 } = vigInner;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (y1 > 0) g.drawImage(vignetteC, 0, 0, cw, y1, 0, 0, cw, y1);
  if (y2 < ch) g.drawImage(vignetteC, 0, y2, cw, ch - y2, 0, y2, cw, ch - y2);
  const mh = y2 - y1;
  if (mh > 0) {
    if (x1 > 0) g.drawImage(vignetteC, 0, y1, x1, mh, 0, y1, x1, mh);
    if (x2 < cw) g.drawImage(vignetteC, x2, y1, cw - x2, mh, x2, y1, cw - x2, mh);
  }
  g.restore();
}
function applyVignetteToScreen(m, sg) {
  ensureVignette();
  const { x1, x2, y1, y2 } = vigInner;
  if (sg.x0 >= x1 && sg.x0 + sg.w <= x2 && sg.y0 >= y1 && sg.y0 + sg.h <= y2) return;
  const s = m.screen;
  ctx.save();
  ctx.beginPath();
  ctx.rect(s.x, s.y, s.w, s.h);
  ctx.clip();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(vignetteC, sg.x0, sg.y0, sg.w, sg.h, sg.x0, sg.y0, sg.w, sg.h);
  ctx.restore();
}

// Cache the static room frame (backdrop, floor pools, settled plant, monitor
// casings, emergence glow and vignette) at 1:1 device resolution. When the
// camera is stationary, each frame starts with one unscaled opaque copy.
const bgCache = {
  c: null, g: null,
  w: 0, h: 0, cx: NaN, cy: NaN, zoom: NaN,
  p1: -1, p3: -1, p4: -1, mode: '', plant: null
};
function ensureBgCache(mode, settledPlant) {
  const cw = canvas.width, ch = canvas.height;
  const b = bgCache;
  if (b.c && b.w === cw && b.h === ch &&
      b.cx === camera.x && b.cy === camera.y && b.zoom === camera.zoom &&
      b.p1 === screenPower.p1 && b.p3 === screenPower.p3 && b.p4 === screenPower.p4 &&
      b.mode === mode && b.plant === settledPlant) {
    return b.c;
  }
  if (!b.c) {
    b.c = document.createElement('canvas');
    b.c.width = cw; b.c.height = ch;
    b.g = b.c.getContext('2d', { alpha: false });
  } else if (b.c.width !== cw || b.c.height !== ch) {
    b.c.width = cw; b.c.height = ch;
  }
  const g = b.g;
  g.imageSmoothingEnabled = false;
  // Clear only if the viewport reaches outside the world backdrop bounds.
  const hw = W / 2 / camera.zoom, hh = H / 2 / camera.zoom;
  if (camera.y - hh < 0 || camera.y + hh > WORLD.h ||
      camera.x - hw < -1600 || camera.x + hw > WORLD.w + 1600) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000';
    g.fillRect(0, 0, cw, ch);
  }
  g.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  g.save();
  camera.apply(g);
  drawBackdrop(g);
  for (const m of MONITOR_LIST) drawPool(g, m, screenPower[m.phos.id]);
  if (mode === 'settled') {
    if (settledPlant) {
      const c = plantCrop();
      if (c.sw > 0 && c.sh > 0) {
        g.imageSmoothingEnabled = camera.zoom < .95;
        g.drawImage(plantBase.c, c.sx, c.sy, c.sw, c.sh, c.dx, c.dy, c.sw, c.sh);
        g.imageSmoothingEnabled = false;
      }
    }
    for (const m of MONITOR_LIST) drawMonitorShell(g, m, screenPower[m.phos.id]);
    drawEmergence(g, false);
    g.restore();
    drawVignette(g);
  } else {
    g.restore();
  }
  b.w = cw; b.h = ch;
  b.cx = camera.x; b.cy = camera.y; b.zoom = camera.zoom;
  b.p1 = screenPower.p1; b.p3 = screenPower.p3; b.p4 = screenPower.p4;
  b.mode = mode; b.plant = settledPlant;
  return b.c;
}

function inAnyMonitorCasing(px, py) {
  for (let i = 0; i < MONITOR_LIST.length; i++) {
    const m = MONITOR_LIST[i], s = m.screen, b = m.bezel;
    if (px >= s.x - b && px <= s.x + s.w + b && py >= s.y - b && py <= s.y + s.h + b) return true;
  }
  return false;
}

function drawDust(t, skipMonitors) {
  ctx.fillStyle = '#b4dcc8';
  for (let i = 0; i < dust.length; i++) {
    const d = dust[i];
    const px = d.x + Math.sin(t * d.sp + d.ph) * 3;
    const py = d.y - (t * 4 * d.sp) % 40;
    if (skipMonitors && inAnyMonitorCasing(px, py)) continue;
    const tw = .25 + .75 * (.5 + .5 * Math.sin(t * d.sp * 2 + d.ph));
    ctx.globalAlpha = .05 + .22 * d.best * tw;
    ctx.fillRect(px, py, 1, 1);
  }
  ctx.globalAlpha = 1;
}

/* ---------------------------------------------------------------------------
   9. APPS — what each monitor's screen shows.
   --------------------------------------------------------------------------- */
const screenPower = { p1: 0, p3: 0, p4: 0 };
const editor = { field: null, caret: 0, scroll: 0, ruleScroll: 0, flash: null, hover: null };
// The alphabet is the real rule limit; the editor shows five rows at a time.
const RULE_LIMIT = 26;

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
    { key: 'iter', label: 'ITER', x: 96, y: 68, valueX: 150, valW: 24, step: 1, min: 0, max: 20, fmt: v => String(v) },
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
function maxRuleScroll() {
  const n = ruleList().length;
  const slots = n < RULE_LIMIT ? n + 1 : n;
  return Math.max(0, slots - EDIT_LAYOUT.rulesMax);
}
function focusedRuleIndex() {
  const keys = ruleList();
  if (editor.field === 'new') return keys.length;
  if (editor.field && editor.field.startsWith('rule:')) return keys.indexOf(editor.field.slice(5));
  return -1;
}
function ensureRuleVisible() {
  const i = focusedRuleIndex();
  if (i >= 0) {
    if (i < editor.ruleScroll) editor.ruleScroll = i;
    else if (i >= editor.ruleScroll + EDIT_LAYOUT.rulesMax) editor.ruleScroll = i - EDIT_LAYOUT.rulesMax + 1;
  }
  editor.ruleScroll = clamp(editor.ruleScroll, 0, maxRuleScroll());
}
function drawLhs(g, k, x, y, focus, p) {
  const fl = focus && editor.flash && editor.flash.field === 'lhs:' + k && lastT < editor.flash.until;
  if (fl) {
    const tick = Math.floor(lastT * 14);
    nextPaint = Math.min(nextPaint, (tick + 1) / 14, editor.flash.until);
    g.fillStyle = tick % 2 ? p.bright : p.main;
    g.fillRect(x - 1, y - 1, 7, 9);
    text(g, k, x, y, p.glass, 1);
  } else {
    text(g, k, x, y, focus ? p.bright : p.dim, 1);
  }
  text(g, '=', x + 6, y, focus ? p.bright : p.dim, 1);
  if (focus && !fl) drawCaret(g, x, y, p);
}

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
    text(g, program.axiom, 40, 19, p.bright, 1);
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
  if (lodActive()) { drawLodScreen(m, 'WHEEL TO ZOOM'); return; }
  const g = beginScreen(m);
  g.fillStyle = 'rgba(20,80,45,.18)'; g.fillRect(0, 0, m.screen.w, 12);
  text(g, 'GRAMMAR', 4, 3, p.main, 1);
  const secs = runSeconds();
  const head = run.error ? run.error
    : run.liveLimit ? 'LIVE LIMIT'
    : secs === undefined ? 'READY'
    : secs === null ? 'BIG'
    : 'RUN ' + secs.toFixed(1) + 'S';
  text(g, head, 172, 3, (run.error || run.liveLimit) ? p.bright : p.dim, 1, 'right');

  // axiom
  const axFocus = editor.field === 'axiom';
  text(g, 'AXIOM', 4, 13, axFocus ? p.bright : p.dim, 1);
  drawFieldText(g, program.axiom, EDIT_LAYOUT.axiom.valueX, 13, EDIT_LAYOUT.axiom.cols, axFocus, p);
  g.fillStyle = p.dim; g.fillRect(4, 22, 168, 1);

  // rules: five visible rows, up to the whole alphabet
  const keys = ruleList();
  for (let r = 0; r < EDIT_LAYOUT.rulesMax; r++) {
    const i = editor.ruleScroll + r;
    const y = EDIT_LAYOUT.ruleY(r);
    const k = keys[i];
    if (k) {
      const lhsFocus = editor.field === 'lhs:' + k;
      const focus = editor.field === 'rule:' + k;
      drawLhs(g, k, 4, y, lhsFocus, p);
      drawFieldText(g, program.rules[k], EDIT_LAYOUT.ruleValueX, y, EDIT_LAYOUT.ruleCols, focus, p);
    } else if (i === keys.length && keys.length < RULE_LIMIT) {
      // the empty slot
      const focus = editor.field === 'new';
      text(g, '?=', 4, y, focus ? p.bright : p.dim, 1);
      if (focus) drawCaret(g, 4, y, p);
      text(g, focus ? 'TYPE A-Z' : 'NEW', 24, y, p.dim, 1);
    }
  }
  const maxRs = maxRuleScroll();
  if (maxRs > 0) {
    const trackY = EDIT_LAYOUT.ruleY(0), trackH = (EDIT_LAYOUT.rulesMax - 1) * 8;
    const span = EDIT_LAYOUT.rulesMax / (maxRs + EDIT_LAYOUT.rulesMax);
    const thumbH = Math.max(6, Math.round(trackH * span));
    const thumbY = trackY + Math.round((trackH - thumbH) * (editor.ruleScroll / maxRs));
    g.fillStyle = p.dim; g.fillRect(174, trackY, 1, trackH);
    g.fillStyle = p.main; g.fillRect(173, thumbY, 3, thumbH);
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
  // A steady underline stays visible without waking the room while you read.
  g.fillStyle = p.bright;
  g.fillRect(Math.round(x), Math.round(y) + 7, 5, 1);
}

function drawStepBox(g, x, y, label, p, hot) {
  g.strokeStyle = hot ? p.bright : p.dim;
  g.lineWidth = 1;
  g.strokeRect(x + .5, y + .5, 8, 8);
  text(g, label, x + 2, y + 1, hot ? p.bright : p.main, 1);
}

// ---- P3: the growth screen -------------------------------------------------
const P3_COLS = 30, P3_ROWS = 10;

// Only the visible rows are ever sliced: a million-symbol result is 33,000
// lines, and materialising all of them on every edit is pure waste.
function p3LineCount() {
  return Math.ceil(run.str.length / P3_COLS);
}
function p3Line(idx) {
  return run.str.slice(idx * P3_COLS, idx * P3_COLS + P3_COLS);
}
function p3MaxScroll() {
  return Math.max(0, p3LineCount() - P3_ROWS);
}
function drawP3String(g, p, w, h, cursor) {
  const count = p3LineCount();
  const max = Math.max(0, count - P3_ROWS);
  run.scroll = clamp(run.scroll, 0, max);
  for (let r = 0; r < P3_ROWS; r++) {
    const y = 17 + r * 9;
    const idx = run.scroll + r;
    if (idx >= count) break;
    text(g, p3Line(idx), 4, y, p.main, 1);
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
    const span = P3_ROWS / count;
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
  const previewing = ui.live && (work.phase === 'count' || work.phase === 'rules' || work.phase === 'derive' || work.phase === 'preview' || work.phase === 'draw');
  text(g, 'RESULT', 4, 3, p.main, 1);
  text(g, previewing ? (work.phase === 'count' || work.phase === 'rules' ? 'PREPARING' : work.phase === 'derive' ? 'DERIVING' : 'LIVE') : done ? 'DONE' : (run.str ? run.str.length + ' SYM' : 'ITER ' + program.iter),
    w - 4, 3, p.dim, 1, 'right');

  if (run.active) {
    const pos = run.shown || 0;
    const line = Math.floor(pos / P3_COLS);
    const max = Math.max(0, p3LineCount() - P3_ROWS);
    run.scroll = clamp(line - 4, 0, max);
    drawP3String(g, p, w, h, pos);
    const barW = w - 24;
    g.strokeStyle = p.dim;
    g.strokeRect(12.5, h - 14.5, barW, 5);
    g.fillStyle = p.main;
    g.fillRect(14, h - 13, Math.round((barW - 3) * (run.total ? pos / run.total : 0)), 2);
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
  const d = derivCache;
  const maxGen = Math.max(0, d.steps.length - 1);
  const gen = clamp(trace.gen, 0, maxGen);
  trace.gen = gen;
  const cur = d.steps[gen] || '';
  return { d, gen, cur, maxGen, pending: d.pending, complete: d.complete };
}

function traceWindow() {
  const { d, gen, cur } = traceSlice();
  const next = d.steps[gen + 1];
  const vis = TRACE.cols * TRACE.rowsSk;
  const scroll = trace.scroll;
  const key = d.rev + '|' + gen + '|' + scroll + '|' + d.pending + '|' + d.steps.length;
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
  const { d, gen, cur, maxGen } = traceSlice();
  const generation = gen ? 'ITER ' + gen : 'AXIOM';
  if (lodActive()) { drawLodScreen(m, generation); return; }
  const g = beginScreen(m);
  const w = m.screen.w;

  // header: TRACE and a generation stepper
  g.fillStyle = 'rgba(50,60,80,.25)'; g.fillRect(0, 0, w, 12);
  text(g, 'TRACE', 4, 3, p.main, 1);
  const label = gen + '/' + program.iter;
  const lw = textWidth(label);
  ui.p4Prev = { x: w - 22 - lw - 20, y: 0, w: 16, h: 12 };
  ui.p4Next = { x: w - 20, y: 0, w: 16, h: 12 };
  text(g, '<', ui.p4Prev.x + 5, 3, gen > 0 ? p.main : p.dim, 1);
  text(g, label, w - 22 - lw, 3, p.main, 1);
  text(g, '>', ui.p4Next.x + 5, 3, gen < maxGen ? p.main : p.dim, 1);

  // length and the rule symbols this generation contains
  const lenLabel = generation + ' (' + cur.length + ')';
  text(g, lenLabel, 4, 14, p.dim, 1);
  const stats = d.stats[gen] || [];
  let counts = '';
  for (const [ch, n] of stats) {
    const attempt = counts ? counts + ' ' + ch + ':' + n : ch + ':' + n;
    if (4 + textWidth(lenLabel) + 8 + textWidth(attempt) > w - 4) break;
    counts = attempt;
  }
  if (counts) text(g, counts, w - 4, 14, p.main, 1, 'right');

  // generation k (batched by row and color)
  trace.scroll = clamp(trace.scroll, 0, traceMaxScroll());
  const vis = TRACE.cols * TRACE.rowsSk;
  const slice = cur.slice(trace.scroll, trace.scroll + vis);
  for (let row = 0; row < TRACE.rowsSk; row++) {
    const r0 = row * TRACE.cols;
    if (r0 >= slice.length) break;
    const r1 = Math.min(r0 + TRACE.cols, slice.length);
    const y = TRACE.skY + row * TRACE.line;
    let brightStr = '', dimStr = '', hasBright = false, hasDim = false;
    for (let i = r0; i < r1; i++) {
      const idx = trace.scroll + i;
      const ch = slice[i];
      if (idx === trace.hover || idx === trace.pin) {
        const x = 4 + (i - r0) * TRACE.pitch;
        g.fillStyle = p.main;
        g.fillRect(x - 1, y - 1, 7, 8);
        text(g, ch, x, y, '#04070c', 1);
        brightStr += ' '; dimStr += ' ';
      } else if (traceRule(ch)) {
        brightStr += ch; dimStr += ' '; hasBright = true;
      } else {
        brightStr += ' '; dimStr += ch; hasDim = true;
      }
    }
    if (hasDim) text(g, dimStr, 4, y, p.dim, 1);
    if (hasBright) text(g, brightStr, 4, y, p.bright, 1);
  }

  // divider: what generation k becomes
  g.fillStyle = p.dim; g.fillRect(4, TRACE.divY - 2, w - 8, 1);
  if (gen < maxGen) {
    text(g, '-> ITER ' + (gen + 1) + ' (' + d.steps[gen + 1].length + ')', 4, TRACE.divY, p.dim, 1);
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
    const total = Math.min(viewLen, win.out.length - base);
    for (let row = 0; row < TRACE.rowsNext; row++) {
      const r0 = row * TRACE.cols;
      if (r0 >= total) break;
      const r1 = Math.min(r0 + TRACE.cols, total);
      const y = TRACE.nextY + row * TRACE.line;
      const abs0 = base + r0, abs1 = base + r1;
      const h0 = span ? Math.max(abs0, span.start) : abs1;
      const h1 = span ? Math.min(abs1, span.end) : abs1;
      if (h0 < h1) {
        if (abs0 < h0) text(g, win.out.slice(abs0, h0), 4, y, p.main, 1);
        const hx = 4 + (h0 - abs0) * TRACE.pitch;
        g.fillStyle = p.main;
        g.fillRect(hx - 1, y - 1, (h1 - h0) * TRACE.pitch + 1, 8);
        text(g, win.out.slice(h0, h1), hx, y, '#04070c', 1);
        if (h1 < abs1) text(g, win.out.slice(h1, abs1), 4 + (h1 - abs0) * TRACE.pitch, y, p.main, 1);
      } else {
        text(g, win.out.slice(abs0, abs1), 4, y, p.main, 1);
      }
    }
  } else if (d.pending) {
    text(g, 'BUILDING...', 4, TRACE.nextY, p.bright, 1);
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
  card: null, machineCardAt: 0,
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
    body: `AN L-SYSTEM IS A GRAMMAR FOR REWRITING SYMBOLS.
ON ~GRAMMAR~, FIND THE AXIOM. THAT'S WHAT WE START WITH: ONE ~F~.
THERE'S NO RULE TO CHANGE IT, SO ~RESULT~ WILL SHOW ~F~ TOO.

TO THE PEN, ~F~ MEANS DRAW A STRAIGHT LINE ONE STEP LONG.`,
    task: 'PRESS EXECUTE AND WATCH THE RESULT',
    check: () => true
  },
  {
    title: 'TURNS',
    preset: PRESETS.square,
    body: `FOLLOW THE AXIOM ~F+F+F+F+~. ~ANGLE~ IS SET TO 90 DEGREES.
~F~ DRAWS A SIDE. ~+~ TURNS LEFT BY THAT ANGLE, WITHOUT DRAWING.
A ~-~ WOULD TURN RIGHT INSTEAD.

THE FOURTH SIDE MEETS THE FIRST. WHERE WILL IT END AT 60 DEGREES?`,
    task: 'EXECUTE AT 90. SET ANGLE TO 60 AND EXECUTE AGAIN',
    check: p => p.angle === 60
  },
  {
    title: 'REWRITING',
    preset: { ...PRESETS.square, axiom: 'F', rules: { F: 'F+F' }, iter: 1 },
    body: `READ THE RULE ~F=F+F~ AS "FOR EACH F, WRITE F+F IN ITS PLACE."
~ITER~ COUNTS ROUNDS OF REWRITING. AT 0 WE HAVE JUST THE AXIOM, ~F~.
ONE ROUND GIVES ~F+F~. THE PEN READS IT AND DRAWS A CORNER.

NEXT ROUND, BOTH COPIES OF ~F~ ARE REPLACED. THE ~+~ HAS NO RULE AND STAYS.`,
    task: 'EXECUTE AT ITER 1. WILL THE PATH CLOSE AT 2? TRY IT',
    check: p => p.iter === 2
  },
  {
    title: 'BRANCHES',
    preset: { ...PRESETS.branch, iter: 1, taper: 1, rules: { F: 'F[+F]F' } },
    body: `THIS RULE REPLACES ~F~ WITH ~F[+F]F~. THE FIRST F STARTS THE STEM.
~[~ SAVES THE PEN'S PLACE AND DIRECTION. ~+F~ DRAWS A BRANCH.
~]~ TAKES THE PEN BACK TO THE FORK. THE LAST F CONTINUES THE STEM.

WHERE WOULD YOU PUT ~[-F]~ TO GROW A BRANCH OPPOSITE THE FIRST ONE?`,
    task: 'ADD THE SECOND BRANCH AT THE SAME FORK AND EXECUTE',
    check: p => /F(?:\[\+F\]\[-F\]|\[-F\]\[\+F\])F/.test(p.rules.F || '')
  },
  {
    title: 'VARIABLES',
    preset: { ...PRESETS.tree, iter: 2, rules: { X: PRESETS.tree.rules.X } },
    body: `LOOK AT THE RULE FOR ~X~. ONE ~X~ GIVES THREE NEW ONES: ~F[+X][-X]FX~.
THE PEN SKIPS THIS VARIABLE. THINK OF IT AS A BUD FOR THE NEXT PASS.

~F~ DRAWS THE STEM. IT HAS NO RULE YET, SO EACH OLD ~F~ STAYS ONE STEP.
WHAT IF EACH OF THOSE STEPS BECAME TWO?`,
    task: 'CLICK ?= NEW, ADD F=FF AND EXECUTE',
    check: p => p.rules.F === 'FF'
  },
  {
    title: 'SCULPTING',
    preset: { ...PRESETS.fern, taper: 1 },
    body: `DRAW THE FERN AT ~TAPER~ 1.00. THE PEN TAKES THE SAME SIZE STEP
IN A TWIG AS IT DOES IN THE STEM.

AT 0.80 EACH ~[~ CUTS THE STEP TO FOUR FIFTHS OF ITS CURRENT LENGTH.
~]~ RESTORES THE OLD LENGTH. THE SYMBOLS IN ~RESULT~ STAY THE SAME.`,
    task: 'SET TAPER TO 0.80 AND EXECUTE. COMPARE THE TWIGS WITH THE STEM',
    check: p => p.taper === .8
  }
];

const FREE_HINT = '1-6 PRESETS  ENTER EXECUTE  ? HELP  R CLEAR';

function currentLesson() { return LESSONS[ui.lesson] || null; }
function currentHint() {
  const esc = (ui.appsLive && camera.zoom > 1.05) ? '  ESC ROOM' : '';
  if (ui.stage === 'free') return FREE_HINT + esc;
  const l = currentLesson();
  if (!l) return '';
  if (!run.active && ui.passed[ui.lesson]) {
    return 'EXERCISE DONE' + (run.done && run.str && p3MaxScroll() > 0 ? '  SCROLL' : '') + esc + '  L LESSON';
  }
  if (run.done && run.str && p3MaxScroll() > 0) return 'SCROLL STRING' + esc + '  L LESSON';
  return l.task.replace(/~/g, '') + esc + '  L LESSON';
}

/* ---- cards ---------------------------------------------------------------
   A card is a lecture, not a reward: it stays until the reader closes it,
   and every lesson card carries BACK / NEXT / HIDE. Enter never dismisses a
   card, so the reader cannot skip it by reflex.
   -------------------------------------------------------------------------- */
function showCard(title, body, color, buttons, opts) {
  wake();
  const list = (buttons && buttons.length) ? buttons : [{ label: 'HIDE', fn: null }];
  ui.card = {
    title, body, color: color || '#3dff88',
    buttons: list,
    onClose: opts && opts.onClose ? opts.onClose : null
  };
  ui.cardHover = -1;
  sClick();
}
function dismissCard() {
  wake();
  if (!ui.card) return;
  const c = ui.card;
  ui.card = null;
  ui.cardHover = -1;
  sClick();
  if (c.onClose) c.onClose();
}

function setAppsLive(enabled) {
  ui.appsLive = enabled;
  grammarTools.hidden = !enabled;
}

function startLesson(i, opts) {
  if (i >= LESSONS.length) { startFree(); return; }
  if (i < 0) i = 0;
  ui.lesson = i;
  const l = LESSONS[i];
  loadProgram(l.preset);
  run.done = false; run.active = false; run.str = ''; run.last = null; run.error = '';
  run.placed = null; run.scroll = 0;
  clearPlant();
  ui.execBase = run.executions;
  ui.stage = 'play';
  setAppsLive(true);
  ui.focus = null;
  camera.box = null;
  camera.overview();
  if (!opts || opts.card !== false) openLessonCard(i);
  live.textContent = 'Lesson ' + (i + 1) + ': ' + l.title;
  saveSessionSoon();
}
function openLessonCard(i) {
  const l = LESSONS[i];
  const buttons = [{ label: '< BACK', fn: i ? () => startLesson(i - 1) : openMachineCard }];
  buttons.push(i < LESSONS.length - 1
    ? { label: 'NEXT >', fn: () => startLesson(i + 1) }
    : { label: 'FREE PLAY >', fn: () => startFree() });
  buttons.push({ label: 'HIDE', fn: null });
  // The card stays short enough to leave P1's EXECUTE visible above it: one
  // task line, no blank line, no DONE. The top bar already reports DONE.
  showCard(l.title, l.body + '\n\n~TASK:~ ' + l.task, MONITORS.p1.phos.main, buttons);
}
function openReferenceCard() {
  showCard('REFERENCE',
    `GRAMMAR: START WITH THE AXIOM. ON EACH PASS, REPLACE EVERY SYMBOL
THAT HAS A RULE. NO RULE? KEEP THE SYMBOL. AN EMPTY RULE ERASES IT.
PEN: F AND G DRAW A STEP. + TURNS LEFT, - RIGHT, BY ANGLE DEGREES.
[ SAVES PLACE, DIRECTION AND STEP LENGTH. ] RESTORES ALL THREE.
OTHER LETTERS DON'T MOVE THE PEN. TAPER SCALES THE STEP AT EACH [.
STEP SETS MILLISECONDS PER SYMBOL. GLOW SETS HOW LONG THE TRAIL LASTS.
TRACE: < AND > CHANGE GENERATION. BRIGHT SYMBOLS HAVE RULES.
POINT AT ONE TO SEE WHAT REPLACES IT. CLICK TO KEEP IT MARKED.`,
    '#dfe9ff', [{ label: 'HIDE', fn: null }]);
}
function openFreeCard() {
  showCard('FREE PLAY',
    `1 TREE   2 KOCH   3 SIERPINSKI   4 HILBERT   5 DRAGON   6 BUSH

TRY THESE RULES WITH ITER AT 3:
AN EDGE: START WITH ~F~ AT 60 DEGREES. GIVE IT THE RULE ~F=F+F--F+F~.
A BUSH: KEEP ~F~ BUT TRY 25 DEGREES AND THE RULE ~F=F[+F]F[-F]F~.
A TREE: START WITH ~X~ AND USE TWO RULES, ~X=F[+X][-X]FX~ AND ~F=FF~.`,
    '#dfe9ff', [{ label: '< BACK', fn: () => startLesson(LESSONS.length - 1) }, { label: 'HIDE', fn: null }]);
}
function startFree() {
  cancelWork();
  requestWork(.1);
  ui.lesson = LESSONS.length;
  ui.stage = 'free';
  setAppsLive(true);
  ui.focus = null;
  ui.live = false;
  camera.box = null;
  camera.overview();
  openFreeCard();
  saveSessionSoon();
}

/* ---- grammar exchange --------------------------------------------------- */
const copyButton = document.getElementById('copy-grammar');
const loadButton = document.getElementById('load-grammar');
const applyButton = document.getElementById('apply-grammar');
const closeButton = document.getElementById('close-grammar');
const grammarText = document.getElementById('grammar-text');
const grammarError = document.getElementById('grammar-error');

function pixelLabel(el, label = el.textContent) {
  // Same 5x7 strokes as the canvas. In a button the ink follows CSS color,
  // including hover and focus, without asking the room to repaint.
  const ns = 'http://www.w3.org/2000/svg';
  const ink = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  ink.setAttribute('viewBox', '0 0 ' + textWidth(label) + ' 7');
  ink.setAttribute('aria-hidden', 'true');
  let d = '';
  for (let i = 0; i < label.length; i++) {
    const runs = FONT_RUNS[label[i]] || FONT_RUNS['?'];
    for (let k = 0; k < runs.length; k += 3) {
      d += `M${6*i+runs[k+1]} ${runs[k]}h${runs[k+2]-runs[k+1]}v1H${6*i+runs[k+1]}z`;
    }
  }
  path.setAttribute('d', d);
  ink.append(path);
  el.replaceChildren(label, ink); // keep the native accessible name
}
document.querySelectorAll('.pixel-label').forEach(el => pixelLabel(el));

function openGrammarDialog(snapshot) {
  const copying = snapshot !== undefined;
  pixelLabel(document.getElementById('grammar-title'), copying ? 'COPY GRAMMAR' : 'LOAD GRAMMAR');
  pixelLabel(document.getElementById('grammar-help'), copying
    ? 'COPY THE SELECTED TEXT MANUALLY.'
    : 'PASTE THE TEXT FROM COPY GRAMMAR.');
  grammarText.readOnly = copying;
  grammarText.value = copying ? snapshot : '';
  grammarText.removeAttribute('aria-invalid');
  grammarError.textContent = '';
  applyButton.hidden = copying;
  pixelLabel(closeButton, copying ? 'DONE' : 'CANCEL');
  grammarDialog.showModal();
  grammarText.focus();
  if (copying) grammarText.select();
}
let copyRequest = 0, feedbackTimer;
function resetGrammarLabels() {
  clearTimeout(feedbackTimer);
  pixelLabel(copyButton, 'COPY GRAMMAR');
  pixelLabel(loadButton, 'LOAD GRAMMAR');
}
function grammarFeedback(button, label, message) {
  pixelLabel(button, label);
  live.textContent = message;
  feedbackTimer = setTimeout(resetGrammarLabels, 2000);
}
copyButton.addEventListener('click', async () => {
  const request = ++copyRequest;
  resetGrammarLabels();
  const json = JSON.stringify(programData(program), null, 2);
  try { await navigator.clipboard.writeText(json); }
  catch {
    if (request === copyRequest) openGrammarDialog(json); // denied, unavailable, or file: URL
    return;
  }
  if (request === copyRequest) grammarFeedback(copyButton, 'COPIED', 'Grammar copied. Use Load Grammar to restore it.');
});
loadButton.addEventListener('click', () => { ++copyRequest; resetGrammarLabels(); openGrammarDialog(); });
closeButton.addEventListener('click', () => grammarDialog.close());
applyButton.addEventListener('click', () => {
  let p, error;
  try { p = JSON.parse(grammarText.value); error = programError(p); }
  catch { error = 'Not valid JSON. Paste the whole grammar, including both braces.'; }
  if (error) {
    grammarError.textContent = error;
    grammarText.setAttribute('aria-invalid', 'true');
    grammarText.focus();
    return;
  }
  // A second copy of the same program (even with reordered keys) is not an
  // edit. Leave the drawing, TRACE position and any run in flight alone.
  const same = p.axiom === program.axiom && EDIT_LAYOUT.params.every(({key}) => p[key] === program[key]) &&
    Object.keys(p.rules).length === Object.keys(program.rules).length &&
    Object.keys(p.rules).every(k => p.rules[k] === program.rules[k]);
  if (!same) loadProgram(p);
  grammarDialog.close();
  grammarFeedback(loadButton, same ? 'UNCHANGED' : 'LOADED', same ? 'This grammar is already loaded.' : 'Grammar and settings loaded.');
});

/* ---- session -------------------------------------------------------------
   Reloading should not cost the reader their place. The program, lesson and
   exercise marks survive a refresh; R only clears the current drawing.
   Shift+R starts over.
   -------------------------------------------------------------------------- */
const SESSION_KEY = 'lsys-primer-v3';
let saveTimer = 0, forgettingSession = false;
function saveSession() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (forgettingSession || ui.stage === 'intro' || ui.stage === 'introDone' || ui.lesson < 0) return;
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      v: 3,
      program: programData(program),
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
function flushPendingSave() {
  if (saveTimer) saveSession();   // don't overwrite another tab's newer save if we're clean
}
window.addEventListener('pagehide', flushPendingSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushPendingSave(); });

function programError(p) {
  const symbols = s => typeof s === 'string' && !/[^A-Z+\-\[\]]/.test(s);
  if (!p || !symbols(p.axiom)) return 'The axiom must be a string using A–Z, +, -, [ or ].';
  if (!p.rules || typeof p.rules !== 'object' || Array.isArray(p.rules)) return 'Expected a rules object, such as {"F":"FF"}.';
  for (const [k, v] of Object.entries(p.rules)) {
    if (!/^[A-Z]$/.test(k)) return 'Each rule name must be one letter, A–Z.';
    if (!symbols(v)) return 'Rule ' + k + ' must be a string using A–Z, +, -, [ or ].';
  }
  for (const {key, min, max} of EDIT_LAYOUT.params) {
    if (!Number.isFinite(p[key]) || p[key] < min || p[key] > max || (key === 'iter' && !Number.isInteger(p[key]))) {
      return key.toUpperCase() + ' must be ' + (key === 'iter' ? 'a whole number' : 'a number') + ' from ' + min + ' to ' + max + '.';
    }
  }
  return '';
}
function restoreSession() {
  let d;
  try { d = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return false; }
  if (!d || d.v !== 3 || programError(d.program)) return false;
  if (d.stage !== 'free' && (d.stage !== 'play' || !Number.isInteger(d.lesson) ||
      d.lesson < 0 || d.lesson >= LESSONS.length)) return false;
  Object.assign(program, programData(d.program)); // ignore rev and any unknown saved keys
  ui.passed = Array.isArray(d.passed) ? d.passed.slice(0, LESSONS.length).map(x => x === true) : [];
  ui.stage = d.stage;
  ui.lesson = d.stage === 'free' ? LESSONS.length : d.lesson;
  setAppsLive(true);
  ui.live = d.live === true;
  ui.execBase = run.executions;
  program.rev++;
  camera.overview();
  requestWork(.1);
  if (ui.live) beginLive();
  return true;
}

function openMachineCard() {
  // Re-reading this card isn't a new lesson or a replay of the first run.
  const first = ui.stage === 'introDone';
  const next = first ? () => startLesson(0) : () => openLessonCard(0);
  showCard('THE MACHINE',
    `THE LETTERS AND SIGNS YOU SAW ON THE MIDDLE SCREEN CAME FROM
AN L-SYSTEM. THE PEN READ THEM TO DRAW THE TREE, BRANCH BY BRANCH.

WHAT WOULD IT DRAW IF WE GAVE IT JUST ONE LETTER?`,
    '#ffb648', [{ label: first ? 'CONTINUE' : 'NEXT >', fn: next }], { onClose: next });
}
function onRunComplete() {
  if (ui.stage === 'intro') {
    ui.stage = 'introDone';
    ui.machineCardAt = now() + 1.6;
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

function drawEmergence(g = ctx, clipP3 = false) {
  const o = p3Origin();
  g.save();
  if (clipP3) {
    const s = MONITORS.p3.screen;
    g.beginPath();
    g.rect(s.x, s.y, s.w, s.h);
    g.clip();
  }
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = getRoomGrads(g).emerg;
  g.fillRect(o.x - 70, o.y - 70, 140, 140);
  g.restore();
}

/* ---- card ---------------------------------------------------------------- */
function drawRichLine(g, line, x, y, base, hot) {
  let px = x, on = false, start = 0;
  const dark = '#04160c';
  for (let i = 0; i <= line.length; i++) {
    if (i < line.length && line[i] !== '~') continue;
    if (i > start) {
      const seg = line.slice(start, i);
      if (on) {
        g.fillStyle = hot;
        g.fillRect(px - 1, y - 1, seg.length * 6 + 1, 9);
        text(g, seg, px, y, dark, 1);
      } else {
        text(g, seg, px, y, base, 1);
      }
      px += seg.length * 6;
    }
    on = !on;
    start = i + 1;
  }
}

function cardMetrics(c) {
  if (c._met) return c._met;
  const lines = c.body.split('\n');
  let bw = textWidth(c.title || '');
  for (const ln of lines) bw = Math.max(bw, textWidth(String(ln).replace(/~/g, '')));
  const w = clamp(bw + 28, 260, 470);
  const h = 27 + lines.length * 10 + 20;
  c._met = { lines, w, h, x: 14, y: H - h - 14 };
  return c._met;
}
function cardButtonRects(c, met) {
  if (c._rects) return c._rects;
  const rects = [];
  let x = met.x + met.w - 14;
  for (let i = c.buttons.length - 1; i >= 0; i--) {
    const b = c.buttons[i];
    const bw = textWidth(b.label) + 14;
    x -= bw;
    rects[i] = { x, y: met.y + met.h - 22, w: bw, h: 14 };
    x -= 6;
  }
  c._rects = rects;
  return rects;
}
let cardCache = { c: null, g: null, card: null, hover: -2, scale: 0, ox: 0, oy: 0 };
function drawCard(t) {
  const c = ui.card;
  if (!c) return;
  const met = cardMetrics(c);
  const { lines, w, h, x, y } = met;
  const cc = cardCache;
  if (!cc.c || cc.card !== c || cc.hover !== ui.cardHover || cc.scale !== viewScale) {
    const ox = Math.floor(x * viewScale);
    const oy = Math.floor(y * viewScale);
    const bw = Math.ceil((x + w + 5) * viewScale) - ox;
    const bh = Math.ceil((y + h + 5) * viewScale) - oy;
    if (!cc.c) {
      cc.c = document.createElement('canvas');
      cc.c.width = bw; cc.c.height = bh;
      cc.g = cc.c.getContext('2d');
    } else if (cc.c.width !== bw || cc.c.height !== bh) {
      cc.c.width = bw; cc.c.height = bh;
    }
    const g = cc.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, bw, bh);
    g.setTransform(viewScale, 0, 0, viewScale, -ox, -oy);
    const pad = 14;
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(x + 5, y + 5, w, h);
    g.fillStyle = 'rgba(3,6,5,.97)';
    g.fillRect(x, y, w, h);
    g.strokeStyle = c.color;
    g.globalAlpha = .75;
    g.strokeRect(x + .5, y + .5, w - 1, h - 1);
    g.globalAlpha = 1;
    g.fillStyle = c.color;
    g.globalAlpha = .18;
    g.fillRect(x + 1, y + 1, w - 2, 1);
    g.globalAlpha = 1;
    text(g, c.title, x + pad, y + 9, c.color, 1);
    lines.forEach((ln, i) => drawRichLine(g, ln, x + pad, y + 24 + i * 10, '#dcebe2', c.color));
    const rects = cardButtonRects(c, met);
    c.buttons.forEach((b, i) => {
      const r = rects[i];
      const hot = ui.cardHover === i;
      g.strokeStyle = hot ? c.color : 'rgba(120,150,135,.5)';
      g.strokeRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1);
      if (hot) {
        g.fillStyle = c.color;
        g.globalAlpha = .12;
        g.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
        g.globalAlpha = 1;
      }
      text(g, b.label, r.x + 7, r.y + 4, hot ? c.color : '#a8c0b2', 1);
    });
    cc.card = c; cc.hover = ui.cardHover; cc.scale = viewScale;
    cc.ox = ox; cc.oy = oy;
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cc.c, cc.ox, cc.oy);
  ctx.restore();
}

/* ---- cursor -------------------------------------------------------------- */
const CURSOR = ['X.......', 'XX......', 'X#X.....', 'X##X....', 'X###X...', 'X####X..', 'X##XXX..', 'X#X.X#X.', 'XX..X#X.', '.....XX.'];
const CURSOR_HAND = ['..XX....', '.X##X...', '.X##X...', 'XX##XX..', 'X#####X.', '.X####X.', '.X####X.', '..X##X..', '...XX...'];
function cursorRuns(rows) {
  const dark = [], light = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let c = 0;
    while (c < row.length) {
      const ch = row[c];
      if (ch === '.') { c++; continue; }
      let c2 = c;
      while (c2 + 1 < row.length && row[c2 + 1] === ch) c2++;
      (ch === 'X' ? dark : light).push(c, r, c2 - c + 1);
      c = c2 + 1;
    }
  }
  return { dark, light };
}
const CURSOR_RUNS = cursorRuns(CURSOR);
const CURSOR_HAND_RUNS = cursorRuns(CURSOR_HAND);
function drawCursor() {
  if (!ui.mouse.visible) return;
  const hand = !!ui.hover;
  const runs = hand ? CURSOR_HAND_RUNS : CURSOR_RUNS;
  const x = Math.round(ui.mouse.x) - 1, y = Math.round(ui.mouse.y) - 1;
  ctx.fillStyle = '#050807';
  for (let i = 0; i < runs.dark.length; i += 3) {
    ctx.fillRect(x + runs.dark[i], y + runs.dark[i + 1], runs.dark[i + 2], 1);
  }
  ctx.fillStyle = hand ? '#c8ffdd' : '#d6c9a3';
  for (let i = 0; i < runs.light.length; i += 3) {
    ctx.fillRect(x + runs.light[i], y + runs.light[i + 1], runs.light[i + 2], 1);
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
  for (let i = 0; i < MONITOR_LIST.length; i++) {
    const m = MONITOR_LIST[i];
    if (screenHit(m, world)) return m.phos.id;
  }
  return null;
}

function hitP1(local) {
  if (!ui.appsLive) return (!run.active && inRect(INTRO_EXECUTE, local)) ? 'execute' : null;
  if (lodActive()) return null;
  if (local.y >= 12 && local.y < 21) return 'axiom';
  const keys = ruleList();
  for (let r = 0; r < EDIT_LAYOUT.rulesMax; r++) {
    const i = editor.ruleScroll + r;
    const y = EDIT_LAYOUT.ruleY(r);
    if (local.y >= y - 1 && local.y < y + 7) {
      if (i < keys.length) return local.x < 19 ? 'lhs:' + keys[i] : 'rule:' + keys[i];
      if (i === keys.length && keys.length < RULE_LIMIT) return 'new';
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
    // the hand over its controls and the lesson label.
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
  if (id === 'p1') {
    editor.hover = hitP1(local);
    if (editor.hover) ui.hover = 'control';
  } else if (id === 'p4') {
    const hit = hitP4(local);
    if (hit && hit.startsWith('sym:')) trace.hover = +hit.slice(4);
    if (hit) ui.hover = 'control';
  }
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
    // Keyboard focus follows the click; the camera does not. Hidden controls
    // on a summary screen return no hit, just like a patch of bare glass.
    ui.focus = id;
    const local = screenLocal(MONITORS[id], world);
    if (id !== 'p1') editor.field = null;
    if (id === 'p1') handleP1(local);
    else if (id === 'p4') handleP4(local);
    return;
  }
  ui.focus = null;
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
    if (ui.live) beginLive();
    else { cancelWork(); if (!run.active) requestWork(.1); }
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
    if (ruleList().length >= RULE_LIMIT) return;
    editor.field = 'new';
    editor.scroll = 0;
    ensureRuleVisible();
    sClick(); return;
  }
  if (hit.startsWith('lhs:')) {
    const k = hit.slice(4);
    if (program.rules[k] === undefined) return;
    editor.field = 'lhs:' + k;
    editor.caret = 0;
    editor.scroll = 0;
    editor.flash = null;
    ensureRuleVisible();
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
    ensureRuleVisible();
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
  if (ev.key === 'Tab') {
    if (e.field.startsWith('lhs:')) {
      const k = e.field.slice(4);
      e.field = 'rule:' + k;
      e.caret = ev.shiftKey ? program.rules[k].length : 0;
      syncEditorScroll(program.rules[k], fieldCols(e.field));
      if (ev.shiftKey) cycleField(-1);
      ensureRuleVisible();
      return true;
    }
    cycleField(ev.shiftKey ? -1 : 1);
    return true;
  }

  if (e.field === 'new') {
    if (ev.key.length === 1 && /^[A-Za-z]$/.test(ev.key)) {
      const k = ev.key.toUpperCase();
      if (program.rules[k] !== undefined) {
        e.field = 'rule:' + k;
        e.caret = program.rules[k].length;
        e.scroll = 0;
        syncEditorScroll(program.rules[k], EDIT_LAYOUT.ruleCols);
        ensureRuleVisible();
      } else if (ruleList().length < RULE_LIMIT) {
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

  if (e.field.startsWith('lhs:')) {
    const key = e.field.slice(4);
    if (ev.key === 'Backspace' || ev.key === 'Delete') return true;
    if (ev.key === 'ArrowRight') { e.field = 'rule:' + key; e.caret = 0; return true; }
    if (ev.key === 'ArrowLeft') return true;
    if (ev.key.length === 1 && /^[A-Za-z]$/.test(ev.key)) {
      const nk = ev.key.toUpperCase();
      if (nk === key) return true;
      if (program.rules[nk] !== undefined) {
        e.flash = { field: 'lhs:' + key, until: now() + .5 };
        return true;
      }
      renameRule(key, nk);
      e.field = 'lhs:' + nk;
      return true;
    }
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
      e.ruleScroll = clamp(e.ruleScroll, 0, maxRuleScroll());
      invalidate();
    }
    return true;
  }
  if (ev.key === 'Delete') {
    if (e.caret < value.length) setValue(isAxiom, key, value.slice(0, e.caret) + value.slice(e.caret + 1));
    return true;
  }
  if (ev.key === 'ArrowLeft') {
    if (!isAxiom && e.caret === 0) { e.field = 'lhs:' + key; e.caret = 0; return true; }
    e.caret = Math.max(0, e.caret - 1); return true;
  }
  if (ev.key === 'ArrowRight') { e.caret = Math.min(value.length, e.caret + 1); return true; }
  if (ev.key === 'Home') { e.caret = 0; return true; }
  if (ev.key === 'End') { e.caret = value.length; return true; }
  if (ev.key.length === 1 && ALLOWED.test(ev.key)) {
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
  invalidate();
}
function renameRule(oldKey, newKey) {
  if (oldKey === newKey || program.rules[oldKey] === undefined || program.rules[newKey] !== undefined) return;
  const entries = Object.entries(program.rules);
  const i = entries.findIndex(([k]) => k === oldKey);
  if (i < 0) return;
  entries[i] = [newKey, entries[i][1]];
  program.rules = Object.fromEntries(entries);
  invalidate();
}
function cycleField(dir) {
  wake();
  const keys = ruleList();
  const fields = ['axiom', ...keys.map(k => 'rule:' + k)];
  if (keys.length < RULE_LIMIT) fields.push('new');
  const cur = fields.indexOf(editor.field);
  const next = fields[(cur + dir + fields.length) % fields.length];
  editor.field = next;
  editor.scroll = 0;
  const v = next === 'axiom' ? program.axiom : next === 'new' ? '' : program.rules[next.slice(5)];
  editor.caret = dir > 0 ? 0 : v.length;
  syncEditorScroll(v, fieldCols(next));
  ensureRuleVisible();
}

/* ---- global input wiring ------------------------------------------------- */
function toCanvas(ev) {
  const r = canvasRect || (canvasRect = canvasEl.getBoundingClientRect());
  return { x: (ev.clientX - r.left) * W / r.width, y: (ev.clientY - r.top) * H / r.height };
}
canvasEl.addEventListener('pointermove', ev => {
  wake();
  const p = toCanvas(ev);
  ui.mouse.x = p.x; ui.mouse.y = p.y; ui.mouse.visible = true;
});
canvasEl.addEventListener('pointerleave', () => { ui.mouse.visible = false; wake(); });
canvasEl.addEventListener('pointerdown', ev => {
  if (ev.button !== 0) return;
  wake();
  const p = toCanvas(ev);
  ui.mouse.x = p.x; ui.mouse.y = p.y; ui.mouse.visible = true;
  initAudio();
  const world = camera.toWorld(p.x, p.y);
  ui.mouse.down = true;
  ui.mouse.drag = { x: p.x, y: p.y, moved: false, mode: 'camera' };
  handlePointerDown(world, p);
});
window.addEventListener('pointerup', () => {
  if (ui.mouse.down) wake(); // refresh hover at the end of the drag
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
  wake();
  ev.preventDefault();
  const p = toCanvas(ev);
  if (!ui.card) {
    const world = camera.toWorld(p.x, p.y);
    if (screenHit(MONITORS.p1, world) && !lodActive() && ui.appsLive && maxRuleScroll() > 0) {
      const lm = screenLocal(MONITORS.p1, world);
      if (lm.y >= EDIT_LAYOUT.ruleY(0) - 1 && lm.y < EDIT_LAYOUT.ruleY(EDIT_LAYOUT.rulesMax - 1) + 7) {
        editor.ruleScroll = clamp(editor.ruleScroll + (ev.deltaY < 0 ? -1 : 1), 0, maxRuleScroll());
        return;
      }
    }
    if (screenHit(MONITORS.p3, world) && !lodActive() && run.done && p3MaxScroll() > 0) {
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
  // Native controls own their keys, and browser shortcuts (notably reload)
  // must not type letters in the editor or trigger the room's Shift+R reset.
  // Some keyboard layouts need AltGr (or Option) to type the pen symbols.
  const altSymbol = ev.altKey && ui.focus === 'p1' && editor.field && /^[+\-\[\]]$/.test(ev.key);
  if (grammarDialog.open || ev.target === copyButton || ev.target === loadButton || ev.metaKey ||
      ((ev.ctrlKey || ev.altKey) && !altSymbol)) return;
  wake();
  if ((ev.key === 'm' || ev.key === 'M') && !(ui.focus === 'p1' && editor.field)) { toggleMute(); return; }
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
  if (ev.key === 'Enter') { if (!run.active) execute(); return; }
  if (ev.key === 'r' || ev.key === 'R') {
    if (ev.shiftKey) {
      forgettingSession = true; // a pending save must not undo the reset during pagehide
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
  ui.machineCardAt = 0;
  loadProgram(PRESETS.tree);
  ui.stage = 'intro';
  setAppsLive(false);
  ui.focus = null;
  camera.box = null;
  camera.overview();
}

function resetRun() {
  cancelWork();
  run.livePaused = true;
  run.active = false; run.done = false; run.error = ''; run.liveLimit = false;
  run.last = null; run.str = ''; run.total = 0; run.placed = null;
  run.drawCur = null; run.scroll = 0;
  clearPlant();
  run.glowDirty = false;
  camera.box = null;
  camera.overview();
  requestWork(.1);
  saveSessionSoon();
  sThunk();
}
function updatePower(dt) {
  if (screenPower.p1 === 1 && screenPower.p3 === 1 && screenPower.p4 === 1) return;
  const k = 1 - Math.exp(-dt * 6);
  screenPower.p1 = screenPower.p1 > .999 ? 1 : lerp(screenPower.p1, 1, k);
  screenPower.p3 = screenPower.p3 > .999 ? 1 : lerp(screenPower.p3, 1, k);
  screenPower.p4 = screenPower.p4 > .999 ? 1 : lerp(screenPower.p4, 1, k);
}

let frameId = null, timerId = null, nextPaint = Infinity;
let lastT = now();
let prevCamX = NaN, prevCamY = NaN, prevCamZ = NaN;
function frameBody() {
  const t = now();
  const dt = Math.min(.05, t - lastT);
  lastT = t;
  nextPaint = Infinity;
  camera.update(dt);
  updateRun(dt);
  updateWork();
  updatePower(dt);
  // A stationary pointer can acquire (or lose) a control when the room moves.
  if (ui.mouse.visible && !ui.mouse.down) updateHover(camera.toWorld(ui.mouse.x, ui.mouse.y));
  const camStill = camera.x === prevCamX && camera.y === prevCamY && camera.zoom === prevCamZ;
  prevCamX = camera.x; prevCamY = camera.y; prevCamZ = camera.zoom;
  const livePlant = !!(run.placed && (run.active || run.glowDirty));
  const settledPlant = (!livePlant && run.placed) ? run.placed : null;

  if (camStill) {
    const mode = livePlant ? 'live' : 'settled';
    const bg = ensureBgCache(mode, settledPlant);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.save();
    camera.apply(ctx);
  } else {
    const hw = W / 2 / camera.zoom, hh = H / 2 / camera.zoom;
    if (camera.y - hh < 0 || camera.y + hh > WORLD.h ||
        camera.x - hw < -1600 || camera.x + hw > WORLD.w + 1600) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.save();
    camera.apply(ctx);
    drawBackdrop(ctx);
    for (let i = 0; i < MONITOR_LIST.length; i++) {
      const m = MONITOR_LIST[i];
      drawPool(ctx, m, screenPower[m.phos.id]);
    }
  }

  if (!camStill || livePlant) {
    if (run.placed) {
      const c = plantCrop();
      if (c.sw > 0 && c.sh > 0) {
        ctx.imageSmoothingEnabled = camera.zoom < .95;
        ctx.save();
        ctx.drawImage(plantBase.c, c.sx, c.sy, c.sw, c.sh, c.dx, c.dy, c.sw, c.sh);
        if (run.glowDirty) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = .85;
          ctx.drawImage(plantGlow.c, c.sx, c.sy, c.sw, c.sh, c.dx, c.dy, c.sw, c.sh);
        }
        ctx.restore();
        ctx.imageSmoothingEnabled = false;
      }
    }
    drawDust(t, false);
    screenGlassCached = camStill;
    for (let i = 0; i < MONITOR_LIST.length; i++) {
      const m = MONITOR_LIST[i], pw = screenPower[m.phos.id];
      drawMonitorShell(ctx, m, pw);
      drawMonitorScreen(m, pw, t, false, camStill);
    }
    drawEmergence(ctx, false);
    ctx.restore();
    drawVignette(ctx);
  } else {
    screenGlassCached = true;
    drawDust(t, true);
    for (let i = 0; i < MONITOR_LIST.length; i++) {
      const m = MONITOR_LIST[i];
      drawMonitorScreen(m, screenPower[m.phos.id], t, true, true);
    }
    ctx.restore();
  }
  if (ui.machineCardAt && t >= ui.machineCardAt) {
    ui.machineCardAt = 0;
    openMachineCard();
  }
  drawHUD(t);
  drawCard(t);
  drawCursor();
}

// One outstanding frame or deadline. Dust and the intro arrows decorate a paint;
// they never request one. Input preempts a deadline and coalesces into a frame.
function wake() {
  if (timerId !== null) { clearTimeout(timerId); timerId = null; }
  if (frameId === null && !document.hidden) frameId = requestAnimationFrame(frame);
}
function frame() {
  frameId = null;
  if (document.hidden) return;
  frameBody();
  if (camera.anim || run.active || run.glowDirty || screenPower.p1 < 1 ||
      (work.phase !== 'idle' && work.phase !== 'wait')) {
    wake();
    return;
  }
  if (work.phase === 'wait') nextPaint = Math.min(nextPaint, work.startAt);
  if (ui.machineCardAt) nextPaint = Math.min(nextPaint, ui.machineCardAt);
  if (frameId === null && nextPaint < Infinity) {
    timerId = setTimeout(wake, Math.max(0, Math.ceil((nextPaint - now()) * 1000)));
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenAt ??= performance.now();
    if (frameId !== null) cancelAnimationFrame(frameId);
    if (timerId !== null) clearTimeout(timerId);
    frameId = timerId = null;
    if (ac) ac.suspend();
  } else {
    if (hiddenAt !== null) hiddenMs += performance.now() - hiddenAt;
    hiddenAt = null;
    if (voices) ac.resume();
    wake();
  }
});

window.__P = { camera, run, program, ui, trace, MONITORS, p3Origin, screenPower, startLesson, startFree, execute, showCard, dismissCard, editor, PRESETS, loadProgram, cycleField, work, WORK_MS, beginLive,
  get derivCache() { return derivCache; },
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
})();

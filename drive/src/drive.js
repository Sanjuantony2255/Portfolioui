/*
 * Sanju Antony — Drive mode (Three.js)
 *
 * Source file. The page loads the bundled, minified copy: ../assets/js/drive.min.js
 * Rebuild after editing (from the repository root):
 *   npm install three esbuild
 *   npx esbuild drive/src/drive.js --bundle --minify --format=iife --target=es2020 --outfile=drive/assets/js/drive.min.js
 *
 * How it works:
 *   - The page scroll is the throttle. Each .stop section is a parking spot on the road;
 *     the .gap blocks between them are stretches of road. Scrolling through a gap drives
 *     the car to the next billboard; scrolling back reverses it.
 *   - Everything (road, car, trees, billboards, sky) is built in code: no model files.
 *   - The wing mirrors are real mirrors: each frame the scene is drawn from the viewer's eye
 *     reflected in the mirror glass, through a frustum fitted to the glass (see renderWingMirror).
 *     They belong to the outside view: inside the car only the interior rear mirror is shown.
 *   - Without WebGL the page is still a normal scrolling profile (html.no-webgl).
 */
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Fog,
  Frustum,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeGrade, pbr, surface } from '../../world/src/look.js';

const root = document.documentElement;
root.classList.add('js');

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = MathUtils.clamp;
const lerp = MathUtils.lerp;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const LOW = coarse || window.innerWidth <= 900 || (navigator.hardwareConcurrency || 8) <= 4;

const PALETTE = {
  // Brand colours (billboards, UI accents)
  ember: '#ff7a45',
  rose: '#ff3d8b',
  violet: '#7c5cff',
  cyan: '#7fe7ff',
  // A clear, moonlit Kerala night: deep blue zenith, faint warm town glow on the horizon
  skyTop: '#01030a',
  skyMid: '#081329',
  horizon: '#1b2639',
  glow: '#b4673d',
  fog: '#1b2639', // same as the horizon, so distant ground melts into the sky
};

/* What each billboard says, in stop order (matches the .stop sections) */
const BOARDS = [
  { icon: '\uf11e', kicker: 'START LINE', title: 'Sanju Antony', sub: 'Software Test Engineer · Full-Stack Developer', photo: true },
  { icon: '\uf007', kicker: 'STOP 01', title: 'About', sub: 'A tester who builds, a builder who tests' },
  { icon: '\uf0b1', kicker: 'STOP 02', title: 'Experience', sub: 'Kenland IT Solution · Technopark' },
  { icon: '\uf121', kicker: 'STOP 03', title: 'Skills', sub: 'React · Node.js · Selenium · Playwright' },
  { icon: '\uf19d', kicker: 'STOP 04', title: 'Education', sub: 'MCA · College of Engineering Chengannur' },
  { icon: '\uf5fd', kicker: 'STOP 05', title: 'Projects', sub: '18 builds and QA case studies' },
  { icon: '\uf559', kicker: 'STOP 06', title: 'Certificates', sub: 'Certificates and IDs' },
  { icon: '\uf0e0', kicker: 'FINISH', title: 'Contact', sub: "Let's connect" },
];

/* Highway directional signal boards along the route */
const SIGNAL_BOARDS = [
  'Changanassery',
  'Marth Mariam Immaculate Conception Shrine Basilica Parel Changanacherry',
  'Good Shepherd Thengana',
  'St Peters HSS',
  'Kristu Jyoti College of Management and Technology (Autonomous)(KCMT)',
  'Chengannur',
  'College of Engineering Chengannur(CEC)',
  'Kottayam',
  'Ernakulam',
  'Kakkanad',
  'Infopark',
  'Thiruvananthapuram',
  'Kazhakkoottam',
  'Technopark',
];

/* ==========================================================================
   1. Page UI (works with or without WebGL)
   ========================================================================== */
const stopEls = $$('.stop');
const S = stopEls.length;
const tripEl = $('.trip');
const tripLinks = $$('.trip-stops a');
const speedEl = $('.speed');
const speedo = $('.speedo');
const gearEl = $('.gear');
const tourBtn = $('.tour-btn');
const nextBtn = $('.next-btn');
const hornBtn = $('.horn-btn');
const lightsBtn = $('.lights-btn');
const indicatorBtn = $('.indicator-btn');
const viewBtn = $('.view-btn');
const arrowBtns = $$('.arrow-btn');

tripLinks.forEach((a, i) => a.parentElement.style.setProperty('--at', S > 1 ? i / (S - 1) : 0));

/* A probe for the CSS "vh" unit, which stays put while mobile URL bars slide */
const probe = document.createElement('div');
probe.style.cssText = 'position:absolute;top:0;left:0;width:0;height:100vh;visibility:hidden;pointer-events:none';
document.body.appendChild(probe);

let vh = window.innerHeight;
let maxScroll = 1;
let tops = [];
let park = []; // [from, to] scroll range where the car waits at each stop

function measure() {
  vh = probe.offsetHeight || window.innerHeight;
  maxScroll = Math.max(1, root.scrollHeight - window.innerHeight);
  tops = stopEls.map((el) => el.getBoundingClientRect().top + window.scrollY);
  park = [];
  let prev = 0;
  for (let i = 0; i < S; i++) {
    const h = stopEls[i].offsetHeight;
    let a = i === 0 ? 0 : tops[i] - vh * 0.55;
    let l = i === 0 ? vh * 0.06 : i === S - 1 ? maxScroll : tops[i] + h - vh * 0.45;
    a = Math.max(a, prev);
    l = Math.max(l, a);
    park.push([a, l]);
    prev = l;
  }
}

/* Scroll position -> continuous stop index (2.5 = halfway from stop 2 to stop 3) */
function stopProgress(y) {
  for (let i = 0; i < S; i++) {
    const [a, l] = park[i];
    if (y < a && i > 0) {
      const pl = park[i - 1][1];
      const f = clamp((y - pl) / Math.max(1, a - pl), 0, 1);
      return i - 1 + easeInOut(f);
    }
    if (y <= l) return i;
  }
  return S - 1;
}

/* Animated scrolling: drive to a stop, and the auto tour */
let anim = null;
let touring = false;
let tourY = 0;

function scrollToY(y, dur) {
  anim = { from: window.scrollY, to: clamp(y, 0, maxScroll), t: 0, dur };
}

function stopTarget(i) {
  return i === 0 ? 0 : Math.min(maxScroll, tops[i]);
}

function driveTo(i) {
  i = clamp(i, 0, S - 1);
  const to = stopTarget(i);
  if (reduceMotion) {
    window.scrollTo(0, to);
    return;
  }
  const dist = Math.abs(to - window.scrollY);
  scrollToY(to, clamp(dist / (vh * 0.85), 0.9, 4.5));
}

function setTour(on) {
  touring = on;
  tourY = window.scrollY;
  if (on) anim = null;
  if (!tourBtn) return;
  tourBtn.setAttribute('aria-pressed', String(on));
  tourBtn.innerHTML = on
    ? '<i class="fas fa-pause"></i><span>Pause tour</span>'
    : '<i class="fas fa-play"></i><span>Auto tour</span>';
}

function cancelAuto() {
  if (touring) setTour(false);
  anim = null;
}

let carS = 0; // where the car is, as a continuous stop index

function currentStop() {
  return clamp(Math.floor(carS + 0.25), 0, S - 1);
}

window.addEventListener('wheel', cancelAuto, { passive: true });
window.addEventListener('touchmove', cancelAuto, { passive: true });
/* Manual arrow driving & steering state */
const driveInput = { up: false, down: false, left: false, right: false };
let arrowScrollVel = 0;

function setArrowState(dir, on) {
  if (!(dir in driveInput)) return;
  driveInput[dir] = on;
  if (on && (dir === 'up' || dir === 'down')) cancelAuto();
  arrowBtns.forEach((b) => {
    if (b.dataset.drive === dir) b.classList.toggle('is-active', on);
  });
}

function clearArrows() {
  ['up', 'down', 'left', 'right'].forEach((d) => setArrowState(d, false));
}

window.addEventListener('blur', clearArrows);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearArrows();
});

window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === 'arrowup') {
    e.preventDefault();
    setArrowState('up', true);
    return;
  }
  if (k === 'arrowdown') {
    e.preventDefault();
    setArrowState('down', true);
    return;
  }
  if (k === 'arrowleft') {
    e.preventDefault();
    setArrowState('left', true);
    return;
  }
  if (k === 'arrowright') {
    e.preventDefault();
    setArrowState('right', true);
    return;
  }
  if (['pagedown', 'pageup', ' ', 'home', 'end'].includes(k)) cancelAuto();
  if (k === 'h') horn();
  else if (k === 'l') toggleLights();
  else if (k === 'i') toggleIndicators();
  else if (k === 'v') toggleView();
  else if (k === 'n') {
    cancelAuto();
    driveTo(currentStop() + 1);
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'arrowup') setArrowState('up', false);
  else if (k === 'arrowdown') setArrowState('down', false);
  else if (k === 'arrowleft') setArrowState('left', false);
  else if (k === 'arrowright') setArrowState('right', false);
});

arrowBtns.forEach((btn) => {
  const dir = btn.dataset.drive;
  const press = (e) => {
    e.preventDefault();
    if (btn.setPointerCapture && e.pointerId !== undefined) {
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
    }
    setArrowState(dir, true);
  };
  const release = (e) => {
    if (e && btn.releasePointerCapture && e.pointerId !== undefined) {
      try { btn.releasePointerCapture(e.pointerId); } catch (err) { /* optional */ }
    }
    setArrowState(dir, false);
  };
  btn.addEventListener('pointerdown', press);
  btn.addEventListener('pointerup', release);
  btn.addEventListener('pointercancel', release);
  btn.addEventListener('lostpointercapture', () => setArrowState(dir, false));
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
});

/* In-page links to a stop drive there instead of jumping */
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a) return;
  const target = document.getElementById(a.getAttribute('href').slice(1));
  const i = stopEls.indexOf(target);
  if (i < 0) return;
  e.preventDefault();
  cancelAuto();
  driveTo(i);
  history.replaceState(null, '', '#' + target.id);
});

tourBtn && tourBtn.addEventListener('click', () => setTour(!touring));
nextBtn && nextBtn.addEventListener('click', () => {
  cancelAuto();
  driveTo(currentStop() + 1);
});
hornBtn && hornBtn.addEventListener('click', () => horn());
lightsBtn && lightsBtn.addEventListener('click', () => toggleLights());
indicatorBtn && indicatorBtn.addEventListener('click', () => toggleIndicators());
viewBtn && viewBtn.addEventListener('click', () => toggleView());
$$('.start-tour').forEach((b) => b.addEventListener('click', () => setTour(true)));

/* Project filters */
(function initFilters() {
  const buttons = $$('.filter');
  const projects = $$('.project');
  buttons.forEach((btn) =>
    btn.addEventListener('click', () => {
      const f = btn.dataset.filter;
      buttons.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      projects.forEach((p) => p.classList.toggle('is-hidden', f !== 'all' && p.dataset.category !== f));
      measure();
    })
  );
})();

/* Certificate viewer */
(function initLightbox() {
  const dlg = $('.lightbox');
  if (!dlg) return;
  const img = $('img', dlg);
  const cap = $('figcaption', dlg);
  const close = () => (dlg.close ? dlg.close() : dlg.removeAttribute('open'));
  $$('.cert').forEach((c) =>
    c.addEventListener('click', () => {
      img.src = c.dataset.full;
      img.alt = c.dataset.title || '';
      cap.textContent = c.dataset.title || '';
      if (dlg.showModal) dlg.showModal();
      else dlg.setAttribute('open', '');
    })
  );
  $('.lightbox-close', dlg).addEventListener('click', close);
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) close();
  });
})();

/* Cards fade in as they come near */
(function initReveal() {
  if (!('IntersectionObserver' in window)) {
    stopEls.forEach((s) => s.classList.add('is-near'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.closest('.stop').classList.add('is-near');
          io.unobserve(en.target);
        }
      }),
    { rootMargin: '0px 0px -6% 0px' }
  );
  stopEls.forEach((s) => {
    const card = $('.card', s);
    if (card) io.observe(card);
  });
})();

/* Horn: a short two-tone beep made with WebAudio (no sound file) */
let actx = null;
let flash = 0;
function horn() {
  flash = 0.45;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime;
    const gain = actx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    gain.gain.setValueAtTime(0.16, t + 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    const filter = actx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1700;
    [415, 523].forEach((f) => {
      const o = actx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(filter);
      o.start(t);
      o.stop(t + 0.48);
    });
    filter.connect(gain).connect(actx.destination);
  } catch (err) {
    /* audio is optional */
  }
}

let lightsOn = true;
function toggleLights() {
  lightsOn = !lightsOn;
  lightsBtn && lightsBtn.setAttribute('aria-pressed', String(lightsOn));
  if (scene3d) scene3d.setLights(lightsOn);
}

let indicatorsOn = false;
function toggleIndicators() {
  indicatorsOn = !indicatorsOn;
  indicatorBtn && indicatorBtn.setAttribute('aria-pressed', String(indicatorsOn));
  indicatorBtn && indicatorBtn.classList.toggle('is-blinking', indicatorsOn);
}

let insideView = false;
function toggleView() {
  insideView = !insideView;
  if (viewBtn) {
    viewBtn.setAttribute('aria-pressed', String(insideView));
    viewBtn.classList.toggle('is-active', insideView);
    viewBtn.title = insideView ? 'Exit car view (V)' : 'Drive inside car (V)';
    viewBtn.setAttribute('aria-label', insideView ? 'Exit car view' : 'Drive inside car');
  }
  if (scene3d) scene3d.setInsideView(insideView);
}

/* Dashboard readouts */
let shownSpeed = -1;
let shownGear = '';
let shownCurrent = -2;
function updateHud(kmh, gear) {
  const v = Math.round(kmh);
  if (v !== shownSpeed && speedEl) {
    shownSpeed = v;
    speedEl.textContent = String(v);
    speedo && speedo.style.setProperty('--speed', String(Math.min(1, v / 220)));
  }
  if (gear !== shownGear && gearEl) {
    shownGear = gear;
    gearEl.textContent = gear;
  }
  const trip = S > 1 ? clamp(carS / (S - 1), 0, 1) : 0;
  tripEl && tripEl.style.setProperty('--trip', trip.toFixed(4));
  const near = Math.round(carS);
  const cur = Math.abs(carS - near) < 0.12 ? near : -1;
  if (cur !== shownCurrent) {
    shownCurrent = cur;
    tripLinks.forEach((a, i) => {
      a.classList.toggle('is-current', i === cur);
      if (i === cur) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
  }
  tripLinks.forEach((a, i) => a.classList.toggle('is-passed', i < carS - 0.12));
}

/* ==========================================================================
   2. The 3D scene
   ========================================================================== */
let scene3d = null;

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function texFrom(c, srgb = true) {
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* A rounded rectangle centred on the origin, for extrusions and flat shapes */
function roundedRectShape(w, h, r) {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/* Blurred dark footprint for the car's contact shadow. The blur uses shadowBlur (drawn from
   off-canvas) rather than ctx.filter, so it also works in older Safari. */
function contactShadowTexture() {
  const W = 128;
  const H = 256;
  const c = canvas2d(W, H);
  const ctx = c.getContext('2d');
  const off = 1000;
  const blob = (x, y, w, h, r, blur, alpha) => {
    ctx.save();
    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = off;
    ctx.fillStyle = '#000';
    roundRect(ctx, x - off, y, w, h, r);
    ctx.fill();
    ctx.restore();
  };
  blob(26, 34, W - 52, H - 68, 26, 26, 0.75); // body footprint
  // Tyre patches under the axles (z = ±1.36, x = ±0.97 on the 3.3 × 6.2 plane)
  [[16, 50], [W - 38, 50], [16, H - 94], [W - 38, H - 94]].forEach(([x, y]) => blob(x, y, 22, 44, 8, 8, 0.85));
  return texFrom(c);
}

/* Outline of the on-screen rear mirror in a 0..1 square (UVs = coordinates), drawn about 3:1 */
function rearInsetGeometry() {
  const rx = 0.07;
  const ry = 0.21;
  const s = new Shape();
  s.moveTo(rx, 0);
  s.lineTo(1 - rx, 0);
  s.quadraticCurveTo(1, 0, 1, ry);
  s.lineTo(1, 1 - ry);
  s.quadraticCurveTo(1, 1, 1 - rx, 1);
  s.lineTo(rx, 1);
  s.quadraticCurveTo(0, 1, 0, 1 - ry);
  s.lineTo(0, ry);
  s.quadraticCurveTo(0, 0, rx, 0);
  return new ShapeGeometry(s, 8);
}

/* Coconut palm crown: arching fronds, each a strip folded along its rib, plus a few young
   fronds pointing up. Origin = top of the trunk. */
function palmCrownGeometry() {
  const pos = [];
  const idx = [];
  const rnd = mulberry32(31);
  const N = 12;
  const SEG = 6;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2 + (rnd() - 0.5) * 0.4;
    const young = k % 4 === 0;
    const len = young ? 2.5 + rnd() * 0.6 : 3.4 + rnd() * 1.2;
    const lift = young ? 1.7 : 0.8 + rnd() * 0.5;
    const droop = young ? 0.9 : 2.2 + rnd() * 1.2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG;
      const r = len * s;
      const y = lift * s - droop * s * s;
      const w = (0.08 + 0.62 * Math.sin(Math.PI * Math.min(1, s * 1.1))) * (1 - 0.4 * s);
      const fold = w * 0.45;
      const px = dx * r;
      const pz = dz * r;
      pos.push(px - dz * w, y - fold, pz + dx * w, px, y, pz, px + dz * w, y - fold, pz - dx * w);
      if (i < SEG) {
        const o = base + i * 3;
        idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* Broadleaf canopy (mango / jackfruit): a few lumpy blobs merged into one irregular crown */
function broadleafCrownGeometry() {
  const blobs = [
    [0, 4.7, 0, 2.5],
    [1.4, 4.2, 0.6, 1.7],
    [-1.2, 4.3, -0.7, 1.8],
    [0.2, 5.7, -0.3, 1.6],
  ];
  const pos = [];
  blobs.forEach(([ox, oy, oz, r]) => {
    const ico = new IcosahedronGeometry(r, 1);
    const p = ico.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const y = p.getY(i);
      const z = p.getZ(i);
      // Lumps depend only on position, so shared corners stay welded
      const n = 1 + 0.16 * Math.sin(x * 2.1 + z * 1.3) * Math.cos(y * 1.7 + x);
      pos.push(ox + x * n, oy + y * n * 0.82, oz + z * n);
    }
    ico.dispose();
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/* Moon: a softly lit disc with darker maria and a faint halo */
function moonTexture() {
  const N = 256;
  const c = canvas2d(N, N);
  const ctx = c.getContext('2d');
  const halo = ctx.createRadialGradient(N / 2, N / 2, N * 0.12, N / 2, N / 2, N / 2);
  halo.addColorStop(0, 'rgba(220,228,255,0.35)');
  halo.addColorStop(0.35, 'rgba(180,195,240,0.1)');
  halo.addColorStop(1, 'rgba(160,180,230,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, N, N);
  const R = N * 0.14;
  const disc = ctx.createRadialGradient(N / 2 - R * 0.3, N / 2 - R * 0.3, R * 0.1, N / 2, N / 2, R);
  disc.addColorStop(0, '#fbfaf4');
  disc.addColorStop(1, '#d9dae0');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(N / 2, N / 2, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.clip();
  [[-0.35, -0.2, 0.32], [0.15, -0.35, 0.22], [0.3, 0.1, 0.28], [-0.1, 0.35, 0.2], [-0.45, 0.25, 0.14]].forEach(([mx, my, mr]) => {
    ctx.fillStyle = 'rgba(150,152,165,0.35)';
    ctx.beginPath();
    ctx.arc(N / 2 + mx * R, N / 2 + my * R, mr * R, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  return texFrom(c);
}

function radialTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,255,255,0.25)') {
  const c = canvas2d(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return texFrom(c);
}

/* Draw a soft blob that tiles: repeated across the edges so the texture wraps seamlessly */
function tiledBlob(ctx, N, x, y, r, inner) {
  for (const ox of [-N, 0, N]) {
    for (const oy of [-N, 0, N]) {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + r < 0 || cx - r > N || cy + r < 0 || cy - r > N) continue;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, inner);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }
}

/* Asphalt: aggregate grain, repair patches, tyre-polished wheel tracks, hairline cracks,
   white edge lines and a 3 m / 3 m dashed white centre line (Indian NH markings).
   Across = road width (9 m), down = 12 m of road. */
function roadTextures() {
  const W = 512;
  const H = 1024;
  const base = canvas2d(W, H);
  const glow = canvas2d(W, H);
  const b = base.getContext('2d');
  const g = glow.getContext('2d');
  const rnd = mulberry32(7);
  b.fillStyle = '#2b2b2f';
  b.fillRect(0, 0, W, H);
  // Tone variation and old repair patches
  for (let i = 0; i < 30; i++) {
    const dark = rnd() < 0.65;
    tiledBlob(b, H, rnd() * W, rnd() * H, 40 + rnd() * 110, dark ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.045)');
  }
  for (let i = 0; i < 4; i++) {
    b.fillStyle = 'rgba(14,14,16,0.35)';
    b.fillRect(60 + rnd() * (W - 200), rnd() * H, 60 + rnd() * 90, 40 + rnd() * 120);
  }
  // Aggregate grain
  for (let i = 0; i < 30000; i++) {
    const v = 26 + Math.floor(rnd() * 60);
    b.fillStyle = `rgba(${v},${v},${v + 4},${0.3 + rnd() * 0.55})`;
    const s = rnd() < 0.86 ? 1 : 2;
    b.fillRect(rnd() * W, rnd() * H, s, s);
  }
  // Darker, tyre-polished wheel tracks in both lanes
  [0.19, 0.32, 0.68, 0.81].forEach((u) => {
    const x = u * W;
    const tg = b.createLinearGradient(x - 28, 0, x + 28, 0);
    tg.addColorStop(0, 'rgba(0,0,0,0)');
    tg.addColorStop(0.5, 'rgba(0,0,0,0.2)');
    tg.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = tg;
    b.fillRect(x - 28, 0, 56, H);
  });
  // Hairline cracks
  b.strokeStyle = 'rgba(8,8,10,0.6)';
  b.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    let x = rnd() * W;
    let y = rnd() * H;
    b.beginPath();
    b.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += (rnd() - 0.5) * 36;
      y += rnd() * 34;
      b.lineTo(x, y);
    }
    b.stroke();
  }
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  // 9 m across 512 px (57 px per metre); 12 m down 1024 px (85 px per metre)
  const paint = (ctx, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(16, 0, 9, H); // edge lines, ~0.16 m wide
    ctx.fillRect(W - 25, 0, 9, H);
    ctx.fillRect(W / 2 - 5, 64, 10, 256); // centre dashes, 3 m long
    ctx.fillRect(W / 2 - 5, 576, 10, 256);
  };
  paint(b, '#e6e4dc');
  paint(g, '#4a4943');
  // Worn paint: grit and tyre marks over the lines
  for (let i = 0; i < 9000; i++) {
    b.fillStyle = `rgba(40,40,44,${0.25 + rnd() * 0.5})`;
    b.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  return { map: texFrom(base), emissiveMap: texFrom(glow), bumpMap: texFrom(base, false) };
}

/* Kerala roadside ground: dark grass with patches of bare red earth (tiles seamlessly) */
function groundTexture() {
  const N = 256;
  const c = canvas2d(N, N);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(99);
  ctx.fillStyle = '#1e2b17';
  ctx.fillRect(0, 0, N, N);
  const tints = ['rgba(46,64,30,0.55)', 'rgba(24,36,16,0.6)', 'rgba(58,70,36,0.4)', 'rgba(70,46,30,0.38)', 'rgba(36,48,24,0.5)'];
  for (let i = 0; i < 90; i++) tiledBlob(ctx, N, rnd() * N, rnd() * N, 12 + rnd() * 46, tints[Math.floor(rnd() * tints.length)]);
  for (let i = 0; i < 7000; i++) {
    const light = rnd() < 0.5;
    ctx.fillStyle = light ? `rgba(92,118,62,${0.2 + rnd() * 0.3})` : `rgba(10,16,8,${0.25 + rnd() * 0.35})`;
    ctx.fillRect(rnd() * N, rnd() * N, 1, 1 + rnd() * 2.5);
  }
  const t = texFrom(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/* Laterite gravel shoulder: the red-brown verge along Kerala roads */
function shoulderTexture() {
  const N = 256;
  const c = canvas2d(N, N);
  const ctx = c.getContext('2d');
  const rnd = mulberry32(57);
  ctx.fillStyle = '#4a3326';
  ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 40; i++) tiledBlob(ctx, N, rnd() * N, rnd() * N, 14 + rnd() * 40, rnd() < 0.5 ? 'rgba(20,14,10,0.35)' : 'rgba(120,80,55,0.25)');
  for (let i = 0; i < 9000; i++) {
    const v = rnd();
    ctx.fillStyle = v < 0.5 ? `rgba(150,110,82,${0.25 + rnd() * 0.4})` : `rgba(28,20,16,${0.3 + rnd() * 0.4})`;
    const s = rnd() < 0.8 ? 1 : 2;
    ctx.fillRect(rnd() * N, rnd() * N, s, s);
  }
  const t = texFrom(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

/* Tyre tread: chunky all-terrain blocks across the middle band, smooth sidewalls at the edges.
   u runs round the tyre, v across its profile (LatheGeometry UVs). */
function treadTexture() {
  const W = 512;
  const H = 64;
  const c = canvas2d(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1a1a1d';
  ctx.fillRect(0, 0, W, H);
  const blocks = 44;
  const bw = W / blocks;
  for (let i = 0; i < blocks; i++) {
    const x = i * bw;
    const stagger = i % 2 ? 2 : -2;
    // Tread band sits at v 0.33-0.67 of the lathe profile (pixels ~21-43)
    ctx.fillStyle = '#2d2d32';
    ctx.fillRect(x + 1.5, 21 + stagger, bw - 3, 9);
    ctx.fillRect(x + 1.5, 34 - stagger, bw - 3, 9);
    // Shoulder lugs
    ctx.fillStyle = '#25252a';
    ctx.fillRect(x + 2, 14, bw * 0.6, 5);
    ctx.fillRect(x + bw * 0.3, 45, bw * 0.6, 5);
  }
  ctx.fillStyle = '#141416';
  ctx.fillRect(0, 0, W, 10);
  ctx.fillRect(0, H - 10, W, 10);
  return texFrom(c);
}

function drawBoard(c, b, photo) {
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#150f2e');
  bg.addColorStop(1, '#2b0f30');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, PALETTE.ember);
  grad.addColorStop(0.5, PALETTE.rose);
  grad.addColorStop(1, PALETTE.violet);
  ctx.lineWidth = 16;
  ctx.strokeStyle = grad;
  roundRect(ctx, 12, 12, W - 24, H - 24, 30);
  ctx.stroke();

  // Emblem: photo for the start board, an icon for the rest
  const cx = 205;
  const cy = H / 2;
  const r = 128;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.closePath();
  if (photo && photo.complete && photo.naturalWidth) {
    ctx.clip();
    const s = Math.max((r * 2) / photo.naturalWidth, (r * 2) / photo.naturalHeight);
    const w = photo.naturalWidth * s;
    const h = photo.naturalHeight * s;
    ctx.drawImage(photo, cx - w / 2, cy - h / 2, w, h);
  } else {
    const disc = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    disc.addColorStop(0, PALETTE.ember);
    disc.addColorStop(0.5, PALETTE.rose);
    disc.addColorStop(1, PALETTE.violet);
    ctx.fillStyle = disc;
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 112px "Font Awesome 5 Free"';
    ctx.fillText(b.icon, cx, cy + 4);
  }
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.stroke();

  // Text
  const tx = 380;
  const maxW = W - tx - 50;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = '500 34px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(b.kicker, tx, 168);
  let size = 108;
  do {
    ctx.font = `700 ${size}px "Space Grotesk", system-ui, sans-serif`;
    size -= 4;
  } while (ctx.measureText(b.title).width > maxW && size > 48);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(b.title, tx - 4, 290);
  ctx.fillStyle = '#cfc8f0';
  let sub = 34;
  do {
    ctx.font = `500 ${sub}px "Inter", system-ui, sans-serif`;
    sub -= 2;
  } while (ctx.measureText(b.sub).width > maxW && sub > 20);
  ctx.fillText(b.sub, tx, 360);
  ctx.fillStyle = PALETTE.rose;
  ctx.font = '700 40px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('›››', W - 120, H - 52);
}

function wrapSignText(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawSignalBoard(c, label, index, total) {
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;

  // Classic Indian / Kerala NH reflective green signboard
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#0f7a44');
  bg.addColorStop(1, '#08522d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle sheen across the top half
  const sheen = ctx.createLinearGradient(0, 0, W, H * 0.6);
  sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // Outer crisp white highway border
  ctx.strokeStyle = '#f4f8f5';
  ctx.lineWidth = 14;
  roundRect(ctx, 18, 18, W - 36, H - 36, 28);
  ctx.stroke();

  // Header row: milestone pill + directional arrow
  const tag = `STOP ${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, 52, 46, 250, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#e7ffef';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 28px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(tag, 74, 73);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe082';
  ctx.font = '700 26px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('KERALA ROUTE', W - 56, 73);

  // Divider line
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(52, 118);
  ctx.lineTo(W - 52, 118);
  ctx.stroke();

  // Upward directional arrow badge on the left
  const ax = 104;
  const ay = 285;
  ctx.fillStyle = '#f4f8f5';
  ctx.beginPath();
  ctx.moveTo(ax, ay - 82);
  ctx.lineTo(ax + 44, ay - 26);
  ctx.lineTo(ax + 16, ay - 26);
  ctx.lineTo(ax + 16, ay + 78);
  ctx.lineTo(ax - 16, ay + 78);
  ctx.lineTo(ax - 16, ay - 26);
  ctx.lineTo(ax - 44, ay - 26);
  ctx.closePath();
  ctx.fill();

  // Destination title (auto-sized & wrapped so long names fit cleanly)
  const textX = 186;
  const maxW = W - textX - 54;
  const areaTop = 148;
  const areaH = 290;
  let fontSize = 86;
  let lines = [label];
  while (fontSize >= 38) {
    ctx.font = `700 ${fontSize}px "Space Grotesk", system-ui, sans-serif`;
    lines = wrapSignText(ctx, label, maxW);
    const lineH = fontSize * 1.18;
    const tooWide = lines.some((ln) => ctx.measureText(ln).width > maxW);
    if (!tooWide && lines.length <= 3 && lines.length * lineH <= areaH) break;
    fontSize -= 4;
  }
  const lineH = fontSize * 1.18;
  const startY = areaTop + (areaH - lines.length * lineH) / 2 + lineH / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  lines.forEach((ln, li) => {
    ctx.fillText(ln, textX, startY + li * lineH);
  });

  // Subtle bottom km/route accent
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '500 24px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'right';
  const nextHint = index < total - 1 ? 'AHEAD ››' : 'DESTINATION ★';
  ctx.fillText(nextHint, W - 54, H - 52);
}

function drawBanner(c, text, checkered) {
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  if (checkered) {
    const s = H / 2;
    for (let x = 0; x < W; x += s) {
      for (let y = 0; y < H; y += s) {
        ctx.fillStyle = ((x + y) / s) % 2 === 0 ? '#f4f1ff' : '#111018';
        ctx.fillRect(x, y, s, s);
      }
    }
    ctx.fillStyle = 'rgba(10,8,20,0.82)';
    roundRect(ctx, W / 2 - 300, 14, 600, H - 28, 18);
    ctx.fill();
  } else {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, PALETTE.ember);
    g.addColorStop(0.5, PALETTE.rose);
    g.addColorStop(1, PALETTE.violet);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 66px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(text, W / 2, H / 2 + 3);
}

function drawPlate(c) {
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8f8f5';
  roundRect(ctx, 2, 2, c.width - 4, c.height - 4, 8);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#14151a';
  ctx.stroke();
  ctx.fillStyle = '#111318';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('SANJU', c.width / 2, c.height / 2 + 2);
}

function drawOctaDiscCanvas() {
  const c = canvas2d(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(54, 48, 8, 64, 64, 60);
  grad.addColorStop(0, '#c8ccd4');
  grad.addColorStop(0.65, '#868b96');
  grad.addColorStop(1, '#585c66');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1c1d22';
  ctx.stroke();
  // Encircled gloss-black diamond (signature Defender OCTA emblem)
  ctx.strokeStyle = '#101216';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(64, 64, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#0c0d11';
  ctx.beginPath();
  ctx.moveTo(64, 30);
  ctx.lineTo(94, 64);
  ctx.lineTo(64, 98);
  ctx.lineTo(34, 64);
  ctx.closePath();
  ctx.fill();
  // Subtle machined highlight edge
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  return c;
}

function drawSpareCoverCanvas() {
  const c = canvas2d(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#16181e';
  ctx.fillRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(110, 96, 12, 128, 128, 126);
  g.addColorStop(0, '#2a2e36');
  g.addColorStop(0.7, '#16181e');
  g.addColorStop(1, '#0e0f13');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  // Outer Phosphor Bronze ring
  ctx.strokeStyle = '#c97e42';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  // Upper OCTA diamond mark
  ctx.strokeStyle = '#d4d8e0';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(128, 72, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c97e42';
  ctx.beginPath();
  ctx.moveTo(128, 52);
  ctx.lineTo(146, 72);
  ctx.lineTo(128, 92);
  ctx.lineTo(110, 72);
  ctx.closePath();
  ctx.fill();
  // Subtle lower text
  ctx.fillStyle = '#e5e7ec';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('DEFENDER', 128, 194);
  ctx.fillStyle = '#c97e42';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('OCTA · 2025', 128, 218);
  return c;
}

function drawCarbonCanvas() {
  const c = canvas2d(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141519';
  ctx.fillRect(0, 0, 128, 128);
  const rnd = mulberry32(2025);
  for (let i = 0; i < 240; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    const w = 6 + rnd() * 14;
    const h = 3 + rnd() * 6;
    const shade = 20 + Math.floor(rnd() * 34);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rnd() * Math.PI);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  const t = texFrom(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

/* 2025 Land Rover Defender OCTA built from extruded side profiles and boxes.
   Faroe Green body, Narvik Black contrast roof, chopped-carbon accents,
   wide graphite arches, 33-inch tires, Style 1086 rims, Phosphor Bronze
   recovery eyes & brake calipers, quad satin-black exhausts, OCTA diamond
   emblems, Matrix LED DRLs, and working front/mirror/rear turn indicators.
   Local +Z is forward, local +X is the car's left side. */
function buildCar(envMap) {
  const car = new Group();
  const body = new Group();
  car.add(body);

  const carbonMap = drawCarbonCanvas();

  // Defender OCTA paint matching the uploaded photo: pale sage-champagne metallic with white contrast roof
  const paint = new MeshPhysicalMaterial({
    color: '#c2c8b2',
    metalness: 0.44,
    roughness: 0.28,
    clearcoat: 0.86,
    clearcoatRoughness: 0.14,
    envMap,
    envMapIntensity: 0.95,
  });
  const roofPaint = new MeshPhysicalMaterial({
    color: '#f2f4f7',
    metalness: 0.12,
    roughness: 0.2,
    clearcoat: 0.92,
    clearcoatRoughness: 0.1,
    envMap,
    envMapIntensity: 0.85,
  });
  const carbon = new MeshPhysicalMaterial({
    map: carbonMap,
    color: '#d4d8df',
    metalness: 0.32,
    roughness: 0.38,
    clearcoat: 0.55,
    envMap,
    envMapIntensity: 0.65,
  });
  const glass = new MeshPhysicalMaterial({
    color: '#080b14',
    metalness: 0.35,
    roughness: 0.05,
    envMap,
    envMapIntensity: 1.35,
    side: DoubleSide,
  });
  const graphite = new MeshStandardMaterial({ color: '#1b1d23', roughness: 0.74, metalness: 0.26, envMap, envMapIntensity: 0.45 });
  const glossBlack = new MeshStandardMaterial({ color: '#0d0e12', roughness: 0.28, metalness: 0.5, envMap, envMapIntensity: 0.7 });
  const metal = new MeshStandardMaterial({ color: '#2b2d36', roughness: 0.42, metalness: 0.78, envMap, envMapIntensity: 0.7 });
  const exhaustInner = new MeshBasicMaterial({ color: '#050507' });
  // PBR detail: flakes and light dust in the paint, brushed metal, grained plastic
  surface(paint, 'paint', { bump: 1.4, size: 0.5 }); surface(roofPaint, 'paint', { size: 0.5 });
  surface(graphite, 'rubber', { bump: 0.6, size: 0.5 }); surface(metal, 'metal');
  const bronze = new MeshStandardMaterial({ color: '#c97e42', roughness: 0.32, metalness: 0.82, envMap, envMapIntensity: 0.9 });
  const treadMap = treadTexture();
  treadMap.anisotropy = 4;
  const rubber = new MeshStandardMaterial({ map: treadMap, color: '#d8d8d8', roughness: 0.93, metalness: 0, bumpMap: treadMap, bumpScale: 2.5 });
  surface(bronze, 'metal'); surface(rubber, 'rubber');
  const rimDark = new MeshStandardMaterial({ color: '#c4cbd6', metalness: 0.88, roughness: 0.24, envMap, envMapIntensity: 1.0 });
  const rimBright = new MeshStandardMaterial({ color: '#eef2f7', metalness: 0.94, roughness: 0.16, envMap, envMapIntensity: 1.05 });
  surface(rimDark, 'metal', { size: 0.4 }); surface(rimBright, 'metal', { bump: 0.5, size: 0.4 });
  const headMat = new MeshBasicMaterial({ color: '#eef7ff' });
  const drlMat = new MeshBasicMaterial({ color: '#d8f1ff' });
  const amberSideMat = new MeshBasicMaterial({ color: '#ff9624' });
  const tailMat = new MeshStandardMaterial({ color: '#2a0206', emissive: '#ff0010', emissiveIntensity: 0.6, roughness: 0.3 }); // kept low: ACES washes bright reds to pink
  const revMat = new MeshStandardMaterial({ color: '#1a1c22', emissive: '#eef6ff', emissiveIntensity: 0 });
  const neonMat = new MeshBasicMaterial({ color: PALETTE.cyan });

  // Separate material instances for left (+X) & right (-X) turn indicators
  const indLeftMat = new MeshStandardMaterial({ color: '#3b2204', emissive: '#ff9e1a', emissiveIntensity: 0, roughness: 0.35 });
  const indRightMat = new MeshStandardMaterial({ color: '#3b2204', emissive: '#ff9e1a', emissiveIntensity: 0, roughness: 0.35 });
  const indLeftSprites = [];
  const indRightSprites = [];
  const indGlowTex = radialTexture('rgba(255,196,90,0.95)', 'rgba(255,130,20,0.38)');

  const extrudeSide = (shape, width, bevel, mat) => {
    const g = new ExtrudeGeometry(shape, {
      depth: width - bevel * 2,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.8,
      bevelSegments: 3,
      curveSegments: 22,
    });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    g.rotateY(-Math.PI / 2);
    const m = new Mesh(g, mat);
    body.add(m);
    return m;
  };
  const addBox = (w, h, d, mat, x, y, z, parent = body) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const addIndicatorLamp = (w, h, d, x, y, z, side, spriteScale = 0.52, parent = body) => {
    const isLeft = side > 0;
    const mat = isLeft ? indLeftMat : indRightMat;
    const lamp = addBox(w, h, d, mat, x, y, z, parent);
    const sp = new Sprite(
      new SpriteMaterial({
        map: indGlowTex,
        color: '#ff9f22',
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      })
    );
    sp.position.set(x + (Math.sign(x) || side) * 0.04, y, z + (z >= 0 ? 0.06 : -0.06));
    sp.scale.setScalar(spriteScale);
    parent.add(sp);
    if (isLeft) indLeftSprites.push(sp);
    else indRightSprites.push(sp);
    return lamp;
  };

  // Wider & taller 2025 Defender OCTA proportions (+28mm lift, +68mm track, 33-inch tires)
  const WHEEL_R = 0.51;
  const AXLE = 1.36; // half wheelbase
  const BOTTOM = 0.62; // elevated OCTA ground clearance
  const ARCH_R = 0.72;
  const a0 = Math.asin((BOTTOM - WHEEL_R) / ARCH_R);

  // Lower body: muscular wide sides, sculpted nose, flat bonnet, crisp square tail
  const s = new Shape();
  s.moveTo(-2.22, BOTTOM);
  s.absarc(-AXLE, WHEEL_R, ARCH_R, Math.PI - a0, a0, true);
  s.absarc(AXLE, WHEEL_R, ARCH_R, Math.PI - a0, a0, true);
  s.lineTo(2.24, BOTTOM);
  s.lineTo(2.29, 1.18);
  s.lineTo(2.19, 1.27);
  s.lineTo(0.98, 1.32);
  s.lineTo(-2.22, 1.32);
  s.lineTo(-2.22, BOTTOM);
  extrudeSide(s, 2.08, 0.07, paint);

  // Upper body (greenhouse): floating black pillars & Narvik Black contrast roof
  const c = new Shape();
  c.moveTo(1.02, 1.28);
  c.lineTo(0.84, 1.98);
  c.lineTo(-2.16, 1.98);
  c.lineTo(-2.18, 1.28);
  c.lineTo(1.02, 1.28);
  extrudeSide(c, 1.9, 0.055, paint);

  // Narvik Black gloss contrast roof & alpine skylight windows
  addBox(1.94, 0.08, 3.06, roofPaint, 0, 2.015, -0.64);
  [0.955, -0.955].forEach((x) => {
    for (let k = 0; k < 3; k++) addBox(0.02, 0.065, 0.44, glass, x * 1.004, 1.92, -0.52 - k * 0.54);
  });

  // Flush dark glass panes
  const pane = (w, h, x, y, z, ry, rx = 0) => {
    const m = new Mesh(new PlaneGeometry(w, h), glass);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0, 'YXZ');
    body.add(m);
    return m;
  };
  const tilt = Math.atan2(0.18, 0.7);
  const windshield = pane(1.66, 0.58, 0, 1.63, 1.002, 0, -tilt); // windscreen

  // Interior cockpit (visible when driving inside the car)
  const cockpit = new Group();
  cockpit.visible = false;
  // Subtle leather grain + contrast stitching texture for realistic dashboard cowl
  const dashGrainCnv = canvas2d(256, 256);
  const dgCtx = dashGrainCnv.getContext('2d');
  dgCtx.fillStyle = '#1b1e26';
  dgCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const gx = (i * 73) % 256;
    const gy = (i * 151) % 256;
    dgCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.09)';
    dgCtx.fillRect(gx, gy, 2, 2);
  }
  dgCtx.strokeStyle = 'rgba(212,148,90,0.45)';
  dgCtx.lineWidth = 2;
  dgCtx.setLineDash([7, 5]);
  dgCtx.beginPath();
  dgCtx.moveTo(0, 240);
  dgCtx.lineTo(256, 240);
  dgCtx.stroke();
  const dashGrainTex = texFrom(dashGrainCnv);
  dashGrainTex.wrapS = RepeatWrapping;
  dashGrainTex.wrapT = RepeatWrapping;
  dashGrainTex.repeat.set(4, 1);

  const dashMat = new MeshStandardMaterial({ color: '#13161c', roughness: 0.88, metalness: 0.1 });
  const dashLeather = new MeshStandardMaterial({ color: '#1f232c', map: dashGrainTex, roughness: 0.64, metalness: 0.1 });
  const dashTrim = new MeshStandardMaterial({ color: '#39404d', roughness: 0.36, metalness: 0.78, envMap, envMapIntensity: 0.85 });
  const ambientMat = new MeshBasicMaterial({ color: '#ff8a5b' });
  const ambientCyan = new MeshBasicMaterial({ color: '#6ee7ff' });

  // Sculpted Defender dashboard cowl, upper leather pad & passenger grab handle
  addBox(1.88, 0.24, 0.36, dashMat, 0, 1.32, 0.83, cockpit);
  addBox(1.86, 0.055, 0.32, dashLeather, 0, 1.43, 0.82, cockpit);
  addBox(1.84, 0.016, 0.02, ambientMat, 0, 1.395, 0.648, cockpit); // subtle ambient light strip
  // Centre console bridge running back from the dash
  addBox(0.36, 0.2, 0.56, dashMat, 0.02, 1.34, 0.56, cockpit);
  // Passenger side Defender horizontal grab handle + crisp "DEFENDER OCTA" nameplate
  addBox(0.56, 0.032, 0.035, dashTrim, 0.52, 1.38, 0.625, cockpit);
  const coPassCnv = canvas2d(384, 76);
  const cpCtx = coPassCnv.getContext('2d');
  cpCtx.fillStyle = '#10141c';
  cpCtx.fillRect(0, 0, 384, 76);
  cpCtx.strokeStyle = '#d4945a';
  cpCtx.lineWidth = 4;
  roundRect(cpCtx, 4, 4, 376, 68, 10);
  cpCtx.stroke();
  cpCtx.fillStyle = '#f8f5ef';
  cpCtx.textAlign = 'center';
  cpCtx.textBaseline = 'middle';
  cpCtx.font = '700 32px "Space Grotesk", system-ui, sans-serif';
  cpCtx.fillText('DEFENDER', 132, 39);
  cpCtx.fillStyle = '#e09b5c';
  cpCtx.font = '700 30px "JetBrains Mono", monospace';
  cpCtx.fillText('OCTA', 298, 39);
  const coPassTex = texFrom(coPassCnv);
  const coPassPlate = new Mesh(
    new PlaneGeometry(0.46, 0.092),
    new MeshBasicMaterial({ map: coPassTex, toneMapped: false })
  );
  coPassPlate.position.set(0.50, 1.462, 0.635);
  coPassPlate.rotation.y = Math.PI;
  cockpit.add(coPassPlate);

  // Subtle top-center "2025 DEFENDER OCTA" visor emblem right below the rearview mirror
  const visorNameCnv = canvas2d(320, 48);
  const vnCtx = visorNameCnv.getContext('2d');
  vnCtx.fillStyle = 'rgba(10,13,20,0.92)';
  roundRect(vnCtx, 2, 2, 316, 44, 10);
  vnCtx.fill();
  vnCtx.strokeStyle = 'rgba(212,148,90,0.85)';
  vnCtx.lineWidth = 2;
  vnCtx.stroke();
  vnCtx.textAlign = 'center';
  vnCtx.textBaseline = 'middle';
  vnCtx.font = '700 20px "Space Grotesk", system-ui, sans-serif';
  vnCtx.fillStyle = '#f5f2ec';
  vnCtx.fillText('2025 DEFENDER', 124, 25);
  vnCtx.fillStyle = '#e09b5c';
  vnCtx.font = '700 20px "JetBrains Mono", monospace';
  vnCtx.fillText('OCTA', 252, 25);
  const visorNamePlate = new Mesh(
    new PlaneGeometry(0.28, 0.042),
    new MeshBasicMaterial({ map: texFrom(visorNameCnv), transparent: true, toneMapped: false })
  );
  visorNamePlate.position.set(-0.02, 1.805, 0.742);
  visorNamePlate.rotation.y = Math.PI;
  // Recessed center & side air vents with realistic horizontal louvers
  [-0.72, 0.26, 0.72].forEach((vx) => {
    addBox(0.14, 0.06, 0.025, glossBlack, vx, 1.37, 0.645, cockpit);
    [-0.016, 0, 0.016].forEach((ly) => addBox(0.124, 0.005, 0.028, dashTrim, vx, 1.37 + ly, 0.642, cockpit));
    addBox(0.016, 0.014, 0.032, bronze, vx, 1.37, 0.638, cockpit); // tiny bronze vent thumbwheel
  });

  // Cabin shell seen from inside (the body panels are one-sided, so the cabin needs its own trim)
  const headlinerMat = new MeshStandardMaterial({ color: '#34353a', roughness: 0.97, metalness: 0 });
  surface(dashMat, 'rubber', { size: 0.4 }); surface(dashLeather, 'rubber', { size: 0.4 }); surface(dashTrim, 'metal', { size: 0.4 }); surface(headlinerMat, 'cloth');
  const doorCardMat = new MeshStandardMaterial({ color: '#202329', roughness: 0.7, metalness: 0.08 });
  surface(doorCardMat, 'rubber', { size: 0.4 });
  const speakerMat = new MeshStandardMaterial({ color: '#0e0f12', roughness: 0.6, metalness: 0.4 });
  addBox(1.86, 0.02, 2.95, headlinerMat, 0, 1.952, -0.62, cockpit); // suede headliner
  // Carpeted floor: covers the solid top of the lower body shell (its bevel reaches y ≈ 1.38)
  const carpet = addBox(1.84, 0.02, 2.9, surface(new MeshStandardMaterial({ color: '#141518', roughness: 1, metalness: 0 }), 'cloth'), 0, 1.392, -0.78, cockpit);
  // A-pillars run along the windscreen edges; trim panel ahead of each front door glass
  [0.885, -0.885].forEach((x) => {
    const pillar = new Mesh(new BoxGeometry(0.13, 0.64, 0.09), headlinerMat);
    pillar.position.set(x, 1.63, 0.99);
    pillar.rotation.x = -tilt;
    cockpit.add(pillar);
    addBox(0.03, 0.52, 0.2, headlinerMat, Math.sign(x) * 0.935, 1.66, 0.89, cockpit);
  });
  addBox(1.82, 0.06, 0.12, headlinerMat, 0, 1.93, 0.86, cockpit); // windscreen header rail
  addBox(0.16, 0.08, 0.12, dashMat, 0, 1.9, 0.82, cockpit); // ADAS camera / rain-sensor pod
  // Sun visors folded up against the headliner
  [0.44, -0.44].forEach((x) => {
    const visor = new Mesh(new BoxGeometry(0.6, 0.022, 0.19), headlinerMat);
    visor.position.set(x, 1.925, 0.74);
    visor.rotation.x = 0.12;
    cockpit.add(visor);
  });
  // Front door cards: window sill trim, armrest, pull handle, speaker grille
  [1, -1].forEach((side) => {
    addBox(0.04, 0.6, 0.92, doorCardMat, side * 0.935, 1.1, 0.34, cockpit);
    addBox(0.05, 0.022, 0.92, dashTrim, side * 0.925, 1.405, 0.34, cockpit);
    addBox(0.09, 0.05, 0.42, dashLeather, side * 0.885, 1.15, 0.22, cockpit);
    addBox(0.02, 0.03, 0.11, bronze, side * 0.912, 1.27, 0.56, cockpit);
    const spk = new Mesh(new CircleGeometry(0.075, 24), speakerMat);
    spk.position.set(side * 0.913, 0.95, 0.56);
    spk.rotation.y = -side * (Math.PI / 2);
    cockpit.add(spk);
  });
  // Interior rearview mirror at top center: a ClearSight-style camera mirror, as on the real
  // Defender, because the tailgate spare wheel blocks the view through the rear glass
  const mirrorUnit = new Group();
  cockpit.add(mirrorUnit);
  addBox(0.32, 0.095, 0.038, glossBlack, 0, 1.87, 0.76, mirrorUnit);
  addBox(0.024, 0.06, 0.024, glossBlack, 0, 1.915, 0.775, mirrorUnit);
  const mirrorRT = new WebGLRenderTarget(384, 128);
  mirrorRT.texture.colorSpace = SRGBColorSpace;
  mirrorRT.texture.repeat.x = -1; // mirror flip horizontally
  mirrorRT.texture.offset.x = 1;
  const mirrorScreen = new Mesh(
    new PlaneGeometry(0.298, 0.077),
    new MeshBasicMaterial({ map: mirrorRT.texture, color: '#dfe8f2' })
  );
  mirrorScreen.position.set(0, 1.87, 0.739);
  mirrorScreen.rotation.y = Math.PI;
  mirrorUnit.add(mirrorScreen, visorNamePlate);

  // Hood binnacle framing the live digital speedometer cluster (right-hand drive: x = -0.38)
  addBox(0.46, 0.028, 0.14, dashLeather, -0.38, 1.565, 0.66, cockpit);
  addBox(0.028, 0.16, 0.12, dashLeather, -0.60, 1.49, 0.66, cockpit);
  addBox(0.028, 0.16, 0.12, dashLeather, -0.16, 1.49, 0.66, cockpit);
  addBox(0.42, 0.155, 0.03, glossBlack, -0.38, 1.485, 0.675, cockpit);

  const clusterCnv = canvas2d(512, 192);
  const clusterTex = texFrom(clusterCnv);
  const drawCluster = (kmh = 0, gear = 'P', leftInd = false, rightInd = false) => {
    const ctx = clusterCnv.getContext('2d');
    const W = clusterCnv.width;
    const H = clusterCnv.height;
    ctx.fillStyle = '#050811';
    ctx.fillRect(0, 0, W, H);
    // Subtle dark metallic border
    ctx.strokeStyle = 'rgba(127,231,255,0.28)';
    ctx.lineWidth = 4;
    roundRect(ctx, 4, 4, W - 8, H - 8, 14);
    ctx.stroke();

    // Left: circular speedometer dial
    const sx = 114;
    const sy = 104;
    const sr = 66;
    const startA = Math.PI * 0.78;
    const endA = Math.PI * 2.22;
    const pct = clamp(kmh / 220, 0, 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, startA, endA);
    ctx.stroke();

    const grad = ctx.createLinearGradient(sx - sr, sy, sx + sr, sy);
    grad.addColorStop(0, '#3ddc97');
    grad.addColorStop(0.55, '#7fe7ff');
    grad.addColorStop(1, '#ff5d6c');
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, startA, startA + (endA - startA) * Math.max(0.03, pct));
    ctx.stroke();

    // Needle
    const na = startA + (endA - startA) * pct;
    ctx.strokeStyle = '#ff7a45';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(na) * (sr - 10), sy + Math.sin(na) * (sr - 10));
    ctx.stroke();
    ctx.fillStyle = '#f4f7ff';
    ctx.beginPath();
    ctx.arc(sx, sy, 6, 0, Math.PI * 2);
    ctx.fill();

    // Center digital speed readout
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "JetBrains Mono", monospace';
    ctx.fillText(String(Math.round(kmh)), sx, sy + 20);
    ctx.fillStyle = '#8fa4bd';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText('KM/H', sx, sy + 49);

    // Middle: turn indicator arrows + brand + gear badge
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = leftInd ? '#3dff8b' : 'rgba(255,255,255,0.16)';
    ctx.fillText('◀', 228, 36);
    ctx.fillStyle = rightInd ? '#3dff8b' : 'rgba(255,255,255,0.16)';
    ctx.fillText('▶', 284, 36);

    ctx.fillStyle = '#9db2cc';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText('DEFENDER', 256, 74);
    ctx.fillStyle = '#d4945a';
    ctx.fillText('OCTA', 256, 92);

    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(ctx, 224, 110, 64, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#7fe7ff';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.fillText(gear, 256, 137);

    // Right: RPM / power gauge ring
    const rx = 398;
    const ry = 104;
    const rpmPct = clamp((kmh / 180) * 0.85 + 0.12, 0.12, 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(rx, ry, sr, startA, endA);
    ctx.stroke();
    ctx.strokeStyle = '#ff7a45';
    ctx.beginPath();
    ctx.arc(rx, ry, sr, startA, startA + (endA - startA) * rpmPct);
    ctx.stroke();
    ctx.fillStyle = '#f4f7ff';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.fillText((1 + rpmPct * 6).toFixed(1), rx, ry + 8);
    ctx.fillStyle = '#8fa4bd';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText('RPM ×1000', rx, ry + 36);
    clusterTex.needsUpdate = true;
  };
  drawCluster(0, 'P', false, false);

  const clusterScreen = new Mesh(
    new PlaneGeometry(0.39, 0.145),
    new MeshBasicMaterial({ map: clusterTex, toneMapped: false })
  );
  clusterScreen.position.set(-0.38, 1.485, 0.654);
  clusterScreen.rotation.y = Math.PI;
  cockpit.add(clusterScreen);

  // Physical climate controls on the console bridge, angled up towards the occupants (no screen)
  const climate = new Group();
  climate.position.set(0.02, 1.452, 0.62);
  climate.rotation.x = -0.35;
  addBox(0.28, 0.014, 0.12, glossBlack, 0, 0, 0, climate);
  [-0.09, 0.09].forEach((kx) => {
    const knob = new Mesh(new CylinderGeometry(0.022, 0.022, 0.026, 18), dashTrim);
    knob.position.set(kx, 0.018, 0);
    climate.add(knob);
  });
  [-0.035, 0, 0.035].forEach((bx) => addBox(0.026, 0.008, 0.016, dashTrim, bx, 0.01, 0.02, climate));
  cockpit.add(climate);
  // Rotary drive selector and cupholders further back on the bridge
  const selector = new Mesh(new CylinderGeometry(0.032, 0.036, 0.04, 20), dashTrim);
  selector.position.set(0.02, 1.46, 0.42);
  cockpit.add(selector);
  addBox(0.012, 0.004, 0.03, bronze, 0.02, 1.482, 0.43, cockpit);
  [-0.05, 0.09].forEach((cx) => {
    const cup = new Mesh(new CylinderGeometry(0.036, 0.036, 0.006, 18), glossBlack);
    cup.position.set(cx, 1.443, 0.33);
    cockpit.add(cup);
  });

  // Detailed rotating 3D Defender OCTA steering wheel (right-hand drive: x = -0.38)
  const steeringWheel = new Group();
  steeringWheel.position.set(-0.38, 1.41, 0.44);
  steeringWheel.rotation.x = 0.26;
  const steeringCol = new Mesh(new CylinderGeometry(0.048, 0.056, 0.24, 16), dashMat);
  steeringCol.rotation.x = Math.PI / 2;
  steeringCol.position.set(-0.38, 1.40, 0.56);
  cockpit.add(steeringCol);
  // Turn signal & wiper stalks
  [-0.14, 0.14].forEach((sx) => {
    const stalk = new Mesh(new CylinderGeometry(0.008, 0.01, 0.13, 8), dashTrim);
    stalk.rotation.z = Math.PI / 2;
    stalk.position.set(-0.38 + sx, 1.41, 0.53);
    cockpit.add(stalk);
  });

  const wheelRim = new Mesh(new TorusGeometry(0.155, 0.021, 14, 36), dashLeather);
  steeringWheel.add(wheelRim);
  // Subtle bronze 12-o'clock centering stripe
  const topMark = new Mesh(new BoxGeometry(0.022, 0.045, 0.045), bronze);
  topMark.position.set(0, 0.155, 0);
  steeringWheel.add(topMark);
  // Accent inner ring
  const innerRing = new Mesh(new TorusGeometry(0.068, 0.005, 8, 24), ambientCyan);
  innerRing.position.z = -0.008;
  steeringWheel.add(innerRing);
  // Sculpted center horn pad
  const wheelHub = new Mesh(new CylinderGeometry(0.062, 0.068, 0.038, 20), dashMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheel.add(wheelHub);
  // Tiny Defender OCTA badge on center horn pad
  const hornBadge = new Mesh(new PlaneGeometry(0.044, 0.044), new MeshBasicMaterial({ map: texFrom(drawOctaDiscCanvas()), transparent: true }));
  hornBadge.position.z = -0.021;
  hornBadge.rotation.y = Math.PI;
  steeringWheel.add(hornBadge);
  // Three metallic brushed spokes + lower twin spoke feel
  [Math.PI / 2, -Math.PI / 2, Math.PI].forEach((ang) => {
    const sp = new Mesh(new BoxGeometry(0.026, 0.105, 0.018), dashTrim);
    sp.position.set(Math.sin(ang) * 0.102, Math.cos(ang) * 0.102, -0.002);
    sp.rotation.z = -ang;
    steeringWheel.add(sp);
  });
  cockpit.add(steeringWheel);

  // Lift the dashboard, console and steering wheel clear of the cabin floor. (The lower body
  // shell is solid up to the belt line, so the cabin floor has to sit on top of it.)
  const DASH_LIFT = 0.05;
  cockpit.children.forEach((o) => {
    if (o !== carpet && Math.abs(o.position.x) < 0.84 && o.position.y < 1.62) o.position.y += DASH_LIFT;
  });

  body.add(cockpit);
  // Side glass: dark privacy tint from outside, clear tinted glass from the cabin (so the wing mirrors show)
  const cabinGlass = new MeshPhysicalMaterial({
    color: '#9fb2c4',
    metalness: 0,
    roughness: 0.04,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    envMap,
    envMapIntensity: 0.5,
    side: DoubleSide,
  });
  const sidePanes = [];
  [1, -1].forEach((side) => {
    const x = side * 0.962;
    const ry = side * (Math.PI / 2);
    sidePanes.push(pane(0.84, 0.43, x, 1.63, 0.36, ry)); // front door
    sidePanes.push(pane(0.8, 0.43, x, 1.63, -0.56, ry)); // rear door
    sidePanes.push(pane(0.76, 0.43, x, 1.63, -1.68, ry)); // rear quarter
    // Floating gloss-black A/B/D pillar trim
    addBox(0.025, 0.47, 0.09, glossBlack, x, 1.63, -0.09);
    // Signature Defender OCTA rear floating C-pillar panel in chopped carbon
    addBox(0.045, 0.48, 0.42, carbon, side * 0.965, 1.63, -1.14);
  });
  pane(1.26, 0.36, 0, 1.74, -2.248, Math.PI); // rear door window

  // Signature OCTA encircled diamond emblem (machined titanium disc) on both sides
  const octaDiscTex = texFrom(drawOctaDiscCanvas());
  const octaDiscMat = new MeshStandardMaterial({ map: octaDiscTex, transparent: true, metalness: 0.75, roughness: 0.25, envMap, envMapIntensity: 0.9 });
  [1, -1].forEach((side) => {
    const badge = new Mesh(new PlaneGeometry(0.24, 0.24), octaDiscMat);
    badge.position.set(side * 0.992, 1.64, -1.14);
    badge.rotation.y = side * (Math.PI / 2);
    body.add(badge);
  });

  // Raised V8 hood bulge + chopped-carbon bonnet vents & wing intake vents
  addBox(1.28, 0.06, 1.0, paint, 0, 1.325, 1.62);
  [0.54, -0.54].forEach((x) => {
    addBox(0.22, 0.032, 0.34, carbon, x, 1.355, 1.72);
    addBox(0.18, 0.02, 0.025, glossBlack, x, 1.372, 1.64);
    addBox(0.18, 0.02, 0.025, glossBlack, x, 1.372, 1.72);
  });
  [1.045, -1.045].forEach((x) => {
    addBox(0.03, 0.16, 0.36, carbon, x, 1.13, 0.92); // side power vent
    addBox(0.032, 0.05, 0.12, amberSideMat, x, 0.85, 2.02); // front bumper amber marker
  });

  // Front fascia: high-airflow gloss-black OCTA grille + Matrix LED DRLs + graphite bumper
  addBox(1.16, 0.34, 0.06, glossBlack, 0, 1.01, 2.31);
  for (let k = 0; k < 4; k++) addBox(1.08, 0.024, 0.025, metal, 0, 0.9 + k * 0.075, 2.345);
  // Wide lower high-flow intake for twin-turbo V8 cooling
  addBox(1.28, 0.18, 0.08, glossBlack, 0, 0.72, 2.34);
  for (let k = 0; k < 2; k++) addBox(1.2, 0.022, 0.025, metal, 0, 0.69 + k * 0.06, 2.385);
  // Chopped carbon front bumper corner inlays
  [0.78, -0.78].forEach((x) => addBox(0.32, 0.15, 0.08, carbon, x, 0.73, 2.32));

  // Matrix LED headlights with signature Defender half-circle DRL + lower bar
  const lampGeo = new CylinderGeometry(0.145, 0.145, 0.055, 28);
  lampGeo.rotateX(Math.PI / 2);
  const ringGeo = new TorusGeometry(0.178, 0.024, 8, 32, Math.PI * 1.45);
  [0.76, -0.76].forEach((x) => {
    const side = Math.sign(x);
    addBox(0.4, 0.34, 0.05, glossBlack, x, 1.02, 2.305); // smoked headlamp bezel
    const lamp = new Mesh(lampGeo, headMat);
    lamp.position.set(x, 1.02, 2.325);
    body.add(lamp);
    const ring = new Mesh(ringGeo, drlMat);
    ring.position.set(x, 1.02, 2.352);
    ring.rotation.z = side > 0 ? Math.PI * 0.25 : -Math.PI * 0.7;
    body.add(ring);
    addBox(0.32, 0.028, 0.02, neonMat, x, 0.895, 2.345); // crisp signature lower DRL accent
    // Front corner amber LED turn signal indicator (blinks with indicator / steering!)
    addIndicatorLamp(0.085, 0.19, 0.05, side * 0.99, 1.02, 2.315, side, 0.62);
  });

  // Sculpted Graphite front bumper, heavy undershield skid plate & exposed Phosphor Bronze tow eyes
  addBox(2.2, 0.26, 0.32, graphite, 0, 0.69, 2.26);
  addBox(1.36, 0.1, 0.56, graphite, 0, 0.54, 2.12);
  [0.48, -0.48].forEach((x) => addBox(0.09, 0.11, 0.14, bronze, x, 0.66, 2.45));

  // Massive extended graphite wheel-arch flares for OCTA's wider track
  const flare = new Shape();
  flare.moveTo(Math.cos(a0) * 0.85, WHEEL_R + Math.sin(a0) * 0.85);
  flare.absarc(0, WHEEL_R, 0.85, a0, Math.PI - a0, false);
  flare.lineTo(-Math.cos(a0) * ARCH_R, WHEEL_R + Math.sin(a0) * ARCH_R);
  flare.absarc(0, WHEEL_R, ARCH_R - 0.02, Math.PI - a0, a0, true);
  const flareGeo = new ExtrudeGeometry(flare, { depth: 0.24, bevelEnabled: false, curveSegments: 22 });
  flareGeo.rotateY(-Math.PI / 2);
  [AXLE, -AXLE].forEach((z) =>
    [1, -1].forEach((side) => {
      const m = new Mesh(flareGeo, graphite);
      m.position.set(side > 0 ? 1.2 : -0.96, 0, z);
      body.add(m);
    })
  );

  // Rock sliders, door handles, panel shut lines and wing mirrors with real reflective glass
  const shutLineMat = new MeshBasicMaterial({ color: '#0b0c0f' });
  const bsmWarnMat = new MeshBasicMaterial({ color: '#ff9d2e', transparent: true, opacity: 0.8 });
  const CAP_W = 0.29;
  const CAP_H = 0.185;
  const GLASS_W = 0.256;
  const GLASS_H = 0.152;
  const capShape = roundedRectShape(CAP_W, CAP_H, 0.06);
  const mirrorCapGeo = new ExtrudeGeometry(capShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.016,
    bevelSegments: 4,
    curveSegments: 10,
  });
  mirrorCapGeo.translate(0, 0, -0.035); // housing spans z -0.065 .. +0.065 (bevel included)
  const capFaceGeo = new ShapeGeometry(roundedRectShape(CAP_W - 0.02, CAP_H - 0.02, 0.052), 10);
  const mirrorGlassGeo = new ShapeGeometry(roundedRectShape(GLASS_W, GLASS_H, 0.045), 10);
  {
    // ShapeGeometry UVs are raw shape coordinates; map them to 0..1 across the glass
    const uv = mirrorGlassGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / GLASS_W + 0.5, uv.getY(i) / GLASS_H + 0.5);
  }
  const mirrorRes = LOW ? [256, 160] : [384, 240];
  const wingMirrors = [];
  [1.14, -1.14].forEach((x) => {
    const side = Math.sign(x);
    addBox(0.2, 0.075, 1.24, graphite, side * 1.09, 0.55, -0.02);
    addBox(0.21, 0.02, 1.2, metal, side * 1.09, 0.59, -0.02); // checker-plate grip top

    // Door shut lines: front door leading edge, B-pillar, rear door trailing edge
    addBox(0.006, 0.58, 0.008, shutLineMat, side * 1.042, 1.01, 0.6);
    addBox(0.006, 0.66, 0.008, shutLineMat, side * 1.042, 0.99, -0.09);
    addBox(0.006, 0.36, 0.008, shutLineMat, side * 1.042, 1.14, -0.8);

    // Door-corner sail panel + sculpted mirror arm
    addBox(0.04, 0.14, 0.15, glossBlack, side * 0.96, 1.47, 0.87);
    const arm = new Mesh(new BoxGeometry(0.16, 0.046, 0.07), glossBlack);
    arm.position.set(side * 1.02, 1.46, 0.86);
    arm.rotation.z = side * 0.18;
    body.add(arm);

    // Housing angled the way a passenger would set the mirrors from the cockpit camera's seat:
    // each glass looks back along its flank with a sliver of the car's side showing, and the
    // glass tilts up a touch so the horizon sits mid-mirror (the eye is above the mirror)
    const wg = new Group();
    wg.position.set(x, 1.505, 0.855);
    wg.rotation.set(0.034, side > 0 ? 0.26 : -0.43, 0, 'YXZ');
    wg.add(new Mesh(mirrorCapGeo, glossBlack));
    const capFace = new Mesh(capFaceGeo, carbon); // chopped-carbon mirror cap
    capFace.position.z = 0.0665;
    wg.add(capFace);
    // LED turn repeater along the lower outer edge of the cap
    addIndicatorLamp(0.17, 0.026, 0.02, side * 0.045, -0.072, 0.064, side, 0.36, wg);

    // The glass: a live reflection, rendered each frame in initScene (renderWingMirror)
    const rt = new WebGLRenderTarget(mirrorRes[0], mirrorRes[1], { samples: LOW ? 0 : 4 });
    rt.texture.colorSpace = SRGBColorSpace;
    rt.texture.repeat.x = -1; // seen from the front, a mirror image runs right to left
    rt.texture.offset.x = 1;
    const glassMesh = new Mesh(mirrorGlassGeo, new MeshBasicMaterial({ map: rt.texture, color: '#cfd8e0' }));
    glassMesh.position.z = -0.067;
    glassMesh.rotation.y = Math.PI; // faces backwards, towards the occupants and following traffic
    wg.add(glassMesh);
    // Amber blind-spot warning symbol in the outer upper corner of the glass
    const bsmDot = new Mesh(new CircleGeometry(0.007, 12), bsmWarnMat);
    bsmDot.position.set(side * 0.1, 0.052, -0.069);
    bsmDot.rotation.y = Math.PI;
    wg.add(bsmDot);
    body.add(wg);
    // The passenger-side glass (+X, left in India) is convex: a wider view, objects look smaller
    wingMirrors.push({ parts: [arm, wg], glass: glassMesh, rt, side, hw: GLASS_W / 2, hh: GLASS_H / 2, convex: side > 0 ? 1.22 : 1 });

    addBox(0.03, 0.035, 0.15, glossBlack, side * 1.05, 1.23, 0.08);
    addBox(0.03, 0.035, 0.15, glossBlack, side * 1.05, 1.23, -0.92);
  });

  // Low-profile Defender OCTA expedition roof rack & slimline LED light bar
  [0.88, -0.88].forEach((x) => addBox(0.055, 0.06, 2.76, glossBlack, x, 2.12, -0.64));
  for (let k = 0; k < 6; k++) addBox(1.78, 0.036, 0.045, metal, 0, 2.13, 0.68 - k * 0.53);
  for (let k = 0; k < 4; k++) [0.88, -0.88].forEach((x) => addBox(0.05, 0.095, 0.05, glossBlack, x, 2.075, 0.62 - k * 0.85));
  addBox(1.56, 0.075, 0.11, glossBlack, 0, 2.18, 0.66); // light bar housing
  addBox(1.46, 0.035, 0.025, headMat, 0, 2.18, 0.72);

  // Rear: darkened dual-square tail lights, outer turn indicators, quad satin-black exhausts, bronze tow eyes
  [0.82, -0.82].forEach((x) => {
    const side = Math.sign(x);
    addBox(0.28, 0.48, 0.055, glossBlack, x, 1.07, -2.285); // smoked rear cluster housing
    addBox(0.14, 0.14, 0.055, tailMat, x, 1.18, -2.302); // upper square LED
    addBox(0.14, 0.14, 0.055, tailMat, x, 0.99, -2.302); // lower square LED
    addBox(0.16, 0.06, 0.05, revMat, x, 0.86, -2.302); // reverse lamp
    // Outer rear amber LED turn indicator strip
    addIndicatorLamp(0.065, 0.34, 0.055, x + side * 0.115, 1.08, -2.305, side, 0.62);
  });
  addBox(2.16, 0.24, 0.3, graphite, 0, 0.65, -2.25); // rear graphite bumper
  addBox(1.24, 0.09, 0.2, graphite, 0, 0.56, -2.32); // rear diffuser valance
  // Exposed Phosphor Bronze rear recovery eyes
  [0.52, -0.52].forEach((x) => addBox(0.085, 0.1, 0.12, bronze, x, 0.61, -2.43));

  // Quad Satin Black active performance exhaust finishers (twin pipes each side!)
  const pipeGeo = new CylinderGeometry(0.058, 0.058, 0.22, 16);
  pipeGeo.rotateX(Math.PI / 2);
  const boreGeo = new CylinderGeometry(0.044, 0.044, 0.02, 14);
  boreGeo.rotateX(Math.PI / 2);
  [0.72, 0.87, -0.72, -0.87].forEach((x) => {
    const p = new Mesh(pipeGeo, glossBlack);
    p.position.set(x, 0.555, -2.36);
    body.add(p);
    const b = new Mesh(boreGeo, exhaustInner);
    b.position.set(x, 0.555, -2.472);
    body.add(b);
  });

  // 33-inch all-terrain tyres (rounded lathe profile: bulging sidewalls, squared shoulders,
  // chunky tread) on 20-inch machined 5-twin-spoke alloy wheels
  const tyreProfile = [
    [0.335, -0.19], [0.4, -0.2], [0.46, -0.205], [0.495, -0.195], [0.51, -0.17], [0.512, -0.09], [0.512, 0],
    [0.512, 0.09], [0.51, 0.17], [0.495, 0.195], [0.46, 0.205], [0.4, 0.2], [0.335, 0.19],
  ].map(([r, y]) => new Vector2(r * (WHEEL_R / 0.512), y));
  const tyreGeo = new LatheGeometry(tyreProfile, 44);
  tyreGeo.rotateZ(Math.PI / 2);
  const barrelGeo = new CylinderGeometry(0.32, 0.32, 0.38, 28);
  barrelGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new CylinderGeometry(0.24, 0.24, 0.05, 24);
  rotorGeo.rotateZ(Math.PI / 2);
  const rimLipGeo = new TorusGeometry(0.315, 0.022, 10, 32);
  rimLipGeo.rotateY(Math.PI / 2);
  const hubGeo = new CylinderGeometry(0.095, 0.095, 0.06, 20);
  hubGeo.rotateZ(Math.PI / 2);
  const capRingGeo = new TorusGeometry(0.058, 0.008, 8, 20);
  capRingGeo.rotateY(Math.PI / 2);
  const alloySpokeGeo = new BoxGeometry(0.036, 0.22, 0.042);
  const lugGeo = new CylinderGeometry(0.011, 0.011, 0.028, 8);
  lugGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new BoxGeometry(0.14, 0.19, 0.11);
  const rotorMat = new MeshStandardMaterial({ color: '#7b828e', metalness: 0.86, roughness: 0.36, envMap, envMapIntensity: 0.8 });

  // Full-size spare wheel on side-hinged tailgate with hard OCTA cover
  const spare = new Group();
  const spareTyre = new Mesh(tyreGeo, rubber);
  spareTyre.rotation.y = Math.PI / 2;
  spare.add(spareTyre);
  const coverSideGeo = new CylinderGeometry(0.49, 0.49, 0.12, 32);
  coverSideGeo.rotateX(Math.PI / 2);
  const coverSide = new Mesh(coverSideGeo, graphite);
  coverSide.position.z = -0.17;
  spare.add(coverSide);
  const coverFace = new Mesh(
    new CircleGeometry(0.46, 32),
    new MeshStandardMaterial({ map: texFrom(drawSpareCoverCanvas()), roughness: 0.35, metalness: 0.45, envMap, envMapIntensity: 0.7 })
  );
  coverFace.position.z = -0.236;
  coverFace.rotation.y = Math.PI;
  spare.add(coverFace);
  spare.position.set(0.08, 1.27, -2.47);
  body.add(spare);

  const plateMat = new MeshBasicMaterial({ map: texFrom(drawPlateCanvas()) });
  const plateF = new Mesh(new PlaneGeometry(0.68, 0.18), plateMat);
  plateF.position.set(0, 0.69, 2.425);
  body.add(plateF);
  const plateR = new Mesh(new PlaneGeometry(0.58, 0.15), plateMat);
  plateR.position.set(0, 0.72, -2.405);
  plateR.rotation.y = Math.PI;
  body.add(plateR);

  // Four chunky wheels with machined 5-twin-spoke alloy rims, brake rotors & Phosphor Bronze calipers
  const wheels = [];
  const pivots = [];
  [
    [0.97, AXLE, true],
    [-0.97, AXLE, true],
    [0.97, -AXLE, false],
    [-0.97, -AXLE, false],
  ].forEach(([x, z, front]) => {
    const pivot = new Group();
    pivot.position.set(x, WHEEL_R, z);
    const side = Math.sign(x);
    // Phosphor Bronze brake caliper peeking through the alloy spokes
    const cal = new Mesh(caliperGeo, bronze);
    cal.position.set(side * 0.135, 0.09, front ? -0.165 : 0.165);
    pivot.add(cal);

    const wheel = new Group();
    wheel.add(new Mesh(tyreGeo, rubber));
    wheel.add(new Mesh(barrelGeo, glossBlack));

    // Steel brake rotor tucked behind the alloy face
    const rotor = new Mesh(rotorGeo, rotorMat);
    rotor.position.x = side * 0.12;
    wheel.add(rotor);

    // Bright machined alloy outer rim lip
    const rimLip = new Mesh(rimLipGeo, rimBright);
    rimLip.position.x = side * 0.206;
    wheel.add(rimLip);

    // Center hub + gloss-black cap with machined silver ring
    const hub = new Mesh(hubGeo, rimDark);
    hub.position.x = side * 0.195;
    wheel.add(hub);
    const capRing = new Mesh(capRingGeo, rimBright);
    capRing.position.x = side * 0.228;
    wheel.add(capRing);

    // 5 split twin-spokes (10 angled bright alloy arms) + 5 chrome lug nuts
    for (let k = 0; k < 5; k++) {
      const baseAngle = (k / 5) * Math.PI * 2;
      [-0.14, 0.14].forEach((offset) => {
        const a = baseAngle + offset;
        const sp = new Mesh(alloySpokeGeo, rimBright);
        sp.position.set(side * 0.205, Math.cos(a) * 0.19, Math.sin(a) * 0.19);
        sp.rotation.x = a - offset * 0.55;
        wheel.add(sp);
      });
      const lug = new Mesh(lugGeo, rimBright);
      lug.position.set(side * 0.224, Math.cos(baseAngle) * 0.072, Math.sin(baseAngle) * 0.072);
      wheel.add(lug);
    }

    pivot.add(wheel);
    car.add(pivot);
    wheels.push(wheel);
    if (front) pivots.push(pivot);
  });

  // Soft contact shadow: grounds the car on the road (darkest under the body and tyres)
  const shadow = new Mesh(
    new PlaneGeometry(3.3, 6.2),
    new MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.05;
  shadow.renderOrder = 1;
  car.add(shadow);

  // Headlights: Matrix LED spotlights + soft beam cones
  const beamMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: { strength: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float strength; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.8) * 0.1 * strength; gl_FragColor = vec4(vec3(0.9,0.95,1.0) * a, a); }',
  });
  const beamGeo = new ConeGeometry(2.7, 13.5, 24, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 6.75);
  const beams = [];
  const spots = [];
  [0.76, -0.76].forEach((x) => {
    const beam = new Mesh(beamGeo, beamMat);
    beam.position.set(x, 1.02, 2.36);
    beam.rotation.x = 0.07;
    car.add(beam);
    beams.push(beam);
  });
  (LOW ? [0] : [0.76, -0.76]).forEach((x) => {
    const spot = new SpotLight('#e2f2ff', LOW ? 280 : 175, 64, 0.44, 0.6, 1.35);
    spot.position.set(x, 1.02, 2.28);
    spot.target.position.set(x * 1.6, 0, 17);
    car.add(spot, spot.target);
    spots.push(spot);
  });

  // Dim warm courtesy light in the cabin. It always exists (intensity 0 outside the cockpit)
  // so toggling the view never changes the light count and forces shaders to recompile.
  const cabinLight = new PointLight('#ffd7ae', 0, 2.6, 2);
  cabinLight.position.set(0.1, 1.88, 0.05);
  body.add(cabinLight);

  const setCabinGlass = (inside) => {
    sidePanes.forEach((p) => (p.material = inside ? cabinGlass : glass));
    cabinLight.intensity = inside ? 0.9 : 0;
  };

  return {
    car,
    body,
    windshield,
    cockpit,
    steeringWheel,
    mirrorRT,
    mirrorUnit,
    mirrorScreen,
    wingMirrors,
    setCabinGlass,
    drawCluster,
    wheels,
    pivots,
    spots,
    beams,
    beamMat,
    headMat,
    drlMat,
    tailMat,
    revMat,
    neonMat,
    indLeftMat,
    indRightMat,
    indLeftSprites,
    indRightSprites,
    wheelRadius: WHEEL_R,
  };
}

function drawPlateCanvas() {
  const c = canvas2d(256, 64);
  drawPlate(c);
  return c;
}

function initScene() {
  const canvas = $('#road');
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    return null;
  }
  if (!renderer.getContext()) return null;

  let dprCap = LOW ? 1.5 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  const grade = makeGrade(renderer, { low: LOW, still: reduceMotion, exposure: 1.05 });
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new Scene();
  scene.fog = new Fog(PALETTE.fog, 34, LOW ? 320 : 420);

  const camera = new PerspectiveCamera(50, 1, 0.5, 2800); // near plane drops to 0.08 in the cockpit (layout)

  const pmrem = new PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // Moonlight: a cool blue-white key from the moon, a dim sky/ground fill
  scene.add(new HemisphereLight('#8fa2c8', '#151710', 0.85));
  const moon = new DirectionalLight('#cdd7ff', 1.15);
  moon.position.set(-60, 120, 40);
  scene.add(moon);

  /* ---- Road path ---- */
  const rnd = mulberry32(2255);
  const pts = [new Vector3(0, 0, 70), new Vector3(0, 0, 35), new Vector3(0, 0, 0)];
  let px = 0;
  let pz = 0;
  let heading = 0;
  for (let i = 0; i < 30; i++) {
    heading = clamp(heading + (rnd() - 0.5) * 1.15, -0.95, 0.95);
    px += Math.sin(heading) * 36;
    pz -= Math.cos(heading) * 36;
    pts.push(new Vector3(px, 0, pz));
  }
  const curve = new CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  curve.arcLengthDivisions = 3000;
  const L = curve.getLength();
  const D0 = 72;
  const DEnd = L - 80;
  const stopDist = (i) => D0 + (S > 1 ? (i * (DEnd - D0)) / (S - 1) : 0);
  const uAt = (d) => clamp(d / L, 0, 1);
  const LANE = -2.2; // drive on the left, as in India
  const HALF = 4.5;

  const P = new Vector3();
  const T = new Vector3();
  const frameAt = (d, out = { p: new Vector3(), t: new Vector3(), r: new Vector3() }) => {
    const u = uAt(d);
    curve.getPointAt(u, out.p);
    curve.getTangentAt(u, out.t);
    out.t.y = 0;
    out.t.normalize();
    out.r.set(-out.t.z, 0, out.t.x);
    return out;
  };

  function ribbon(half, y, uvLen) {
    const n = Math.ceil(L / 1.5);
    const pos = [];
    const uv = [];
    const nor = [];
    const idx = [];
    const f = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
    for (let i = 0; i <= n; i++) {
      const d = (i / n) * L;
      frameAt(d, f);
      pos.push(f.p.x - f.r.x * half, y, f.p.z - f.r.z * half, f.p.x + f.r.x * half, y, f.p.z + f.r.z * half);
      uv.push(0, d / uvLen, 1, d / uvLen);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < n) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }

  const rt = roadTextures();
  [rt.map, rt.emissiveMap, rt.bumpMap].forEach((t) => {
    t.wrapT = RepeatWrapping;
    t.anisotropy = maxAniso;
  });
  // Retro-reflective markings: faint in the dark, bright where the headlights reach them
  const road = new Mesh(
    ribbon(HALF, 0.03, 12),
    new MeshStandardMaterial({
      map: rt.map,
      emissiveMap: rt.emissiveMap,
      emissive: '#ffffff',
      emissiveIntensity: 0.35,
      bumpMap: rt.bumpMap,
      bumpScale: 1.2,
      roughness: 0.9,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  surface(road.material, 'ground', { bump: 0.7 });
  scene.add(road);
  const shoulderMap = shoulderTexture();
  shoulderMap.repeat.set(5, 6);
  shoulderMap.anisotropy = maxAniso;
  const shoulder = new Mesh(
    ribbon(HALF + 1.6, 0.015, 12),
    pbr({ map: shoulderMap, pbr: 'ground', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  );
  scene.add(shoulder);

  /* ---- Ground: grass and red earth ---- */
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  pts.forEach((p) => {
    box.minX = Math.min(box.minX, p.x);
    box.maxX = Math.max(box.maxX, p.x);
    box.minZ = Math.min(box.minZ, p.z);
    box.maxZ = Math.max(box.maxZ, p.z);
  });
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  const groundSize = 3600;
  const groundMap = groundTexture();
  groundMap.repeat.set(groundSize / 18, groundSize / 18);
  groundMap.anisotropy = maxAniso;
  const ground = new Mesh(new PlaneGeometry(groundSize, groundSize), pbr({ map: groundMap, pbr: 'ground' }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  scene.add(ground);

  /* ---- Sky dome, stars, moon (follow the camera) ---- */
  const sky = new Group();
  scene.add(sky);
  const skyMat = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new Color(PALETTE.skyTop) },
      mid: { value: new Color(PALETTE.skyMid) },
      horizon: { value: new Color(PALETTE.horizon) },
      glow: { value: new Color(PALETTE.glow) },
      sunDir: { value: new Vector3(0.25, 0, -1).normalize() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir;
      varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.2, h));
        c = mix(c, top, smoothstep(0.18, 0.75, h));
        vec3 hdir = normalize(vec3(vDir.x, 0.0001, vDir.z));
        // Faint warm glow of distant towns, strongest just above the horizon
        float g = (0.35 + 0.65 * pow(max(dot(hdir, sunDir), 0.0), 3.0)) * (1.0 - smoothstep(-0.02, 0.16, h));
        c += glow * g * 0.32;
        if (h < 0.0) c = horizon;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky.add(new Mesh(new SphereGeometry(2000, 32, 16), skyMat));

  // Stars: many faint ones, a few bright ones, fading out towards the hazy horizon
  const stars = new Group();
  [
    [LOW ? 650 : 1400, LOW ? 1.3 : 1.1, 0.55, 0.1],
    [LOW ? 90 : 160, LOW ? 2.2 : 2, 0.9, 0.18],
  ].forEach(([count, size, opacity, minY]) => {
    const starPos = [];
    const starCol = [];
    for (let i = 0; i < count; i++) {
      const th = rnd() * Math.PI * 2;
      const y = minY + Math.pow(rnd(), 0.8) * (1 - minY);
      const rr = Math.sqrt(1 - y * y);
      starPos.push(Math.cos(th) * rr * 1700, y * 1700, Math.sin(th) * rr * 1700);
      const fade = clamp((y - minY) * 3, 0.25, 1);
      const warm = rnd();
      starCol.push(fade * (0.85 + warm * 0.15), fade * 0.9, fade * (1 - warm * 0.12));
    }
    const starGeo = new BufferGeometry();
    starGeo.setAttribute('position', new Float32BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new Float32BufferAttribute(starCol, 3));
    stars.add(
      new Points(
        starGeo,
        new PointsMaterial({ size, vertexColors: true, sizeAttenuation: false, transparent: true, opacity, fog: false, depthWrite: false })
      )
    );
  });
  sky.add(stars);

  const moonSprite = new Sprite(new SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, transparent: true }));
  moonSprite.position.set(-0.55, 0.42, -0.72).normalize().multiplyScalar(1500);
  moonSprite.scale.setScalar(170);
  sky.add(moonSprite);

  /* ---- Western Ghats: two continuous ridge lines on the horizon, the far one paler with haze ---- */
  const mountainMat = new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide });
  const ridge = (R, baseY, amp, seed, bottomHex, topHex) => {
    const N = 300;
    const r = mulberry32(seed);
    const ph = [0, 1, 2, 3, 4].map(() => r() * Math.PI * 2);
    const pos = [];
    const col = [];
    const idx = [];
    const cb = new Color(bottomHex);
    const ct = new Color(topHex);
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const n =
        0.5 +
        0.24 * Math.sin(a * 3 + ph[0]) +
        0.14 * Math.sin(a * 7 + ph[1]) +
        0.07 * Math.sin(a * 16 + ph[2]) +
        0.035 * Math.sin(a * 37 + ph[3]) +
        0.015 * Math.sin(a * 83 + ph[4]);
      const h = baseY + amp * n;
      const x = cx + Math.cos(a) * R;
      const z = cz + Math.sin(a) * R;
      pos.push(x, -30, z, x, h, z);
      col.push(cb.r, cb.g, cb.b, ct.r, ct.g, ct.b);
      if (i < N) {
        const o = i * 2;
        idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return new Mesh(g, mountainMat);
  };
  scene.add(ridge(1240, 70, 230, 11, '#1a2434', '#141d2b'), ridge(960, 10, 150, 23, '#111823', '#0b1018'));

  /* ---- Roadside: lamps, light pools, cat's eyes, trees ---- */
  const dummy = new Object3D();
  const f = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
  const lampStep = 26;
  // Lamps every 26 units, but none right around a stop, so the parked shots stay clear
  const lampSlots = [];
  for (let i = 0; i < Math.floor(L / lampStep); i++) {
    const d = (i + 0.5) * lampStep;
    let nearStop = false;
    for (let k = 0; k < S; k++) if (d > stopDist(k) - 22 && d < stopDist(k) + 24) nearStop = true;
    if (!nearStop) lampSlots.push(i);
  }
  const lampN = lampSlots.length;
  const poleGeo = new CylinderGeometry(0.09, 0.13, 6.4, 6);
  poleGeo.translate(0, 3.2, 0);
  const armGeo = new BoxGeometry(2.0, 0.09, 0.09);
  armGeo.translate(1.0, 6.35, 0);
  const headGeo = new BoxGeometry(0.7, 0.12, 0.3);
  headGeo.translate(1.75, 6.26, 0);
  const poleMat = new MeshStandardMaterial({ color: '#2a2838', metalness: 0.6, roughness: 0.5 });
  const poles = new InstancedMesh(poleGeo, poleMat, lampN);
  const arms = new InstancedMesh(armGeo, poleMat, lampN);
  const heads = new InstancedMesh(headGeo, new MeshBasicMaterial({ color: '#ffd6a8' }), lampN);
  const pools = new InstancedMesh(
    new PlaneGeometry(10, 10),
    new MeshBasicMaterial({
      map: radialTexture('rgba(255,255,255,0.8)', 'rgba(255,255,255,0.22)'),
      color: '#ff9a5c',
      transparent: true,
      opacity: 0.55,
      blending: AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    lampN
  );
  const haloPos = [];
  lampSlots.forEach((i, j) => {
    const d = (i + 0.5) * lampStep;
    frameAt(d, f);
    const side = i % 2 === 0 ? -1 : 1;
    const lat = side * (HALF + 1.9);
    const x = f.p.x + f.r.x * lat;
    const z = f.p.z + f.r.z * lat;
    // local +X of the arm points at the road centre
    const dx = -f.r.x * side;
    const dz = -f.r.z * side;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, Math.atan2(-dz, dx), 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poles.setMatrixAt(j, dummy.matrix);
    arms.setMatrixAt(j, dummy.matrix);
    heads.setMatrixAt(j, dummy.matrix);
    const hx = x + dx * 1.75;
    const hz = z + dz * 1.75;
    haloPos.push(hx, 6.1, hz);
    dummy.position.set(hx, 0.05, hz);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pools.setMatrixAt(j, dummy.matrix);
  });
  scene.add(poles, arms, heads, pools);
  const haloGeo = new BufferGeometry();
  haloGeo.setAttribute('position', new Float32BufferAttribute(haloPos, 3));
  scene.add(
    new Points(
      haloGeo,
      new PointsMaterial({
        map: radialTexture(),
        color: '#ffb27a',
        size: 4.2,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: AdditiveBlending,
      })
    )
  );

  const eyePos = [];
  for (let d = 4; d < L; d += 7) {
    frameAt(d, f);
    [-HALF + 0.35, HALF - 0.35].forEach((lat) => eyePos.push(f.p.x + f.r.x * lat, 0.12, f.p.z + f.r.z * lat));
  }
  const eyeGeo = new BufferGeometry();
  eyeGeo.setAttribute('position', new Float32BufferAttribute(eyePos, 3));
  scene.add(
    new Points(
      eyeGeo,
      new PointsMaterial({
        map: radialTexture(),
        color: '#ffbf5e', // amber retro-reflective road studs
        size: 0.55,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: AdditiveBlending,
      })
    )
  );

  // Ground spots that trees must avoid: billboards, signs and buildings add themselves below
  const keepClear = [];
  const propOccluders = []; // roadside props the camera may need to see past: { obj, x, z, r, lo, hi }
  const samples = [];
  for (let d = 0; d <= L; d += 4) {
    frameAt(d, f);
    samples.push(f.p.x, f.p.z);
  }
  const clearOfRoad = (x, z, min) => {
    const m2 = min * min;
    for (let k = 0; k < samples.length; k += 2) {
      const dx = samples[k] - x;
      const dz = samples[k + 1] - z;
      if (dx * dx + dz * dz < m2) return false;
    }
    return true;
  };

  /* ---- Billboards: one per stop ---- */
  const photo = new Image();
  photo.decoding = 'async';
  const boards = [];
  surface(poleMat, 'metal');
  const boardFrame = new MeshStandardMaterial({ color: '#1b1830', metalness: 0.5, roughness: 0.5 });
  const boardBack = new MeshStandardMaterial({ color: '#141221', roughness: 0.8 });
  const postGeo = new CylinderGeometry(0.16, 0.2, 3.6, 8);
  postGeo.translate(0, 1.8, 0);
  for (let i = 0; i < S; i++) {
    const data = BOARDS[i] || { icon: '\uf3c5', kicker: `STOP ${String(i).padStart(2, '0')}`, title: stopEls[i].id, sub: '' };
    const cnv = canvas2d(1024, 512);
    drawBoard(cnv, data, data.photo ? photo : null);
    const tex = texFrom(cnv);
    tex.anisotropy = maxAniso;
    const face = new MeshBasicMaterial({ map: tex, toneMapped: false });
    const board = new Group();
    const panel = new Mesh(new BoxGeometry(9.2, 4.6, 0.25), [boardFrame, boardFrame, boardFrame, boardFrame, face, boardBack]);
    panel.position.y = 5.9;
    board.add(panel);
    [-3.2, 3.2].forEach((x) => {
      const post = new Mesh(postGeo, poleMat);
      post.position.x = x;
      board.add(post);
    });
    const strip = new Mesh(new BoxGeometry(9.2, 0.08, 0.3), new MeshBasicMaterial({ color: i % 2 ? PALETTE.cyan : PALETTE.rose }));
    strip.position.set(0, 3.5, 0.05);
    board.add(strip);
    const fr = frameAt(stopDist(i) + 8);
    const lat = -(HALF + 4.3);
    board.position.set(fr.p.x + fr.r.x * lat, 0, fr.p.z + fr.r.z * lat);
    const fx = -fr.t.x + fr.r.x * 0.55;
    const fz = -fr.t.z + fr.r.z * 0.55;
    board.rotation.y = Math.atan2(fx, fz);
    scene.add(board);
    keepClear.push([board.position.x, board.position.z, 7]);
    propOccluders.push({ obj: board, x: board.position.x, z: board.position.z, r: 4.9, lo: 0, hi: 8.4 });
    boards.push({ cnv, tex, data });
  }
  const redrawBoards = () =>
    boards.forEach((b) => {
      drawBoard(b.cnv, b.data, b.data.photo ? photo : null);
      b.tex.needsUpdate = true;
    });
  photo.onload = redrawBoards;
  photo.src = '../assets/images/profile.webp';
  /* ---- Highway signal boards (Kerala route milestones) ---- */
  const signalBoards = [];
  const signPostGeo = new CylinderGeometry(0.11, 0.13, 3.2, 8);
  signPostGeo.translate(0, 1.6, 0);
  const signBackMat = new MeshStandardMaterial({ color: '#2b3230', metalness: 0.45, roughness: 0.72 });
  surface(signBackMat, 'metal');
  const signPoleMat = new MeshStandardMaterial({ color: '#8f989e', metalness: 0.72, roughness: 0.38 });
  const signStartD = stopDist(0) + 12;
  const signEndD = stopDist(S - 1) - 10;
  SIGNAL_BOARDS.forEach((label, i) => {
    const cnv = canvas2d(1024, 512);
    drawSignalBoard(cnv, label, i, SIGNAL_BOARDS.length);
    const tex = texFrom(cnv);
    tex.anisotropy = maxAniso;
    const face = new MeshBasicMaterial({ map: tex, toneMapped: false });
    const sg = new Group();
    const panel = new Mesh(
      new BoxGeometry(6.4, 3.2, 0.16),
      [signPoleMat, signPoleMat, signPoleMat, signPoleMat, face, signBackMat]
    );
    panel.position.y = 4.25;
    sg.add(panel);
    [-2.05, 2.05].forEach((x) => {
      const post = new Mesh(signPostGeo, signPoleMat);
      post.position.x = x;
      sg.add(post);
    });
    const d = SIGNAL_BOARDS.length > 1
      ? signStartD + (i * (signEndD - signStartD)) / (SIGNAL_BOARDS.length - 1)
      : signStartD;
    const fr = frameAt(d);
    const lat = HALF + 3.6;
    sg.position.set(fr.p.x + fr.r.x * lat, 0, fr.p.z + fr.r.z * lat);
    const fx = -fr.t.x - fr.r.x * 0.36;
    const fz = -fr.t.z - fr.r.z * 0.36;
    sg.rotation.y = Math.atan2(fx, fz);
    scene.add(sg);
    keepClear.push([sg.position.x, sg.position.z, 5]);
    propOccluders.push({ obj: sg, x: sg.position.x, z: sg.position.z, r: 3.5, lo: 0, hi: 6 });
    signalBoards.push({ cnv, tex, label, index: i });
  });

  if (document.fonts && document.fonts.load) {
    Promise.allSettled([
      document.fonts.load('700 100px "Space Grotesk"'),
      document.fonts.load('500 30px "Inter"'),
      document.fonts.load('500 30px "JetBrains Mono"'),
      document.fonts.load('900 100px "Font Awesome 5 Free"'),
    ]).then(() => {
      redrawBoards();
      signalBoards.forEach((sb) => {
        drawSignalBoard(sb.cnv, sb.label, sb.index, SIGNAL_BOARDS.length);
        sb.tex.needsUpdate = true;
      });
    });
  }

  /* ---- Start and finish gantries ---- */
  function gantry(d, text, checkered) {
    const fr = frameAt(d);
    const g = new Group();
    const span = HALF * 2 + 3;
    [-span / 2, span / 2].forEach((x) => {
      const post = new Mesh(new BoxGeometry(0.4, 7, 0.4), poleMat);
      post.position.set(x, 3.5, 0);
      g.add(post);
    });
    const cnv = canvas2d(1024, 128);
    drawBanner(cnv, text, checkered);
    const tex = texFrom(cnv);
    const mat = new MeshBasicMaterial({ map: tex, toneMapped: false });
    const beam = new Mesh(new BoxGeometry(span + 0.4, 1.4, 0.4), [poleMat, poleMat, poleMat, poleMat, mat, mat]);
    beam.position.y = 6.6;
    g.add(beam);
    g.position.copy(fr.p);
    g.rotation.y = Math.atan2(-fr.t.x, -fr.t.z);
    scene.add(g);
    return { cnv, tex, text, checkered };
  }
  const banners = [gantry(stopDist(0) + 16, 'PORTFOLIO DRIVE · SANJU ANTONY', false), gantry(stopDist(S - 1) + 18, 'FINISH', true)];
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 66px "Space Grotesk"').then(() =>
      banners.forEach((b) => {
        drawBanner(b.cnv, b.text, b.checkered);
        b.tex.needsUpdate = true;
      })
    );
  }

  /* ---- Roadside 3D landmarks: churches, colleges, office buildings, Infopark, Technopark & airports ---- */
  function makeBuildingSignTex(title, subtitle, bgCol, accentCol) {
    const c = canvas2d(512, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = accentCol;
    ctx.lineWidth = 8;
    roundRect(ctx, 8, 8, 496, 112, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText(title, 256, subtitle ? 50 : 66);
    if (subtitle) {
      ctx.fillStyle = accentCol;
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillText(subtitle, 256, 92);
    }
    const t = texFrom(c);
    t.anisotropy = maxAniso;
    return t;
  }

  function makeWindowTex(baseHex, litHex, cols = 6, rows = 10, seed = 42) {
    const c = canvas2d(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    const rgen = mulberry32(seed);
    const cw = 256 / cols;
    const rh = 256 / rows;
    for (let ry = 0; ry < rows; ry++) {
      for (let cx = 0; cx < cols; cx++) {
        ctx.fillStyle = rgen() > 0.3 ? litHex : '#121824';
        ctx.fillRect(cx * cw + 5, ry * rh + 5, cw - 10, rh - 10);
      }
    }
    const t = texFrom(c);
    t.anisotropy = maxAniso;
    return t;
  }

  const officeWinTex = makeWindowTex('#151d2e', '#93c8ff', 6, 10, 101);
  const infoWinTex = makeWindowTex('#0e222a', '#4df2d8', 8, 12, 202);
  const techWinTex = makeWindowTex('#181430', '#a99cff', 8, 10, 303);
  const collegeWallMat = new MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.78, metalness: 0.04 });
  const collegeRoofMat = new MeshStandardMaterial({ color: '#7d3428', roughness: 0.75 });
  const churchWhiteMat = new MeshStandardMaterial({ color: '#f1eee8', roughness: 0.65, metalness: 0.06 });
  const goldMat = new MeshBasicMaterial({ color: '#ffd966' });
  const stainedMat = new MeshBasicMaterial({ color: '#74b9ff' });
  surface(collegeWallMat, 'plaster'); surface(collegeRoofMat, 'tile'); surface(churchWhiteMat, 'plaster');
  const glassDarkMat = new MeshStandardMaterial({ color: '#1b2838', roughness: 0.25, metalness: 0.65, envMap, envMapIntensity: 0.8 });
  const officeMat = new MeshStandardMaterial({ map: officeWinTex, emissiveMap: officeWinTex, emissive: '#66a8ff', emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.55 });
  const infoparkMat = new MeshStandardMaterial({ map: infoWinTex, emissiveMap: infoWinTex, emissive: '#2cf0d0', emissiveIntensity: 0.52, roughness: 0.28, metalness: 0.62 });
  const technoparkMat = new MeshStandardMaterial({ map: techWinTex, emissiveMap: techWinTex, emissive: '#9482ff', emissiveIntensity: 0.55, roughness: 0.28, metalness: 0.62 });
  const airportMat = new MeshStandardMaterial({ color: '#d8e0eb', roughness: 0.42, metalness: 0.35 });
  const beaconMat = new MeshBasicMaterial({ color: '#ff3344' });
  const airportBeacons = [];

  function addSignMesh(group, w, h, x, y, z, title, sub, bg, acc) {
    const tex = makeBuildingSignTex(title, sub, bg, acc);
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.position.set(x, y, z);
    group.add(m);
    return m;
  }

  function buildChurch() {
    const g = new Group();
    // Main nave
    const nave = new Mesh(new BoxGeometry(10, 7.5, 16), churchWhiteMat);
    nave.position.set(0, 3.75, 0);
    g.add(nave);
    // Pitched roof
    const roof = new Mesh(new ConeGeometry(8.2, 4.2, 4), collegeRoofMat);
    roof.position.set(0, 9.5, 0);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.95, 1, 1.5);
    g.add(roof);
    // Twin bell towers facing the road (+Z)
    [-4.2, 4.2].forEach((tx) => {
      const tower = new Mesh(new BoxGeometry(2.8, 12.5, 2.8), churchWhiteMat);
      tower.position.set(tx, 6.25, 7.2);
      g.add(tower);
      const spire = new Mesh(new ConeGeometry(2.1, 5.2, 4), churchWhiteMat);
      spire.position.set(tx, 15.1, 7.2);
      spire.rotation.y = Math.PI / 4;
      g.add(spire);
      // Glowing golden cross on top
      const vBar = new Mesh(new BoxGeometry(0.28, 2.2, 0.28), goldMat);
      vBar.position.set(tx, 18.6, 7.2);
      const hBar = new Mesh(new BoxGeometry(1.3, 0.26, 0.28), goldMat);
      hBar.position.set(tx, 18.95, 7.2);
      g.add(vBar, hBar);
    });
    // Central rose window & wooden entrance door
    const rose = new Mesh(new CircleGeometry(1.4, 24), stainedMat);
    rose.position.set(0, 6.1, 8.08);
    g.add(rose);
    const door = new Mesh(new BoxGeometry(2.2, 3.4, 0.2), collegeRoofMat);
    door.position.set(0, 1.7, 8.06);
    g.add(door);
    return g;
  }

  function buildCollege(name) {
    const g = new Group();
    // Main academic block
    const main = new Mesh(new BoxGeometry(18, 8.2, 9), collegeWallMat);
    main.position.set(0, 4.1, 0);
    g.add(main);
    // Warm pitched roof
    const roof = new Mesh(new BoxGeometry(19, 1.1, 9.8), collegeRoofMat);
    roof.position.set(0, 8.75, 0);
    g.add(roof);
    // Center portico with 4 columns
    const porticoRoof = new Mesh(new BoxGeometry(7.2, 0.65, 3.2), collegeRoofMat);
    porticoRoof.position.set(0, 5.1, 5.8);
    g.add(porticoRoof);
    [-2.7, -0.9, 0.9, 2.7].forEach((cx) => {
      const col = new Mesh(new CylinderGeometry(0.26, 0.3, 4.8, 12), churchWhiteMat);
      col.position.set(cx, 2.4, 6.9);
      g.add(col);
    });
    // Illuminated campus windows
    for (let r = 0; r < 2; r++) {
      for (let c = -3; c <= 3; c++) {
        if (Math.abs(c) < 2 && r === 0) continue;
        const win = new Mesh(new PlaneGeometry(1.4, 1.8), new MeshBasicMaterial({ color: '#ffe5a3' }));
        win.position.set(c * 2.3, 2.5 + r * 3.3, 4.56);
        g.add(win);
      }
    }
    addSignMesh(g, 9.2, 2.3, 0, 10.6, 4.6, name, 'COLLEGE CAMPUS', '#1b2738', '#ffd966');
    return g;
  }

  function buildOffice(height = 18, width = 9.5) {
    const g = new Group();
    const tower = new Mesh(new BoxGeometry(width, height, width * 0.85), officeMat);
    tower.position.set(0, height / 2, 0);
    g.add(tower);
    const cap = new Mesh(new BoxGeometry(width + 0.5, 0.8, width * 0.85 + 0.5), glassDarkMat);
    cap.position.set(0, height + 0.4, 0);
    g.add(cap);
    const strip = new Mesh(new BoxGeometry(width + 0.2, 0.22, 0.25), new MeshBasicMaterial({ color: '#66b2ff' }));
    strip.position.set(0, height - 0.6, width * 0.425 + 0.08);
    g.add(strip);
    return g;
  }

  function buildInfopark() {
    const g = new Group();
    const main = new Mesh(new BoxGeometry(16, 20, 10), infoparkMat);
    main.position.set(0, 10, 0);
    g.add(main);
    const wing = new Mesh(new BoxGeometry(11, 13.5, 9), infoparkMat);
    wing.position.set(10, 6.75, 1.2);
    g.add(wing);
    // Glowing cyan architectural crown
    const crown = new Mesh(new BoxGeometry(16.6, 0.45, 10.6), new MeshBasicMaterial({ color: '#2cf0d0' }));
    crown.position.set(0, 20.1, 0);
    g.add(crown);
    addSignMesh(g, 11, 2.75, 0, 22.1, 5.2, 'INFOPARK', 'KOCHI · IT HUB', '#06262a', '#2cf0d0');
    return g;
  }

  function buildTechnopark() {
    const g = new Group();
    const t1 = new Mesh(new BoxGeometry(11, 22, 9.5), technoparkMat);
    t1.position.set(-6.5, 11, 0);
    g.add(t1);
    const t2 = new Mesh(new BoxGeometry(11, 17, 9.5), technoparkMat);
    t2.position.set(6.5, 8.5, 0.8);
    g.add(t2);
    const bridge = new Mesh(new BoxGeometry(5, 3.2, 4.5), glassDarkMat);
    bridge.position.set(0, 10.5, 0.4);
    g.add(bridge);
    const crown = new Mesh(new BoxGeometry(11.5, 0.45, 10), new MeshBasicMaterial({ color: '#a58bff' }));
    crown.position.set(-6.5, 22.1, 0);
    g.add(crown);
    addSignMesh(g, 12.2, 3.05, 0, 19.6, 5.5, 'TECHNOPARK', 'TRIVANDRUM · PHASE I', '#180f38', '#a58bff');
    return g;
  }

  function buildAirport(name) {
    const g = new Group();
    // Wide modern curved terminal concourse
    const term = new Mesh(new BoxGeometry(24, 6.2, 11), airportMat);
    term.position.set(0, 3.1, 0);
    g.add(term);
    const glassWall = new Mesh(new PlaneGeometry(22.4, 3.6), new MeshBasicMaterial({ color: '#7fe7ff', transparent: true, opacity: 0.65 }));
    glassWall.position.set(0, 2.8, 5.56);
    g.add(glassWall);
    const roof = new Mesh(new BoxGeometry(26, 0.7, 13), glassDarkMat);
    roof.position.set(0, 6.55, 0.5);
    g.add(roof);
    // Air Traffic Control (ATC) tower
    const atcShaft = new Mesh(new CylinderGeometry(1.1, 1.5, 18, 12), airportMat);
    atcShaft.position.set(13, 9, -2);
    g.add(atcShaft);
    const atcCab = new Mesh(new CylinderGeometry(2.6, 1.8, 2.6, 12), glassDarkMat);
    atcCab.position.set(13, 18.8, -2);
    g.add(atcCab);
    const atcCap = new Mesh(new CylinderGeometry(2.8, 2.8, 0.45, 12), airportMat);
    atcCap.position.set(13, 20.3, -2);
    g.add(atcCap);
    const beacon = new Mesh(new SphereGeometry(0.45, 10, 10), beaconMat);
    beacon.position.set(13, 21.4, -2);
    g.add(beacon);
    airportBeacons.push(beacon);
    addSignMesh(g, 11, 2.75, 0, 8.6, 5.8, name, 'INTERNATIONAL AIRPORT', '#0c1c30', '#7fe7ff');
    return g;
  }

  function placeLandmark(mesh, frac, side, distOut, clearR) {
    const d = lerp(stopDist(0) + 18, stopDist(S - 1) - 10, clamp(frac, 0, 1));
    const fr = frameAt(d);
    const lat = side * (HALF + distOut);
    mesh.position.set(fr.p.x + fr.r.x * lat, 0, fr.p.z + fr.r.z * lat);
    // Face toward the road
    const tx = -fr.r.x * side;
    const tz = -fr.r.z * side;
    mesh.rotation.y = Math.atan2(tx, tz);
    scene.add(mesh);
    keepClear.push([mesh.position.x, mesh.position.z, clearR]);
    propOccluders.push({ obj: mesh, x: mesh.position.x, z: mesh.position.z, r: clearR * 0.72, lo: 0, hi: 80 });
  }

  // Place Kerala route landmarks along both sides of the highway
  placeLandmark(buildChurch(), 0.08, 1, 21, 14);                     // Marth Mariam Basilica Parel
  placeLandmark(buildOffice(15, 9), 0.16, -1, 19, 9);
  placeLandmark(buildCollege('KCMT'), 0.28, 1, 22, 15);              // Kristu Jyoti College (KCMT)
  placeLandmark(buildChurch(), 0.36, -1, 22, 14);
  placeLandmark(buildCollege('CEC'), 0.47, 1, 22, 15);               // College of Engineering Chengannur
  placeLandmark(buildOffice(19, 10), 0.56, -1, 20, 10);
  placeLandmark(buildAirport('COCHIN AIRPORT'), 0.65, -1, 26, 20);   // Ernakulam / Cochin Airport
  placeLandmark(buildInfopark(), 0.75, 1, 24, 19);                   // Infopark Kakkanad
  placeLandmark(buildOffice(17, 9.5), 0.82, -1, 20, 10);
  placeLandmark(buildAirport('TRV AIRPORT'), 0.89, -1, 26, 20);      // Thiruvananthapuram Airport
  placeLandmark(buildTechnopark(), 0.96, 1, 24, 15);                 // Technopark Kazhakkoottam

  /* ---- Trees: coconut palms lining the road, broadleaf mango and jackfruit trees behind ---- */
  const PALM_H = 8.6;
  const PALM_BEND = 0.012; // trunk leans: x offset grows with height²
  const palmTrunkGeo = new CylinderGeometry(0.14, 0.24, PALM_H, 7, 5);
  palmTrunkGeo.translate(0, PALM_H / 2, 0);
  {
    const p = palmTrunkGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + PALM_BEND * p.getY(i) * p.getY(i));
    palmTrunkGeo.computeVertexNormals();
  }
  const palmCrownGeo = palmCrownGeometry();
  palmCrownGeo.translate(PALM_BEND * PALM_H * PALM_H, PALM_H, 0);
  const leafTrunkGeo = new CylinderGeometry(0.2, 0.32, 3.4, 6);
  leafTrunkGeo.translate(0, 1.7, 0);
  const leafCrownGeo = broadleafCrownGeometry();
  const treeN = LOW ? 300 : 680;
  const palmN = Math.round(treeN * 0.55);
  const leafN = treeN - palmN;
  const trunkMat = pbr({ color: '#4d3d30', pbr: 'bark' });
  const palmTrunks = new InstancedMesh(palmTrunkGeo, trunkMat, palmN);
  const palmCrowns = new InstancedMesh(palmCrownGeo, pbr({ side: DoubleSide, pbr: 'leaf' }), palmN);
  const leafTrunks = new InstancedMesh(leafTrunkGeo, trunkMat, leafN);
  const leafCrowns = new InstancedMesh(leafCrownGeo, pbr({ flatShading: true, pbr: 'leaf' }), leafN);
  const palmCols = ['#3f6127', '#4b6c2c', '#36561f', '#58743a'].map((h) => new Color(h));
  const leafCols = ['#27431f', '#305025', '#203b1b', '#39562b', '#2b4b2d'].map((h) => new Color(h));
  const clearOfPlaces = (x, z) => keepClear.every(([kx, kz, kr]) => (kx - x) ** 2 + (kz - z) ** 2 > kr * kr);
  const plant = (crowns, trunks, n, minLat, spread, cols, scaleMin, scaleRange, tilt) => {
    const spots = new Float32Array(n * 3); // x, z, scale of each tree, for camera occlusion checks
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 8; tries++) {
      const d = rnd() * L;
      frameAt(d, f);
      const side = rnd() < 0.5 ? -1 : 1;
      const lat = side * (HALF + minLat + Math.pow(rnd(), 1.5) * spread);
      const x = f.p.x + f.r.x * lat + (rnd() - 0.5) * 5;
      const z = f.p.z + f.r.z * lat + (rnd() - 0.5) * 5;
      if (!clearOfRoad(x, z, HALF + minLat - 0.6) || !clearOfPlaces(x, z)) continue;
      dummy.position.set(x, 0, z);
      dummy.rotation.set((rnd() - 0.5) * tilt, rnd() * Math.PI * 2, (rnd() - 0.5) * tilt);
      const scale = scaleMin + rnd() * scaleRange;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      spots.set([x, z, scale], placed * 3);
      crowns.setMatrixAt(placed, dummy.matrix);
      trunks.setMatrixAt(placed, dummy.matrix);
      crowns.setColorAt(placed, cols[Math.floor(rnd() * cols.length)]);
      placed++;
    }
    crowns.count = trunks.count = placed;
    return spots;
  };
  // Tree shapes for occlusion, in unscaled metres: trunk radius, crown radius and crown height range
  const treeSets = [
    { crowns: palmCrowns, trunks: palmTrunks, spots: plant(palmCrowns, palmTrunks, palmN, 3.6, 46, palmCols, 0.8, 0.45, 0.14), trunkR: 1, crownR: 4.8, crownLo: 4.9, crownHi: 10.4 },
    { crowns: leafCrowns, trunks: leafTrunks, spots: plant(leafCrowns, leafTrunks, leafN, 7, 85, leafCols, 0.75, 0.9, 0.06), trunkR: 0.45, crownR: 3.6, crownLo: 2.1, crownHi: 7.6 },
  ];
  treeSets.forEach((t) => {
    t.saved = t.crowns.instanceMatrix.array.slice();
    t.hidden = new Uint8Array(t.crowns.count);
  });
  scene.add(palmTrunks, palmCrowns, leafTrunks, leafCrowns);

  /* Keep the car in sight: a tree, board or building that stands between the camera and the car
     (or around the camera) is folded away until the camera has passed it. The sight line is a band
     from the camera to the car's sills and roof, so a board hiding only the upper body counts too.
     eye = null shows everything again. */
  const SIGHT_LO = 0.35;
  const SIGHT_HI = 2.5;
  const sight = { dx: 0, dz: 0, len2: 1 };
  const blocks = (eye, tx, tz, x, z, r, lo, hi) => {
    const k = clamp(((x - eye.x) * sight.dx + (z - eye.z) * sight.dz) / sight.len2, 0, 1);
    if (Math.hypot(eye.x + sight.dx * k - x, eye.z + sight.dz * k - z) >= r) return false;
    const a = eye.y + (SIGHT_LO - eye.y) * k;
    const b = eye.y + (SIGHT_HI - eye.y) * k;
    return Math.max(a, b) > lo && Math.min(a, b) < hi;
  };
  const clearLineOfSight = (eye, tx, tz) => {
    if (eye) {
      sight.dx = tx - eye.x;
      sight.dz = tz - eye.z;
      sight.len2 = sight.dx * sight.dx + sight.dz * sight.dz || 1;
    }
    for (const t of treeSets) {
      const { spots, hidden, saved } = t;
      const cm = t.crowns.instanceMatrix.array;
      const tm = t.trunks.instanceMatrix.array;
      let changed = false;
      for (let i = 0; i < hidden.length; i++) {
        let block = 0;
        if (eye) {
          const x = spots[i * 3];
          const z = spots[i * 3 + 1];
          const s = spots[i * 3 + 2];
          block = blocks(eye, tx, tz, x, z, t.trunkR * s + 0.35, -1, 99) ||
            blocks(eye, tx, tz, x, z, t.crownR * s + 0.5, t.crownLo * s - 0.6, t.crownHi * s) ? 1 : 0;
        }
        if (block === hidden[i]) continue;
        hidden[i] = block;
        changed = true;
        const o = i * 16;
        if (block) {
          // Scale to nothing, parked under the ground
          for (let j = 0; j < 16; j++) cm[o + j] = tm[o + j] = 0;
          cm[o + 12] = tm[o + 12] = saved[o + 12];
          cm[o + 13] = tm[o + 13] = -60;
          cm[o + 14] = tm[o + 14] = saved[o + 14];
          cm[o + 15] = tm[o + 15] = 1;
        } else {
          for (let j = 0; j < 16; j++) cm[o + j] = tm[o + j] = saved[o + j];
        }
      }
      if (changed) t.crowns.instanceMatrix.needsUpdate = t.trunks.instanceMatrix.needsUpdate = true;
    }
    for (const p of propOccluders) p.obj.visible = !(eye && blocks(eye, tx, tz, p.x, p.z, p.r, p.lo, p.hi));
  };

  /* ---- The car ---- */
  const C = buildCar(envMap);
  scene.add(C.car);
  // ClearSight interior mirror: a rear-facing roof camera (the spare wheel blocks the rear glass)
  const mirrorCam = new PerspectiveCamera(44, 3, 0.5, 2600);

  /* ---- Wing mirrors: true reflections ----
     For each glass, the viewer's eye is mirrored through the glass plane and the scene is drawn
     from that virtual eye through an off-axis frustum whose edges pass exactly through the glass
     corners (generalised perspective projection). The near plane lies on the glass, so nothing
     behind the mirror leaks in, and the whole render target maps 1:1 onto the glass. */
  const wingCam = new PerspectiveCamera();
  wingCam.matrixAutoUpdate = false;
  wingCam.matrixWorldAutoUpdate = false;
  const gA = new Vector3();
  const gB = new Vector3();
  const gC = new Vector3();
  const gR = new Vector3();
  const gU = new Vector3();
  const gN = new Vector3();
  const gEye = new Vector3();
  const gTmp = new Vector3();
  function renderWingMirror(m, eye) {
    const mw = m.glass.matrixWorld;
    gA.set(m.hw, -m.hh, 0).applyMatrix4(mw); // lower-left, as seen from behind the glass
    gB.set(-m.hw, -m.hh, 0).applyMatrix4(mw); // lower-right
    gC.set(m.hw, m.hh, 0).applyMatrix4(mw); // upper-left
    gR.subVectors(gB, gA).normalize();
    gU.subVectors(gC, gA).normalize();
    gN.crossVectors(gR, gU).normalize(); // points out of the back of the glass
    const front = -gTmp.subVectors(eye, gA).dot(gN); // how far the eye is in front of the glass
    if (front < 0.02) return; // looking at the back of the mirror: nothing to reflect
    gEye.copy(eye).addScaledVector(gN, 2 * front);
    const near = Math.max(0.02, front - 0.004);
    const s = near / front;
    let l = gR.dot(gTmp.subVectors(gA, gEye)) * s;
    let r = gR.dot(gTmp.subVectors(gB, gEye)) * s;
    let b = gU.dot(gTmp.subVectors(gA, gEye)) * s;
    let t = gU.dot(gTmp.subVectors(gC, gEye)) * s;
    if (m.convex !== 1) {
      // Convex glass: a wider field of view around the centre of the mirror
      const mx = (l + r) / 2;
      const my = (b + t) / 2;
      const hx = ((r - l) / 2) * m.convex;
      const hy = ((t - b) / 2) * m.convex;
      l = mx - hx;
      r = mx + hx;
      b = my - hy;
      t = my + hy;
    }
    wingCam.projectionMatrix.makePerspective(l, r, t, b, near, 2600);
    wingCam.projectionMatrixInverse.copy(wingCam.projectionMatrix).invert();
    wingCam.matrixWorld.makeBasis(gR, gU, gN).setPosition(gEye);
    wingCam.matrixWorldInverse.copy(wingCam.matrixWorld).invert();
    m.glass.visible = false; // never sample a texture while drawing into it
    renderer.setRenderTarget(m.rt);
    renderer.render(scene, wingCam);
    m.glass.visible = true;
  }

  /* ---- On-screen rear mirror ----
     In the cockpit on narrow screens (portrait phones) the interior mirror falls outside the view.
     Its live image is then shown at the top centre, like a driving game. */
  const hudScene = new Scene();
  const hudCam = new OrthographicCamera(0, 1, 1, 0, -1, 1);
  const hudTopEl = $('.hud-top');
  const rearInset = (() => {
    const geo = rearInsetGeometry();
    const g = new Group();
    const hudMat = (opts) => new MeshBasicMaterial({ depthTest: false, depthWrite: false, ...opts });
    const rim = new Mesh(geo, hudMat({ color: '#454a56', toneMapped: false }));
    const frame = new Mesh(geo, hudMat({ color: '#0e1014', toneMapped: false }));
    const glass = new Mesh(geo, hudMat({ map: C.mirrorRT.texture, color: '#dfe8f2' }));
    [rim, frame, glass].forEach((m, i) => (m.renderOrder = i));
    g.add(rim, frame, glass);
    g.visible = false;
    hudScene.add(g);
    return { g, rim, frame, glass };
  })();
  function layoutHud(w, h) {
    hudCam.right = w;
    hudCam.top = h;
    hudCam.updateProjectionMatrix();
    const wide = window.innerWidth > 900;
    const iw = clamp(w * 0.56, 150, 300);
    const ih = iw / 3;
    let top = (hudTopEl ? hudTopEl.getBoundingClientRect().bottom : 56) + 12;
    const tripBox = tripEl ? tripEl.getBoundingClientRect() : null;
    // Up to 900px the trip meter is a bar under the top bar, with the current stop's name below it
    if (!wide && tripBox && tripBox.height) top = Math.max(top, tripBox.bottom + 34);
    const place = (mesh, pad) => {
      mesh.position.set((w - iw) / 2 - pad, h - top - ih - pad, 0);
      mesh.scale.set(iw + pad * 2, ih + pad * 2, 1);
    };
    place(rearInset.rim, 7);
    place(rearInset.frame, 5.5);
    place(rearInset.glass, 0);
  }

  /* ---- Camera rig ---- */
  const CHASE_POS = new Vector3(0, 3.5, -9.4);
  const CHASE_LOOK = new Vector3(0, 1.5, 5);
  const PARK_POS = new Vector3(7.6, 2.7, -5.0); // rear three-quarter: side profile, spare wheel, billboard behind
  const PARK_LOOK = new Vector3(-2.4, 2.2, 3.6);
  const START_POS = new Vector3(5.6, 2.1, 7.2); // start line: front three-quarter (headlights and grille)
  const START_LOOK = new Vector3(-0.4, 1.3, 0.4);
  // Cockpit: the co-passenger's eye (left seat, local +X), body-local coordinates
  const EYE = new Vector3(0.38, 1.65, -0.15);
  let cockpitYaw = 0.16; // turn the head slightly towards the road ahead
  let framing = 1;
  let baseFov = 50;

  function layout() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const wide = window.innerWidth > 900;
    const landscapePhone = !wide && window.innerHeight <= 500 && w > h;
    if (insideView) {
      // Portrait phones: lift the horizon into the top part of the screen, above the cards
      camera.setViewOffset(w, h, 0, wide || landscapePhone ? 0 : 0.2 * h, w, h);
      // About 102° across on a 16:9 screen, kept between 58° and 70° tall so the view never looks
      // fish-eyed. Screens too narrow for the interior mirror show it at the top instead.
      const fit = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(51)) / camera.aspect));
      baseFov = camera.aspect < 1 ? 66 : clamp(fit, 58, 70);
      cockpitYaw = camera.aspect < 1 ? 0.05 : 0.16;
      camera.near = 0.08;
    } else {
      let ox = 0;
      let oy = 0;
      if (wide) ox = -0.17 * w;
      else if (landscapePhone) ox = -0.22 * w;
      else oy = 0.22 * h;
      camera.setViewOffset(w, h, ox, oy, w, h);
      baseFov = camera.aspect < 1 ? 58 : 50;
      camera.near = 0.5;
    }
    framing = camera.aspect < 1.3 ? clamp(1.3 / camera.aspect, 1, 2.3) : 1;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    layoutHud(w, h);
  }
  layout();

  function setInsideView(on) {
    C.cockpit.visible = on;
    C.windshield.visible = !on;
    C.setCabinGlass(on);
    // From the seat only the interior rear mirror is shown, so the two wing mirrors go
    C.wingMirrors.forEach((m) => m.parts.forEach((p) => (p.visible = !on)));
    if (!on) {
      camera.up.set(0, 1, 0);
      rearInset.g.visible = false;
    }
    layout();
  }

  /* ---- State ---- */
  const U = [];
  for (let i = 0; i < S; i++) U.push(stopDist(i));
  let carD = U[0];
  let speed = 0;
  let lastSpeed = 0;
  let steer = 0;
  let laneShift = 0;
  let spin = 0;
  let parked = 1;
  let camYaw = null;
  let brake = 0;
  let clusterKey = '';
  let frameNo = 0;
  const frustum = new Frustum();
  const projScreen = new Matrix4();
  const camPos = new Vector3();
  const lookPos = new Vector3();
  const tmp = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
  const tmp2 = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
  const off = new Vector3();
  const look = new Vector3();

  function setLights(on) {
    C.spots.forEach((s) => (s.visible = on));
    C.beams.forEach((b) => (b.visible = on));
    C.headMat.color.set(on ? '#eef7ff' : '#4a5160');
    C.drlMat.color.set(on ? '#d8f1ff' : '#323a46');
  }

  /* Tap the car to honk */
  const ray = new Raycaster();
  const ndc = new Vector2();
  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(C.car, true).length) horn();
  });

  // Signs and screens used to skip the tone mapping. The last pass covers everything, so they get the light it takes away.
  const unlit = new Set();
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.toneMapped === false && m.color) unlit.add(m); });
  unlit.forEach((m) => m.color.multiplyScalar(1.55));

  /* Adaptive quality: drop the pixel ratio if frames are slow */
  let slowTime = 0;
  let frameAvg = 16;

  function update(dt, time, targetS) {
    frameAvg = lerp(frameAvg, dt * 1000, 0.05);
    if (frameAvg > 34 && dprCap > 1) {
      slowTime += dt;
      if (slowTime > 2) {
        dprCap = Math.max(1, dprCap - 0.5);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
        layout();
        slowTime = 0;
      }
    } else slowTime = 0;

    // Target distance along the road from the scroll position
    const i0 = Math.floor(targetS);
    const i1 = Math.min(S - 1, i0 + 1);
    const targetD = lerp(U[i0], U[i1], targetS - i0);
    const prevD = carD;
    const err = targetD - carD;
    const maxStep = (75 + Math.abs(err) * 0.7) * dt; // a top speed, so long jumps still look like driving
    carD += clamp(err * (1 - Math.exp(-(reduceMotion ? 8 : 2.4) * dt)), -maxStep, maxStep);
    if (Math.abs(carD - targetD) < 0.002) carD = targetD;
    const ds = carD - prevD;
    const v = dt > 0 ? ds / dt : 0;
    lastSpeed = speed;
    speed = damp(speed, v, 10, dt);
    const accel = dt > 0 ? (speed - lastSpeed) / dt : 0;
    carS = clamp(U.length > 1 ? (carD - U[0]) / (U[1] - U[0]) : 0, 0, S - 1);

    // Lateral steering via Left / Right arrow keys or on-screen arrow pad
    const steerCmd = (driveInput.left ? -1 : 0) + (driveInput.right ? 1 : 0); // -1 = left (-r), +1 = right (+r)
    const minShift = -(HALF - 1.35) - LANE; // left asphalt edge relative to LANE
    const maxShift = HALF - 1.35 - LANE; // right asphalt edge relative to LANE
    if (steerCmd !== 0) {
      laneShift = clamp(laneShift + steerCmd * 3.8 * dt, minShift, maxShift);
    } else if (Math.abs(speed) > 0.2 || parked < 0.85) {
      laneShift = damp(laneShift, 0, 1.3, dt);
    }
    const latOffset = LANE + laneShift;

    // Place the car
    frameAt(carD, tmp);
    const yaw = Math.atan2(tmp.t.x, tmp.t.z);
    C.car.position.set(tmp.p.x + tmp.r.x * latOffset, 0, tmp.p.z + tmp.r.z * latOffset);
    C.car.rotation.y = yaw;
    frameAt(carD + 5, tmp2);
    const yaw2 = Math.atan2(tmp2.t.x, tmp2.t.z);
    const kappa = wrapAngle(yaw2 - yaw) / 5;
    const manualSteerAngle = -steerCmd * 0.42; // +angle rotates +Z toward +X (left)
    steer = damp(steer, clamp(Math.atan(2.8 * kappa) * 1.8 + manualSteerAngle, -0.55, 0.55), 9, dt);
    C.pivots.forEach((p) => (p.rotation.y = steer));
    C.steeringWheel.rotation.z = steer * 3.0;
    spin += ds / C.wheelRadius;
    C.wheels.forEach((w) => (w.rotation.x = spin));
    const rollT = clamp(kappa * speed * Math.abs(speed) * 0.0011 - steerCmd * 0.045, -0.075, 0.075);
    const pitchT = clamp(-accel * 0.0035 * Math.sign(speed || 1), -0.038, 0.048);
    C.body.rotation.z = damp(C.body.rotation.z, rollT, 6, dt);
    C.body.rotation.x = damp(C.body.rotation.x, pitchT, 6, dt);
    C.body.position.y = reduceMotion ? 0 : Math.sin(time * 9) * 0.006 * Math.min(1, Math.abs(speed) / 10);

    // Lights: brake when slowing down, reverse lights when backing up
    const braking = Math.abs(speed) > 1.5 && accel * Math.sign(speed) < -3;
    brake = damp(brake, braking ? 1 : 0, 12, dt);
    C.tailMat.emissiveIntensity = 0.6 + brake * 1.4;
    C.revMat.emissiveIntensity = speed < -0.6 ? 2.4 : 0;
    flash = Math.max(0, flash - dt);
    const fl = flash > 0 ? 1 + Math.abs(Math.sin(flash * 28)) * 1.4 : 1;
    C.spots.forEach((s) => (s.intensity = (LOW ? 280 : 175) * fl));
    C.beamMat.uniforms.strength.value = fl;

    // Indicators: ON/OFF hazard blink button, or auto-blink active side while steering left/right
    const blinkOn = Math.sin(time * Math.PI * 2 * 1.65) > -0.05;
    const leftInd = (indicatorsOn || steerCmd < 0) && blinkOn;
    const rightInd = (indicatorsOn || steerCmd > 0) && blinkOn;
    C.indLeftMat.emissiveIntensity = leftInd ? 1.9 : 0;
    C.indRightMat.emissiveIntensity = rightInd ? 1.9 : 0;
    C.indLeftMat.color.set(leftInd ? '#ffcf56' : '#3b2204');
    C.indRightMat.color.set(rightInd ? '#ffcf56' : '#3b2204');
    C.indLeftSprites.forEach((sp) => (sp.material.opacity = leftInd ? 0.92 : 0));
    C.indRightSprites.forEach((sp) => (sp.material.opacity = rightInd ? 0.92 : 0));

    // Body pose for this frame: the cockpit camera and the mirror glass ride on it
    C.car.updateMatrixWorld(true);

    // Camera: interior cockpit view from the co-passenger seat (left side, local +X).
    // Eye, gaze and "up" are body-local, so the view pitches and rolls with the suspension.
    if (insideView) {
      const bm = C.body.matrixWorld;
      camPos.copy(EYE).applyMatrix4(bm);
      lookPos.set(EYE.x - Math.tan(cockpitYaw) * 10.8, 1.42, 10.5).applyMatrix4(bm);
      camera.up.set(0, 1, 0).transformDirection(bm);
      camera.position.copy(camPos);
      camera.lookAt(lookPos);
      camYaw = yaw;
    } else {
      const moving = Math.abs(speed) > 2.2 ? 1 : 0;
      parked = damp(parked, 1 - moving, moving ? 2.4 : 1.1, dt);
      const k = smooth(clamp(parked, 0, 1));
      const atStart = carS < 0.5;
      off.lerpVectors(CHASE_POS, atStart ? START_POS : PARK_POS, k);
      look.lerpVectors(CHASE_LOOK, atStart ? START_LOOK : PARK_LOOK, k);
      if (atStart) off.x += Math.sin(Math.PI * k) * 3; // swing wide around the car, not through it
      if (!reduceMotion) {
        off.x += Math.sin(time * 0.35) * 0.6 * k;
        off.y += Math.sin(time * 0.5) * 0.15 * k;
      }
      off.multiplyScalar(framing);
      off.y = Math.max(1.4, off.y / Math.sqrt(framing));
      if (camYaw === null) camYaw = yaw;
      camYaw += wrapAngle(yaw - camYaw) * (1 - Math.exp(-3.2 * dt));
      const fx = Math.sin(camYaw);
      const fz = Math.cos(camYaw);
      const rx = -fz;
      const rz = fx;
      const cpx = C.car.position.x;
      const cpz = C.car.position.z;
      camPos.set(cpx + rx * off.x + fx * off.z, off.y, cpz + rz * off.x + fz * off.z);
      lookPos.set(cpx + rx * look.x + fx * look.z, look.y, cpz + rz * look.x + fz * look.z);
      camera.position.copy(camPos);
      camera.lookAt(lookPos);
    }
    const fovKick = insideView ? 3 : 7;
    const fov = baseFov + (reduceMotion ? 0 : Math.min(1, Math.abs(speed) / 45) * fovKick);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    if (insideView) clearLineOfSight(null);
    else clearLineOfSight(camera.position, C.car.position.x, C.car.position.z);
    sky.position.copy(camera.position);
    sky.position.y = 0;
    stars.rotation.y = time * 0.004;

    // Blink red ATC aviation beacons on airport towers
    const beaconPulse = Math.sin(time * 4.2) > 0.25 ? 1.45 : 0.7;
    airportBeacons.forEach((b) => b.scale.setScalar(beaconPulse));

    // Wing mirrors (outside view only): re-render a glass only when it can be seen
    frameNo++;
    if (!insideView) {
      projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreen);
      C.wingMirrors.forEach((m, i) => {
        // They are small from the chase camera: refresh them on alternate frames
        if ((frameNo + i) % 2 || !frustum.intersectsObject(m.glass)) return;
        renderWingMirror(m, camera.position);
      });
    }

    // ClearSight rear-view mirror: the roof camera looks straight back down the road
    if (insideView) {
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const cpx = C.car.position.x;
      const cpz = C.car.position.z;
      C.car.visible = false;
      mirrorCam.position.set(cpx - fx * 2.6, 2.1, cpz - fz * 2.6);
      mirrorCam.lookAt(cpx - fx * 42, 1.5, cpz - fz * 42);
      renderer.setRenderTarget(C.mirrorRT);
      renderer.render(scene, mirrorCam);
      C.car.visible = true;
      // Both ends of the mirror have to be on screen, or it is shown at the top instead
      rearInset.g.visible = [-0.149, 0.149].some((x) => {
        gTmp.set(x, 0, 0).applyMatrix4(C.mirrorScreen.matrixWorld).project(camera);
        return Math.abs(gTmp.x) > 1 || Math.abs(gTmp.y) > 1 || gTmp.z > 1;
      });
      C.mirrorUnit.visible = !rearInset.g.visible;
    }
    grade.render(scene, camera);
    if (rearInset.g.visible) {
      renderer.autoClear = false;
      renderer.render(hudScene, hudCam);
      renderer.autoClear = true;
    }

    const kmh = Math.min(240, Math.abs(speed) * 1.6);
    const gear = Math.abs(speed) < 0.6 ? (parked > 0.6 ? 'P' : 'N') : speed > 0 ? 'D' : 'R';
    if (insideView) {
      // Redraw the instrument cluster only when a reading changes (saves a texture upload a frame)
      const key = `${Math.round(kmh)}|${gear}|${leftInd ? 1 : 0}${rightInd ? 1 : 0}`;
      if (key !== clusterKey) {
        clusterKey = key;
        C.drawCluster(kmh, gear, leftInd, rightInd);
      }
    }
    return { kmh, gear };
  }

  return { renderer, layout, update, setLights, setInsideView, canvas };
}

/* ==========================================================================
   3. Start
   ========================================================================== */
measure();
scene3d = initScene();
if (!scene3d) root.classList.add('no-webgl');

let resizeQueued = false;
function onResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    measure();
    if (scene3d) scene3d.layout();
  });
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', onResize);
window.addEventListener('load', measure);
if ('ResizeObserver' in window) new ResizeObserver(() => measure()).observe($('.route'));

let last = performance.now();
let readyShown = false;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  if (anim) {
    anim.t += dt;
    const f = Math.min(1, anim.t / anim.dur);
    window.scrollTo(0, anim.from + (anim.to - anim.from) * easeInOutCubic(f));
    if (f >= 1) anim = null;
  } else if (touring) {
    // Slow down to reading speed at each stop, speed up between stops
    const y = tourY;
    let reading = false;
    for (let i = 0; i < S; i++) {
      if (y >= tops[i] - vh * 0.08 && y < park[i][1]) reading = true;
    }
    const vel = reading ? (coarse ? 60 : 80) : vh * 0.55;
    tourY = Math.min(maxScroll, tourY + vel * dt);
    window.scrollTo(0, tourY);
    if (tourY >= maxScroll - 1) setTour(false);
  } else {
    // Arrow key / on-screen arrow pad smooth accelerator throttle
    const throttle = (driveInput.up ? 1 : 0) - (driveInput.down ? 1 : 0);
    const topScrollVel = vh * 1.15;
    const targetVel = throttle * topScrollVel;
    arrowScrollVel = damp(arrowScrollVel, targetVel, throttle !== 0 ? 4.5 : 6.0, dt);
    if (Math.abs(arrowScrollVel) > 1) {
      const nextY = clamp(window.scrollY + arrowScrollVel * dt, 0, maxScroll);
      window.scrollTo(0, nextY);
      if (nextY === 0 || nextY === maxScroll) arrowScrollVel = 0;
    } else if (throttle === 0) {
      arrowScrollVel = 0;
    }
  }

  const targetS = stopProgress(window.scrollY);
  let hud = { kmh: 0, gear: 'P' };
  if (scene3d) hud = scene3d.update(dt, now / 1000, targetS);
  else carS = targetS;
  updateHud(hud.kmh, hud.gear);

  if (!readyShown) {
    readyShown = true;
    setTimeout(() => root.classList.add('is-ready'), scene3d ? 250 : 0);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

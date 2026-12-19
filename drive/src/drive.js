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
 *   - Without WebGL the page is still a normal scrolling profile (html.no-webgl).
 */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Raycaster,
  RepeatWrapping,
  Scene,
  Shape,
  ShaderMaterial,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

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
  ember: '#ff7a45',
  rose: '#ff3d8b',
  violet: '#7c5cff',
  cyan: '#7fe7ff',
  skyTop: '#04030b',
  skyMid: '#160d33',
  horizon: '#3b1742',
  glow: '#ff6a3d',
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
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  const k = e.key.toLowerCase();
  if (['arrowdown', 'arrowup', 'pagedown', 'pageup', ' ', 'home', 'end'].includes(k)) cancelAuto();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === 'h') horn();
  else if (k === 'l') toggleLights();
  else if (k === 'n') {
    cancelAuto();
    driveTo(currentStop() + 1);
  }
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

/* Asphalt with edge lines and a dashed centre line. Across = road width, down = 12 units of road */
function roadTextures() {
  const W = 256;
  const H = 512;
  const base = canvas2d(W, H);
  const glow = canvas2d(W, H);
  const b = base.getContext('2d');
  const g = glow.getContext('2d');
  b.fillStyle = '#1c1a26';
  b.fillRect(0, 0, W, H);
  const rnd = mulberry32(7);
  for (let i = 0; i < 5000; i++) {
    const v = 20 + Math.floor(rnd() * 26);
    b.fillStyle = `rgb(${v},${v},${v + 8})`;
    b.fillRect(rnd() * W, rnd() * H, 1.5, 1.5);
  }
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const lines = (ctx, white, amber) => {
    ctx.fillStyle = white;
    ctx.fillRect(10, 0, 7, H);
    ctx.fillRect(W - 17, 0, 7, H);
    ctx.fillStyle = amber;
    ctx.fillRect(W / 2 - 4, 40, 8, 200);
  };
  lines(b, '#d9d6e6', '#f2c35b');
  lines(g, '#8d8aa0', '#b8862a');
  return { map: texFrom(base), emissiveMap: texFrom(glow) };
}

function gridTextures() {
  const N = 128;
  const base = canvas2d(N, N);
  const glow = canvas2d(N, N);
  const b = base.getContext('2d');
  const g = glow.getContext('2d');
  b.fillStyle = '#0c0a18';
  b.fillRect(0, 0, N, N);
  b.fillStyle = '#231a48';
  b.fillRect(0, 0, N, 2);
  b.fillRect(0, 0, 2, N);
  g.fillStyle = '#000';
  g.fillRect(0, 0, N, N);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, N, 2);
  g.fillRect(0, 0, 2, N);
  const out = { map: texFrom(base), emissiveMap: texFrom(glow) };
  [out.map, out.emissiveMap].forEach((t) => {
    t.wrapS = t.wrapT = RepeatWrapping;
  });
  return out;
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
  ctx.fillStyle = '#f7f7f2';
  roundRect(ctx, 2, 2, c.width - 4, c.height - 4, 8);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#111';
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('SANJU', c.width / 2, c.height / 2 + 2);
}

/* A small coupe built from extruded side profiles. Local +Z is forward. */
function buildCar(envMap) {
  const car = new Group();
  const body = new Group();
  car.add(body);

  const paint = new MeshPhysicalMaterial({
    color: '#ff2f78',
    metalness: 0.55,
    roughness: 0.32,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
    envMap,
    envMapIntensity: 0.55,
  });
  const glass = new MeshPhysicalMaterial({
    color: '#0a0c18',
    metalness: 0.3,
    roughness: 0.06,
    envMap,
    envMapIntensity: 1.1,
  });
  const trim = new MeshStandardMaterial({ color: '#0d0c14', roughness: 0.6, metalness: 0.3 });
  const rubber = new MeshStandardMaterial({ color: '#111015', roughness: 0.9 });
  const rimMat = new MeshStandardMaterial({ color: '#c9cbe0', metalness: 0.9, roughness: 0.25, envMap, envMapIntensity: 0.9 });
  const headMat = new MeshBasicMaterial({ color: '#e9f6ff' });
  const tailMat = new MeshStandardMaterial({ color: '#3a0008', emissive: '#ff1030', emissiveIntensity: 1.6 });
  const revMat = new MeshStandardMaterial({ color: '#222', emissive: '#ffffff', emissiveIntensity: 0 });
  const neonMat = new MeshBasicMaterial({ color: PALETTE.cyan });

  // Side profile of the lower body (x = forward, y = up), with wheel arches
  const s = new Shape();
  s.moveTo(-2.2, 0.34);
  s.absarc(-1.4, 0.36, 0.56, Math.PI, 0, true);
  s.lineTo(0.84, 0.34);
  s.absarc(1.4, 0.36, 0.56, Math.PI, 0, true);
  s.lineTo(2.2, 0.34);
  s.lineTo(2.32, 0.48);
  s.lineTo(2.36, 0.66);
  s.lineTo(2.24, 0.8);
  s.lineTo(1.3, 0.97);
  s.lineTo(-1.5, 1.02);
  s.lineTo(-2.16, 0.98);
  s.lineTo(-2.3, 0.88);
  s.lineTo(-2.28, 0.5);
  s.lineTo(-2.2, 0.34);
  const lower = new ExtrudeGeometry(s, {
    depth: 1.62,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 18,
  });
  lower.translate(0, 0, -0.81);
  lower.rotateY(-Math.PI / 2);
  body.add(new Mesh(lower, paint));

  // Glass cabin, narrower than the body
  const c = new Shape();
  c.moveTo(1.34, 0.95);
  c.lineTo(0.36, 1.42);
  c.lineTo(-0.56, 1.44);
  c.lineTo(-1.56, 1.0);
  c.lineTo(-1.56, 0.95);
  c.lineTo(1.34, 0.95);
  const cabin = new ExtrudeGeometry(c, {
    depth: 1.34,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  cabin.translate(0, 0, -0.67);
  cabin.rotateY(-Math.PI / 2);
  body.add(new Mesh(cabin, glass));

  // Painted roof, A/B pillars
  const r = new Shape();
  r.moveTo(0.46, 1.36);
  r.lineTo(0.32, 1.48);
  r.lineTo(-0.52, 1.5);
  r.lineTo(-0.74, 1.38);
  r.lineTo(0.46, 1.36);
  const roof = new ExtrudeGeometry(r, { depth: 1.44, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });
  roof.translate(0, 0, -0.72);
  roof.rotateY(-Math.PI / 2);
  body.add(new Mesh(roof, paint));
  const pillar = new Mesh(new BoxGeometry(1.53, 0.46, 0.09), paint);
  pillar.position.set(0, 1.2, -0.12);
  body.add(pillar);

  // Lights, grille, plates, mirrors
  const addBox = (w, h, d, mat, x, y, z, parent = body) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // (the body bevel pushes the skin out by ~0.08, so lights sit just outside it)
  addBox(0.46, 0.1, 0.06, headMat, 0.58, 0.72, 2.43);
  addBox(0.46, 0.1, 0.06, headMat, -0.58, 0.72, 2.43);
  addBox(1.62, 0.035, 0.04, neonMat, 0, 0.79, 2.38); // light bar
  addBox(0.95, 0.15, 0.06, trim, 0, 0.5, 2.45); // grille
  addBox(1.9, 0.07, 0.16, trim, 0, 0.36, 2.36); // splitter
  addBox(1.7, 0.09, 0.06, tailMat, 0, 0.78, -2.4); // full-width tail light
  addBox(0.24, 0.07, 0.05, revMat, 0.55, 0.6, -2.4);
  addBox(0.24, 0.07, 0.05, revMat, -0.55, 0.6, -2.4);
  addBox(1.72, 0.12, 0.3, trim, 0, 0.36, -2.22); // diffuser
  [0.97, -0.97].forEach((x) => {
    addBox(0.04, 0.035, 3.6, neonMat, x, 0.9, 0.05); // neon side stripe
    addBox(0.06, 0.12, 1.76, trim, x * 0.99, 0.4, 0); // side skirt between the wheels
    addBox(0.16, 0.11, 0.26, paint, x * 1.02, 1.03, 1.05); // mirror
  });

  const plateTex = texFrom(drawPlateCanvas());
  const plateMat = new MeshBasicMaterial({ map: plateTex });
  const plateF = new Mesh(new PlaneGeometry(0.62, 0.16), plateMat);
  plateF.position.set(0, 0.5, 2.485);
  body.add(plateF);
  const plateR = plateF.clone();
  plateR.position.set(0, 0.56, -2.43);
  plateR.rotation.y = Math.PI;
  body.add(plateR);

  // Wheels: tyre + rim + spokes so the spin is visible
  const tyreGeo = new CylinderGeometry(0.4, 0.4, 0.3, 28);
  tyreGeo.rotateZ(Math.PI / 2);
  const rimGeo = new CylinderGeometry(0.26, 0.26, 0.31, 20);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new BoxGeometry(0.04, 0.46, 0.06);
  const wheels = [];
  const pivots = [];
  [
    [0.86, 1.4, true],
    [-0.86, 1.4, true],
    [0.86, -1.4, false],
    [-0.86, -1.4, false],
  ].forEach(([x, z, front]) => {
    const pivot = new Group();
    pivot.position.set(x, 0.4, z);
    const wheel = new Group();
    wheel.add(new Mesh(tyreGeo, rubber));
    wheel.add(new Mesh(rimGeo, rimMat));
    const side = Math.sign(x);
    for (let k = 0; k < 5; k++) {
      const sp = new Mesh(spokeGeo, trim);
      sp.position.x = side * 0.16;
      sp.rotation.x = (k / 5) * Math.PI;
      wheel.add(sp);
    }
    pivot.add(wheel);
    car.add(pivot);
    wheels.push(wheel);
    if (front) pivots.push(pivot);
  });

  // Neon underglow (also reads as a soft shadow)
  const glowTex = radialTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0.35)');
  const under = new Mesh(
    new PlaneGeometry(4.2, 7.2),
    new MeshBasicMaterial({ map: glowTex, color: PALETTE.violet, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false })
  );
  under.rotation.x = -Math.PI / 2;
  under.position.y = 0.06;
  car.add(under);

  // Headlights: real spotlights + soft beam cones
  const beamMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: { strength: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float strength; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.6) * 0.16 * strength; gl_FragColor = vec4(vec3(0.82,0.92,1.0) * a, a); }',
  });
  const beamGeo = new ConeGeometry(2.6, 13, 24, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 6.5);
  const beams = [];
  const spots = [];
  const spotXs = LOW ? [0] : [0.6, -0.6];
  [0.6, -0.6].forEach((x) => {
    const beam = new Mesh(beamGeo, beamMat);
    beam.position.set(x, 0.74, 2.32);
    beam.rotation.x = 0.05;
    car.add(beam);
    beams.push(beam);
  });
  spotXs.forEach((x) => {
    const spot = new SpotLight('#dfefff', LOW ? 260 : 160, 60, 0.42, 0.6, 1.4);
    spot.position.set(x, 0.75, 2.2);
    spot.target.position.set(x * 1.6, 0, 16);
    car.add(spot, spot.target);
    spots.push(spot);
  });

  return { car, body, wheels, pivots, spots, beams, beamMat, headMat, tailMat, revMat, neonMat, meshes: car };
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
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new Scene();
  scene.fog = new Fog(PALETTE.horizon, 36, LOW ? 330 : 430);

  const camera = new PerspectiveCamera(50, 1, 0.5, 2800);

  const pmrem = new PMREMGenerator(renderer);
  const envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  scene.add(new HemisphereLight('#8f80ff', '#1a0d1e', 1.1));
  const moon = new DirectionalLight('#c3ccff', 1.3);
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
  [rt.map, rt.emissiveMap].forEach((t) => {
    t.wrapT = RepeatWrapping;
    t.anisotropy = maxAniso;
  });
  const road = new Mesh(
    ribbon(HALF, 0.03, 12),
    new MeshStandardMaterial({
      map: rt.map,
      emissiveMap: rt.emissiveMap,
      emissive: '#ffffff',
      emissiveIntensity: 0.9,
      roughness: 0.82,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  scene.add(road);
  const shoulder = new Mesh(
    ribbon(HALF + 1.6, 0.015, 12),
    new MeshLambertMaterial({ color: '#15111f', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
  );
  scene.add(shoulder);

  /* ---- Ground with a faint neon grid ---- */
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  pts.forEach((p) => {
    box.minX = Math.min(box.minX, p.x);
    box.maxX = Math.max(box.maxX, p.x);
    box.minZ = Math.min(box.minZ, p.z);
    box.maxZ = Math.max(box.maxZ, p.z);
  });
  const cx = (box.minX + box.maxX) / 2;
  const cz = (box.minZ + box.maxZ) / 2;
  const gt = gridTextures();
  const groundSize = 3600;
  [gt.map, gt.emissiveMap].forEach((t) => {
    t.repeat.set(groundSize / 10, groundSize / 10);
    t.anisotropy = maxAniso;
  });
  const ground = new Mesh(
    new PlaneGeometry(groundSize, groundSize),
    new MeshLambertMaterial({ map: gt.map, emissiveMap: gt.emissiveMap, emissive: PALETTE.violet, emissiveIntensity: 0.32 })
  );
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
        float g = pow(max(dot(hdir, sunDir), 0.0), 4.0) * (1.0 - smoothstep(-0.02, 0.32, h));
        c += glow * g * 0.55;
        if (h < 0.0) c = horizon;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky.add(new Mesh(new SphereGeometry(2000, 32, 16), skyMat));

  const starCount = LOW ? 700 : 1500;
  const starPos = [];
  for (let i = 0; i < starCount; i++) {
    const th = rnd() * Math.PI * 2;
    const y = 0.08 + rnd() * 0.92;
    const rr = Math.sqrt(1 - y * y);
    starPos.push(Math.cos(th) * rr * 1700, y * 1700, Math.sin(th) * rr * 1700);
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new Float32BufferAttribute(starPos, 3));
  const stars = new Points(
    starGeo,
    new PointsMaterial({ color: '#ffffff', size: LOW ? 1.6 : 1.4, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false, depthWrite: false })
  );
  sky.add(stars);

  const moonSprite = new Sprite(
    new SpriteMaterial({ map: radialTexture('rgba(255,255,255,1)', 'rgba(255,240,230,0.3)'), color: '#ffe9e0', fog: false, depthWrite: false, transparent: true })
  );
  moonSprite.position.set(-0.55, 0.42, -0.72).normalize().multiplyScalar(1500);
  moonSprite.scale.setScalar(190);
  sky.add(moonSprite);

  /* ---- Distant mountains: dark silhouettes on the glowing horizon ---- */
  const mountainMat = new MeshBasicMaterial({ vertexColors: true, fog: false });
  const mountains = new Group();
  const mCount = LOW ? 18 : 28;
  for (let i = 0; i < mCount; i++) {
    const a = (i / mCount) * Math.PI * 2 + rnd() * 0.2;
    const R = 900 + rnd() * 300;
    const h = 110 + rnd() * 180;
    const g = new ConeGeometry(140 + rnd() * 120, h, 4 + Math.floor(rnd() * 3), 1);
    const col = [];
    const pos = g.attributes.position;
    const base = new Color('#2a1640');
    const peak = new Color('#0b0919');
    for (let k = 0; k < pos.count; k++) {
      const t = (pos.getY(k) + h / 2) / h;
      const cc = base.clone().lerp(peak, t);
      col.push(cc.r, cc.g, cc.b);
    }
    g.setAttribute('color', new Float32BufferAttribute(col, 3));
    const m = new Mesh(g, mountainMat);
    m.position.set(cx + Math.cos(a) * R, h / 2 - 8, cz + Math.sin(a) * R);
    m.rotation.y = rnd() * Math.PI;
    mountains.add(m);
  }
  scene.add(mountains);

  /* ---- Roadside: lamps, light pools, cat's eyes, trees ---- */
  const dummy = new Object3D();
  const f = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
  const lampStep = 26;
  const lampN = Math.floor(L / lampStep);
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
  for (let i = 0; i < lampN; i++) {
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
    poles.setMatrixAt(i, dummy.matrix);
    arms.setMatrixAt(i, dummy.matrix);
    heads.setMatrixAt(i, dummy.matrix);
    const hx = x + dx * 1.75;
    const hz = z + dz * 1.75;
    haloPos.push(hx, 6.1, hz);
    dummy.position.set(hx, 0.05, hz);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    pools.setMatrixAt(i, dummy.matrix);
  }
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
        color: '#7fe7ff',
        size: 0.9,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      })
    )
  );

  // Trees (kept off the road, even on bends)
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
  const treeN = LOW ? 300 : 700;
  const crownGeo = new ConeGeometry(1.5, 4.4, 6);
  crownGeo.translate(0, 3.1, 0);
  const trunkGeo = new CylinderGeometry(0.18, 0.26, 1.0, 5);
  trunkGeo.translate(0, 0.5, 0);
  const crowns = new InstancedMesh(crownGeo, new MeshLambertMaterial({ flatShading: true }), treeN);
  const trunks = new InstancedMesh(trunkGeo, new MeshLambertMaterial({ color: '#2b1d25' }), treeN);
  const treeCols = ['#1f5a55', '#2c2f6e', '#25496b', '#3b2a66'].map((h) => new Color(h));
  let placed = 0;
  for (let tries = 0; placed < treeN && tries < treeN * 6; tries++) {
    const d = rnd() * L;
    frameAt(d, f);
    const side = rnd() < 0.5 ? -1 : 1;
    const lat = side * (HALF + 4 + Math.pow(rnd(), 1.6) * 80);
    const x = f.p.x + f.r.x * lat + (rnd() - 0.5) * 6;
    const z = f.p.z + f.r.z * lat + (rnd() - 0.5) * 6;
    if (!clearOfRoad(x, z, HALF + 3.6)) continue;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.7 + rnd() * 1.1);
    dummy.updateMatrix();
    crowns.setMatrixAt(placed, dummy.matrix);
    trunks.setMatrixAt(placed, dummy.matrix);
    crowns.setColorAt(placed, treeCols[Math.floor(rnd() * treeCols.length)]);
    placed++;
  }
  crowns.count = trunks.count = placed;
  scene.add(crowns, trunks);

  /* ---- Billboards: one per stop ---- */
  const photo = new Image();
  photo.decoding = 'async';
  const boards = [];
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
    boards.push({ cnv, tex, data });
  }
  const redrawBoards = () =>
    boards.forEach((b) => {
      drawBoard(b.cnv, b.data, b.data.photo ? photo : null);
      b.tex.needsUpdate = true;
    });
  photo.onload = redrawBoards;
  photo.src = '../assets/images/profile.webp';
  if (document.fonts && document.fonts.load) {
    Promise.allSettled([
      document.fonts.load('700 100px "Space Grotesk"'),
      document.fonts.load('500 30px "Inter"'),
      document.fonts.load('500 30px "JetBrains Mono"'),
      document.fonts.load('900 100px "Font Awesome 5 Free"'),
    ]).then(redrawBoards);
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

  /* ---- The car ---- */
  const C = buildCar(envMap);
  scene.add(C.car);

  /* ---- Camera rig ---- */
  const CHASE_POS = new Vector3(0, 3.0, -8.6);
  const CHASE_LOOK = new Vector3(0, 1.2, 5);
  const PARK_POS = new Vector3(6.6, 2.6, -6.6);
  const PARK_LOOK = new Vector3(-2.6, 2.0, 3.8);
  let framing = 1;
  let baseFov = 50;

  function layout() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const wide = window.innerWidth > 900;
    const landscapePhone = !wide && window.innerHeight <= 500 && w > h;
    let ox = 0;
    let oy = 0;
    if (wide) ox = -0.17 * w;
    else if (landscapePhone) ox = -0.22 * w;
    else oy = 0.22 * h;
    camera.setViewOffset(w, h, ox, oy, w, h);
    baseFov = camera.aspect < 1 ? 58 : 50;
    framing = camera.aspect < 1.3 ? clamp(1.3 / camera.aspect, 1, 2.3) : 1;
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
  }
  layout();

  /* ---- State ---- */
  const U = [];
  for (let i = 0; i < S; i++) U.push(stopDist(i));
  let carD = U[0];
  let speed = 0;
  let lastSpeed = 0;
  let steer = 0;
  let spin = 0;
  let parked = 1;
  let camYaw = null;
  let brake = 0;
  const camPos = new Vector3();
  const lookPos = new Vector3();
  const tmp = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
  const tmp2 = { p: new Vector3(), t: new Vector3(), r: new Vector3() };
  const off = new Vector3();
  const look = new Vector3();

  function setLights(on) {
    C.spots.forEach((s) => (s.visible = on));
    C.beams.forEach((b) => (b.visible = on));
    C.headMat.color.set(on ? '#e9f6ff' : '#4a5160');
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

    // Place the car
    frameAt(carD, tmp);
    const yaw = Math.atan2(tmp.t.x, tmp.t.z);
    C.car.position.set(tmp.p.x + tmp.r.x * LANE, 0, tmp.p.z + tmp.r.z * LANE);
    C.car.rotation.y = yaw;
    frameAt(carD + 5, tmp2);
    const yaw2 = Math.atan2(tmp2.t.x, tmp2.t.z);
    const kappa = wrapAngle(yaw2 - yaw) / 5;
    steer = damp(steer, clamp(Math.atan(2.8 * kappa) * 1.8, -0.5, 0.5), 8, dt);
    C.pivots.forEach((p) => (p.rotation.y = steer));
    spin += ds / 0.4;
    C.wheels.forEach((w) => (w.rotation.x = spin));
    const rollT = clamp(kappa * speed * Math.abs(speed) * 0.0011, -0.06, 0.06);
    const pitchT = clamp(-accel * 0.0035 * Math.sign(speed || 1), -0.035, 0.045);
    C.body.rotation.z = damp(C.body.rotation.z, rollT, 6, dt);
    C.body.rotation.x = damp(C.body.rotation.x, pitchT, 6, dt);
    C.body.position.y = reduceMotion ? 0 : Math.sin(time * 9) * 0.006 * Math.min(1, Math.abs(speed) / 10);

    // Lights: brake when slowing down, reverse lights when backing up
    const braking = Math.abs(speed) > 1.5 && accel * Math.sign(speed) < -3;
    brake = damp(brake, braking ? 1 : 0, 12, dt);
    C.tailMat.emissiveIntensity = 1.6 + brake * 4.5;
    C.revMat.emissiveIntensity = speed < -0.6 ? 2.2 : 0;
    flash = Math.max(0, flash - dt);
    const fl = flash > 0 ? 1 + Math.abs(Math.sin(flash * 28)) * 1.4 : 1;
    C.spots.forEach((s) => (s.intensity = (LOW ? 260 : 160) * fl));
    C.beamMat.uniforms.strength.value = fl;

    // Camera: chase while moving, a three-quarter view when parked by a billboard
    const moving = Math.abs(speed) > 2.2 ? 1 : 0;
    parked = damp(parked, 1 - moving, moving ? 2.4 : 1.1, dt);
    const k = smooth(clamp(parked, 0, 1));
    off.lerpVectors(CHASE_POS, PARK_POS, k);
    look.lerpVectors(CHASE_LOOK, PARK_LOOK, k);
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
    const fov = baseFov + (reduceMotion ? 0 : Math.min(1, Math.abs(speed) / 45) * 7);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    sky.position.copy(camera.position);
    sky.position.y = 0;
    stars.rotation.y = time * 0.004;

    renderer.render(scene, camera);

    const kmh = Math.min(240, Math.abs(speed) * 1.6);
    const gear = Math.abs(speed) < 0.6 ? (parked > 0.6 ? 'P' : 'N') : speed > 0 ? 'D' : 'R';
    return { kmh, gear };
  }

  return { renderer, layout, update, setLights, canvas };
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

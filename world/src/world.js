/*
 * Sanju Antony — World mode (Three.js + cannon-es)
 *
 * Source file. The page loads the bundled, minified copy: ../assets/js/world.min.js
 * Rebuild after editing (from the repository root):  npm run build:world
 *
 * How it works:
 *   - A free-roam island. An auto-rickshaw (cannon-es RaycastVehicle) drives anywhere on it.
 *   - Units are metres. +x is right, +z is towards the camera, so every sign faces +z.
 *   - The ground is one painted canvas (grass, red-earth roads, lettering). The same canvas
 *     is the minimap.
 *   - Page content lives in index.html (#profile). Driving onto a pad opens the matching part
 *     of it in a <dialog>. Without WebGL the page is simply that content (html.no-webgl).
 *   - Cameras: from above, following (C), and from the driver's seat (V, see seatCamera).
 *   - Everything 3D is drawn in code: there are no model files to load.
 *   - vehicles.js: the car, jeep, truck, bus, plane and helicopter you can swap to; machines.js: the building-site
 *     machines. activities.js: the Activity Ground, where each one has a job. autoplay.js: the self-driving tour.
 */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import LETTERS from './letters.json';
import { VEHICLES, buildVehicle } from './vehicles.js';
import { makeAutoplay } from './autoplay.js';
import { JOBS, inYard, makeActivities, paintYard } from './activities.js';
import { HEAD, buildTrail, fordAt, inTrail, mudAt, paintTrail } from './offroad.js';
import { bake, mapLabel, startSize } from './extras.js';
import { coated, makeGrade, pbr, skyLight, upright, waterPbr } from './look.js';

const root = document.documentElement;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const { clamp, lerp } = THREE.MathUtils;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = window.matchMedia('(pointer: coarse)').matches;
const LOW = coarse || (navigator.hardwareConcurrency || 8) <= 4;

/* Repeatable random numbers, so the island is the same on every visit */
let seed = 20255;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const range = (a, b) => a + (b - a) * rnd();

const C = {
  grass: '#7fae4a', grassDark: '#6a9a3d', sand: '#ecd29a', earth: '#b9552f', earthDark: '#9a4326',
  cream: '#fff3d6', ink: '#1f1a17', yellow: '#ffc21a', red: '#d63c26', green: '#0c7a58', blue: '#1f6fb2',
  wood: '#8a5a34', tile: '#c4502c', wall: '#f6e3bd',
};
const DISPLAY = '"Baloo Chettan 2", "Trebuchet MS", sans-serif';

/* ------------------------------------------------------------------ */
/* Content: read from the page, so there is one copy of the text       */
/* ------------------------------------------------------------------ */
const projects = $$('#work .project').map((el) => ({
  el,
  title: $('h3', el).textContent.trim(),
  img: $('img', el)?.getAttribute('src'),
  contain: !!$('.logo-img', el),
  qa: el.dataset.category === 'qa',
}));
const certs = $$('#certifications .cert').map((el) => ({
  title: $('span', el).textContent.trim(),
  img: $('img', el).getAttribute('src'),
  full: el.dataset.full,
  name: el.dataset.title,
}));
const skills = $$('#skills .chip').map((el) => ({ title: el.textContent.trim(), img: $('img', el).getAttribute('src') }));
const jobs = $$('#experience .timeline > li').map((el) => ({
  title: $('h3', el).textContent.trim(),
  org: $('.org', el).textContent.trim().split('·')[0].replace(/,.*/, '').trim(),
}));

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */
const canvas = $('#world');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch {
  renderer = null;
}
if (renderer) start();
else root.classList.add('no-webgl');

async function start() {
  root.classList.add('has-webgl');
  // Signs are painted with this font, so it has to be ready first (but never wait long for it)
  await Promise.race([
    Promise.all([
      document.fonts.load(`800 40px ${DISPLAY}`, 'Aa'),
      document.fonts.load(`800 40px ${DISPLAY}`, 'സ്വാഗതം'),
    ]).catch(() => {}),
    new Promise((r) => setTimeout(r, 2500)),
  ]);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const grade = makeGrade(renderer, { low: LOW, still: reduceMotion, exposure: 0.88 }); // smooths the edges too
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bfe3e6');
  scene.fog = new THREE.Fog('#bfe3e6', 75, 190);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 1000);

  const hemi = new THREE.HemisphereLight('#e9f6ff', '#a98a55', 1.7);
  const sun = new THREE.DirectionalLight('#fff0cf', 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
  const S = 42;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 120 });
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);
  const sunDir = new THREE.Vector3(-0.5, 0.6, 0.45);
  const SKYLIGHT = {
    day: skyLight(renderer, { top: '#5f9fd0', horizon: '#dff0ee', ground: '#8a8458', sun: '#fff0cf', sunDir }),
    night: skyLight(renderer, { top: '#0b1436', horizon: '#2b3a70', ground: '#10142a', sun: '#b8c8ff', sunDir, power: 3 }),
  };

  /* ---------------- Physics world ---------------- */
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 8;
  world.defaultContactMaterial.friction = 0.35;
  world.defaultContactMaterial.restitution = 0.15;
  const carMat = new CANNON.Material('car');
  const groundMat = new CANNON.Material('ground');
  world.addContactMaterial(new CANNON.ContactMaterial(groundMat, carMat, { friction: 0.05, restitution: 0.1 }));
  const looseMat = new CANNON.Material('loose');
  world.addContactMaterial(new CANNON.ContactMaterial(looseMat, carMat, { friction: 0.02, restitution: 0.1 }));
  const groundBody = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material: groundMat });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(groundBody);
  groundBody.updateAABB(); // cannon-es keeps the box from before the turn, and wheel rays would miss it

  const solids = []; // {x, z, r}: keeps trees and bugs off things
  function staticBox(x, y, z, w, h, d, ry = 0, rx = 0) {
    const b = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
    b.position.set(x, y, z);
    b.quaternion.setFromEuler(rx, ry, 0, 'YXZ'); // tilted first, then turned
    world.addBody(b);
    b.updateAABB();
    solids.push({ x, z, r: Math.max(w, d) / 2 + 1 });
    return b;
  }

  const movers = []; // dynamic things that can be knocked over
  function mover(mesh, shape, mass, x, y, z, opts = {}) {
    const body = new CANNON.Body({
      mass, shape, material: looseMat, collisionFilterGroup: 2, allowSleep: true, sleepSpeedLimit: 0.35, sleepTimeLimit: 0.6,
      linearDamping: opts.damping ?? 0.12, angularDamping: opts.damping ?? 0.12,
    });
    body.position.set(x, y, z);
    if (opts.ry) body.quaternion.setFromEuler(0, opts.ry, 0);
    world.addBody(body);
    body.updateAABB();
    body.sleep();
    mesh.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    scene.add(mesh);
    const m = { mesh, body, home: body.position.clone(), homeQ: body.quaternion.clone(), tag: opts.tag };
    mesh.position.copy(body.position);
    mesh.quaternion.copy(body.quaternion);
    movers.push(m);
    return m;
  }
  function putBack(m) {
    m.body.position.copy(m.home);
    m.body.quaternion.copy(m.homeQ);
    m.body.velocity.setZero();
    m.body.angularVelocity.setZero();
    m.body.updateAABB();
    m.body.sleep();
    m.mesh.position.copy(m.home);
    m.mesh.quaternion.copy(m.homeQ);
  }

  /* ---------------- Small builders ---------------- */
  const matCache = new Map();
  const mat = (color, extra) => {
    const key = color + JSON.stringify(extra || {});
    if (!matCache.has(key)) matCache.set(key, pbr({ color, ...extra }));
    return matCache.get(key);
  };
  const glow = []; // materials that light up at night
  const lampMat = pbr({ color: '#ffe9b0', emissive: '#ffb84a', emissiveIntensity: 0 });
  glow.push({ m: lampMat, day: 0, night: 1.6 });

  function box(parent, w, h, d, color, x = 0, y = 0, z = 0, cast = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color.isMaterial ? color : mat(color, upright(color, h > w && h > d)));
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cyl(parent, r1, r2, h, color, x = 0, y = 0, z = 0, seg = 14) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), color.isMaterial ? color : mat(color, upright(color, h > r1 * 2)));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
  }
  function toTexture(c) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  }
  /* Shrinks the type until the text fits, wrapping on spaces */
  function fitText(g, text, cx, cy, maxW, maxH, size, weight = 800) {
    for (let px = startSize(g, text, maxW, maxH, size, (n) => `${weight} ${n}px ${DISPLAY}`); px > 9; px -= 2) {
      g.font = `${weight} ${px}px ${DISPLAY}`;
      const lines = [];
      let line = '';
      for (const word of text.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (g.measureText(next).width > maxW && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
      const lh = px * 1.08;
      if (lines.length * lh <= maxH && lines.every((l) => g.measureText(l).width <= maxW)) {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lh + px * 0.06));
        return;
      }
    }
  }
  /* The painted border used on lorries: a band of alternating triangles */
  function lorryBorder(g, w, h, t, a, b) {
    g.fillStyle = a;
    g.fillRect(0, 0, w, h);
    g.fillStyle = b;
    const nx = Math.max(4, Math.round(w / (t * 1.4)));
    const ny = Math.max(3, Math.round(h / (t * 1.4)));
    const sx = w / nx;
    const sy = h / ny;
    g.beginPath();
    for (let i = 0; i < nx; i++) {
      g.moveTo(i * sx, 0); g.lineTo((i + 0.5) * sx, t); g.lineTo((i + 1) * sx, 0);
      g.moveTo(i * sx, h); g.lineTo((i + 0.5) * sx, h - t); g.lineTo((i + 1) * sx, h);
    }
    for (let i = 0; i < ny; i++) {
      g.moveTo(0, i * sy); g.lineTo(t, (i + 0.5) * sy); g.lineTo(0, (i + 1) * sy);
      g.moveTo(w, i * sy); g.lineTo(w - t, (i + 0.5) * sy); g.lineTo(w, (i + 1) * sy);
    }
    g.fill();
  }
  function signTexture(text, w, h, { bg = C.green, fg = C.cream, a = C.yellow, b = C.red, sub, size } = {}) {
    const px = 128;
    const [c, g] = newCanvas(Math.round(w * px), Math.round(h * px));
    const t = Math.min(c.width, c.height) * 0.11;
    lorryBorder(g, c.width, c.height, t, a, b);
    g.fillStyle = bg;
    g.fillRect(t, t, c.width - 2 * t, c.height - 2 * t);
    g.fillStyle = fg;
    const inH = c.height - 2.6 * t;
    if (sub) {
      fitText(g, text, c.width / 2, t * 1.3 + inH * 0.34, c.width - 3.4 * t, inH * 0.62, size || inH * 0.6);
      g.fillStyle = a;
      fitText(g, sub, c.width / 2, t * 1.3 + inH * 0.82, c.width - 3.4 * t, inH * 0.32, inH * 0.27, 500);
    } else fitText(g, text, c.width / 2, c.height / 2, c.width - 3.4 * t, inH, size || inH * 0.8);
    return toTexture(c);
  }
  function panel(parent, tex, w, h, x, y, z, back = C.wood) {
    const front = pbr({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0 });
    glow.push({ m: front, day: 0.06, night: 0.62 });
    const side = mat(back);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), [side, side, side, side, front, side]);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ------------------------------------------------------------------ */
  /* The map: roads, places, pads                                        */
  /* ------------------------------------------------------------------ */
  const G = 224; // side of the painted ground, in metres
  const shoreR = (t) => 98 + 4 * Math.sin(3 * t + 1) + 3 * Math.sin(5 * t);

  const PROJ_X = [36, 47, 58, 69, 80];
  const PROJ_Z = [-26, -12, 2, 16];
  const CERT_X = [-62, -54, -46, -38, -30];
  const CERT_Z = [29, 42, 55];
  const roads = [
    [[0, 58], [0, 20], [0, -34]],
    [[0, 6.6], [27, 6.6], [80, 6.6]],
    [[27, -21.4], [27, 20.6]],
    [[27, -21.4], [80, -21.4]],
    [[27, -7.4], [80, -7.4]],
    [[27, 20.6], [80, 20.6]],
    [[0, 6.6], [-40, 6.6], [-70, 6.6]],
    [[0, -30], [-12, -42], [-26, -46], [-60, -46]],
    [[0, -30], [12, -42], [26, -45], [58, -45]],
    [[0, 33.6], [-22, 33.6], [-64, 33.6]],
    [[-22, 33.6], [-22, 59.6]],
    [[-22, 46.6], [-64, 46.6]],
    [[-22, 59.6], [-56, 59.6]],
    [[0, 50], [20, 51], [66, 51]],
    [[0, 41], [14, 41]],
  ].map((pts) => {
    const v = pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
    if (v.length === 2) return v;
    return new THREE.CatmullRomCurve3(v, false, 'centripetal').getPoints(28);
  });
  function roadDistance(x, z) {
    let best = 1e9;
    for (const r of roads) {
      for (let i = 1; i < r.length; i++) {
        const ax = r[i - 1].x, az = r[i - 1].z, dx = r[i].x - ax, dz = r[i].z - az;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
    }
    return best;
  }

  const pads = []; // {x, z, r, label, run, kind}: auto play visits the ones with a kind
  const addPad = (x, z, label, run, r = 3, kind = null) => { const p = { x, z, r, label, run, kind }; pads.push(p); return p; };

  /* ---------------- Ground ---------------- */
  const groundPx = LOW ? 2048 : 4096;
  const [gc, g] = newCanvas(groundPx, groundPx);
  const k = groundPx / G;
  const PX = (x) => (x + G / 2) * k;
  function paintGround() {
    g.fillStyle = C.sand;
    g.fillRect(0, 0, groundPx, groundPx);
    g.beginPath();
    for (let i = 0; i <= 200; i++) {
      const t = (i / 200) * Math.PI * 2;
      const r = shoreR(t) - 7 + Math.sin(t * 17) * 0.8 + Math.sin(t * 29) * 0.5;
      g.lineTo(PX(Math.cos(t) * r), PX(Math.sin(t) * r));
    }
    g.fillStyle = C.grass;
    g.fill();
    // Mown patches and tufts
    g.save();
    g.clip();
    for (let i = 0; i < 260; i++) {
      const x = range(-100, 100), z = range(-100, 100), r = range(2, 8);
      g.globalAlpha = 0.16;
      g.fillStyle = rnd() > 0.5 ? C.grassDark : '#93bd58';
      g.beginPath();
      g.ellipse(PX(x), PX(z), r * k, r * 0.6 * k, rnd() * 3, 0, 7);
      g.fill();
    }
    g.globalAlpha = 0.5;
    g.strokeStyle = '#5c8b35';
    g.lineWidth = 0.09 * k;
    g.beginPath();
    for (let i = 0; i < 5200; i++) {
      const x = PX(range(-100, 100)), z = PX(range(-100, 100)), h = range(0.2, 0.45) * k;
      g.moveTo(x - h * 0.5, z - h); g.lineTo(x, z); g.lineTo(x + h * 0.4, z - h * 1.1);
    }
    g.stroke();
    g.restore();
    // Red-earth roads
    g.lineCap = g.lineJoin = 'round';
    const stroke = (w, style, dash = []) => {
      g.lineWidth = w * k;
      g.strokeStyle = style;
      g.setLineDash(dash.map((d) => d * k));
      for (const r of roads) {
        g.beginPath();
        r.forEach((p) => g.lineTo(PX(p.x), PX(p.z)));
        g.stroke();
      }
      g.setLineDash([]);
    };
    stroke(7.4, '#8fa04c');
    stroke(6.6, C.earthDark);
    stroke(6, C.earth);
    g.globalAlpha = 0.28;
    stroke(3.1, C.earthDark);
    stroke(2.1, C.earth);
    g.globalAlpha = 1;
    g.fillStyle = '#d07a4e';
    g.globalAlpha = 0.5;
    for (const r of roads) {
      const len = r.length;
      for (let i = 0; i < 90; i++) {
        const a = r[Math.floor(rnd() * (len - 1))], b = r[len === 2 ? 1 : Math.min(len - 1, 1 + Math.floor(rnd() * (len - 1)))];
        const t = rnd();
        g.beginPath();
        g.arc(PX(lerp(a.x, b.x, t) + range(-2.6, 2.6)), PX(lerp(a.z, b.z, t) + range(-2.6, 2.6)), range(0.04, 0.12) * k, 0, 7);
        if (len === 2) g.fill();
      }
    }
    g.globalAlpha = 1;
    // Bowling lane, landing strip, football pitch
    g.fillStyle = '#e0b377';
    g.fillRect(PX(-33.5), PX(-28), 7 * k, 30 * k);
    g.strokeStyle = '#c4915a';
    g.lineWidth = 0.06 * k;
    for (let i = 1; i < 7; i++) {
      g.beginPath(); g.moveTo(PX(-33.5 + i), PX(-28)); g.lineTo(PX(-33.5 + i), PX(2)); g.stroke();
    }
    g.fillStyle = C.earth;
    g.fillRect(PX(-51), PX(-38), 6 * k, 41 * k);
    g.fillStyle = '#8cbf55';
    g.fillRect(PX(-76), PX(-24), 16 * k, 25 * k);
    g.strokeStyle = C.cream;
    g.lineWidth = 0.22 * k;
    g.strokeRect(PX(-76), PX(-24), 16 * k, 25 * k);
    g.beginPath(); g.arc(PX(-68), PX(-8), 3 * k, 0, 7); g.stroke();
    g.strokeRect(PX(-72), PX(-24), 8 * k, 5 * k);
    // Road lettering
    const word = (t, x, z, size, color = C.cream) => {
      g.font = `800 ${size * k}px ${DISPLAY}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.globalAlpha = 0.92;
      g.fillStyle = color;
      g.fillText(t, PX(x), PX(z));
      g.globalAlpha = 1;
    };
    word('PROJECTS →', 13, 6.8, 2.2);
    word('← PLAYGROUND', -14, 6.8, 2.2);
    word('← CERTIFICATES', -11.5, 33.8, 1.9);
    word('CONTACT →', 12, 51, 2);
    word('↑ ABOUT', 0, -22, 1.6);
    word('SKILLS →', 0, 41.4, 1.2);
    paintYard(g, PX, k, C, word);
    paintTrail(g, PX, k, C, word);
    // Pads
    for (const p of pads) {
      g.lineWidth = 0.26 * k;
      g.strokeStyle = C.cream;
      g.setLineDash([1.1 * k, 0.7 * k]);
      g.beginPath();
      g.arc(PX(p.x), PX(p.z), (p.r - 0.5) * k, 0, 7);
      g.stroke();
      g.setLineDash([]);
    }
  }

  function buildGround() {
    const rings = [0, 0.3, 0.6, 0.8, 0.9, 0.94, 0.97, 1, 1.03, 1.09];
    const seg = 128;
    const pos = [], uv = [], idx = [];
    rings.forEach((f, ri) => {
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        const r = shoreR(t) * f;
        const x = Math.cos(t) * r, z = Math.sin(t) * r;
        pos.push(x, f <= 0.94 ? 0 : -((f - 0.94) * 22), z);
        uv.push(x / G + 0.5, 0.5 - z / G);
        if (ri && i < seg) {
          const a = (ri - 1) * (seg + 1) + i, b = a + seg + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, pbr({ map: toTexture(gc), pbr: 'ground' }));
    m.receiveShadow = true;
    scene.add(m);
  }

  /* ---------------- Water: rings of foam that follow the shore ---------------- */
  const waterU = { uTime: { value: 0 }, uNight: { value: 0 } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), waterPbr({
    uniforms: waterU,
    pars: 'uniform float uTime, uNight;',
    fragment: `
      float t = atan(vW.z, vW.x), T = uTime;
      float d = length(vW.xz) - (98. + 4.*sin(3.*t+1.) + 3.*sin(5.*t));
      float wob = sin(t*40.+T*.7)*.35 + sin(t*73.-T*.5)*.25;
      // shallow and clear near the sand, deep further out
      wC = mix(vec3(.50,.80,.70), vec3(.13,.55,.58), smoothstep(-1., 9., d));
      wC = mix(wC, vec3(.04,.30,.40), smoothstep(6., 40., d));
      float band = fract((d+wob)/5. - T*.12);
      wF = smoothstep(.0,.05,band)*(1.-smoothstep(.10,.16,band))*(1.-smoothstep(2.,15.,d));
      wF = max(wF, 1.-smoothstep(.4,1.1,abs(d+wob-.4)))*.85;
      wC = mix(wC, vec3(.96,1.,.95), wF);
      // ripples: long ones, then small ones that fade with distance
      vec2 p = vW.xz + vec2(sin(vW.z*.5+T*.5), sin(vW.x*.45-T*.4))*.8;
      float near = 1./(1.+wFar*.02);
      vec2 g = vec2(.05,.03)*cos(dot(p,vec2(.5,.3))+T*1.1)+vec2(-.03,.05)*cos(dot(p,vec2(-.35,.62))+T*1.3);
      g += near*(vec2(.10,.05)*cos(dot(p,vec2(1.7,.9))+T*2.)+vec2(-.05,.10)*cos(dot(p,vec2(-1.1,2.1))+T*2.4)+vec2(.07,.08)*cos(dot(p,vec2(3.1,3.7))-T*2.9)+vec2(.06,-.05)*cos(dot(p,vec2(5.9,-4.5))+T*3.5));
      wN = normalize(vec3(-g.x, 1., -g.y));`,
  }));
  water.receiveShadow = true;
  water.position.y = -0.62;
  scene.add(water);

  /* ------------------------------------------------------------------ */
  /* Scenery and places                                                  */
  /* ------------------------------------------------------------------ */
  const lazyArt = []; // {x, z, go}: pictures load when the player comes near

  function loadImage(src) {
    return new Promise((res, rej) => {
      const i = new Image();
      i.crossOrigin = 'anonymous'; // a picture that cannot be read back is skipped, never tainted
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
  }

  /* A roadside hoarding: picture above, painted title below */
  function hoarding(x, z, title, img, { w = 7.4, contain = false, accent = C.green } = {}) {
    const h = w * 0.74;
    const q = LOW ? 72 : 100;
    const [c, x2] = newCanvas(Math.round(w * q), Math.round(h * q));
    const bar = c.height * 0.24;
    const t = c.width * 0.028;
    const draw = (pic) => {
      lorryBorder(x2, c.width, c.height, t, C.yellow, C.red);
      const bw = c.width - 2 * t, bh = c.height - bar - t;
      x2.fillStyle = pic ? '#ffffff' : accent;
      x2.fillRect(t, t, bw, bh);
      if (pic) {
        const s = (contain ? Math.min : Math.max)((contain ? bw * 0.7 : bw) / pic.width, (contain ? bh * 0.8 : bh) / pic.height);
        const pw = pic.width * s, ph = pic.height * s;
        x2.save();
        x2.beginPath(); x2.rect(t, t, bw, bh); x2.clip();
        x2.drawImage(pic, t + (bw - pw) / 2, t + (bh - ph) * (contain ? 0.5 : 0.25), pw, ph);
        x2.restore();
      }
      x2.fillStyle = accent;
      x2.fillRect(t, c.height - bar, bw, bar - t);
      x2.fillStyle = C.cream;
      fitText(x2, title, c.width / 2, c.height - bar / 2 - t / 2, bw * 0.93, bar - t * 1.6, bar * 0.52);
    };
    draw(null);
    const tex = toTexture(c);
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    panel(grp, tex, w, h, 0, 1.1 + h / 2, 0);
    for (const s of [-1, 1]) box(grp, 0.24, 1.6 + h * 0.4, 0.24, C.wood, s * w * 0.36, (1.6 + h * 0.4) / 2, -0.2);
    scene.add(grp);
    staticBox(x, (1.1 + h) / 2, z, w, 1.1 + h, 0.5);
    if (img) lazyArt.push({ x, z, go: () => loadImage(img).then((i) => { draw(i); tex.needsUpdate = true; }).catch(() => {}) });
  }

  function signPost(x, z, text, w, h, opts = {}) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    const y = opts.y ?? 1.5;
    panel(grp, signTexture(text, w, h, opts), w, h, 0, y + h / 2, 0);
    for (const s of w > 3 ? [-1, 1] : [0]) box(grp, 0.2, y + h * 0.5, 0.2, C.wood, s * w * 0.4, (y + h * 0.5) / 2, -0.16);
    scene.add(grp);
    staticBox(x, (y + h) / 2, z, w > 3 ? w : 0.6, y + h, 0.4);
  }

  /* A pitched, tiled roof running along x */
  function roof(parent, w, h, d, y, color = C.tile) {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat(color));
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    for (let i = 0; i < 4; i++) { // tile courses
      const f = (i + 0.5) / 4;
      for (const sgn of [-1, 1]) box(parent, w + 0.1, 0.1, 0.14, C.earthDark, 0, y + h * (1 - f) + 0.05, sgn * (d / 2) * f, false);
    }
  }

  const palmSpots = [];
  function freeSpot(x, z, clear) {
    if (Math.hypot(x, z) > shoreR(Math.atan2(z, x)) - 5) return false;
    if (roadDistance(x, z) < 3.4 + clear || inYard(x, z, 2) || inTrail(x, z, 2)) return false;
    if (x > 22 && x < 88 && z > -32 && z < 32) return false; // project park
    if (x > -78 && x < -25 && z > -40 && z < 17) return false; // playground
    if (x > -68 && x < -24 && z > 25 && z < 64) return false; // certificates
    if (Math.abs(x) < 17 && z > -14 && z < 26) return false; // start
    if (x > 28 && x < 74 && z > 38 && z < 68) return false; // contact
    return solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + clear);
  }

  function buildPalms() {
    const trunkParts = [];
    const n = 6;
    let px = 0;
    for (let i = 0; i < n; i++) { // leaning, ringed trunk
      const seg = new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, 1.12, 7);
      const lean = 0.035 * i;
      seg.rotateZ(-lean * 2);
      px += lean * 1.05;
      seg.translate(px, 0.52 + i * 1.02, 0);
      trunkParts.push(seg);
    }
    const trunk = mergeGeometries(trunkParts);
    const topX = px + 0.18, topY = 6.3;
    const leafParts = [];
    for (let i = 0; i < 9; i++) {
      const leaf = new THREE.PlaneGeometry(3.3, 0.95, 5, 2);
      const p = leaf.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const u = (p.getX(j) + 1.65) / 3.3, v = p.getY(j);
        const wide = Math.sin(Math.PI * clamp(u * 0.92 + 0.08, 0, 1)) * 1.05 + 0.05;
        p.setXYZ(j, u * 3.1, 0.55 * u - 1.75 * u * u - Math.abs(v) * 0.55 * wide, v * wide);
      }
      leaf.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.16);
      leaf.translate(topX, topY + (i % 2) * 0.16, 0);
      leafParts.push(leaf);
    }
    const leaves = mergeGeometries(leafParts);
    leaves.computeVertexNormals();
    const nuts = mergeGeometries([0, 2.1, 4.2].map((a) => new THREE.IcosahedronGeometry(0.2, 1).translate(topX + Math.cos(a) * 0.26, topY - 0.24, Math.sin(a) * 0.26)));

    let tries = 0;
    while (palmSpots.length < (LOW ? 70 : 105) && tries++ < 6000) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 96;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (freeSpot(x, z, 1.6) && palmSpots.every((p) => Math.hypot(p.x - x, p.z - z) > 4)) palmSpots.push({ x, z });
    }
    // A few by hand, to frame the start
    for (const [x, z] of [[-13, 21], [14, 19], [-17, -13], [17, -14], [-9, 27], [22, 28]]) palmSpots.push({ x, z });
    const N = palmSpots.length;
    const parts = [
      new THREE.InstancedMesh(trunk, mat('#9b7650', { flatShading: true }), N),
      new THREE.InstancedMesh(leaves, mat('#3f8f45', { side: THREE.DoubleSide, flatShading: true }), N),
      new THREE.InstancedMesh(nuts, mat('#c98a2e'), N),
    ];
    const o = new THREE.Object3D();
    const tint = new THREE.Color();
    palmSpots.forEach((p, i) => {
      const s = range(0.8, 1.2);
      o.position.set(p.x, -0.05, p.z);
      o.rotation.y = rnd() * 6.28;
      o.scale.setScalar(s);
      o.updateMatrix();
      parts.forEach((m) => m.setMatrixAt(i, o.matrix));
      Object.assign(p, { m: o.matrix.clone(), top: 5.6 * s, show: 1 });
      parts[1].setColorAt(i, tint.setHSL(range(0.27, 0.36), range(0.4, 0.55), range(0.72, 0.95)));
      staticBox(p.x, 2, p.z, 0.45, 4, 0.45);
    });
    parts.forEach((m) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
    palmMeshes = parts;
  }
  /* A palm that would stand between the camera and the rickshaw sinks out of the way */
  let palmMeshes = [];
  const palmM = new THREE.Matrix4(), palmS = new THREE.Matrix4(), seg = new THREE.Line3(), pt = new THREE.Vector3(), near3 = new THREE.Vector3();
  function clearView(dt) {
    let changed = false;
    seg.set(camera.position, car.position);
    for (let i = 0; i < palmSpots.length; i++) {
      const p = palmSpots[i];
      let to = 1;
      if (playing && Math.abs(p.x - car.position.x) < 45 && Math.abs(p.z - car.position.z) < 45) {
        for (const y of [p.top, p.top * 0.45]) {
          pt.set(p.x, y, p.z);
          if (seg.closestPointToPoint(pt, true, near3).distanceTo(pt) < (y === p.top ? 3.6 : 1.4) && near3.distanceTo(car.position) > 2.5) to = 0;
        }
      }
      if (Math.abs(p.show - to) < 0.004) continue;
      p.show = Math.abs(p.show - to) < 0.02 ? to : damp(p.show, to, 9, dt);
      palmS.makeScale(1, Math.max(p.show, 0.001), 1);
      if (p.show < 0.02) palmS.makeScale(0.001, 0.001, 0.001);
      palmM.multiplyMatrices(p.m, palmS);
      palmMeshes.forEach((m) => m.setMatrixAt(i, palmM));
      changed = true;
    }
    if (changed) palmMeshes.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }

  function buildBushes() {
    const blob = mergeGeometries([[0, 0.32, 0, 0.62], [0.55, 0.24, 0.12, 0.45], [-0.5, 0.2, 0.2, 0.42]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)));
    const N = LOW ? 110 : 190;
    const m = new THREE.InstancedMesh(blob, mat('#ffffff', { flatShading: true }), N);
    const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), mat('#ffffff'), N * 3);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    let i = 0, tries = 0;
    while (i < N && tries++ < 5000) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 95, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!freeSpot(x, z, 0.2)) continue;
      const s = range(0.7, 1.5);
      o.position.set(x, 0, z); o.rotation.set(0, rnd() * 6, 0); o.scale.setScalar(s); o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, col.setHSL(range(0.25, 0.33), 0.55, range(0.17, 0.26)));
      const fc = ['#ff5d73', '#ffd23f', '#ffffff', '#ff8a3c'][Math.floor(rnd() * 4)];
      for (let j = 0; j < 3; j++) {
        o.position.set(x + range(-0.5, 0.5) * s, range(0.55, 0.8) * s, z + range(0, 0.45) * s); o.updateMatrix();
        flowers.setMatrixAt(i * 3 + j, o.matrix);
        flowers.setColorAt(i * 3 + j, col.set(fc));
      }
      i++;
    }
    m.count = i;
    flowers.count = i * 3;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = flowers.frustumCulled = false;
    scene.add(m, flowers);
  }

  function lamp(x, z) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    cyl(grp, 0.07, 0.11, 3.6, C.ink, 0, 1.8, 0, 8);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), lampMat);
    b.position.y = 3.75;
    grp.add(b);
    scene.add(grp);
    staticBox(x, 1.8, z, 0.25, 3.6, 0.25);
  }

  const openSection = (id) => () => openPanel($(`#${id}`));

  function buildStart() {
    // Welcome arch
    const a = new THREE.Group();
    a.position.set(0, 0, 13.5);
    for (const s of [-1, 1]) {
      cyl(a, 0.42, 0.5, 5, C.wall, s * 5.4, 2.5, 0, 16);
      cyl(a, 0.62, 0.62, 0.3, C.red, s * 5.4, 0.15, 0, 16);
      cyl(a, 0.62, 0.46, 0.3, C.yellow, s * 5.4, 5.05, 0, 16);
      staticBox(s * 5.4, 2.5, 13.5, 0.9, 5, 0.9);
    }
    const tex = signTexture('സ്വാഗതം · WELCOME', 11.6, 1.7, { bg: C.red, a: C.yellow, b: C.green });
    panel(a, tex, 11.6, 1.7, 0, 6, 0);
    scene.add(a);

    // The name, in letters you can crash into
    const font = new Font(LETTERS);
    const text = 'SANJU ANTONY';
    const size = 3.1, depth = 0.95;
    const adv = (ch) => (ch === ' ' ? 1.3 : (LETTERS.glyphs[ch].ha / LETTERS.resolution) * size + 0.12);
    let x = -[...text].reduce((s, ch) => s + adv(ch), 0) / 2;
    const paint = [C.yellow, C.red, C.cream, '#19a37a', '#2f86d1'];
    [...text].forEach((ch, i) => {
      const w = adv(ch);
      if (ch !== ' ') {
        const geo = new TextGeometry(ch, { font, size, depth, curveSegments: 5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
        geo.computeBoundingBox();
        const b = geo.boundingBox;
        const hx = (b.max.x - b.min.x) / 2, hy = (b.max.y - b.min.y) / 2, hz = (b.max.z - b.min.z) / 2;
        geo.center();
        mover(new THREE.Mesh(geo, [mat(paint[i % 5]), mat(C.ink)]), new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), 9, x + w / 2, hy + 0.01, -7);
      }
      x += w;
    });
    signPost(8.6, 1.6, 'Sanju Antony', 6.4, 1.9, { sub: 'Software Test Engineer & Full-Stack Developer', bg: C.blue, y: 0.9 });
    [[-7.5, 10.8], [7.5, 10.8], [-5, -14], [5, -14], [-4.6, 29], [4.6, 29], [-4.6, 45], [5, 55]].forEach(([lx, lz]) => lamp(lx, lz));
  }

  const swingers = []; // hanging things that sway in the breeze
  function buildAbout() {
    const h = new THREE.Group();
    h.position.set(0, 0, -47);
    box(h, 13, 0.4, 7.6, '#a8553a', 0, 0.2, 0);
    box(h, 11, 3.4, 5, C.wall, 0, 2.1, -0.6);
    roof(h, 13.4, 2.6, 8, 3.7);
    for (const s of [-5.6, -2.8, 2.8, 5.6]) cyl(h, 0.16, 0.2, 3.3, C.wood, s, 2.05, 3.2, 10);
    box(h, 1.5, 2.5, 0.12, C.wood, -3.6, 1.65, 1.95);
    box(h, 1.6, 1.3, 0.12, '#3d6f82', 4, 2.2, 1.95);
    scene.add(h);
    staticBox(0, 2, -47, 13, 4, 7.6);
    // Portrait on the veranda: an office ID card hanging from a lanyard, as at an IT company
    // Drawn at twice the size for a sharp photo; the layout below is in 512 x 768 units
    const [c, q] = newCanvas(1024, 1536);
    q.scale(2, 2);
    const org = jobs[0]?.org || 'Technopark', role = jobs[0]?.title || 'Software Test Engineer';
    const BX = 96, BY = 190, BW = 320, BH = 340; // photo box
    const draw = (pic) => {
      q.fillStyle = '#ffffff'; q.beginPath(); q.roundRect(0, 0, 512, 768, 40); q.fill();
      q.fillStyle = '#17406b'; q.beginPath(); q.roundRect(0, 0, 512, 170, [40, 40, 0, 0]); q.fill();
      q.fillStyle = '#ffffff'; q.beginPath(); q.roundRect(206, 28, 100, 22, 11); q.fill(); // slot for the clip
      q.fillStyle = C.yellow; q.font = `800 40px ${DISPLAY}`; q.textAlign = 'center'; q.textBaseline = 'middle';
      fitText(q, org.toUpperCase(), 256, 112, 440, 60, 42);
      q.fillStyle = '#e8eef4'; q.fillRect(BX, BY, BW, BH);
      if (pic) {
        // Whole head and shoulders: fit the width, keep the top of the head, crop only below the chest
        const s = Math.max(BW / pic.width, BH / pic.height);
        q.save(); q.beginPath(); q.rect(BX, BY, BW, BH); q.clip();
        q.imageSmoothingQuality = 'high';
        q.drawImage(pic, 256 - (pic.width * s) / 2, BY, pic.width * s, pic.height * s);
        q.restore();
      }
      q.lineWidth = 6; q.strokeStyle = '#17406b'; q.strokeRect(BX, BY, BW, BH);
      q.fillStyle = C.ink; fitText(q, 'SANJU ANTONY', 256, 574, 440, 56, 52);
      q.fillStyle = '#5f5247'; fitText(q, role, 256, 624, 440, 40, 30, 500);
      q.fillStyle = C.ink; for (let i = 0; i < 46; i++) if ((i * 7) % 5 < 3) q.fillRect(96 + i * 7, 662, (i % 3) + 2, 50); // barcode
      q.fillStyle = C.green; q.fillRect(0, 728, 512, 40);
    };
    draw(null);
    const t = toTexture(c);
    // Big enough to read from the road, and left of centre so the phone map never covers it
    const BXW = -1.6, BZ = -42.3, CW = 2.5, CH = 3.75;
    const badge = new THREE.Group(); // swings a little
    badge.position.set(BXW, 5.36, BZ);
    badge.userData.live = true;
    const card = new THREE.Mesh(new THREE.BoxGeometry(CW, CH, 0.05), [mat('#dfe6ec'), mat('#dfe6ec'), mat('#dfe6ec'), mat('#dfe6ec'), new THREE.MeshBasicMaterial({ map: t }), mat('#17406b')]);
    card.position.y = -0.72 - CH / 2; card.castShadow = true;
    badge.add(card);
    box(badge, 0.22, 0.16, 0.09, '#c9ced3', 0, -0.72, 0); // clip
    for (const sd of [-1, 1]) { // lanyard straps from the beam to the clip
      const strap = box(badge, 0.13, 0.84, 0.02, '#c2331f', sd * 0.24, -0.33, 0, false);
      strap.rotation.z = sd * 0.55;
    }
    // A wooden frame in front of the veranda to hang it from
    for (const sd of [-1, 1]) { cyl(scene, 0.12, 0.14, 5.5, C.wood, BXW + sd * 1.75, 2.75, BZ, 8); staticBox(BXW + sd * 1.75, 2.75, BZ, 0.3, 5.5, 0.3); }
    box(scene, 3.9, 0.18, 0.2, C.wood, BXW, 5.45, BZ);
    scene.add(badge);
    swingers.push(badge);
    lazyArt.push({ x: BXW, z: -47, go: () => loadImage($('#about').dataset.portrait).then((i) => { draw(i); t.needsUpdate = true; }).catch(() => {}) });
    signPost(-9.6, -38.5, 'About', 3.6, 1.5, { bg: C.green, y: 0.8 });
    addPad(0, -36, 'About me', openSection('about'), 3.4, 'about');
  }

  function buildExperience() {
    signPost(-14, -52.5, 'Experience', 5, 1.6, { bg: C.red, a: C.yellow, b: C.green, y: 0.8 });
    // Kilometre stones, yellow-capped like the ones on Indian highways
    jobs.forEach((j, i) => {
      const x = -23 - i * 11, z = -51.5;
      const w = 5, hh = 3.1;
      const [c, q] = newCanvas(500, 420);
      q.fillStyle = '#fbf6e8';
      q.fillRect(0, 0, 500, 420);
      q.fillStyle = C.yellow;
      q.fillRect(0, 0, 500, 170);
      q.fillStyle = C.ink;
      fitText(q, j.org, 250, 92, 430, 130, 58);
      fitText(q, j.title, 250, 288, 430, 200, 52, 500);
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0); s.lineTo(-w / 2, hh); s.absarc(0, hh, w / 2, Math.PI, 0, true); s.lineTo(w / 2, 0);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -0.35);
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      grp.scale.setScalar(0.96);
      const body = new THREE.Mesh(geo, mat(C.yellow));
      body.castShadow = body.receiveShadow = true;
      grp.add(body);
      box(grp, w + 0.02, 1.9, 0.72, '#fbf6e8', 0, 0.95, 0);
      const tx = toTexture(c);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, w * 0.79), pbr({ map: tx, emissive: '#fff', emissiveMap: tx, emissiveIntensity: 0 }));
      glow.push({ m: face.material, day: 0.04, night: 0.5 });
      face.position.set(0, 2.05, 0.375);
      grp.add(face);
      scene.add(grp);
      staticBox(x, 2.4, z, w, 4.8, 0.9);
      addPad(x, -46, j.org, openSection('experience'), 3, 'experience');
    });
  }

  function buildEducation() {
    signPost(17, -52, 'Education', 4.6, 1.6, { bg: C.blue, y: 0.8 });
    const [mca, ug] = $$('#education .edu');
    [[27, mca, C.wall, 'MCA', 'CEC, 2023 – 2025'], [48, ug, '#f3d0c0', 'UG', 'KCMT, 2020 – 2023']].forEach(([x, el, wall, t, sub]) => {
      if (!el) return;
      const b = new THREE.Group();
      b.position.set(x, 0, -55);
      box(b, 15, 6, 5.4, wall, 0, 3, 0);
      box(b, 15.6, 0.35, 6, C.tile, 0, 6.1, 0);
      box(b, 5, 7.6, 6, C.cream, 0, 3.8, 0.2);
      roof(b, 5.6, 1.7, 6.8, 7.6);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let f = 0; f < 2; f++) box(b, 1, 1.4, 0.1, '#3d6f82', s * (3.5 + i * 1.6), 1.7 + f * 2.6, 2.75, false);
      box(b, 1.8, 2.6, 0.1, C.wood, 0, 1.3, 3.25);
      panel(b, signTexture(t, 4.6, 2.1, { bg: C.blue, sub }), 4.6, 2.1, 0, 4.6, 3.35);
      scene.add(b);
      staticBox(x, 3.5, -55, 15, 7, 6.2);
      addPad(x, -46, `${t}, ${sub}`, openSection('education'), 3, 'education');
    });
  }

  function buildProjects() {
    signPost(27, 12.4, 'Projects', 6, 1.9, { sub: `${projects.length} to drive past`, y: 1 });
    projects.forEach((p, i) => {
      const x = PROJ_X[i % 5], z = PROJ_Z[Math.floor(i / 5)];
      hoarding(x, z, p.title, p.img, { contain: p.contain, accent: p.qa ? C.red : C.green });
      addPad(x, z + 4.6, p.title, () => openProject(p), 3, 'projects');
    });
  }

  function buildCertificates() {
    signPost(-16, 27.5, 'Certificates', 5.6, 1.6, { bg: C.blue, y: 0.9 });
    certs.forEach((c, i) => {
      const x = CERT_X[4 - (i % 5)], z = CERT_Z[Math.floor(i / 5)];
      hoarding(x, z, c.title, c.img, { w: 6, contain: true, accent: C.blue });
      addPad(x, z + 4.6, c.title, () => openCert(c), 2.7, 'certificates');
    });
  }

  function buildSkills() {
    const s = 1.7;
    const rows = [6, 5, 4, 2];
    let i = 0;
    rows.forEach((n, r) => {
      for (let j = 0; j < n && i < skills.length; j++, i++) {
        const sk = skills[i];
        const [c, q] = newCanvas(256, 256);
        const draw = (pic) => {
          q.fillStyle = C.wood;
          q.fillRect(0, 0, 256, 256);
          q.fillStyle = C.cream;
          q.fillRect(16, 16, 224, 224);
          if (pic) {
            const k2 = Math.min(122 / pic.width, 122 / pic.height);
            const w = (pic.width || 122) * k2, h = (pic.height || 122) * k2;
            q.drawImage(pic, 128 - w / 2, 96 - h / 2, w, h);
          }
          q.fillStyle = C.ink;
          fitText(q, sk.title, 128, pic ? 198 : 128, 206, pic ? 62 : 190, pic ? 40 : 58);
        };
        draw(null);
        const t = toTexture(c);
        mover(new THREE.Mesh(new THREE.BoxGeometry(s, s, s), pbr({ map: t })),
          new CANNON.Box(new CANNON.Vec3(s / 2, s / 2, s / 2)), 5, 14 + (j - (n - 1) / 2) * (s + 0.06), s / 2 + r * (s + 0.002), 35);
        lazyArt.push({ x: 14, z: 35, go: () => loadImage(sk.img).then((im) => { draw(im); t.needsUpdate = true; }).catch(() => {}) });
      }
    });
    signPost(24, 36, 'Skills', 4, 1.6, { bg: C.red, sub: 'Knock them down', y: 0.8 });
    addPad(14, 41, 'Skills & tools', openSection('skills'), 3, 'skills');
  }

  let ball, football, pins;
  function buildPlayground() {
    signPost(-20, 0.6, 'Playground', 5, 1.6, { bg: C.red, y: 0.9 });
    // Bowling
    const prof = [[0, 0], [0.24, 0], [0.34, 0.45], [0.36, 0.7], [0.2, 1.25], [0.16, 1.45], [0.23, 1.68], [0.2, 1.88], [0, 1.96]];
    const pinGeo = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), 16).translate(0, -0.98, 0);
    const band = new THREE.CylinderGeometry(0.19, 0.2, 0.1, 16).translate(0, 0.44, 0);
    pins = [];
    for (let r = 0; r < 4; r++) {
      for (let j = 0; j <= r; j++) {
        const pin = new THREE.Group();
        pin.add(new THREE.Mesh(pinGeo, mat('#fffaf0')), new THREE.Mesh(band, mat(C.red)));
        pins.push(mover(pin, new CANNON.Box(new CANNON.Vec3(0.26, 0.98, 0.26)), 1.2, -30 + (j - r / 2) * 1.25, 0.985, -20 - r * 1.1));
      }
    }
    const [bc, bq] = newCanvas(256, 128);
    bq.fillStyle = C.blue; bq.fillRect(0, 0, 256, 128);
    bq.fillStyle = C.yellow; bq.fillRect(0, 50, 256, 26);
    ball = mover(new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 18), pbr({ map: toTexture(bc) })), new CANNON.Sphere(0.95), 12, -30, 0.95, -5, { damping: 0.05 });
    for (const s of [-1, 1]) {
      box(scene, 0.35, 0.5, 30, C.wood, -30 + s * 3.75, 0.25, -13);
      staticBox(-30 + s * 3.75, 0.25, -13, 0.35, 0.5, 30);
    }
    box(scene, 8, 2.4, 0.4, C.red, -30, 1.2, -28.2);
    staticBox(-30, 1.2, -28.2, 8, 2.4, 0.4);
    addPad(-30, 3.4, 'Set the pins up again', () => { pins.forEach(putBack); putBack(ball); strike = 0; toast('Pins are up. Hit the ball!'); }, 2.6);

    // Ramp, and a stack of boxes to fly into
    const len = 8.4, ang = 0.27;
    const rm = box(scene, 5, 0.4, len, C.yellow, -48, Math.sin(ang) * len / 2 - 0.12, -8);
    rm.rotation.x = ang;
    staticBox(-48, Math.sin(ang) * len / 2 - 0.12, -8, 5, 0.4, len, 0, ang);
    for (let i = 0; i < 3; i++) {
      const m = box(rm, 0.6, 0.03, 1.6, C.ink, -1.4 + i * 1.4, 0.21, 0.6, false);
      m.castShadow = false;
    }
    for (const s of [-1, 1]) box(scene, 0.3, 2, 0.3, C.wood, -48 + s * 2.2, 1, -11.7);
    for (let r = 0; r < 3; r++) for (let j = 0; j < 3 - r; j++) {
      mover(boxCrate(), new CANNON.Box(new CANNON.Vec3(0.75, 0.75, 0.75)), 2.4, -48 + (j - (2 - r) / 2) * 1.56, 0.75 + r * 1.502, -31);
    }

    // Football
    const [fc, fq] = newCanvas(256, 128);
    fq.fillStyle = '#ffffff'; fq.fillRect(0, 0, 256, 128);
    fq.fillStyle = C.ink;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { fq.beginPath(); fq.arc(20 + i * 43 + (j % 2) * 21, 22 + j * 42, 11, 0, 7); fq.fill(); }
    football = mover(new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 16), pbr({ map: toTexture(fc) })), new CANNON.Sphere(0.9), 2.5, -68, 0.9, -8, { damping: 0.22 });
    for (const s of [-1, 1]) {
      box(scene, 0.25, 3, 0.25, '#ffffff', -68 + s * 4, 1.5, -24);
      staticBox(-68 + s * 4, 1.5, -24, 0.25, 3, 0.25);
    }
    box(scene, 8.25, 0.25, 0.25, '#ffffff', -68, 3, -24);
    const net = new THREE.Mesh(new THREE.PlaneGeometry(8, 3, 16, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.55 }));
    net.position.set(-68, 1.5, -26);
    scene.add(net);
    staticBox(-68, 1.5, -26.2, 8.4, 3, 0.3);
    addPad(-68, 4, 'Put the football back', () => { putBack(football); toast('Ball is on the spot.'); }, 2.6);
  }
  function boxCrate() {
    const m = new THREE.Group();
    box(m, 1.5, 1.5, 1.5, '#c99a5e');
    box(m, 1.54, 0.22, 1.54, C.wood, 0, 0.5, 0);
    box(m, 1.54, 0.22, 1.54, C.wood, 0, -0.5, 0);
    return m;
  }

  function buildContact() {
    signPost(27, 45.5, 'Contact', 4.4, 1.7, { bg: C.red, sub: "Let's connect", y: 0.8 });
    const links = [['LinkedIn', C.blue, 'https://www.linkedin.com/in/sanju-antony'], ['GitHub', C.ink, 'https://github.com/sanjuantony2255'],
      ['Email', C.red, 'mailto:sanjuantony01@gmail.com'], ['Instagram', '#b03a76', 'https://www.instagram.com/sanju_antony_/?hl=en'], ['Details', C.green, null]];
    links.forEach(([t, bg, href], i) => {
      const x = 35 + i * 7.6;
      signPost(x, 46.3, t, 5, 2, { bg, y: 1.1 });
      addPad(x, 51, t === 'Details' ? 'Phone, email and links' : `Open ${t}`, () => {
        if (!href) openPanel($('#contact'));
        else if (href.startsWith('mailto:')) window.location.href = href;
        else window.open(href, '_blank', 'noopener');
      }, 2.8, href ? null : 'contact');
    });
    // Houseboat on the backwater
    const b = new THREE.Group();
    const hull = new THREE.Shape();
    hull.moveTo(-8, 1.5); hull.quadraticCurveTo(-6.4, 0, -4, 0); hull.lineTo(4, 0); hull.quadraticCurveTo(6.4, 0, 8.4, 1.9); hull.lineTo(6.6, 1.2); hull.lineTo(-6.4, 1.1);
    const hm = new THREE.Mesh(new THREE.ExtrudeGeometry(hull, { depth: 3.4, bevelEnabled: false }).translate(0, 0, -1.7), mat('#5b3a22'));
    hm.castShadow = true;
    b.add(hm);
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 9, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), mat('#d9b36c', { side: THREE.DoubleSide }));
    cane.scale.y = 1.35;
    cane.position.set(-0.4, 1.5, 0);
    b.add(cane);
    for (let i = 0; i < 4; i++) box(b, 1, 0.9, 0.1, lampMat, -3.6 + i * 2.1, 2.1, 1.72, false);
    b.position.set(50, -0.8, 91);
    b.rotation.y = 0.12;
    scene.add(b);
    return b;
  }

  function buildLoose() {
    // Coconuts and cones to scatter
    for (let i = 0; i < 16; i++) {
      const p = palmSpots[Math.floor(rnd() * palmSpots.length)];
      const x = p.x + range(-2, 2), z = p.z + range(1, 2.4);
      mover(new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 2), mat('#8a5a2b')), new CANNON.Sphere(0.32), 0.7, x, 0.32, z, { damping: 0.3 });
    }
    for (const [x, z] of [[-3.4, 1], [3.4, 1], [-3.4, 12], [3.4, 12], [23, 3], [23, 10.4], [-45, 2.6], [-51, 2.6]]) {
      const c = new THREE.Group();
      cyl(c, 0.05, 0.3, 1, '#ff6a2b', 0, 0.02, 0, 14);
      cyl(c, 0.15, 0.2, 0.2, '#ffffff', 0, 0.1, 0, 14);
      box(c, 0.8, 0.08, 0.8, '#ff6a2b', 0, -0.48, 0);
      mover(c, new CANNON.Box(new CANNON.Vec3(0.32, 0.52, 0.32)), 0.9, x, 0.52, z, { damping: 0.3 });
    }
  }

  /* ---------------- Bugs: find and squash all of them ---------------- */
  const bugs = [];
  function buildBugs() {
    const N = 20;
    for (let tries = 0; bugs.length < N && tries < 4000; tries++) {
      const a = rnd() * 6.283, r = 12 + Math.sqrt(rnd()) * 70, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (roadDistance(x, z) > 9 || inYard(x, z, 1) || solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 1.4)) continue;
      if (bugs.some((b) => Math.hypot(b.x - x, b.z - z) < 12)) continue;
      const m = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10, 0, 6.283, 0, 1.57), mat(C.red));
      shell.scale.set(0.9, 0.85, 1.1);
      shell.castShadow = true;
      m.add(shell);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), mat(C.ink));
      head.position.set(0, 0.18, 0.62);
      m.add(head);
      box(m, 0.05, 0.02, 1.1, C.ink, 0, 0.475, 0, false);
      for (const [dx, dz] of [[-0.28, 0.2], [0.28, 0.2], [-0.24, -0.22], [0.24, -0.22]]) {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat(C.ink));
        d.position.set(dx, 0.36, dz);
        m.add(d);
      }
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(m, 0.5, 0.06, 0.07, C.ink, s * 0.6, 0.08, -0.35 + i * 0.35, false);
      m.position.set(x, 0, z);
      scene.add(m);
      bugs.push({ x, z, m, a: rnd() * 6, dead: 0 });
    }
  }

  buildStart();
  buildAbout();
  buildExperience();
  buildEducation();
  buildProjects();
  buildCertificates();
  buildSkills();
  buildPlayground();
  buildTrail({ scene, C, box, cyl, mat, staticBox, signPost, newCanvas, toTexture });
  const boat = buildContact();
  const yard = makeActivities({
    scene, C, mat, box, cyl, newCanvas, toTexture, staticBox, signPost, addPad,
    toast: (t) => toast(t), hush: () => toastEl.classList.remove('is-on'), beep: (f, at, len) => beep(f, at, len, 'triangle', 0.13), thud: (v, tone) => thud(v, tone),
    gear: (k, on) => setGear(k, on), craft: () => craft, kind: () => Object.keys(fleet).find((k) => fleet[k] === craft), get body() { return chassis; }, place: (...a) => { place(...a); snapCamera(); },
    // Eases the vehicle to an exact spot and heading while it works
    dock(x, z, a, dt) {
      const p = chassis.position, f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0)), now = Math.atan2(-f.x, -f.z), turn = Math.atan2(Math.sin(a - now), Math.cos(a - now));
      p.x = damp(p.x, x, 5, dt); p.z = damp(p.z, z, 5, dt);
      chassis.quaternion.setFromEuler(0, now + turn * (1 - Math.exp(-6 * dt)) - Math.PI / 2, 0);
      chassis.velocity.x = chassis.velocity.z = 0; chassis.angularVelocity.setZero();
    },
    view: () => { if (!chase && !inside) return azimuth; const f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0)); return Math.atan2(-f.x, -f.z); },
    wide: () => sky.wide,
    el: { box: $('.job'), title: $('.job b'), text: $('.job span'), bar: $('.job-bar i'), dist: $('.job small'), needle: $('.job-needle'), quit: $('.job-quit') },
  });
  // The trailhead: hop into the Jeep and start the 4x4 Trail
  addPad(HEAD.x, HEAD.z, 'Start the 4x4 Trail in the Jeep', () => { setCraft('jeep'); yard.begin(); }, 3.2);

  buildPalms();
  buildBushes();
  buildLoose();
  buildBugs();
  paintGround();
  buildGround();
  // Every rigid group becomes a few meshes, so phones have far less to draw
  for (const o of [...scene.children]) if (o.isGroup && !o.userData.live) bake(o);

  /* ------------------------------------------------------------------ */
  /* The auto-rickshaw. Forward is -x for the physics, -z for the model   */
  /* ------------------------------------------------------------------ */
  const chassis = new CANNON.Body({ mass: 160, material: carMat, angularDamping: 0.45, linearDamping: 0.02, allowSleep: false });
  chassis.addShape(new CANNON.Box(new CANNON.Vec3(1.35, 0.42, 0.78)), new CANNON.Vec3(0, 0.12, 0));
  chassis.addShape(new CANNON.Box(new CANNON.Vec3(0.95, 0.45, 0.68)), new CANNON.Vec3(0.2, 0.95, 0));
  // A tall, thin plate at each end: loose things are pushed along instead of being climbed
  for (const x of [-1.42, 1.4]) chassis.addShape(new CANNON.Box(new CANNON.Vec3(0.1, 0.58, 0.7)), new CANNON.Vec3(x, 0.08, 0));
  // Wheels roll on the ground and ramps only, not on loose things (group 2)
  world.rayTest = (from, to, result) => { world.raycastClosest(from, to, { skipBackfaces: true, collisionFilterMask: 1 }, result); };
  const SPAWN = { x: 0, z: 23, a: 0 };
  const vehicle = new CANNON.RaycastVehicle({ chassisBody: chassis });
  const wheelR = 0.42;
  const wheelOpt = {
    radius: wheelR, directionLocal: new CANNON.Vec3(0, -1, 0), axleLocal: new CANNON.Vec3(0, 0, 1),
    suspensionStiffness: 38, suspensionRestLength: 0.36, frictionSlip: 2.1, dampingRelaxation: 2.6, dampingCompression: 4.2,
    maxSuspensionForce: 100000, rollInfluence: 0.02, maxSuspensionTravel: 0.3, customSlidingRotationalSpeed: -30, useCustomSlidingRotationalSpeed: true,
  };
  for (const [x, z] of [[-1.12, 0.62], [-1.12, -0.62], [0.95, 0.72], [0.95, -0.72]]) {
    vehicle.addWheel({ ...wheelOpt, chassisConnectionPointLocal: new CANNON.Vec3(x, -0.08, z) });
  }
  vehicle.addToWorld(world);

  const car = new THREE.Group();
  const model = new THREE.Group();
  model.rotation.y = Math.PI / 2;
  model.position.y = -0.42;
  car.add(model);
  scene.add(car);
  const headMat = pbr({ color: '#fff6da', emissive: '#ffe6a8', emissiveIntensity: 0.05 });
  const tailMat = pbr({ color: '#c01f1f', emissive: '#ff2a1a', emissiveIntensity: 0.2 });
  const spin = [];
  // Indicators: [left, right], each with its own lamp material and glow
  const indicators = [0, 1].map(() => ({ m: pbr({ color: '#8a4a08', emissive: '#ff9a1a', emissiveIntensity: 0 }), glows: [] }));
  const indicatorGlow = (() => {
    const [c, g] = newCanvas(64, 64);
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,214,120,1)'); gr.addColorStop(0.3, 'rgba(255,150,30,.75)'); gr.addColorStop(1, 'rgba(255,120,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return toTexture(c);
  })();
  /* Lamp glow: soft halos on headlamps (lights on) and tail lamps (brighter when braking). One material per kind,
     so switching the lights or braking only changes two opacities. */
  const glowMat = (inner, mid) => {
    const [c, g] = newCanvas(64, 64);
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, inner); gr.addColorStop(0.22, mid); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.SpriteMaterial({ map: toTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  };
  const headGlowMat = glowMat('rgba(255,255,244,1)', 'rgba(255,238,190,.55)');
  const tailGlowMat = glowMat('rgba(255,140,120,1)', 'rgba(255,36,20,.6)');
  headGlowMat.visible = tailGlowMat.visible = false;
  /* A halo at a lamp. kind: 'head' or 'tail'. Returns the sprite (head halos belong in the hide list of the cab). */
  function lampGlow(parent, kind, x, y, z, size = 0.8) {
    const sp = new THREE.Sprite(kind === 'tail' ? tailGlowMat : headGlowMat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(size);
    sp.renderOrder = 2;
    parent.add(sp);
    return sp;
  }
  /* A soft cone of light in front of a headlamp, so lit lamps read from behind and from the side too */
  const beamGeo = new THREE.ConeGeometry(1.25, 7, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, -3.5);
  const beamConeMat = (() => {
    const [c, g] = newCanvas(4, 64);
    const gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,248,222,1)'); gr.addColorStop(0.35, 'rgba(255,240,200,.45)'); gr.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    return new THREE.MeshBasicMaterial({ map: toTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0, visible: false, fog: false });
  })();
  function lampBeam(parent, x, y, z) {
    const m = new THREE.Mesh(beamGeo, beamConeMat);
    m.position.set(x, y, z);
    m.rotation.x = -0.07; // aimed a little down at the road
    m.renderOrder = 3;
    parent.add(m);
    return m;
  }
  const driverParts = []; // hidden while you sit in the driver's seat
  const steerBar = new THREE.Group();
  let screenGlass, meterTex, meterG;
  const frontFork = new THREE.Group();
  const paintwork = coated({ mat, box, cyl });
  (function buildRickshaw() {
    const { mat, box, cyl } = paintwork;
    const black = mat('#23211f'), yellow = mat(C.yellow), dark = mat('#15130f'), chrome = mat('#d9dde0');
    // Side profile (forward to the right), extruded across the width
    const side = (pts, w, m, bevel = 0.05) => {
      const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
      const geo = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -(w - bevel * 2) / 2).rotateY(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = mesh.receiveShadow = true;
      model.add(mesh);
      return mesh;
    };
    side([[-1.36, 0.2], [0.62, 0.2], [0.62, 0.32], [-0.2, 0.34], [-0.28, 0.92], [-1.3, 0.95], [-1.42, 0.6]], 1.5, black); // tub and rear quarter
    side([[-1.42, 0.52], [0.6, 0.4], [0.6, 0.46], [-1.42, 0.62]], 1.54, yellow, 0.01); // coach line
    side([[0.55, 0.2], [1.05, 0.34], [1.24, 0.62], [1.06, 1.12], [0.9, 1.16], [0.86, 0.4], [0.55, 0.32]], 1.02, black, 0.1); // nose
    // Canopy: yellow, rolled over the back
    side([[-1.4, 0.95], [-1.3, 0.95], [-1.18, 1.78], [0.62, 1.92], [0.86, 1.86], [0.9, 1.94], [0.6, 2.04], [-1.16, 1.98], [-1.36, 1.8]], 1.5, yellow, 0.04);
    // Windscreen
    const glass = screenGlass = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.72, 0.03), pbr({ color: '#bfe6ee', transparent: true, opacity: 0.35 }));
    glass.position.set(0, 1.5, -0.9);
    glass.rotation.x = 0.13;
    model.add(glass);
    for (const s of [-1, 1]) {
      const p = box(model, 0.06, 0.8, 0.06, black, s * 0.62, 1.5, -0.9);
      p.rotation.x = 0.13;
      box(model, 0.05, 0.9, 0.05, black, s * 0.68, 1.42, 0.25);
      cyl(model, 0.1, 0.1, 0.1, headMat, s * 0.36, 0.86, -1.18, 14).rotation.x = Math.PI / 2;
      box(model, 0.16, 0.12, 0.05, tailMat, s * 0.58, 0.52, 1.44);
      lampGlow(model, 'tail', s * 0.58, 0.52, 1.56, 0.6);
      const ind = indicators[s < 0 ? 0 : 1];
      for (const [x, y, z] of [[0.55, 0.8, -1.04], [0.58, 0.68, 1.43]]) {
        box(model, 0.16, 0.11, 0.09, ind.m, s * x, y, z, false);
        const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: indicatorGlow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
        g.position.set(s * (x + 0.06), y, z + Math.sign(z) * 0.1);
        g.scale.setScalar(1.1);
        g.visible = false;
        model.add(g);
        ind.glows.push(g);
      }
      const arm = box(model, 0.26, 0.03, 0.03, chrome, s * 0.76, 1.32, -0.92);
      arm.rotation.z = s * 0.3;
      box(model, 0.05, 0.16, 0.2, black, s * 0.9, 1.38, -0.92);
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.3, 18, 1, false, 0, Math.PI), black);
      guard.rotation.set(0, 0, Math.PI / 2);
        guard.position.set(s * 0.76, 0.42, 0.95);
      guard.castShadow = true;
      model.add(guard);
    }
    cyl(model, 0.2, 0.17, 0.12, headMat, 0, 0.8, -1.3, 20).rotation.x = Math.PI / 2;
    driverParts.push(lampGlow(model, 'head', 0, 0.8, -1.46, 1.1), lampBeam(model, 0, 0.8, -1.38));
    cyl(model, 0.235, 0.2, 0.08, chrome, 0, 0.8, -1.26, 20).rotation.x = Math.PI / 2;
    box(model, 1.2, 0.16, 0.5, '#7a2b20', 0, 0.72, 0.62); // passenger seat
    box(model, 1.2, 0.6, 0.12, '#7a2b20', 0, 1.02, 0.95);
    box(model, 0.6, 0.12, 0.4, '#7a2b20', 0, 0.72, -0.2);
    // Driver, in the khaki shirt auto drivers wear
    driverParts.push(box(model, 0.44, 0.52, 0.28, '#b98f4f', 0, 1.06, -0.16));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat('#8d5a3a'));
    head.position.set(0, 1.5, -0.2);
    model.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 10, 0, 6.283, 0, 1.5), dark);
    hair.position.set(0, 1.53, -0.17);
    model.add(hair);
    driverParts.push(head, hair);
    for (const s of [-1, 1]) {
      const a = box(model, 0.1, 0.1, 0.5, '#b98f4f', s * 0.27, 1.14, -0.46);
      a.rotation.x = 0.12;
    }
    // Handlebar: turns with the front wheel and carries the hands
    steerBar.position.set(0, 1.1, -0.72);
    model.add(steerBar);
    box(steerBar, 0.8, 0.05, 0.05, dark);
    for (const s of [-1, 1]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mat('#8d5a3a'));
      hand.position.set(s * 0.27, 0.02, 0.01);
      steerBar.add(hand);
    }
    // Meter on the dash
    const [mc, mq] = newCanvas(256, 128);
    meterG = mq;
    meterTex = toTexture(mc);
    const pod = new THREE.Group();
    pod.position.set(0, 1.275, -0.76);
    pod.scale.setScalar(0.85);
    pod.rotation.x = -0.35;
    model.add(pod);
    box(pod, 0.27, 0.15, 0.05, black, 0, 0, -0.03);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), new THREE.MeshBasicMaterial({ map: meterTex }));
    pod.add(face);
    // Lettering on the back, and the plate
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.4), pbr({ map: signTexture('SANJU TRAVELS', 3.9, 1.2, { bg: C.green }) }));
    back.position.set(0, 1.36, 1.462);
    back.rotation.x = -0.05;
    model.add(back);
    const [pc, pq] = newCanvas(320, 80);
    pq.fillStyle = C.yellow; pq.fillRect(0, 0, 320, 80);
    pq.fillStyle = C.ink;
    fitText(pq, 'KL 05 QA 2025', 160, 40, 300, 70, 50);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.16), pbr({ map: toTexture(pc) }));
    plate.position.set(0, 0.36, 1.475);
    model.add(plate);
    // Wheels: one at the front, two at the back
    const wheel = () => {
      const w = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.115, 10, 22).rotateY(Math.PI / 2), dark);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.12, 14).rotateZ(Math.PI / 2), chrome);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.07), black);
      tyre.castShadow = true;
      w.add(tyre, hub, bar);
      return w;
    };
    const f = wheel();
    frontFork.add(f);
    const mud = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.26, 18, 1, true, -0.2, Math.PI + 0.4), mat(C.yellow, { side: THREE.DoubleSide }));
    mud.rotation.z = Math.PI / 2;
    mud.rotation.y = 0;
    frontFork.add(mud);
    model.add(frontFork);
    spin.push({ o: f, i: 0, front: true });
    for (const s of [-1, 1]) {
      const r = wheel();
      r.position.x = s * 0.76;
      model.add(r);
      spin.push({ o: r, i: s < 0 ? 3 : 2 });
    }
  })();
  const beam = new THREE.SpotLight('#ffe2a6', 0, 38, 0.55, 0.6, 1.1);
  beam.position.set(-1.4, 0.9, 0);
  beam.target.position.set(-12, -1.2, 0);
  car.add(beam, beam.target);

  /* The vehicle in use. The rickshaw above is the first; the others are built when picked */
  const fleet = { rickshaw: { spec: VEHICLES.rickshaw, group: model, hide: driverParts, glass: screenGlass, eye: new THREE.Vector3(0, 1.5, -0.2) } };
  let craft = fleet.rickshaw;
  const sky = { on: false, v: 0, up: 0, a: 0, turn: 0, far: false, wide: 0 }; // the plane while it is in the air

  /* Dust puffs behind the wheels */
  const DUST = 46;
  const dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0), pbr({ color: '#d98a5f', transparent: true, opacity: 0.6, pbr: 'soil' }), DUST);
  dust.frustumCulled = false;
  scene.add(dust);
  const puffs = Array.from({ length: DUST }, () => ({ life: 0, x: 0, y: -9, z: 0, vx: 0, vz: 0, s: 1 }));
  let puffI = 0, puffT = 0;
  const tmpO = new THREE.Object3D();
  function puff(x, y, z, s, spread) {
    const p = puffs[puffI++ % DUST];
    Object.assign(p, { life: 1, x, y, z, vx: (Math.random() - 0.5) * spread, vz: (Math.random() - 0.5) * spread, s });
  }

  /* The ring that marks the pad you are on */
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.yellow }));
  ring.visible = false;
  scene.add(ring);

  /* ------------------------------------------------------------------ */
  /* State and controls                                                  */
  /* ------------------------------------------------------------------ */
  const input = { up: 0, down: 0, left: 0, right: 0, brake: 0, boost: 0 };
  let playing = false;
  let paused = false; // a dialog is open
  let night = 0, nightTo = 0;
  // Follow camera by default: the arrows move the vehicle and the camera stays behind it.
  // The camera button switches to the free camera, where the mouse or a finger turns the view.
  let chase = true;
  let inside = false, lookYaw = 0; // driver's seat camera, and how far the head is turned
  let lights = false, lightAmt = 0;
  let indicating = false, blinkOn = false;
  let pad = null;
  let squashed = 0, strike = 0, goalCool = 0, air = 0, flipT = 0, stuckT = 0, steer = 0;
  let azimuth = 0.24, camTilt = 0.68, zoom = 1, speed = 0;
  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3();

  function place(x, z, a = 0) {
    chassis.position.set(x, 1.1, z);
    chassis.quaternion.setFromEuler(0, a - Math.PI / 2, 0); // a = 0 faces north (-z)
    chassis.velocity.setZero();
    chassis.angularVelocity.setZero();
    chassis.updateAABB();
    chassis.previousPosition.copy(chassis.position);
    chassis.interpolatedPosition.copy(chassis.position);
    chassis.interpolatedQuaternion.copy(chassis.quaternion);
    steer = 0;
    flipT = 0;
    sky.on = false;
  }
  /* Put the rickshaw back on its wheels where it is */
  function recover() {
    const p = sky.on ? tour.nearRoad(chassis.position) : chassis.position;
    const f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0));
    place(p.x, p.z, Math.atan2(-f.x, -f.z));
  }
  place(SPAWN.x, SPAWN.z);

  const PLACES = {
    start: [0, 23, 0], about: [0, -29, 0], experience: [-14, -43, 1.2], skills: [6, 41, -1.57], education: [17, -43, -1.4],
    projects: [27, 6.6, -1.57], certificates: [-23, 33.6, 1.57], playground: [-23, 6.6, 1.57], contact: [25, 51, -1.57], activity: [0, 66, -1.57], offroad: [11, -50, 0],
  };
  function travel(name) {
    const p = PLACES[name];
    if (!p) return;
    place(...p);
    tour.jump(name);
    snapCamera();
    puffT = 0;
    for (let i = 0; i < 10; i++) puff(p[0], 0.4, p[1], 1.3, 5);
  }

  const KEYS = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'brake', ShiftLeft: 'boost', ShiftRight: 'boost',
  };
  window.addEventListener('keydown', (e) => {
    if (!playing || paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target.closest?.('button, a');
    if (KEYS[e.code]) {
      if (e.code === 'Space' && onButton) return;
      keysDown.add(e.code);
      syncInput();
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Enter' && pad && !onButton) { e.preventDefault(); pad.run(); }
    else if (e.code === 'KeyH') horn();
    else if (e.code === 'KeyR') recover();
    else if (e.code === 'KeyN') toggleNight();
    else if (e.code === 'KeyC') toggleCamera();
    else if (e.code === 'KeyV') toggleInside();
    else if (e.code === 'KeyL') setLights(!lights);
    else if (e.code === 'KeyI') toggleIndicators();
    else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyP') setAuto(!tour.on);
    else if (e.code === 'KeyX') setGear('low', !gear.low);
    else if (e.code === 'KeyZ') setGear('lock', !gear.lock);
    else if (/^Digit[0-9]$/.test(e.code)) setCraft(Object.keys(VEHICLES)[(+e.code.slice(5) || 10) - 1]);
  });
  window.addEventListener('keyup', (e) => { if (keysDown.delete(e.code)) syncInput(); });

  // On-screen arrows, boost and brake. Several can be held at once, and a finger can slide
  // from one arrow to the next. The keys light up the same buttons.
  const keysDown = new Set();
  const held = new Map(); // pointerId -> button
  const holdButtons = $$('[data-hold]');
  function syncInput() {
    if (tour.on && (keysDown.size || held.size)) setAuto(false); // the visitor takes the wheel
    for (const k of Object.keys(input)) input[k] = 0;
    for (const c of keysDown) input[KEYS[c]] = 1;
    for (const b of held.values()) input[b.dataset.hold] = 1;
    for (const b of holdButtons) b.classList.toggle('is-active', !!input[b.dataset.hold]);
  }
  const releaseAll = () => { keysDown.clear(); held.clear(); syncInput(); };
  window.addEventListener('blur', releaseAll);
  const letGo = (e) => { if (held.delete(e.pointerId)) syncInput(); };
  for (const b of holdButtons) {
    b.addEventListener('pointerdown', (e) => {
      if (e.button || paused) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.set(e.pointerId, b);
      syncInput();
    });
    b.addEventListener('pointermove', (e) => {
      const now = held.get(e.pointerId);
      if (!now) return;
      const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-hold]');
      if (over && over !== now) { held.set(e.pointerId, over); syncInput(); }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, letGo);
  }
  $('.hud').addEventListener('contextmenu', (e) => e.preventDefault());

  // Free camera only: one finger or the mouse on the scene turns and tilts the camera.
  // Follow camera: dragging does nothing, so a slip of the finger never swings the view. Wheel or two fingers: zoom.
  const touches = new Map();
  let pinch = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => {
    if (!playing) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (touches.size === 2) pinch = spread();
  });
  canvas.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    t.x = e.clientX;
    t.y = e.clientY;
    if (touches.size === 1) {
      if (inside) lookYaw = clamp(lookYaw + dx * 0.005, -1.5, 1.5);
      else if (!chase) {
        azimuth -= dx * 0.006;
        camTilt = clamp(camTilt + dy * 0.004, 0.25, 1.35);
      }
    } else if (touches.size === 2) {
      const d = spread();
      if (pinch > 0 && d > 0) zoom = clamp((zoom * pinch) / d, 0.6, 1.9);
      pinch = d;
    }
  });
  const endDrag = (e) => { touches.delete(e.pointerId); pinch = touches.size === 2 ? spread() : 0; };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, endDrag);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = clamp(zoom * Math.exp(e.deltaY * 0.0011), 0.6, 1.9); }, { passive: false });

  /* ---------------- Dialogs ---------------- */
  const dlg = $('.panel'), dlgBody = $('.panel-body');
  function showDialog(node, wide) {
    releaseAll();
    paused = true;
    dlg.classList.toggle('panel-wide', !!wide);
    dlgBody.replaceChildren(node);
    dlg.showModal();
    dlgBody.scrollTop = 0;
  }
  function openPanel(section) {
    const copy = section.cloneNode(true);
    copy.removeAttribute('id');
    copy.removeAttribute('aria-labelledby');
    $$('[id]', copy).forEach((e) => e.removeAttribute('id'));
    showDialog(copy, section.id === 'education');
  }
  function openProject(p) {
    const copy = p.el.cloneNode(true);
    copy.classList.add('project-solo');
    showDialog(copy);
  }
  function openCert(c) {
    const f = document.createElement('figure');
    f.className = 'cert-view';
    const i = new Image();
    i.src = c.full;
    i.alt = c.name;
    const cap = document.createElement('figcaption');
    cap.textContent = c.name;
    f.append(i, cap);
    showDialog(f, true);
  }
  dlg.addEventListener('close', () => { paused = false; dlgBody.replaceChildren(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('.panel-close').addEventListener('click', () => dlg.close());

  /* ---------------- HUD ---------------- */
  const prompt = $('.prompt'), promptText = $('.prompt b'), toastEl = $('.toast'), bugEl = $('.bugs b'), kmh = $('.speed b');
  prompt.addEventListener('click', () => pad?.run());
  let toastT;
  function toast(t) {
    toastEl.textContent = t;
    toastEl.classList.add('is-on');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('is-on'), 2600);
  }
  $('.bugs span').textContent = `/${bugs.length}`;
  const press = (sel, on) => $(sel).setAttribute('aria-pressed', String(on));
  function toggleNight() {
    nightTo = nightTo ? 0 : 1;
    press('.btn-night', !!nightTo);
    setLights(!!nightTo); // dark: headlights on. They can still be switched by hand.
  }
  function setLights(on) {
    lights = on;
    press('.btn-lights', on);
  }
  /* Jeep only: the transfer case (4x4 Low drives all four wheels, slow and strong) and the locked differentials (grip in mud) */
  const gear = { low: false, lock: false };
  function setGear(k, on, quiet = false) {
    if (on && !craft.spec.fourByFour) { if (!quiet) toast('Only the Jeep has 4x4 Low and diff locks.'); return; }
    if (gear[k] === on) return;
    gear[k] = on;
    press(k === 'low' ? '.btn-4x4' : '.btn-lock', on);
    if (!quiet) { toast(k === 'low' ? (on ? '4x4 Low: all four wheels pull, slow and strong.' : '2H: back to rear-wheel drive.') : on ? 'Differentials locked: both wheels turn together.' : 'Differentials unlocked.'); beep(on ? 660 : 440, 0, 0.08, 'square', 0.08); }
  }
  function toggleIndicators() {
    indicating = !indicating;
    press('.btn-indicator', indicating);
  }
  function toggleCamera() {
    if (inside) toggleInside();
    chase = !chase;
    press('.btn-cam', !chase);
    root.classList.toggle('is-free-cam', !chase);
    toast(chase ? 'Follow camera: it stays behind you.' : 'Free camera: drag to look around.');
  }
  function seat(c, on) {
    for (const p of c.hide) p.visible = !on;
    for (const p of c.show || []) p.visible = on; // door cards
    if (c.glass) c.glass.material.opacity = on ? 0.07 : 0.35;
  }
  function toggleInside() {
    inside = !inside;
    press('.btn-inside', inside);
    document.documentElement.classList.toggle('is-inside', inside);
    lookYaw = 0;
    seat(craft, inside);
    camera.up.set(0, 1, 0);
    setLens();
    snapCamera();
  }
  $('.btn-night').addEventListener('click', toggleNight);
  $('.btn-cam').addEventListener('click', toggleCamera);
  $('.btn-horn').addEventListener('click', horn);
  $('.btn-lights').addEventListener('click', () => setLights(!lights));
  $('.btn-indicator').addEventListener('click', toggleIndicators);
  $('.btn-inside').addEventListener('click', toggleInside);
  $('.btn-4x4').addEventListener('click', () => setGear('low', !gear.low));
  $('.btn-lock').addEventListener('click', () => setGear('lock', !gear.lock));
  $('.btn-reset').addEventListener('click', () => { recover(); });
  $('.btn-tidy').addEventListener('click', () => { movers.forEach(putBack); strike = 0; toast('Everything is back in place.'); });
  const placesBtn = $('.btn-places'), placesList = $('.places');
  const showPlaces = (on) => { if (on) showVehicles(false); placesList.hidden = !on; placesBtn.setAttribute('aria-expanded', String(on)); };
  placesBtn.addEventListener('click', () => showPlaces(placesList.hidden));
  placesList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-place]');
    if (!b) return;
    travel(b.dataset.place);
    showPlaces(false);
    b.blur();
  });
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !placesList.hidden) { showPlaces(false); placesBtn.focus(); } });

  /* Vehicle picker */
  const vehicleBtn = $('.btn-vehicle'), vehicleList = $('#vehicles');
  const showVehicles = (on) => { if (on) showPlaces(false); vehicleList.hidden = !on; vehicleBtn.setAttribute('aria-expanded', String(on)); };
  vehicleBtn.addEventListener('click', () => showVehicles(vehicleList.hidden));
  vehicleList.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vehicle]');
    if (!b) return;
    setCraft(b.dataset.vehicle);
    showVehicles(false);
    b.blur();
  });
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !vehicleList.hidden) { showVehicles(false); vehicleBtn.focus(); } });
  function setCraft(kind) {
    const next = fleet[kind] ??= { spec: VEHICLES[kind], ...buildVehicle(kind, { C, mat, box, cyl, signTexture, headMat, tailMat, indicators, indicatorGlow, meterTex, lampGlow, lampBeam, newCanvas, toTexture }) };
    if (next === craft) return;
    yard.quit();
    pad = null; // the start pad offers the new vehicle's job
    const f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0)), aloft = sky.on;
    const at = aloft ? tour.nearRoad(chassis.position) : { x: chassis.position.x, z: chassis.position.z };
    seat(craft, false);
    craft.group.visible = false;
    craft = next;
    if (!craft.group.parent) car.add(craft.group);
    craft.group.visible = true;
    seat(craft, inside);
    // Same physics body, new shape, weight and wheels
    const s = craft.spec;
    while (chassis.shapes.length) chassis.removeShape(chassis.shapes[0]);
    chassis.quaternion.set(0, 0, 0, 1);
    chassis.mass = s.mass;
    for (const [hx, hy, hz, x, y] of s.boxes) chassis.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), new CANNON.Vec3(x, y, 0));
    vehicle.wheelInfos.forEach((w, i) => { w.radius = s.r; w.chassisConnectionPointLocal.set(s.wheels[i][0], s.r - 0.5, s.wheels[i][1]); });
    beam.position.x = -s.nose;
    place(at.x, at.z, Math.atan2(-f.x, -f.z));
    if (aloft) snapCamera();
    for (let i = 0; i < 8; i++) puff(at.x, 0.4, at.z, 1.3, 5);
    for (const b of $$('[data-vehicle]')) b.setAttribute('aria-pressed', String(b.dataset.vehicle === kind));
    $('i', vehicleBtn).className = $(`[data-vehicle="${kind}"] i`).className;
    const reset = `Put the ${s.name} back on its wheels`;
    $('.btn-reset').title = `${reset} (R)`;
    $('.btn-reset').setAttribute('aria-label', reset);
    $('[data-hold="boost"]').textContent = s.flies ? 'Climb' : 'Boost';
    $('[data-hold="brake"]').textContent = s.flies ? 'Down' : 'Brake';
    for (const b of $$('.btn-4x4, .btn-lock')) b.hidden = !s.fourByFour;
    setGear('low', false, true); setGear('lock', false, true);
    if (s.fourByFour && !tour.on) toast(coarse ? '4x4 Low and Diff lock are on the small buttons. Try the 4x4 Trail!' : 'X: 4x4 Low, Z: lock the diffs. Try the 4x4 Trail (Places).');
    else if (!s.flies && !tour.on && !inYard(at.x, at.z)) toast(`${JOBS[kind]}: do it at the Activity Ground`);
    if (s.hovers && !tour.on) toast(coarse ? 'Hold Climb to lift off, Down to land.' : 'Hold Shift to lift off and climb, Space to come down.');
    else if (s.flies && !tour.on) toast(coarse ? 'Hold Climb to take off, Down to land.' : 'Hold Shift to take off and climb, Space to come down.');
  }

  /* Auto play */
  const autoBar = $('.auto-bar');
  const tour = makeAutoplay({
    // The painted roads, except where the name and two signs stand on them: there the tour goes
    // around. The rest are short links that let it turn round at the dead ends.
    roads: [...roads.filter((r, i) => ![0, 2, 7].includes(i)), ...[
      [[0, 58], [0, 6.6]],
      [[0, -23], [0, -34]],
      [[12, 6.6], [19, 3], [21, -4], [21, -14], [17.5, -19], [13, -21.6], [9.3, -21.9], [4, -24], [0, -27]],
      [[17.5, -19], [21, -20.6], [27, -21.4]],
      [[0, -30], [-4, -32.4], [-9, -33], [-14, -35.5], [-17, -40], [-20, -45], [-26, -46], [-60, -46]],
      [[0, -34], [-4, -32.4]],
      [[0, -34], [3, -36], [6.2, -37]],
      [[27, 6.6], [27, -21.4]],
      [[36, 20.6], [27, 20.6], [23, 19], [20.5, 14.5], [19, 10], [16, 6.6]],
      [[80, -21.4], [85.5, -20.5], [87, -17], [87, -11.5], [85.5, -8.3], [80, -7.4]],
      [[80, -7.4], [85.5, -6.5], [87, -3], [87, 2.5], [85.5, 5.7], [80, 6.6]],
      [[80, 6.6], [85.5, 7.5], [87, 11], [87, 16.5], [85.5, 19.7], [80, 20.6]],
      [[-64, 33.6], [-67, 35], [-67.8, 38], [-67.8, 43], [-66.6, 45.6], [-64, 46.6]],
      [[-56, 59.6], [-60, 58.8], [-62.5, 56], [-63.8, 50], [-64, 46.6]],
      [[14, 41], [14, 50.6]],
    ].map((r) => r.map(([x, z]) => ({ x, z })))],
    pads, input, toast, place,
    state: () => {
      const f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0)), w = craft.spec.wheels;
      return { x: chassis.position.x, y: chassis.position.y, z: chassis.position.z, a: Math.atan2(-f.x, -f.z), speed, base: w[2][0] - w[0][0], flies: !!craft.spec.flies, hovers: !!craft.spec.hovers, flying: sky.on };
    },
    open: (p) => p.run(),
    openSection: (id) => openPanel($(`#${id}`)),
    isOpen: () => paused,
    close: () => dlg.close(),
    text: () => dlgBody.textContent.trim(),
    bar: (t, held) => { autoBar.hidden = !t; if ($('span', autoBar).textContent !== t) $('span', autoBar).textContent = t; $('button', autoBar).hidden = !!held; },
    runway: () => { place(0, 9); snapCamera(); },
  });
  for (const t of ['pointerdown', 'wheel', 'keydown']) dlg.addEventListener(t, () => tour.hold(), { passive: true });
  function setAuto(on) {
    if (tour.on === on) return;
    if (on) tour.start(); else tour.stop();
    yard.away(on);
    press('.btn-auto', on);
    $('.btn-auto i').className = `fas ${on ? 'fa-pause' : 'fa-play'}`;
    toast(on ? 'Auto play is on. Steer any time to take over.' : 'Auto play is off. You have the wheel.');
  }
  $('.btn-auto').addEventListener('click', () => setAuto(!tour.on));

  // Mouse clicks should not leave a button focused, or Space and Enter would press it again
  $$('.hud button').forEach((b) => b.addEventListener('click', (e) => { if (e.detail) b.blur(); }));

  const map = $('.map'), mapG = map.getContext('2d');
  const mapBase = (() => {
    const [c, q] = newCanvas(map.width, map.height);
    const m = map.width;
    q.fillStyle = '#58b8ae';
    q.fillRect(0, 0, m, m);
    q.beginPath();
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * 6.2832;
      q.lineTo((0.5 + (Math.cos(t) * shoreR(t)) / G) * m, (0.5 + (Math.sin(t) * shoreR(t)) / G) * m);
    }
    q.clip();
    q.imageSmoothingQuality = 'high';
    q.drawImage(gc, 0, 0, m, m);
    for (const [t, x, z] of [['Projects', 56, -14], ['About', 0, -41], ['Work', -44, -55], ['Study', 44, -55], ['Play', -52, -16], ['Skills', 18, 36], ['Certs', -46, 52], ['Contact', 50, 59], ['Activity', -2, 76], ['4x4 Trail', 0, -73]]) {
      mapLabel(q, t, (0.5 + x / G) * m, (0.5 + z / G) * m, m * 0.044, DISPLAY, t === '4x4 Trail' ? { bg: '#6b3f1f', fg: C.yellow } : undefined);
    }
    return c;
  })();
  // Click or tap the map to see it large, and again to put it back
  map.addEventListener('click', () => map.classList.toggle('is-big'));
  function drawMap(heading) {
    const m = map.width;
    mapG.drawImage(mapBase, 0, 0);
    mapG.fillStyle = C.red;
    for (const b of bugs) if (!b.dead) { mapG.beginPath(); mapG.arc((0.5 + b.x / G) * m, (0.5 + b.z / G) * m, m * 0.011, 0, 7); mapG.fill(); }
    const to = yard.target; // where the job wants you next
    if (to) { mapG.beginPath(); mapG.arc((0.5 + to.x / G) * m, (0.5 + to.z / G) * m, m * (0.024 + 0.008 * Math.sin(performance.now() / 160)), 0, 7); mapG.fillStyle = C.green; mapG.fill(); mapG.lineWidth = m * 0.009; mapG.strokeStyle = C.cream; mapG.stroke(); }
    mapG.save();
    mapG.translate((0.5 + chassis.position.x / G) * m, (0.5 + chassis.position.z / G) * m);
    mapG.rotate(-heading);
    mapG.beginPath();
    const s = m * 0.045;
    mapG.moveTo(0, -s); mapG.lineTo(s * 0.72, s * 0.8); mapG.lineTo(0, s * 0.4); mapG.lineTo(-s * 0.72, s * 0.8); mapG.closePath();
    mapG.fillStyle = C.yellow;
    mapG.strokeStyle = C.ink;
    mapG.lineWidth = m * 0.014;
    mapG.stroke();
    mapG.fill();
    mapG.restore();
  }

  /* ---------------- Sound: made in code, starts with the first click ---------------- */
  let audio = null;
  let soundOn = true;
  function initAudio() {
    if (audio) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = soundOn ? 0.5 : 0;
    master.connect(ctx.destination);
    // Two-stroke engine: a rough tone chopped by a slower square wave
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const chop = ctx.createOscillator();
    chop.type = 'square';
    const chopG = ctx.createGain();
    chopG.gain.value = 0.035;
    const eng = ctx.createGain();
    eng.gain.value = 0.05;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    osc.connect(eng).connect(lp).connect(master);
    chop.connect(chopG).connect(eng.gain);
    osc.start();
    chop.start();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    audio = { ctx, master, osc, chop, eng, lp, buf };
  }
  function thud(v, tone = 500) {
    if (!audio) return;
    const s = audio.ctx.createBufferSource();
    s.buffer = audio.buf;
    s.playbackRate.value = 0.7 + Math.random() * 0.5;
    const f = audio.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = tone;
    const q = audio.ctx.createGain();
    q.gain.value = clamp(v, 0, 1) * 0.8;
    s.connect(f).connect(q).connect(audio.master);
    s.start();
  }
  function beep(freq, at, len, type = 'square', vol = 0.12) {
    if (!audio) return;
    const t = audio.ctx.currentTime + at;
    const o = audio.ctx.createOscillator(), q = audio.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    q.gain.setValueAtTime(0, t);
    q.gain.linearRampToValueAtTime(vol, t + 0.015);
    q.gain.setValueAtTime(vol, t + len - 0.03);
    q.gain.linearRampToValueAtTime(0, t + len);
    o.connect(q).connect(audio.master);
    o.start(t);
    o.stop(t + len);
  }
  function horn() {
    for (const [at, len] of [[0, 0.13], [0.19, 0.24]]) { beep(392 * craft.spec.horn, at, len); beep(494 * craft.spec.horn, at, len); }
  }
  function toggleSound() {
    soundOn = !soundOn;
    const b = $('.btn-sound');
    b.setAttribute('aria-pressed', String(soundOn));
    $('i', b).className = `fas ${soundOn ? 'fa-volume-up' : 'fa-volume-mute'}`;
    if (audio) audio.master.gain.setTargetAtTime(soundOn ? 0.5 : 0, audio.ctx.currentTime, 0.05);
  }
  $('.btn-sound').addEventListener('click', toggleSound);
  document.addEventListener('visibilitychange', () => { if (audio) (document.hidden ? audio.ctx.suspend() : audio.ctx.resume()); });
  let lastThud = 0;
  chassis.addEventListener('collide', (e) => {
    const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (v > 1.6 && performance.now() - lastThud > 90) {
      lastThud = performance.now();
      thud(v / 12, e.body.mass ? 900 : 380);
    }
  });

  /* ------------------------------------------------------------------ */
  /* Frame                                                               */
  /* ------------------------------------------------------------------ */
  const q3 = new THREE.Quaternion(), v3 = new THREE.Vector3(), fwd = new THREE.Vector3();

  let mudHint = 0;
  function driveStep(dt) {
    const f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0));
    const vf = chassis.velocity.dot(f);
    let gas = input.up - input.down, turn = input.left - input.right;
    if (!playing || paused || yard.busy) gas = turn = 0;
    const s = craft.spec, k = s.mass / 160;
    if (s.flies) {
      if (sky.on) { fly(dt, gas, turn); return; }
      if (s.hovers) {
        if (playing && !paused && !input.brake && (input.boost || gas > 0)) { Object.assign(sky, { on: true, v: 0, up: 3, a: Math.atan2(-f.x, -f.z), turn: 0 }); fly(dt, gas, turn); return; }
        gas = turn = 0;
      }
      if (input.boost && playing && !paused) gas = 1;
    }
    const boost = input.boost && gas > 0;
    if (s.flies && boost && vf > 8.5) { Object.assign(sky, { on: true, v: vf, up: 3, a: Math.atan2(-f.x, -f.z), turn: 0 }); fly(dt, gas, turn); return; }
    // Off the road: mud and the river hold every vehicle back; 4x4 Low and the locked diffs get the Jeep through
    const low = s.fourByFour && gear.low, px = chassis.position.x, pz = chassis.position.z, inMud = mudAt(px, pz), inFord = fordAt(px, pz);
    let grip = 1, cap = 1;
    if (inMud) { grip = !s.fourByFour ? 0.22 : (low ? 0.75 : 0.45) * (gear.lock ? 1.35 : 0.6); cap = !s.fourByFour ? 0.16 : gear.lock ? 0.55 : 0.28; }
    else if (inFord) { grip = low ? 1 : 0.6; cap = low ? 0.6 : 0.4; }
    if (low) { grip *= 1.5; cap *= 0.6; }
    if ((inMud || inFord) && Math.abs(vf) > 2) for (let i = 0; i < 2; i++) puff(px + Math.random() * 2 - 1, 0.2, pz + Math.random() * 2 - 1, 0.7, 2);
    if (inMud && !(s.fourByFour && gear.lock) && gas && Math.abs(vf) < 1.2 && playing && (mudHint -= dt) < 0) { mudHint = 6; toast(s.fourByFour ? 'Stuck! Lock the diffs (Z) and try 4x4 Low (X).' : 'Stuck in the mud. The Jeep gets through this.'); }
    const top = (boost ? s.boostTop : s.top) * cap;
    let force = 0, brake = 0;
    if (gas > 0) { if (vf < -1) brake = 9; else force = gas * (boost ? 1150 : 760) * grip * clamp((top - vf) / 5, 0, 1); }
    else if (gas < 0) { if (vf > 1.2) brake = 9; else force = gas * 520 * grip * clamp((7 * cap + vf) / 3, 0, 1); }
    else brake = paused || yard.busy ? 12 : 1.6;
    if (s.hovers) brake = 16;
    if (input.brake) { force = 0; brake = 16 * input.brake; }
    for (let i = 0; i < 4; i++) vehicle.applyEngineForce(i > 1 ? -force * k * s.pull * (low ? 0.55 : 1) : low ? -force * k * s.pull * 0.55 : 0, i);
    for (let i = 0; i < 4; i++) vehicle.setBrake(brake * k, i);
    const maxSteer = lerp(0.6, 0.2, clamp(Math.abs(vf) / 20, 0, 1));
    steer = damp(steer, turn * maxSteer, 9, dt);
    vehicle.setSteeringValue(steer, 0);
    vehicle.setSteeringValue(steer, 1);
    // Skids do not roll: once down and slow, it stays put
    if (s.hovers && Math.abs(vf) < 1.5 && vehicle.wheelInfos.every((w) => w.isInContact)) { chassis.velocity.x = chassis.velocity.z = 0; chassis.angularVelocity.setZero(); speed = 0; return; }
    speed = vf;
  }

  /* The plane in the air. Forgiving on purpose: it holds its height by itself, Shift climbs, Space comes
     down and lands, W and S set the speed, and it climbs over whatever it bumps into. */
  const tilt = new THREE.Euler(0, 0, 0, 'YZX');
  function fly(dt, gas, turn) {
    if (paused) return;
    const p = chassis.position, v = chassis.velocity;
    const got = -v.x * Math.sin(sky.a) - v.z * Math.cos(sky.a);
    if (got < sky.v - 5) { sky.v = Math.max(craft.spec.hovers ? 0 : 5, got); sky.up = 8; }
    const down = vehicle.wheelInfos.filter((w) => w.isInContact).length;
    if (down > 1 && sky.up <= 0) { sky.on = false; return; }
    const far = Math.hypot(p.x, p.z) > 122;
    if (far) {
      const home = Math.atan2(p.x, p.z) - sky.a;
      turn = Math.sin(home) > 0 ? 1 : -1;
      if (Math.cos(home) > 0.9) turn = 0;
      if (craft.spec.hovers) gas = Math.cos(home) > 0 ? 1 : 0;
      if (!sky.far && !tour.on) toast('Turning back to the island.');
    }
    sky.far = far;
    const hovers = craft.spec.hovers;
    sky.v = damp(sky.v, hovers ? (gas > 0 ? 20 : gas < 0 ? -7 : 0) : gas > 0 ? 24 : gas < 0 ? 9 : 16, 1.2, dt);
    let up = input.boost ? 7 : input.brake ? -7 : 0;
    if (hovers && !up && gas && p.y < 4) up = 4; // clear of the ground before setting off
    if (!playing) up = 0;
    if (up > 0) up *= clamp((28 - p.y) / 4, 0, 1);
    if (up < 0) up = Math.max(up, -(p.y - 0.7) * 0.8 - 0.8); // flare before the wheels touch
    sky.up = damp(sky.up, up, 3, dt);
    if (Math.abs(sky.up) < 0.02 && !up) sky.up = 0;
    sky.turn = damp(sky.turn, turn * 1.15, 4, dt);
    sky.a += sky.turn * dt;
    v.set(-Math.sin(sky.a) * sky.v, sky.up, -Math.cos(sky.a) * sky.v);
    chassis.angularVelocity.setZero();
    q3.setFromEuler(tilt.set(sky.turn * 0.55, sky.a - Math.PI / 2, hovers ? sky.v * 0.012 : -Math.atan2(sky.up, sky.v) * 0.75));
    chassis.quaternion.set(q3.x, q3.y, q3.z, q3.w);
    for (let i = 0; i < 4; i++) { vehicle.applyEngineForce(0, i); vehicle.setBrake(0, i); }
    steer = sky.turn * 0.4;
    speed = sky.v;
  }
  world.addEventListener('preStep', () => { if (sky.on) chassis.force.y += chassis.mass * 18; }); // wings carry the weight

  function rules(dt) {
    const p = chassis.position;
    // Into the water
    if ((Math.hypot(p.x, p.z) > shoreR(Math.atan2(p.z, p.x)) + 1.5 && !(sky.on && p.y > 1.6)) || p.y < -5 || p.y > 60 || Number.isNaN(p.x)) {
      thud(1, 1400);
      place(SPAWN.x, SPAWN.z);
      snapCamera();
      toast('Splash! Back to the start.');
    }
    // On its side or roof
    const up = chassis.quaternion.vmult(new CANNON.Vec3(0, 1, 0));
    flipT = up.y < 0.35 ? flipT + dt : 0;
    if (flipT > 1.8) recover();
    // Beached on something: hop off it
    const wheelsDown = vehicle.wheelInfos.filter((w) => w.isInContact).length;
    stuckT = !sky.on && wheelsDown < 3 && Math.abs(speed) < 1.5 && (input.up || input.down) ? stuckT + dt : 0;
    if (stuckT > 0.7) {
      stuckT = 0;
      const f = chassis.quaternion.vmult(new CANNON.Vec3(-1, 0, 0));
      const dir = input.down ? -5 : 5;
      chassis.velocity.set(f.x * dir, 6, f.z * dir);
    }
    // Air time
    const grounded = wheelsDown > 0;
    if (sky.on) air = 0;
    else if (!grounded) air += dt;
    else {
      if (air > 0.75 && playing && up.y > 0.4) toast(`Air time: ${air.toFixed(1)} s`);
      air = 0;
    }
    if (!playing) return;
    // Pads
    let near = null;
    if (!sky.on && !yard.busy) { for (const q of pads) if (q !== yard.start && Math.hypot(q.x - p.x, q.z - p.z) < q.r) near = q; near = yard.pad(p) || near; }
    const label = near?.label;
    if (near !== pad || (pad && label !== promptText.textContent)) {
      pad = near;
      prompt.classList.toggle('is-on', !!pad);
      prompt.tabIndex = pad ? 0 : -1;
      if (pad) {
        promptText.textContent = pad.label;
        beep(660, 0, 0.07, 'sine', 0.1);
      }
    }
    // Bugs
    for (const b of bugs) {
      if (b.dead) continue;
      if (Math.hypot(b.x - p.x, b.z - p.z) < 1.5 && p.y < 1.6) {
        b.dead = 0.001;
        squashed++;
        bugEl.textContent = squashed;
        beep(880, 0, 0.08, 'triangle', 0.16);
        beep(1320, 0.08, 0.14, 'triangle', 0.16);
        for (let i = 0; i < 6; i++) puff(b.x, 0.3, b.z, 0.8, 5);
        toast(squashed === bugs.length ? 'All bugs fixed. Release approved!' : `Bug fixed: ${bugs.length - squashed} to go`);
      }
    }
    // Bowling
    const down = pins.filter((m) => { v3.set(0, 1, 0).applyQuaternion(m.mesh.quaternion); return v3.y < 0.7; }).length;
    if (down > strike) {
      strike = down;
      if (down === 10) { toast('Strike! All 10 pins down.'); beep(784, 0, 0.1, 'triangle'); beep(1047, 0.1, 0.2, 'triangle'); } else toast(`${down} of 10 pins down`);
    }
    // Football
    goalCool -= dt;
    const fb = football.body.position;
    if (goalCool < 0 && Math.abs(fb.x + 68) < 4 && fb.z < -24.6 && fb.z > -26.6 && fb.y < 3) {
      goalCool = 3;
      toast('Goal!');
      beep(523, 0, 0.12, 'triangle'); beep(659, 0.12, 0.12, 'triangle'); beep(784, 0.24, 0.25, 'triangle');
      setTimeout(() => putBack(football), 1800);
    }
  }

  // Auto play stays with the aircraft, on phones as on desktops; only flying by hand draws back over the island
  const airView = () => (sky.on && playing && !tour.on && !chase && !inside ? THREE.MathUtils.smoothstep(car.position.y, 3, 12) : 0);
  /* What the far view needs: haze further off, shadows over the whole island, and an aircraft big enough to follow */
  let farSun = false;
  function farView(dt) {
    sky.wide = inside ? 0 : damp(sky.wide, airView(), 5, dt);
    if (sky.wide < 0.001) sky.wide = 0;
    const out = sky.wide ? Math.max(0, camera.position.distanceTo(camAt) - 40) : 0;
    scene.fog.near = 75 + out * 1.1;
    scene.fog.far = 190 + out * 1.9;
    craft.group.scale.setScalar(1 + sky.wide * clamp(out / 75, 0, 3.4));
    if (farSun !== sky.wide > 0.5) {
      farSun = !farSun;
      const r = farSun ? 112 : S;
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: farSun ? 330 : 120 });
      sun.shadow.camera.updateProjectionMatrix();
    }
    if (farSun) { sun.target.position.set(0, 0, 0); sun.position.set(-72, 138, 42); }
  }

  function cameraGoal(pos, at) {
    const p = car.position;
    const tall = tour.on && camera.aspect < 1 ? 0.8 : clamp(1.35 - camera.aspect * 0.35, 0.9, 1.35);
    if (chase && playing) {
      fwd.set(-1, 0, 0).applyQuaternion(car.quaternion).setY(0).normalize();
      const d = 11 * zoom * tall;
      pos.copy(p).addScaledVector(fwd, -d).add(v3.set(0, 5 * zoom * tall, 0));
      at.copy(p).addScaledVector(fwd, 5).add(v3.set(0, 1, 0));
      return;
    }
    const d = (playing ? 37 : 46) * zoom * tall, el = playing ? camTilt : 0.5;
    const az = playing || reduceMotion ? azimuth : azimuth + Math.sin(performance.now() * 0.00012) * 0.35;
    at.set(p.x - (playing || camera.aspect < 1 ? 0 : 8), 0.8, p.z - (playing ? 5 : 11));
    if (sky.on) at.y += Math.max(0, p.y - 1.1);
    if (playing) at.addScaledVector(v3.set(chassis.velocity.x, 0, chassis.velocity.z), 0.16);
    // In the air: draw back until the whole island is in the picture. Zooming in goes back to the aircraft.
    const w = airView();
    if (w > 0) {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const wide = Math.max(265 * 0.344 / half, 118 / (half * camera.aspect)) * zoom, e = lerp(el, 0.95, w), dd = lerp(d, wide, w);
      const c = w * clamp((zoom - 0.6) / 0.35, 0, 1);
      at.lerp(v3.set(camera.aspect > 1 ? 10 : 0, 0, camera.aspect > 1 ? 2 : 8), c);
      pos.set(at.x + Math.sin(az) * Math.cos(e) * dd, at.y + Math.sin(e) * dd, at.z + Math.cos(az) * Math.cos(e) * dd);
      return;
    }
    pos.set(at.x + Math.sin(az) * Math.cos(el) * d, at.y + Math.sin(el) * d, at.z + Math.cos(az) * Math.cos(el) * d);
  }
  const gp = new THREE.Vector3(), ga = new THREE.Vector3();
  function snapCamera() {
    car.position.copy(chassis.position);
    car.quaternion.copy(chassis.quaternion);
    cameraGoal(camPos, camAt);
  }

  const DAY = { sky: new THREE.Color('#bfe3e6'), sun: new THREE.Color('#fff0cf'), hemi: new THREE.Color('#e9f6ff') };
  const NIGHT = { sky: new THREE.Color('#141d3f'), sun: new THREE.Color('#8fa8ff'), hemi: new THREE.Color('#5a6bb0') };
  function light() {
    scene.background.lerpColors(DAY.sky, NIGHT.sky, night);
    scene.fog.color.copy(scene.background);
    sun.color.lerpColors(DAY.sun, NIGHT.sun, night);
    sun.intensity = lerp(3.1, 1, night);
    hemi.color.lerpColors(DAY.hemi, NIGHT.hemi, night);
    hemi.intensity = lerp(0.75, 1.0, night);
    scene.environment = night < 0.5 ? SKYLIGHT.day : SKYLIGHT.night;
    scene.environmentIntensity = night < 0.5 ? lerp(0.5, 0.2, night * 2) : lerp(0.4, 1, night * 2 - 1);
    lamps();
    for (const e of glow) e.m.emissiveIntensity = lerp(e.day, e.night, night);
    waterU.uNight.value = night;
  }

  function lamps() {
    beam.intensity = lightAmt * lerp(35, 90, night);
    headMat.emissiveIntensity = lerp(0.05, 2, lightAmt);
    headGlowMat.opacity = lightAmt * lerp(0.55, 1, night);
    headGlowMat.visible = lightAmt > 0.01;
    beamConeMat.opacity = lightAmt * lerp(0.1, 0.34, night);
    beamConeMat.visible = headGlowMat.visible;
  }

  /* The meter on the dash: speed, indicators and headlights */
  let meterKey = '';
  function drawMeter(left, right) {
    const v = Math.round(Math.abs(speed) * 3.6);
    const key = `${v}|${left}|${right}|${lights}`;
    if (key === meterKey) return;
    meterKey = key;
    const g = meterG;
    g.fillStyle = '#15130f';
    g.fillRect(0, 0, 256, 128);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = C.yellow;
    g.font = `800 72px ${DISPLAY}`;
    g.fillText(v, 128, 58);
    g.fillStyle = C.cream;
    g.font = `500 22px ${DISPLAY}`;
    g.fillText('km/h', 128, 106);
    for (const [on, x, d] of [[left, 34, -1], [right, 222, 1]]) {
      g.fillStyle = on ? '#39e07a' : '#3a352e';
      g.beginPath();
      g.moveTo(x + d * 20, 44); g.lineTo(x - d * 14, 20); g.lineTo(x - d * 14, 68);
      g.fill();
    }
    g.fillStyle = lights ? '#5db4ff' : '#3a352e';
    g.beginPath(); g.arc(218, 104, 11, 0, 7); g.fill();
    meterTex.needsUpdate = true;
  }

  /* The lamps you switch from the vehicle buttons */
  function signals(dt) {
    if (Math.abs(lightAmt - +lights) > 0.001) { lightAmt = damp(lightAmt, +lights, 14, dt); lamps(); }
    // The button blinks both sides; steering blinks that side by itself
    const on = (performance.now() / 1000) * 1.5 % 1 < 0.55;
    if (on !== blinkOn) {
      blinkOn = on;
      if (indicating && playing && !paused) beep(on ? 1500 : 1150, 0, 0.035, 'triangle', 0.05);
    }
    const left = input.left > 0.4, right = input.right > 0.4; // small corrections by auto play do not count
    const lit = [left && !right, right && !left].map((turning) => on && playing && (indicating || !!turning));
    indicators.forEach((ind, i) => {
      ind.m.emissiveIntensity = lit[i] ? 2.2 : 0;
      for (const g of ind.glows) { g.visible = lit[i]; g.material.opacity = lit[i] ? 0.95 : 0; }
    });
    steerBar.rotation.y = steer * 0.6;
    if (craft.turn) craft.turn.rotation.z = steer * 2.2;
    if (inside) drawMeter(lit[0], lit[1]);
  }

  /* Driver's seat: the eye rides on the rickshaw, so it leans and bounces with it */
  function seatCamera(dt) {
    const EYE = craft.eye, model = craft.group;
    if (!touches.size && Math.abs(speed) > 2) lookYaw = damp(lookYaw, 0, 1.6, dt); // eyes back on the road
    model.updateWorldMatrix(true, false);
    // On an upright phone the view is narrow: sit a little further back and higher, so the dash and the road both fit
    const tall = camera.aspect < 1 ? 1 : 0;
    camera.position.set(EYE.x, EYE.y + tall * 0.1, EYE.z + tall * 0.32).applyMatrix4(model.matrixWorld);
    const yaw = lookYaw + steer * 0.35;
    camera.up.set(0, 1, 0).transformDirection(model.matrixWorld);
    camera.lookAt(v3.set(EYE.x - Math.sin(yaw) * 10, EYE.y - 0.9 - tall * 0.4, EYE.z - Math.cos(yaw) * 10).applyMatrix4(model.matrixWorld));
  }

  let wheelSpin = 0, frame = 0, artT = 0;
  function update(dt) {
    if (playing) tour.step(dt);
    driveStep(dt);
    if (!paused) world.step(1 / 60, dt, 4);
    const usePos = chassis.interpolatedPosition;
    car.position.set(usePos.x, usePos.y, usePos.z);
    car.quaternion.set(chassis.interpolatedQuaternion.x, chassis.interpolatedQuaternion.y, chassis.interpolatedQuaternion.z, chassis.interpolatedQuaternion.w);
    for (const m of movers) {
      if (m.body.sleepState === CANNON.Body.SLEEPING) continue;
      m.mesh.position.copy(m.body.interpolatedPosition);
      m.mesh.quaternion.copy(m.body.interpolatedQuaternion);
    }
    wheelSpin -= (speed / craft.spec.r) * dt;
    const susp = (i) => vehicle.wheelInfos[i].suspensionLength || 0.3;
    for (const s of spin) {
      const y = 0.42 - 0.08 - (s.front ? (susp(0) + susp(1)) / 2 : susp(s.i));
      if (s.front) { frontFork.position.set(0, y, -1.02); frontFork.rotation.y = steer; } else { s.o.position.y = y; s.o.position.z = 0.95; }
      s.o.rotation.x = wheelSpin;
    }
    for (const w of craft.wheels || []) {
      w.hub.position.y = craft.spec.r + 0.24 - w.on.reduce((t, i) => t + susp(i), 0) / w.on.length;
      if (w.front) w.hub.rotation.y = steer;
      w.spin.rotation.x = wheelSpin;
    }
    if (craft.prop) {
      craft.prop.rotation.z -= (playing && !paused ? 14 + Math.abs(speed) : 0) * dt;
      craft.disc.material.opacity = clamp(Math.abs(speed) / 30, 0, 0.3);
    }
    if (craft.rotors) {
      const rev = (playing && !paused ? (sky.on ? 26 : 9) : 0) * dt;
      craft.rotors[0].rotation.y += rev;
      craft.rotors[1].rotation.x += rev * 1.6;
      craft.disc.material.opacity = damp(craft.disc.material.opacity, sky.on ? 0.22 : 0, 4, dt);
    }
    rules(dt);
    if (playing && !paused) yard.step(dt);

    // Dust
    puffT -= dt;
    if (Math.abs(speed) > 5 && puffT < 0 && vehicle.wheelInfos[2].isInContact) {
      puffT = 0.05;
      const o = car.localToWorld(v3.set(craft.spec.tail, -0.3, (Math.random() > 0.5 ? 1 : -1) * 0.75));
      puff(o.x, 0.15, o.z, clamp(Math.abs(speed) / 16, 0.4, 1.2), 0.8);
    }
    puffs.forEach((p, i) => {
      if (p.life > 0) { p.life -= dt * 1.5; p.x += p.vx * dt; p.z += p.vz * dt; p.y += dt * 0.7; }
      tmpO.position.set(p.x, p.y, p.z);
      tmpO.scale.setScalar(Math.max(0.0001, Math.sin(Math.max(0, p.life) * Math.PI) * p.s));
      tmpO.updateMatrix();
      dust.setMatrixAt(i, tmpO.matrix);
    });
    dust.instanceMatrix.needsUpdate = true;

    // Bugs wander in small circles
    const T = performance.now() / 1000;
    for (const b of bugs) {
      if (b.dead) {
        if (b.m.visible) { b.dead += dt; b.m.scale.set(1.3, Math.max(0.05, 1 - b.dead * 9), 1.3); if (b.dead > 0.7) b.m.visible = false; }
        continue;
      }
      if (!reduceMotion) {
        const a = b.a + T * 0.7;
        b.m.position.set(b.x + Math.cos(a) * 0.55, Math.abs(Math.sin(T * 9 + b.a)) * 0.05, b.z + Math.sin(a) * 0.55);
        b.m.rotation.y = -a;
      }
    }
    boat.position.y = -0.8 + Math.sin(T * 0.8) * 0.09;
    boat.rotation.z = Math.sin(T * 0.6) * 0.012;
    ring.visible = !!pad;
    if (pad) { ring.position.set(pad.x, 0.12, pad.z); ring.scale.setScalar(pad.r - 0.5 + (reduceMotion ? 0 : Math.sin(T * 4) * 0.08)); }
    waterU.uTime.value = T;
    const braking = playing && (input.brake || (input.down && speed > 1));
    tailMat.emissiveIntensity = braking ? 2.6 : 0.2 + lightAmt * 1.3;
    tailGlowMat.opacity = braking ? 1 : lightAmt * 0.65;
    tailGlowMat.visible = tailGlowMat.opacity > 0.01;
    signals(dt);

    if (Math.abs(night - nightTo) > 0.001) { night = damp(night, nightTo, 3, dt); light(); }

    // Pictures near the player, a few at a time
    artT -= dt;
    if (artT < 0 && lazyArt.length) {
      artT = 0.25;
      lazyArt.sort((a, b) => Math.hypot(b.x - car.position.x, b.z - car.position.z) - Math.hypot(a.x - car.position.x, a.z - car.position.z));
      for (let i = 0; i < 3 && lazyArt.length; i++) {
        const a = lazyArt[lazyArt.length - 1];
        if (Math.hypot(a.x - car.position.x, a.z - car.position.z) > 62) break;
        lazyArt.pop().go();
      }
    }

    if (audio) {
      const s = Math.abs(speed), t = audio.ctx.currentTime;
      audio.osc.frequency.setTargetAtTime((44 + s * 6.5 + (input.boost ? 14 : 0)) * craft.spec.tone, t, 0.06);
      audio.chop.frequency.setTargetAtTime((13 + s * 1.9) * craft.spec.tone, t, 0.06);
      audio.lp.frequency.setTargetAtTime(360 + s * 48, t, 0.08);
      audio.eng.gain.setTargetAtTime(playing && !paused ? 0.05 + clamp(s / 60, 0, 0.09) : 0, t, 0.1);
    }

    cameraGoal(gp, ga);
    const rate = chase ? 6 : 5;
    camPos.set(damp(camPos.x, gp.x, rate, dt), damp(camPos.y, gp.y, rate, dt), damp(camPos.z, gp.z, rate, dt));
    camAt.set(damp(camAt.x, ga.x, rate, dt), damp(camAt.y, ga.y, rate, dt), damp(camAt.z, ga.z, rate, dt));
    if (inside) seatCamera(dt);
    else {
      camera.position.copy(camPos);
      camera.lookAt(camAt);
    }
    clearView(dt);
    sun.target.position.set(car.position.x, 0, car.position.z - 4);
    sun.position.set(car.position.x - 24, 46, car.position.z + 14);
    farView(dt);
    for (const sw of swingers) sw.rotation.z = Math.sin(performance.now() / 1100) * 0.05;

    if (frame++ % 6 === 0) {
      kmh.textContent = Math.round(Math.abs(speed) * 3.6);
      fwd.set(-1, 0, 0).applyQuaternion(car.quaternion);
      drawMap(Math.atan2(-fwd.x, -fwd.z));
    }
  }

  function setLens() {
    const tall = camera.aspect < 1;
    camera.fov = inside ? (tall ? 78 : 64) : tall ? 46 : 38;
    camera.near = inside ? 0.05 : 0.5;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    setLens();
  }
  window.addEventListener('resize', resize);
  resize();
  light();
  snapCamera();

  // Drop picture quality if the device cannot keep up
  let slow = 0;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000;
    last = now;
    update(clamp(raw, 0.001, 1 / 15));
    grade.render(scene, camera);
    if (playing && raw > 1 / 28 && raw < 0.5) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 90 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); resize(); slow = 0; }
    else if (slow > 160 && sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.setScalar(1024); sun.shadow.map?.dispose(); sun.shadow.map = null; slow = 0; }
    else if (slow > 220) { grade.relax(); slow = 0; }
  });

  const begin = () => {
    if (playing) return;
    playing = true;
    root.classList.add('is-playing');
    $('.intro').inert = true;
    $('.hud').inert = false;
    initAudio();
    horn();
    canvas.focus({ preventScroll: true });
  };
  $('.start-btn').addEventListener('click', begin);
  const target = window.location.hash.slice(1);
  if (PLACES[target]) travel(target); // world/index.html#projects starts at the projects
  root.classList.add('is-ready');

  // Small hook for checking the page from the console
  window.sanjuWorld = { travel, setCraft, setAuto, step: (n) => { for (let i = 0; i < n; i++) update(1 / 60); }, state: () => ({ vehicle: craft.spec.name, flying: sky.on, auto: tour.where(), paused, job: yard.state(), lights, indicating, lit: indicators.map((i) => i.m.emissiveIntensity > 0), beam: beam.intensity, inside, chase, night: nightTo, zoom, input: { ...input }, heading: Math.atan2(-fwd.x, -fwd.z), x: chassis.position.x, y: chassis.position.y, z: chassis.position.z, speed, pad: pad?.label ?? null, squashed, strike, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), place, pads: () => pads.map(({ x, z, label }) => ({ x, z, label })), bugs: () => bugs.map(({ x, z }) => ({ x, z })) };
}

/*
 * Sanju Antony — Water mode: a boat trip through the Kerala backwaters (Three.js)
 *
 * Source file. The page loads the bundled copy: ../assets/js/water.min.js
 * Rebuild after editing (from the repository root):  npm run build:water
 *
 * The text lives in index.html (#profile); boards and signs are made from it. Mooring in a ring
 * of buoys opens that part. F picks up the fishing rod (fishing.js). sea.js is the scenery, boats.js the boats, ui.js the buttons and panel.
 * Auto play is World mode's driver (world/src/autoplay.js) following water lanes instead of roads.
 */
import * as THREE from 'three';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import LETTERS from '../../world/src/letters.json';
import { makeAutoplay } from '../../world/src/autoplay.js';
import { $, $$, root, clamp, damp, coarse, LOW, projects, certs, skills, jobs, studies, makeUI } from './ui.js';
import { bake } from '../../world/src/extras.js';
import { pbr } from '../../world/src/look.js';
import { C, DISPLAY } from './kit.js';
import { makeSea, startRenderer, waveY } from './sea.js';
import { buildBoat, makeHelm } from './boats.js';
import { makeFishing } from './fishing.js';

const PROJ_X = [40, 53, 66, 79, 92], PROJ_Z = [-24, -8, 8, 24];
const CERT_X = [-40, -52, -64, -76, -88], CERT_Z = [-6, 10, 26];

async function start() {
  const canvas = $('#world');
  const renderer = await startRenderer(canvas);
  if (!renderer) return;
  const sea = makeSea(renderer, {
    bank: 134,
    islands: [
      { id: 'about', x: 0, z: -54, r: 15 }, { id: 'work', x: -54, z: -68, r: 16 }, { id: 'study', x: 56, z: -70, r: 17 },
      { id: 'contact', x: -34, z: 68, r: 12 }, { id: 'fishing', x: 54, z: 66, r: 12 },
    ],
  });
  const { scene, camera, box, cyl, mat, GROUND } = sea;
  const [about, work, study, contact, fishing] = sea.islands;
  const pads = []; // {x, z, r, label, run, kind}: the same shape auto play uses in World mode
  const floats = []; // things a boat can push about
  const addPad = (x, z, label, run, r = 3.6, kind = null) => pads.push({ x, z, r, label, run, kind });
  const shore = (o) => o.z + o.r - 1;

  /* ---- Islands ---- */
  sea.jetty(0, shore(about), -36.5);
  sea.hut(scene, 0, GROUND, -57, 9, 3.4, 5.4);
  sea.hoarding(scene, 6.2, GROUND - 0.6, -50, 'Sanju Antony', $('#about').dataset.portrait, { w: 5, contain: false, accent: C.green });
  sea.sign(scene, -6.4, GROUND, -47, 'About', 3.6, 1.5, { bg: C.red });
  addPad(0, -29.5, 'About me', () => ui.section('about'), 3.8, 'about');
  sea.palmsOn(about, 9, [[0, -3, 7], [6, 5, 5], [0, 10, 4], [-6, 8, 4]]);

  sea.jetty(work.x, shore(work), -50);
  sea.sign(scene, work.x, GROUND, -74, 'Experience', 6.4, 2, { bg: C.red });
  jobs.forEach((j, i) => sea.sign(scene, work.x - 9.3 + i * 6.2, GROUND, -64 + Math.abs(i - 1.5) * -2.2, j.org, 5.2, 2.3, { bg: '#fbf6e8', fg: C.ink, a: C.red, b: C.yellow, sub: j.title }));
  addPad(work.x, -43, 'Work experience', () => ui.section('experience'), 3.8, 'experience');
  sea.palmsOn(work, 8, [[0, 2, 9.4], [0, 12, 4], [-7, 0, 5], [7, 0, 5], [0, -6, 5]]);

  sea.jetty(study.x, shore(study), -51);
  studies.forEach((el, i) => {
    const b = new THREE.Group(), x = study.x + (i ? 6.4 : -6.4), wall = i ? '#f3d0c0' : C.wall, n = $('h3', el).textContent.trim(), t = /MCA|Master/i.test(n) ? 'MCA' : 'UG';
    box(b, 10.4, 5, 5, wall, 0, 2.5, 0); box(b, 11, 0.35, 5.6, C.tile, 0, 5.1, 0);
    for (const s of [-1, 1]) for (const f of [1.5, 3.7]) for (const q of [2.4, 4.1]) box(b, 0.9, 1.2, 0.1, '#3d6f82', s * q, f, 2.53, false);
    box(b, 1.6, 2.3, 0.1, C.wood, 0, 1.15, 2.56);
    sea.panel(b, sea.signTexture(t, 3.2, 1.5, { bg: C.blue }), 3.2, 1.5, 0, 3.9, 2.62);
    b.position.set(x, GROUND, -73 + i * 1.5);
    scene.add(b);
  });
  sea.sign(scene, study.x - 7, GROUND, -59.5, 'Education', 4.6, 1.6, { bg: C.blue });
  addPad(study.x, -44, 'Education', () => ui.section('education'), 3.8, 'education');
  sea.palmsOn(study, 8, [[0, -3, 13], [0, 12, 4], [-7, 10, 4]]);

  sea.jetty(contact.x, contact.z - contact.r - 5, contact.z - contact.r + 2);
  sea.hut(scene, contact.x, GROUND, contact.z + 1, 6.4, 2.9, 4.2, '#f3d0c0');
  sea.sign(scene, contact.x - 5.4, GROUND, contact.z + 5.4, 'Contact', 4.4, 1.7, { bg: C.red, sub: "Let's connect" });
  addPad(contact.x, 44.5, 'Phone, email and links', () => ui.section('contact'), 3.8, 'contact');
  sea.palmsOn(contact, 7, [[0, 1, 5], [0, -10, 4], [-5, 5.4, 4]]);

  sea.jetty(fishing.x, fishing.z - fishing.r - 5, fishing.z - fishing.r + 2);
  sea.chineseNet(fishing.x - 9, 0.5, fishing.z - 5, 0.7);
  sea.chineseNet(fishing.x + 9, 0.5, fishing.z - 4, -0.7);
  sea.hut(scene, fishing.x, GROUND, fishing.z + 2, 5.4, 2.6, 3.8, '#cfe3d8');
  sea.sign(scene, fishing.x + 4.6, GROUND, fishing.z + 6, 'Go fishing', 4.4, 1.7, { bg: C.blue, sub: 'Cast a line' });
  addPad(fishing.x, 42.5, 'Go fishing', () => fishingTrip.enter(), 3.8);
  sea.palmsOn(fishing, 6, [[0, 2, 5], [0, -10, 5], [4.6, 6, 4]]);

  /* ---- Projects and certificates: picture boards on rafts ---- */
  projects.forEach((p, i) => {
    const x = PROJ_X[i % 5], z = PROJ_Z[Math.floor(i / 5)];
    sea.raftBoard(x, z, p.title, p.img, { contain: p.contain, accent: p.qa ? C.red : C.green });
    addPad(x, z + 6.4, p.title, () => ui.project(p), 3.4, 'projects');
  });
  certs.forEach((c, i) => {
    const x = CERT_X[i % 5], z = CERT_Z[Math.floor(i / 5)];
    sea.raftBoard(x, z, c.title, c.img, { w: 6, contain: true, accent: C.blue });
    addPad(x, z + 6.2, c.title, () => ui.cert(c), 3.2, 'certificates');
  });
  const buoySign = (x, z, t, w, o) => { const g = new THREE.Group(); for (const s of [-1, 1]) { const b = cyl(g, 0.5, 0.5, 0.9, C.red, s * w * 0.36, 0.1, 0, 14); b.rotation.x = Math.PI / 2; } sea.sign(g, 0, 0, 0, t, w, 1.7, o); g.position.set(x, 0, z); scene.add(g); sea.hit.push({ x, z, r: w * 0.4 }); return g; };
  const bobbing = [
    buoySign(27, -30, 'Projects', 5.4, { sub: `${projects.length} to sail past`, bg: C.green }),
    buoySign(-27, -11, 'Certificates', 5.4, { bg: C.blue }),
    buoySign(8, 57, 'Skills', 4, { sub: 'Bump into them', bg: C.red }),
  ];

  /* ---- Afloat: the name, the skill crates, litter ---- */
  function float(mesh, x, z, r, y0, opts = {}) {
    mesh.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    mesh.position.set(x, y0, z);
    scene.add(mesh);
    const f = { mesh, x, z, r, y0, a: 0, vx: 0, vz: 0, va: 0, home: [x, z], shade: opts.shade === false ? null : sea.shade(r * 2.7, r * 2.3, 0.45), ...opts };
    floats.push(f);
    return f;
  }
  {
    const font = new Font(LETTERS), text = 'SANJU ANTONY', size = 3, adv = (ch) => (ch === ' ' ? 1.3 : (LETTERS.glyphs[ch].ha / LETTERS.resolution) * size + 0.16);
    const paint = [C.yellow, C.red, C.cream, '#19a37a', '#2f86d1'];
    let x = -[...text].reduce((s, ch) => s + adv(ch), 0) / 2;
    [...text].forEach((ch, i) => {
      const w = adv(ch);
      if (ch !== ' ') {
        const geo = new TextGeometry(ch, { font, size, depth: 0.8, curveSegments: 5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2 });
        geo.center();
        const g = new THREE.Group(), m = new THREE.Mesh(geo, [mat(paint[i % 5]), mat(C.ink)]);
        m.position.y = 1.35;
        g.add(m);
        float(g, x + w / 2, 14, Math.max(0.7, w * 0.42), -0.12, { heavy: 1.6, sway: 0.6 });
      }
      x += w;
    });
  }
  skills.forEach((s, i) => {
    const [c, q] = sea.newCanvas(160, 160), tex = sea.toTexture(c), draw = (img) => {
      q.fillStyle = '#d9a45f'; q.fillRect(0, 0, 160, 160); q.fillStyle = '#fff8e8'; q.fillRect(12, 12, 136, 136);
      if (img) { const k = Math.min(84 / img.width, 78 / img.height); q.drawImage(img, 80 - (img.width * k) / 2, 62 - (img.height * k) / 2, img.width * k, img.height * k); }
      q.fillStyle = C.ink; sea.fitText(q, s.title, 80, img ? 126 : 80, 128, img ? 34 : 110, img ? 26 : 34);
      tex.needsUpdate = true;
    };
    draw(null);
    const img = new Image(); img.onload = () => draw(img); img.src = s.img;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 1.7), pbr({ map: tex }));
    const ring = Math.floor(i / 6), k = i % 6;
    float(m, 20 + (k - 2.5) * 2.7 + (ring % 2) * 0.8, 58.5 + ring * 3, 1.05, 0.42, { heavy: 0.7 });
  });
  addPad(20, 50.5, 'Skills & tools', () => ui.section('skills'), 3.8, 'skills');

  const litter = [];
  for (let k = 0; litter.length < 20 && k < 3000; k++) {
    const a = sea.rnd() * 6.283, r = 16 + Math.sqrt(sea.rnd()) * 100, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (sea.shoreD(x, z) < 6 || sea.hit.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + 3) || floats.some((f) => Math.hypot(f.x - x, f.z - z) < 4) || litter.some((b) => Math.hypot(b.x - x, b.z - z) < 13)) continue;
    const g = new THREE.Group(), c = ['#4fb3e8', '#e8564f', '#57c98a'][litter.length % 3];
    const b = cyl(g, 0.3, 0.3, 1.0, mat(c, { transparent: true, opacity: 0.85 }), 0, 0, 0, 12), n = cyl(g, 0.12, 0.26, 0.4, c, 0, 0.68, 0, 12), cap = cyl(g, 0.14, 0.14, 0.16, '#ffffff', 0, 0.94, 0, 12);
    for (const m of [b, n, cap]) m.castShadow = true;
    g.rotation.z = 1.2;
    scene.add(g);
    litter.push({ x, z, g, a: sea.rnd() * 6, got: false });
  }
  sea.plant();
  sea.lilies(LOW ? 90 : 180);

  // Every rigid group becomes a few meshes, so phones have far less to draw
  for (const g of [...scene.children]) if (g.isGroup && !g.userData.live) bake(g);

  /* Mooring rings: a circle of little buoys round each stop */
  {
    const n = pads.length * 10, m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 8), mat('#ffffff'), n), o = new THREE.Object3D(), col = [new THREE.Color(C.red), new THREE.Color(C.cream)];
    m.frustumCulled = false;
    for (let i = 0; i < n; i++) m.setColorAt(i, col[i % 2]);
    scene.add(m);
    pads.ring = (t) => {
      pads.forEach((p, i) => { for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283 + (p === pad ? t * 0.8 : 0), x = p.x + Math.cos(a) * p.r, z = p.z + Math.sin(a) * p.r; o.position.set(x, waveY(x, z, t) + 0.05, z); o.scale.setScalar(p === pad ? 1.5 : 1); o.updateMatrix(); m.setMatrixAt(i * 10 + k, o.matrix); } });
      m.instanceMatrix.needsUpdate = true;
    };
  }

  /* ---- State ---- */
  const SPAWN = [0, 44, 0];
  const PLACES = {
    start: SPAWN, about: [0, -19, 0], experience: [work.x, -32, 0], education: [study.x, -33, 0], projects: [24, -17.6, -1.57],
    skills: [9, 47, -1.9], certificates: [-26, 0.2, 1.57], contact: [-22, 44.5, 1.57], fishing: SPAWN,
  };
  let pad = null, follow = false, night = false, cleaned = 0, thudT = 0, time = 0, frame = 0;
  const camPos = new THREE.Vector3(), camAt = new THREE.Vector3(), gp = new THREE.Vector3(), ga = new THREE.Vector3();

  const ui = makeUI(canvas, {
    key(code, e) {
      if (code === 'Space') {
        if (!fishingTrip.on) return false; // brake
        if (!e.repeat) { if (fishingTrip.auto) fishingTrip.setAuto(false); fishingTrip.down(); }
        return true;
      }
      if (e.repeat) return true;
      if (code === 'KeyF') toggleFishing();
      else if (code === 'KeyB') fishingTrip.book();
      if (code === 'Enter') { if (pad) pad.run(); return !!pad; }
      if (code === 'KeyH') horn();
      else if (code === 'KeyR') reset();
      else if (code === 'KeyN' || code === 'KeyL') toggleNight();
      else if (code === 'KeyC') toggleCamera();
      else if (code === 'KeyV') toggleInside();
      else if (code === 'KeyM') ui.sound.toggle();
      else if (code === 'KeyP') setAuto(!autoOn());
      else if (/^Digit[1-8]$/.test(code)) pickBoat($$('[data-boat]')[code.slice(5) - 1].dataset.boat);
      return true;
    },
    keyup: (code) => { if (code === 'Space') fishingTrip.up(); },
    release: () => fishingTrip.up(),
    steer: () => { if (autoOn()) setAuto(false); },
    reading: () => { tour.hold(); fishingTrip.hold(); },
    closed: () => { ui.bar(''); fishingTrip.closed(); },
    begin: () => { ui.toast(coarse ? 'Steer into a ring of buoys to open it.' : 'Sail into a ring of buoys and press Enter.'); horn(); },
  });

  const helm = makeHelm(sea, ui, { onHit: (v) => { if (time - thudT > 0.35) { thudT = time; ui.sound.splash(v / 12, 300); } } });
  const fleet = {};
  function setBoat(kind) {
    const next = fleet[kind] ??= buildBoat(kind, sea);
    if (next === helm.boat) return kind;
    const old = helm.boat?.group.userData.kind;
    if (helm.alt > 0) { const n = tour.nearRoad(helm); helm.place(n.x, n.z, helm.a); snap(); } // out of the air, onto open water
    if (helm.boat) helm.boat.group.visible = false;
    helm.boat = next;
    next.group.visible = true;
    $('[data-hold="boost"]').textContent = next.spec.flies ? 'Climb' : 'Boost';
    $('[data-hold="brake"]').textContent = next.spec.flies ? 'Down' : 'Stop';
    for (const b of $$('[data-boat]')) b.setAttribute('aria-pressed', String(b.dataset.boat === kind));
    for (let i = 0; i < 9; i++) sea.foam(helm.x + (Math.random() - 0.5) * 6, helm.z + (Math.random() - 0.5) * 6, 2, 0.7, 1.4, 1.5);
    ui.sound.splash(0.5, 800);
    return old;
  }
  const boatShade = sea.shade(1, 1);
  setBoat('vallam');
  helm.place(...SPAWN);

  const fishingTrip = makeFishing({
    sea, ui, helm, camera, setBoat, snap: () => snap(),
    changed(on) {
      root.classList.toggle('is-fishing', on);
      ui.press('.btn-fish', on);
      ui.view.az = 0;
      if (tour.on) setAuto(false);
      if (!on) snap();
    },
  });
  const toggleFishing = () => { if (fishingTrip.on) fishingTrip.leave(); else { if (tour.on) setAuto(false); if (inside) toggleInside(); fishingTrip.enter(); } };
  const pickBoat = (kind) => {
    if (fishingTrip.on) fishingTrip.leave(kind); else setBoat(kind);
    if (helm.boat.spec.flies && !tour.on) ui.toast(coarse ? 'Hold Climb to take off, Down to land.' : 'Hold Shift to take off and climb, Space to come down.');
  };
  const reset = () => { if (fishingTrip.on) fishingTrip.reset(); else { helm.place(...SPAWN); snap(); } };
  const autoOn = () => tour.on || fishingTrip.auto;

  function horn() { for (const [at, len] of [[0, 0.16], [0.24, 0.34]]) for (const f of [262, 330]) ui.sound.beep(f * helm.boat.spec.horn, at, len, 'square', 0.09); }
  function toggleNight() { night = !night; sea.setNight(night); ui.press('.btn-night', night); }
  function toggleCamera() { if (inside) toggleInside(); follow = !follow; ui.press('.btn-cam', follow); ui.view.az = 0; }
  /* Helm view: the camera at the helmsman's eyes */
  let inside = false;
  const lens = () => { camera.fov = inside ? (camera.aspect < 1 ? 74 : 60) : camera.aspect < 1 ? 56 : 42; camera.near = inside ? 0.05 : 0.3; camera.updateProjectionMatrix(); };
  function toggleInside() {
    if (!inside && fishingTrip.on) { ui.toast('Put the rod away first (F), then take the helm.'); return; }
    inside = !inside;
    if (inside && follow) { follow = false; ui.press('.btn-cam', false); }
    ui.press('.btn-inside', inside);
    root.classList.toggle('is-inside', inside);
    ui.view.az = 0;
    lens();
    if (!inside) snap();
  }
  const eyeV = new THREE.Vector3(), lookV = new THREE.Vector3();
  function helmCamera() {
    const g = helm.boat.group, eye = g.userData.eye || eyeV.set(0, 1.6, 0), yaw = clamp(-ui.view.az, -1.5, 1.5);
    g.updateWorldMatrix(true, false);
    camera.position.copy(eye).applyMatrix4(g.matrixWorld);
    camera.up.set(0, 1, 0).transformDirection(g.matrixWorld);
    camera.lookAt(lookV.set(eye.x - Math.sin(yaw) * 10, eye.y - 0.8, eye.z - Math.cos(yaw) * 10).applyMatrix4(g.matrixWorld));
    camPos.copy(gp); camAt.copy(ga); // leaving the helm view starts from the usual spot
  }
  window.addEventListener('resize', () => { if (inside) lens(); });
  function travel(name) {
    if (name === 'fishing') { if (tour.on) setAuto(false); fishingTrip.enter(); return; }
    if (fishingTrip.on) fishingTrip.leave();
    const p = PLACES[name];
    if (!p) return;
    helm.place(...p);
    tour.jump(name);
    snap();
    for (let i = 0; i < 10; i++) sea.foam(p[0] + (Math.random() - 0.5) * 7, p[1] + (Math.random() - 0.5) * 7, 2.4, 0.8, 1.6, 1.5);
    ui.sound.splash(0.6, 700);
  }
  $('.btn-night').addEventListener('click', toggleNight);
  $('.btn-cam').addEventListener('click', toggleCamera);
  $('.btn-horn').addEventListener('click', horn);
  $('.btn-inside').addEventListener('click', toggleInside);
  $('.btn-reset').addEventListener('click', reset);
  $('.btn-fish').addEventListener('click', toggleFishing);
  $('.btn-auto').addEventListener('click', () => setAuto(!autoOn()));
  ui.menu('.btn-places', '#places', 'place', travel);
  ui.menu('.btn-boat', '#boats', 'boat', pickBoat);
  const prompt = $('.prompt'), promptText = $('.prompt b');
  prompt.addEventListener('click', () => pad?.run());

  /* ---- Auto play ---- */
  const lane = (...p) => p.map(([x, z]) => ({ x, z }));
  const rows = (xs, zs, x0, xEnd) => zs.flatMap((z, i) => [lane([x0, z], [xEnd, z]), ...(i ? [lane([xEnd, zs[i - 1]], [xEnd + Math.sign(xEnd) * 4, (zs[i - 1] + z) / 2], [xEnd, z])] : [])]);
  const tour = makeAutoplay({
    roads: [
      lane([-18, 44], [18, 44]), lane([18, 44], [18, -30]), lane([-18, 44], [-18, -30]), lane([-18, -30], [18, -30]),
      ...rows(PROJ_X, PROJ_Z.map((z) => z + 6.4), 18, 100), ...rows(CERT_X, CERT_Z.map((z) => z + 6.2), -18, -96),
      lane([-18, -30], [-34, -39], [-54, -42]), lane([6, -30], [16, -33.5], [24, -39], [36, -41], [56, -43]), lane([16, -33.5], [18, -30]), lane([18, 44], [20, 49]), lane([-18, 44], [-33, 44.5]),
    ],
    pads, input: ui.input, toast: ui.toast, lap: 'That was the whole trip. Going round again.',
    place: (x, z, a) => helm.place(x, z, a),
    state: () => ({ x: helm.x, y: helm.alt, z: helm.z, a: helm.a, speed: helm.speed, base: helm.boat.spec.base, flies: !!helm.boat.spec.flies, flying: helm.alt > 0 }),
    open: (p) => p.run(), openSection: (id) => ui.section(id), isOpen: () => ui.paused, close: ui.close, text: ui.text, bar: ui.bar, runway: () => { helm.place(-18, 44, 0); snap(); },
  });
  function setAuto(on) {
    if (fishingTrip.on || fishingTrip.auto) { fishingTrip.setAuto(on); return; }
    if (tour.on === on) return;
    if (on) tour.start(); else tour.stop();
    ui.press('.btn-auto', on);
    $('.btn-auto i').className = `fas ${on ? 'fa-pause' : 'fa-play'}`;
    ui.toast(on ? 'Auto play is on. Steer any time to take over.' : 'Auto play is off. The boat is yours.');
  }

  /* ---- Map ---- */
  const map = $('.map'), mapG = map.getContext('2d');
  const base = sea.mapBase(map.width, [...PROJ_Z.flatMap((z) => PROJ_X.map((x) => ({ x, z, c: C.yellow }))), ...CERT_Z.flatMap((z) => CERT_X.map((x) => ({ x, z, c: C.cream })))], [
    ['About', 0, -52], ['Work', -54, -66], ['Study', 56, -68], ['Projects', 66, 40], ['Skills', 30, 70], ['Certs', -64, 44], ['Contact', -34, 78], ['Fishing', 6, 96],
  ]);

  /* ---- Frame ---- */
  function cameraGoal() {
    if (fishingTrip.on) { fishingTrip.view(gp, ga); return; }
    const s = helm.boat.spec, narrow = camera.aspect < 1, tall = !narrow ? 1 : tour.on ? 0.95 : 1.25, { zoom, az } = ui.view; // auto play on a phone stays as close as on a desktop
    if (follow && ui.playing) {
      const a = helm.a + az, d = (8 + s.len * 0.9) * zoom * tall;
      gp.set(helm.x + Math.sin(a) * d, helm.alt + 2.6 + d * 0.3, helm.z + Math.cos(a) * d);
      ga.set(helm.x - Math.sin(a) * 6, helm.alt + 1.4, helm.z - Math.cos(a) * 6);
      return;
    }
    // Long vessels (ship, carrier, water metro) get a farther camera, so bow to stern stays on screen
    const play = ui.playing, far = 27 + s.len * 0.4 + Math.max(0, s.len - 8) * 1.05, whole = narrow && tour.on ? Math.min(far * 1.25, (s.len * 1.15) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)) : 0; // a long ship still fits across
    const d = Math.max((play ? far : 34) * tall, whole) * zoom, el = play ? 0.36 : 0.2, a = az + (play ? 0.16 : 0.5 + Math.sin(time * 0.1) * 0.18);
    // Aim a little ahead of the boat; less for long vessels and on phones, so the stern clears the bottom controls
    const ahead = (play ? (narrow ? 3 : 7) : 5) * Math.min(1, 12 / s.len);
    ga.set(helm.x + helm.vx * 0.35 - (play || camera.aspect < 1 ? 0 : 7), (play ? 1.6 : 2.6) + helm.alt, helm.z - ahead + helm.vz * 0.35);
    gp.set(ga.x + Math.sin(a) * Math.cos(el) * d, ga.y + Math.sin(el) * d, ga.z + Math.cos(a) * Math.cos(el) * d);
  }
  function snap() { cameraGoal(); camPos.copy(gp); camAt.copy(ga); }

  function floatStep(dt) {
    const s = helm.boat.spec, fx = -Math.sin(helm.a), fz = -Math.cos(helm.a);
    for (const f of floats) {
      const k = clamp((f.x - helm.x) * fx + (f.z - helm.z) * fz, -s.len * 0.42, s.len * 0.42);
      const dx = f.x - helm.x - fx * k, dz = f.z - helm.z - fz * k, d = Math.hypot(dx, dz) || 0.01, r = f.r + s.wid * 0.5;
      if (d < r && helm.alt < 2) {
        const nx = dx / d, nz = dz / d, rel = Math.max(0, (helm.vx - f.vx) * nx + (helm.vz - f.vz) * nz);
        f.x += nx * (r - d); f.z += nz * (r - d);
        f.vx += nx * rel * 1.15 / f.heavy; f.vz += nz * rel * 1.15 / f.heavy; f.va += (Math.random() - 0.5) * rel * 0.35;
        helm.vx -= nx * rel * 0.1 * f.heavy; helm.vz -= nz * rel * 0.1 * f.heavy;
        if (rel > 1.5) { sea.foam(f.x, f.z, f.r * 2, 0.8, 1, 1.6); if (time - thudT > 0.12) { thudT = time; ui.sound.splash(rel / 14, 500); } }
      }
      if (Math.abs(f.vx) + Math.abs(f.vz) > 0.01) {
        for (const o of floats) if (o !== f) { const ex = o.x - f.x, ez = o.z - f.z, e = Math.hypot(ex, ez) || 0.01, m = f.r + o.r - e; if (m > 0) { o.x += (ex / e) * m * 0.5; o.z += (ez / e) * m * 0.5; f.x -= (ex / e) * m * 0.5; f.z -= (ez / e) * m * 0.5; o.vx += (ex / e) * m * 2; o.vz += (ez / e) * m * 2; } }
        if (sea.shoreD(f.x, f.z) < f.r) { f.vx *= -0.5; f.vz *= -0.5; const l = Math.hypot(f.x, f.z) || 1; f.x += f.vx * dt * 2 || -f.x / l; f.z += f.vz * dt * 2 || -f.z / l; }
      }
      // Drift slowly back to where it belongs once the boat has gone
      const hx = f.home[0] - f.x, hz = f.home[1] - f.z;
      if (Math.hypot(helm.x - f.home[0], helm.z - f.home[1]) > 16) { f.vx += hx * 0.12 * dt; f.vz += hz * 0.12 * dt; f.a = damp(f.a, 0, 0.4, dt); }
      const drag = Math.exp(-0.9 * dt);
      f.vx *= drag; f.vz *= drag; f.va *= drag;
      f.x += f.vx * dt; f.z += f.vz * dt; f.a += f.va * dt;
      f.mesh.position.set(f.x, f.y0 + waveY(f.x, f.z, time), f.z);
      f.mesh.rotation.set((waveY(f.x, f.z - 0.7, time) - waveY(f.x, f.z + 0.7, time)) * 0.8, f.a, (waveY(f.x + 0.7, f.z, time) - waveY(f.x - 0.7, f.z, time)) * 0.8 + Math.sin(time * 1.1 + f.home[0]) * 0.03);
      f.shade?.(f.x, f.z, f.a);
    }
  }

  function update(dt) {
    time += dt;
    if (ui.playing) { if (fishingTrip.on) fishingTrip.autoStep(dt); else tour.step(dt); }
    if (!ui.paused) helm.step(dt, time, ui.input, ui.playing && !fishingTrip.still());
    fishingTrip.step(dt, time);
    const s = helm.boat.spec;
    boatShade(helm.x, helm.z, helm.a, s.wid * 1.7, s.len * 1.12);
    floatStep(dt);
    for (const g of bobbing) { const { x, z } = g.position; g.position.y = waveY(x, z, time); g.rotation.z = (waveY(x + 2, z, time) - waveY(x - 2, z, time)) / 5; }
    for (const b of litter) if (!b.got) { b.g.position.set(b.x, waveY(b.x, b.z, time) + 0.12, b.z); b.g.rotation.y = b.a + Math.sin(time * 0.5 + b.a) * 0.6; b.g.rotation.x = Math.sin(time * 1.3 + b.a) * 0.18; }
    if (ui.playing) {
      let near = null;
      if (!fishingTrip.on && helm.alt < 1) for (const q of pads) if (Math.hypot(q.x - helm.x, q.z - helm.z) < q.r) near = q;
      if (near !== pad) {
        pad = near;
        prompt.classList.toggle('is-on', !!pad);
        prompt.tabIndex = pad ? 0 : -1;
        if (pad) { promptText.textContent = pad.label; ui.sound.beep(660, 0, 0.09, 'sine', 0.1); }
      }
      for (const b of litter) if (!b.got && helm.alt < 2 && Math.hypot(b.x - helm.x, b.z - helm.z) < 1.6 + Math.min(s.len, 13) * 0.25) {
        b.got = true; b.g.visible = false; cleaned++;
        $('.bugs b').textContent = cleaned;
        ui.sound.beep(784, 0, 0.09); ui.sound.beep(1175, 0.08, 0.15);
        ui.toast(cleaned === litter.length ? 'The backwater is clean. Thank you!' : `Bottle picked up: ${litter.length - cleaned} to go`);
      }
    }
    pads.ring(time);
    ui.sound.engine(Math.abs(helm.speed), s.tone);
    cameraGoal();
    const rate = follow ? 4 : 3.4;
    for (const k of ['x', 'y', 'z']) { camPos[k] = damp(camPos[k], gp[k], rate, dt); camAt[k] = damp(camAt[k], ga[k], rate, dt); }
    if (follow && !ui.view.dragging && Math.abs(helm.speed) > 2) ui.view.az = damp(ui.view.az, 0, 0.9, dt);
    camera.position.copy(camPos);
    camera.position.y = Math.max(camera.position.y, waveY(camPos.x, camPos.z, time) + 1.2);
    if (sea.shoreD(camPos.x, camPos.z) < 2) camera.position.y = Math.max(camera.position.y, 4.5);
    camera.lookAt(camAt);
    if (inside) helmCamera();
    // Boards between the camera and the boat step aside
    for (const g of sea.rafts) {
      const dx = camera.position.x - helm.x, dz = camera.position.z - helm.z, l = dx * dx + dz * dz || 1;
      const k = clamp(((g.position.x - helm.x) * dx + (g.position.z - helm.z) * dz) / l, 0, 1);
      g.visible = !ui.playing || k * Math.sqrt(l) < 3 || Math.hypot(g.position.x - helm.x - dx * k, g.position.z - helm.z - dz * k) > 7.5;
    }
    sea.step(dt, time, helm);
    if (frame++ % 6 === 0) {
      $('.speed b').textContent = Math.round(Math.abs(helm.speed) * 3.6);
      sea.drawMap(mapG, base, helm, [...litter.filter((b) => !b.got).map((b) => ({ x: b.x, z: b.z, c: C.red })), ...fishingTrip.mark()]);
    }
  }
  $('.bugs span').textContent = `/${litter.length}`;
  const target = window.location.hash.slice(1);
  if (PLACES[target]) travel(target);
  sea.run(update);
  snap();
  root.classList.add('is-ready');
  // Small hook for checking the page from the console
  window.sanjuWater = { fishing: fishingTrip, travel, setBoat: pickBoat, setAuto, place: helm.place, step: (n) => { for (let i = 0; i < n; i++) update(1 / 60); }, state: () => ({ x: helm.x, z: helm.z, a: helm.a, speed: helm.speed, alt: helm.alt, boat: helm.boat.spec.name, paused: ui.paused, pad: pad?.label ?? null, cleaned, auto: tour.where(), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }), pads: () => pads.map(({ x, z, label }) => ({ x, z, label })) };
}
start();

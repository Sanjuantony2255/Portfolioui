/*
 * Fishing on the Water page. Every fish carries one part of the profile (index.html, #profile).
 * Four shoals hold different parts, and the catch book lists everything, so nobody has to fish to
 * read it. One cast goes: idle > aim (held) > fly > wait > bite > reel > land, then the panel opens.
 */
import * as THREE from 'three';
import { $, clamp, damp, lerp, coarse, LOW, projects, certs, skills, jobs, studies } from './ui.js';
import { C } from './kit.js';
import { waveY } from './sea.js';
import { pbr } from '../../world/src/look.js';

const FISH = [ // backwater fish: Malayalam name, English name, body and belly colour, weight range in kg, length
  ['Karimeen', 'pearl spot', '#5f8a4e', '#d9d48a', 0.2, 0.9, 0.8],
  ['Varaal', 'snakehead', '#5a4c38', '#c9b48a', 0.6, 2.8, 1.25],
  ['Thirutha', 'grey mullet', '#8d9aa0', '#e8d9c8', 0.4, 1.8, 0.9],
  ['Kaalanji', 'barramundi', '#7d8a94', '#eef0ea', 1.5, 7, 1.5],
  ['Rohu', 'carp', '#9c6a48', '#f0d8b0', 0.8, 4.5, 1.2],
  ['Catla', 'giant carp', '#6e7f8c', '#f2e6d6', 1.2, 6.5, 1.35],
];

/* setBoat(kind) swaps the boat, snap() jumps the camera to it, changed(on) tells the page */
export function makeFishing({ sea, ui, helm, camera, setBoat, snap, changed }) {
  const { scene, cyl, mat } = sea;

  /* ---- What there is to catch ---- */
  const part = (title, ...nodes) => { const s = ui.make('section', 'part'), c = ui.make('div', 'card'); c.append(ui.make('h2', '', title), ...nodes); s.append(c); return s; };
  const items = [
    ...projects.map((p) => ({ kind: 'projects', title: p.title, open: (h) => ui.project(p, h) })),
    ...skills.map((s) => ({ kind: 'skills', title: s.title, open: (h) => {
      const d = ui.make('div', 'skill-catch'), i = new Image();
      i.src = s.img; i.alt = '';
      d.append(i, ui.make('h2', '', s.title), ui.make('p', 'sub', s.group));
      ui.show(d, false, h);
    } })),
    ...certs.map((c) => ({ kind: 'certificates', title: c.name || c.title, open: (h) => ui.cert(c, h) })),
    { kind: 'story', title: 'About me', open: (h) => ui.section('about', h) },
    ...jobs.map((j) => ({ kind: 'story', title: `${j.title}, ${j.org}`, open: (h) => { const ul = ui.make('ul', 'timeline'); ul.append(j.el.cloneNode(true)); ui.show(part('Experience', ul), false, h); } })),
    ...studies.map((el) => ({ kind: 'story', title: $('h3', el).textContent.trim(), open: (h) => ui.show(part('Education', el.cloneNode(true)), false, h) })),
    { kind: 'story', title: 'Phone, email and links', open: (h) => ui.section('contact', h) },
  ];
  items.forEach((it, i) => { it.id = `${it.kind}:${it.title}`; it.n = i; });
  const count = (kind) => items.filter((i) => i.kind === kind).length;
  const SHOALS = [
    { kind: 'projects', name: 'Projects', x: -12, z: 90, r: 8.5, bg: C.green }, { kind: 'skills', name: 'Skills', x: 12, z: 90, r: 8, bg: C.red },
    { kind: 'certificates', name: 'Certificates', x: 36, z: 91, r: 8, bg: C.blue }, { kind: 'story', name: 'My story', x: -37, z: 91, r: 7.5, bg: '#8a3f6b' },
  ];
  // The book remembers catches on this device only
  const KEY = 'sanju-fishing-catches';
  let caught = new Set();
  try { caught = new Set(JSON.parse(localStorage.getItem(KEY) || '[]').filter((id) => items.some((i) => i.id === id))); } catch { /* storage is off: start empty */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...caught])); } catch { /* fine without */ } };

  /* Marker sign behind each shoal, and fish shadows circling in it */
  const signs = SHOALS.map((s) => {
    const g = new THREE.Group();
    for (const k of [-1, 1]) { const b = cyl(g, 0.45, 0.45, 0.9, C.red, k * 1.7, 0.1, 0, 14); b.rotation.x = Math.PI / 2; }
    sea.sign(g, 0, -0.3, 0, s.name, 4.8, 1.7, { bg: s.bg, sub: `${count(s.kind)} to catch` });
    g.position.set(s.x, 0, s.z - s.r - 1.5);
    scene.add(g);
    sea.hit.push({ x: s.x, z: s.z - s.r - 1.5, r: 1.8 });
    return g;
  });
  const NF = LOW ? 24 : 36;
  const swim = Array.from({ length: NF }, (_, i) => { const s = SHOALS[i % 4]; return { s, r: 1.2 + sea.rnd() * (s.r - 2), a: sea.rnd() * 6.283, v: (0.18 + sea.rnd() * 0.3) * (i % 3 ? 1 : -1), k: 0.7 + sea.rnd() * 0.8, x: s.x, z: s.z, h: 0 }; });
  const flat = new THREE.Shape();
  flat.moveTo(0, -0.62); flat.quadraticCurveTo(0.27, -0.25, 0.16, 0.18); flat.lineTo(0.05, 0.42); flat.lineTo(0.24, 0.72); flat.lineTo(0, 0.6); flat.lineTo(-0.24, 0.72); flat.lineTo(-0.05, 0.42); flat.lineTo(-0.16, 0.18); flat.quadraticCurveTo(-0.27, -0.25, 0, -0.62);
  const shadows = new THREE.InstancedMesh(new THREE.ShapeGeometry(flat, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#06323c', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), NF);
  shadows.frustumCulled = false; shadows.renderOrder = 1;
  scene.add(shadows);

  /* The fish you land */
  const fish = new THREE.Group(), skinM = pbr({ color: '#888', pbr: 'paint' }), bellyM = pbr({ color: '#eee', pbr: 'paint' });
  {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 22, 14).scale(0.3, 0.62, 1), skinM), v = new THREE.Mesh(new THREE.SphereGeometry(0.47, 18, 12).scale(0.29, 0.5, 0.92).translate(0, -0.07, -0.02), bellyM);
    const fin = (pts, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([p, q]) => new THREE.Vector2(p, q))), { depth: 0.03, bevelEnabled: false }).rotateY(-Math.PI / 2), skinM); m.position.set(0.015, y, z); fish.add(m); };
    fin([[0, 0], [0.42, 0.34], [0.32, 0], [0.42, -0.34]], 0, 0.44); fin([[-0.24, 0], [0.02, 0.24], [0.3, 0.1], [0.28, 0]], 0.26, 0); fin([[0, 0], [0.16, -0.16], [0.2, 0]], -0.26, 0.1);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), mat('#ffffff')), p = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat(C.ink)); e.position.set(s * 0.115, 0.07, -0.33); p.position.set(s * 0.148, 0.07, -0.34); fish.add(e, p); }
    fish.add(b, v);
    fish.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    fish.visible = false;
    scene.add(fish);
  }

  /* ---- State ---- */
  let on = false, before = 'vallam';
  let state = 'idle', st = 0, power = 0, charge = 0, tension = 0, slack = 0, run = 0, runT = 2, dist = 0, sway = 0, biteAt = 0, nibble = 0, lure = 0, item = null, kindOf = null, kg = 0;
  let time = 0, holding = false, dip = 0;
  const bob = { x: 0, y: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0 };
  const tip = new THREE.Vector3(), v3 = new THREE.Vector3();

  /* Rod: short links that bend more towards the tip */
  const rod = new THREE.Group(), links = [];
  rod.position.set(0.18, 1.06, -1.35);
  { let p = rod; for (let i = 0; i < 9; i++) { const g = new THREE.Group(); g.position.z = i ? -0.36 : 0; const c = cyl(g, 0.034 - i * 0.003, 0.037 - i * 0.003, 0.37, i < 2 ? C.wood : C.ink, 0, 0, -0.18, 7); c.rotation.x = -Math.PI / 2; p.add(g); links.push(g); p = g; } }
  { const r = cyl(rod, 0.1, 0.1, 0.09, '#d9dde0', 0, -0.12, -0.2, 14); r.rotation.z = Math.PI / 2; }
  const lineN = 22, lineG = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(lineN * 3), 3));
  const line = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: '#fffdf2', transparent: true, opacity: 0.85 }));
  line.frustumCulled = false;
  const float = new THREE.Group();
  { const s = new THREE.SphereGeometry(0.24, 18, 12); float.add(new THREE.Mesh(s, mat('#ffffff')), new THREE.Mesh(new THREE.SphereGeometry(0.246, 18, 8, 0, 6.283, 0, 1.45), mat(C.red, { emissive: '#5a0c04' }))); cyl(float, 0.03, 0.03, 0.4, C.yellow, 0, 0.36, 0, 6); }
  const aim = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.07, 8, 36).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.yellow }));
  aim.visible = float.visible = line.visible = false;
  scene.add(line, float, aim);

  /* ---- Buttons ---- */
  const hint = $('.rod-hint'), bar = $('.rod-bar'), barI = $('.rod-bar i'), btn = $('.rod-btn'), btnT = $('.rod-btn b');
  const say = (h, b, bite = false) => { if (hint.textContent !== h) hint.textContent = h; if (btnT.textContent !== b) btnT.textContent = b; btn.classList.toggle('is-bite', bite); };
  const meter = (v, zone) => { bar.classList.toggle('is-on', v !== null); if (v !== null) { barI.style.transform = `scaleX(${clamp(v, 0, 1)})`; bar.dataset.zone = zone || ''; } };
  btn.addEventListener('pointerdown', (e) => { if (e.button || ui.paused) return; e.preventDefault(); btn.setPointerCapture(e.pointerId); if (auto.on) setAuto(false); down(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, () => up());
  // Keyboard users can also press the button itself
  btn.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); if (auto.on) setAuto(false); down(); } });
  btn.addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); up(); } });

  const shoalAt = (x, z) => SHOALS.find((s) => Math.hypot(s.x - x, s.z - z) < s.r + 1.5) || null;
  function go(next) {
    state = next; st = 0;
    const out = next !== 'idle' && next !== 'aim';
    float.visible = out && next !== 'land'; line.visible = out; aim.visible = false;
    if (next === 'idle') { say('', 'Cast'); meter(null); tension = 0; fish.visible = false; }
    if (next === 'aim') { charge = 0; say('Let go to cast', 'Aiming'); }
    if (next === 'fly') { say('', 'Casting'); meter(null); }
    if (next === 'wait') say(kindOf ? 'Wait for the float to dip' : 'Quiet water. The signs mark the shoals.', 'Pull in');
    if (next === 'bite') { say('It is biting!', 'Hook it!', true); dip = 0.55; ui.sound.splash(0.5, 1500); ui.sound.beep(880, 0, 0.1); ui.sound.beep(1175, 0.1, 0.16); }
  }
  function down() {
    if (!on || !ui.playing || ui.paused) return;
    holding = true;
    if (state === 'idle') go('aim');
    else if (state === 'wait') { ui.toast('Too early. Wait until the float goes under.'); go('idle'); } else if (state === 'bite') hook();
  }
  function up() {
    holding = false;
    if (state === 'aim') cast();
  }
  const reach = () => { // where the float would land: straight ahead, but not on dry land
    let d = 5 + power * 15;
    while (d > 3 && sea.shoreD(helm.x - Math.sin(helm.a) * d, helm.z - Math.cos(helm.a) * d) < 1.5) d -= 0.5;
    return [helm.x - Math.sin(helm.a) * d, helm.z - Math.cos(helm.a) * d];
  };
  function cast() {
    [bob.tx, bob.tz] = reach();
    bob.fx = tip.x; bob.fz = tip.z; bob.y0 = tip.y;
    kindOf = shoalAt(bob.tx, bob.tz)?.kind || null;
    go('fly');
    ui.sound.splash(0.25, 2600);
  }
  function hook() {
    const pool = items.filter((i) => !kindOf || i.kind === kindOf), fresh = pool.filter((i) => !caught.has(i.id)), from = fresh.length ? fresh : pool;
    item = from[Math.floor(Math.random() * from.length)];
    const f = FISH[item.n % FISH.length];
    kg = lerp(f[4], f[5], Math.random() ** 1.6);
    skinM.color.set(f[2]); bellyM.color.set(f[3]);
    fish.scale.setScalar(f[6] * (0.85 + ((kg - f[4]) / (f[5] - f[4])) * 0.5));
    dist = Math.hypot(bob.x - helm.x, bob.z - helm.z); tension = 0.35; slack = 0; run = 0; runT = 1.2 + Math.random();
    sway = Math.atan2(-(bob.x - helm.x), -(bob.z - helm.z));
    go('reel');
    ui.sound.splash(0.8, 900);
  }
  function lose(why) { ui.toast(why); ui.sound.beep(330, 0, 0.14); ui.sound.beep(247, 0.14, 0.22); go('idle'); }
  function landed() {
    const isNew = !caught.has(item.id), f = FISH[item.n % FISH.length];
    caught.add(item.id); save(); tally();
    ui.sound.beep(784, 0, 0.1); ui.sound.beep(988, 0.1, 0.1); ui.sound.beep(1319, 0.2, 0.22);
    const h = ui.make('p', 'catch-head'), i = ui.make('i', 'fas fa-fish'), t = ui.make('span', '', `${f[0]} (${f[1]}), ${kg.toFixed(1)} kg`);
    t.append(ui.make('small', '', isNew ? 'New in your catch book' : 'Caught before'));
    h.append(i, t);
    item.open(h);
    auto.held = false; auto.reading = clamp(3 + ui.text().split(/\s+/).length * 0.22, 5, 12); auto.count++;
  }
  function tally() { $('.book-count').textContent = `${caught.size}/${items.length}`; }
  tally();

  function book() {
    const d = ui.make('div', 'book');
    d.append(ui.make('h2', '', 'Catch book'), ui.make('p', 'sub', `${caught.size} of ${items.length} caught. Open anything, caught or not.`));
    for (const s of SHOALS) {
      const ul = ui.make('ul');
      for (const it of items.filter((x) => x.kind === s.kind)) {
        const li = ui.make('li'), b = ui.make('button', caught.has(it.id) ? 'is-caught' : ''), i = ui.make('i', `fas ${caught.has(it.id) ? 'fa-fish' : 'fa-circle'}`);
        b.type = 'button';
        b.append(i, ui.make('span', '', it.title));
        if (caught.has(it.id)) b.append(ui.make('span', 'sr-only', '(caught)'));
        b.addEventListener('click', () => { const back = ui.make('p'), k = ui.make('button', 'link-btn', 'Back to the catch book'); k.type = 'button'; k.addEventListener('click', book); back.append(k); back.style.margin = '0 48px 14px 0'; it.open(back); });
        li.append(b); ul.append(li);
      }
      d.append(ui.make('h3', '', s.name), ul);
    }
    ui.show(d, true);
  }

  function moor(s) { helm.place(s.x, s.z + s.r + 4, 0); auto.at = SHOALS.indexOf(s); auto.count = 0; go('idle'); snap(); }
  /* Swap to the fishing boat, and sail to the shoals if there is none nearby */
  function enter() {
    if (on) return;
    on = true;
    before = setBoat('fisher');
    helm.boat.group.add(rod);
    if (!SHOALS.some((s) => Math.hypot(s.x - helm.x, s.z - helm.z) < 24)) moor(SHOALS[0]); else go('idle');
    changed(true);
    ui.toast(coarse ? 'Hold the yellow button to aim. Let go to cast.' : 'Hold Space to aim. Let go to cast.');
  }
  function leave(boat) {
    if (!on) return;
    setAuto(false);
    go('idle');
    holding = on = false;
    setBoat(boat || before);
    changed(false);
  }
  $('.btn-book').addEventListener('click', book);

  /* ---- Auto play: rows to each shoal in turn, takes three fish, moves on ---- */
  const auto = { on: false, at: 0, count: 0, reading: 0, held: false, aim: 0.5 };
  function setAuto(v) {
    if (auto.on === v) return;
    auto.on = v; auto.count = 0;
    for (const k of Object.keys(ui.input)) ui.input[k] = 0;
    if (!v) { holding = false; ui.bar(''); if (state === 'aim') go('idle'); }
    ui.press('.btn-auto', v);
    $('.btn-auto i').className = `fas ${v ? 'fa-pause' : 'fa-play'}`;
    ui.toast(v ? 'Auto play is on. Steer or cast to take over.' : 'Auto play is off. The rod is yours.');
  }
  function autoStep(dt) {
    const { input } = ui;
    for (const k of Object.keys(input)) input[k] = 0;
    if (ui.paused) {
      if (!auto.reading) return; // the visitor opened this one
      if (!auto.held && (auto.reading -= dt) <= 0) { ui.close(); return; }
      ui.bar(auto.held ? 'Auto play carries on when you close this.' : `Next cast in ${Math.ceil(auto.reading)} s`, auto.held);
      return;
    }
    if (state === 'idle') {
      if (auto.count >= 3) { auto.count = 0; auto.at = (auto.at + 1) % SHOALS.length; }
      const s = SHOALS[auto.at], px = s.x, pz = s.z + s.r + 4, d = Math.hypot(px - helm.x, pz - helm.z), there = d < 3.2;
      const [gx, gz] = there ? [s.x, s.z] : [px, pz];
      const ang = Math.atan2(-(gx - helm.x), -(gz - helm.z)) - helm.a, w = Math.atan2(Math.sin(ang), Math.cos(ang));
      const turn = clamp(w * 1.8, -1, 1);
      if (turn > 0) input.left = turn; else input.right = -turn;
      if (!there) { if (Math.abs(w) < 0.7) input.up = clamp(d / 9, 0.25, 1); else if (helm.speed > 1) input.brake = 0.6; return; }
      input.brake = 1;
      if (Math.abs(w) < 0.09 && Math.abs(helm.speed) < 0.7 && st > 0.8) { auto.aim = clamp((Math.hypot(s.x - helm.x, s.z - helm.z) - 5 + (Math.random() - 0.5) * 5) / 15, 0.15, 0.9); down(); }
    } else if (state === 'aim') { if (power >= auto.aim) up(); } else if (state === 'bite') { if (st > 0.4) down(); } else if (state === 'reel') holding = tension < (run > 0 ? 0.42 : 0.66);
  }

  /* ---- Frame ---- */
  function view(gp, ga) {
    const { zoom, az } = ui.view, tall = camera.aspect < 1 ? 1.2 : 1, a = helm.a + az + 0.3, d = 11.5 * zoom * tall;
    const out = state === 'idle' || state === 'aim' || state === 'land' ? 0 : 0.55;
    gp.set(helm.x + Math.sin(a) * d, 4.6 * zoom, helm.z + Math.cos(a) * d);
    ga.set(lerp(helm.x - Math.sin(helm.a) * 8, bob.x, out), 0.9, lerp(helm.z - Math.cos(helm.a) * 8, bob.z, out));
  }
  const o3 = new THREE.Object3D();

  function rodStep(dt) {
    const pull = state === 'reel' ? tension : state === 'bite' ? 0.35 : state === 'aim' ? -0.1 : 0.05;
    const lift = state === 'aim' ? 1.5 + power * 0.7 : state === 'fly' ? lerp(2, 0.35, clamp(st * 6, 0, 1)) : state === 'reel' ? 0.95 : 0.55;
    links[0].rotation.x = damp(links[0].rotation.x, lift, state === 'fly' ? 24 : 7, dt);
    for (let i = 1; i < links.length; i++) links[i].rotation.x = damp(links[i].rotation.x, -pull * 0.052 * i * 1.4, 10, dt);
    rod.rotation.y = damp(rod.rotation.y, state === 'reel' || state === 'wait' || state === 'bite' ? clamp(Math.atan2(Math.sin(Math.atan2(-(bob.x - helm.x), -(bob.z - helm.z)) - helm.a), Math.cos(Math.atan2(-(bob.x - helm.x), -(bob.z - helm.z)) - helm.a)), -1.3, 1.3) : 0, 5, dt);
    helm.boat.group.updateMatrixWorld(true);
    links[links.length - 1].localToWorld(tip.set(0, 0, -0.36));
  }
  function lineStep() {
    const p = lineG.attributes.position, end = state === 'land' ? fish.position : bob, sag = state === 'reel' ? (1 - tension) * 0.7 : state === 'fly' ? 0.4 : 1.3;
    for (let i = 0; i < lineN; i++) { const k = i / (lineN - 1); p.setXYZ(i, lerp(tip.x, end.x, k), Math.max(lerp(tip.y, end.y + 0.15, k) - Math.sin(k * Math.PI) * sag, waveY(end.x, end.z, time) - 0.02), lerp(tip.z, end.z, k)); }
    p.needsUpdate = true;
  }

  function fishStep(dt) {
    const wy = () => waveY(bob.x, bob.z, time);
    st += dt;
    if (state === 'aim') {
      charge += dt * 0.75;
      power = 1 - Math.abs((charge % 2) - 1); // up and down again while held
      const [x, z] = reach();
      aim.visible = true; aim.position.set(x, waveY(x, z, time) + 0.12, z); aim.material.color.set(shoalAt(x, z) ? C.yellow : '#ffffff');
      meter(power);
    } else if (state === 'fly') {
      const k = clamp(st / 0.75, 0, 1);
      bob.x = lerp(bob.fx, bob.tx, k); bob.z = lerp(bob.fz, bob.tz, k); bob.y = lerp(bob.y0, wy(), k) + Math.sin(k * Math.PI) * 3.2;
      if (k >= 1) {
        for (let i = 0; i < 4; i++) sea.foam(bob.x, bob.z, 0.6 + i * 0.3, 0.8, 1.1, 3);
        ui.sound.splash(0.45, 1700);
        biteAt = kindOf ? 1.8 + Math.random() * 3.2 : 5 + Math.random() * 4; nibble = biteAt * 0.45; dip = 0;
        lure = swim.reduce((b, f, i) => (Math.hypot(f.x - bob.x, f.z - bob.z) < Math.hypot(swim[b].x - bob.x, swim[b].z - bob.z) ? i : b), 0);
        go('wait');
      }
    } else if (state === 'wait') {
      dip = damp(dip, 0, 7, dt);
      if (st > nibble && st < biteAt - 0.35) { nibble = st + 0.5 + Math.random() * 0.7; dip = 0.16; sea.foam(bob.x, bob.z, 0.7, 0.5, 0.9, 2.4); ui.sound.splash(0.1, 2200); }
      if (st > biteAt) go('bite');
    } else if (state === 'bite') {
      if (Math.random() < dt * 9) sea.foam(bob.x, bob.z, 0.8, 0.8, 0.8, 2.6);
      if (st > (coarse ? 1.7 : 1.5)) lose('It let go. Press when the float goes under.');
    } else if (state === 'reel') {
      runT -= dt;
      if (run > 0) run -= dt; else if (runT < 0) { run = 0.8 + Math.random() * 0.6 + kg * 0.05; runT = run + 1.6 + Math.random() * 1.8; ui.sound.splash(0.6, 900); }
      const r = run > 0 ? 1 : 0;
      tension = clamp(tension + (holding ? 0.34 + r * 0.62 : -0.8 + r * 0.3) * dt, 0, 1.1);
      dist += (holding ? -4.4 * (1 - r * 0.65) : 0.5 + r * 1.6) * dt;
      slack = tension <= 0 ? slack + dt : 0;
      sway += Math.sin(time * 1.3 + kg * 9) * dt * (0.12 + r * 0.3);
      bob.x = helm.x - Math.sin(sway) * dist; bob.z = helm.z - Math.cos(sway) * dist;
      if (sea.shoreD(bob.x, bob.z) < 1) dist -= 3 * dt;
      dip = 0.5;
      if (Math.random() < dt * (7 + r * 16)) sea.foam(bob.x + (Math.random() - 0.5) * 0.8, bob.z + (Math.random() - 0.5) * 0.8, 0.8 + r * 0.7, 0.6 + r * 0.3, 0.9, 2);
      if (holding && Math.floor(time * 14) !== Math.floor((time - dt) * 14)) ui.sound.beep(1500 + tension * 500, 0, 0.018, 'square', 0.025);
      meter(tension, tension > 0.75 ? 'high' : 'good');
      say(tension > 0.75 ? 'Let go, the line is tight!' : r ? 'It is running. Ease off.' : holding ? `Reeling in: ${Math.max(0, dist - 2.5).toFixed(0)} m` : 'Hold to reel it in', 'Reel', tension > 0.75);
      if (tension >= 1) lose('The line snapped. Let go when the bar turns red.');
      else if (slack > 2.4 || dist > 34) lose('It slipped off. Keep some pull on the line.');
      else if (dist < 2.7) { go('land'); say('', 'Got it!'); meter(null); fish.visible = true; bob.fx = bob.x; bob.fz = bob.z; for (let i = 0; i < 6; i++) sea.foam(bob.x, bob.z, 0.8 + i * 0.25, 0.9, 1.2, 2.4); ui.sound.splash(1, 1000); }
    }
    if (state === 'land') {
      const k = clamp(st / 1.1, 0, 1);
      v3.set(0, 0.75, 0.5).applyMatrix4(helm.boat.group.matrixWorld);
      fish.position.set(lerp(bob.fx, v3.x, k), lerp(-0.2, v3.y, k) + Math.sin(k * Math.PI) * 2.6, lerp(bob.fz, v3.z, k));
      fish.rotation.set(Math.cos(k * Math.PI) * 0.9, helm.a + 1.2 + k * 1.5, Math.sin(time * 26) * 0.28);
      if (st > 1.5 && !ui.paused) landed();
    }
    if (state !== 'fly') bob.y = wy() - dip;
    float.position.set(bob.x, bob.y, bob.z);
    float.rotation.set(Math.sin(time * 1.7) * 0.12, 0, Math.cos(time * 1.3) * 0.12);
    if (state === 'reel') float.visible = false;

    swim.forEach((f, i) => {
      f.a += (f.v * dt) / Math.max(0.6, f.r * 0.35);
      let x = f.s.x + Math.cos(f.a) * f.r, z = f.s.z + Math.sin(f.a) * f.r;
      if (i === lure && (state === 'wait' || state === 'bite' || state === 'reel')) { const k = state === 'wait' ? clamp(st / biteAt, 0, 1) ** 2 : 1; x = lerp(x, bob.x, k); z = lerp(z, bob.z, k); }
      const mx = x - f.x, mz = z - f.z;
      if (Math.hypot(mx, mz) > 0.002) { const h = Math.atan2(-mx, -mz); f.h += Math.atan2(Math.sin(h - f.h), Math.cos(h - f.h)) * Math.min(1, dt * 6); }
      f.x = x; f.z = z;
      o3.position.set(x, waveY(x, z, time) + 0.07, z); o3.rotation.y = f.h + Math.sin(time * 6 + i) * 0.1; o3.scale.setScalar(f.k * 1.35); o3.updateMatrix(); shadows.setMatrixAt(i, o3.matrix);
    });
    shadows.instanceMatrix.needsUpdate = true;
  }

  function step(dt, t) {
    time = t;
    if (on) rodStep(dt);
    if (!ui.paused) fishStep(dt);
    if (line.visible) lineStep();
    signs.forEach((g) => { const { x, z } = g.position; g.position.y = waveY(x, z, time); g.rotation.z = (waveY(x + 2, z, time) - waveY(x - 2, z, time)) / 5; });
  }
  go('idle');
  return {
    get on() { return on; }, get auto() { return auto.on; }, shoals: SHOALS,
    enter, leave, book, down, up, setAuto, view, step,
    autoStep: (dt) => { if (auto.on) autoStep(dt); },
    still: () => state !== 'idle' && state !== 'aim', // the boat rests while a line is out
    hold: () => { auto.held = true; },
    closed: () => { auto.reading = 0; go('idle'); },
    reset: () => moor(SHOALS[auto.at]),
    mark: () => (float.visible ? [{ x: bob.x, z: bob.z, c: C.red }] : []),
    state: () => ({ state, tension, dist, kindOf, caught: caught.size, total: items.length, auto: { ...auto } }),
  };
}

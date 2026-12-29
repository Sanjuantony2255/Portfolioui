/*
 * The Activity Ground of World mode: every vehicle has a job of its own there.
 *
 * Each job is a list of steps. A step has a place (x, z, r) and either happens by itself when you drive
 * (or fly) through it, or has an `act`: stop there and press Enter or tap, and the vehicle does the work.
 * Auto play never comes here: while it is on, the jobs and their props are put away.
 */
import * as THREE from 'three';
import { bake, heap } from './extras.js';
import { FORD, HILL } from './offroad.js';

export const YARD = { x0: -41, x1: 37, z0: 63, z1: 86 }; // on the shore, south of the start
export const inYard = (x, z, m = 0) => x > YARD.x0 - m && x < YARD.x1 + m && z > YARD.z0 - m && z < YARD.z1 + m;
const START = { x: 0, z: 66 };

export const JOBS = {
  rickshaw: 'Taxi rides', car: 'Gate race', jeep: '4x4 Trail', truck: 'Carry sand', bus: 'Bus route', plane: 'Sky rings', helicopter: 'Airlift',
  backhoe: 'Load the trailer', excavator: 'Dig a pond', roller: 'Roll the road',
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const both = [-1, 1];

/* The yard as painted on the ground. g is the ground canvas, PX turns metres into pixels, k is pixels per metre */
export function paintYard(g, PX, k, C, word) {
  const { x0, x1, z0, z1 } = YARD;
  g.save();
  g.lineCap = 'butt';
  g.strokeStyle = C.earthDark; g.lineWidth = 6.6 * k;
  g.beginPath(); g.moveTo(PX(0), PX(56)); g.lineTo(PX(0), PX(66)); g.stroke();
  const shape = (d) => { const r = 9 * k, a = PX(x0 + d), b = PX(z0 + d), c = PX(x1 - d), e = PX(z1 - d); g.beginPath(); g.moveTo(a + r, b); g.arcTo(c, b, c, e, r); g.arcTo(c, e, a, e, r); g.arcTo(a, e, a, b, r); g.arcTo(a, b, c, b, r); g.closePath(); };
  shape(0); g.fillStyle = C.earthDark; g.fill();
  shape(0.4); g.fillStyle = '#c98556'; g.fill();
  g.strokeStyle = C.earth; g.lineWidth = 6 * k;
  g.beginPath(); g.moveTo(PX(0), PX(56)); g.lineTo(PX(0), PX(64)); g.stroke();
  shape(1.2); g.strokeStyle = C.cream; g.globalAlpha = 0.75; g.lineWidth = 0.2 * k; g.setLineDash([1.4 * k, 1 * k]); g.stroke(); g.setLineDash([]);
  g.globalAlpha = 0.35; g.strokeStyle = C.earthDark; g.lineWidth = 0.5 * k; // tyre marks
  for (const [z, s] of [[66.4, 1], [68, 1], [72.6, -1], [74.4, -1]]) { g.beginPath(); g.moveTo(PX(x0 + 6), PX(z)); g.bezierCurveTo(PX(-12), PX(z + s * 1.6), PX(8), PX(z - s * 1.6), PX(x1 - 6), PX(z)); g.stroke(); }
  g.restore();
  word('SAND', -36.4, 72.5, 1.5); word('SITE', 34, 73, 1.5); word('TRAILER', -12, 83.6, 1.3); word('POND', 3.4, 81, 1.3);
}

/* w: what world.js shares (scene, drawing helpers, sounds, the vehicle in use) */
export function makeActivities(w) {
  const { scene, C, mat, box, cyl, newCanvas, toTexture, staticBox, signPost, addPad, el } = w;
  const play = new THREE.Group(); // everything auto play puts away
  play.userData.live = true;
  scene.add(play);
  const add = (o, parent = play) => { parent.add(o); return o; };
  const sandM = mat('#e3bd74'), soilM = mat('#7a4a2c');

  /* ---- Props that are always there ---- */
  const still = add(new THREE.Group());
  signPost(9.5, 61.6, 'Activity Ground', 6.6, 2, { bg: C.blue, sub: 'Every vehicle has a job', y: 0.9 });
  heap(still, 4.6, 2.9, -32, 0, 79.4, sandM); heap(still, 2.6, 1.5, -36.2, 0, 77.6, sandM);
  staticBox(-32.6, 0.8, 79.6, 5.6, 1.6, 4.6);
  { // the belt that fills the truck
    const a = new THREE.Vector3(-30.4, 1.5, 78.6), b = new THREE.Vector3(-24.3, 3.75, 75.3), d = b.clone().sub(a), belt = new THREE.Group();
    belt.position.copy(a).add(b).multiplyScalar(0.5); belt.lookAt(b);
    box(belt, 0.9, 0.12, d.length(), '#2b2825'); for (const s of both) box(belt, 0.1, 0.3, d.length(), C.yellow, s * 0.5, 0.05, 0);
    still.add(belt);
    for (const s of both) cyl(still, 0.08, 0.1, 2.9, C.ink, -27 + s * 0.35, 1.4, 76.9 + s * 0.5, 8);
  }
  { // trailer
    const t = new THREE.Group(); t.position.set(-12, 0, 79.4);
    box(t, 3.6, 0.2, 3.6, C.ink, 0, 0.62, 0);
    for (const s of both) { box(t, 0.12, 0.9, 3.6, C.blue, s * 1.75, 1.15, 0); box(t, 3.6, 0.9, 0.12, C.blue, 0, 1.15, s * 1.75); for (const z of [-0.7, 0.7]) cyl(t, 0.42, 0.42, 0.3, '#15130f', s * 1.55, 0.42, z, 16).rotation.z = Math.PI / 2; }
    still.add(t);
    staticBox(-12, 0.8, 79.4, 3.8, 1.6, 3.8);
  }
  { // the house being built
    const h = new THREE.Group(); h.position.set(28.5, 0, 83.6);
    for (let r = 0; r < 5; r++) for (let i = 0; i < 7 - (r > 2 ? r - 1 : 0); i++) box(h, 0.98, 0.36, 0.5, (i + r) % 3 ? '#b9552f' : '#a84a28', -3.4 + i * 1.04 + (r % 2) * 0.4, 0.18 + r * 0.38, 0);
    for (const x of [-4.2, 4.4]) cyl(h, 0.1, 0.1, 3.6, C.wood, x, 1.8, 0.1, 8);
    box(h, 9, 0.1, 0.5, C.wood, 0.1, 2.4, 0.35);
    still.add(h);
    staticBox(28.5, 1, 83.6, 8, 2, 0.8);
  }
  { // bus shelter
    const s = new THREE.Group(); s.position.set(-17, 0, 63.2);
    for (const x of both) cyl(s, 0.09, 0.09, 2.6, C.ink, x * 2, 1.3, 0, 8);
    box(s, 5, 0.14, 1.8, C.red, 0, 2.65, 0.2); box(s, 4, 0.12, 0.5, C.wood, 0, 0.5, -0.1);
    still.add(s);
    staticBox(-17, 1.3, 63, 4.4, 2.6, 0.4);
  }
  { const [c, q] = newCanvas(128, 128); // helicopter pad
    q.fillStyle = '#3b4247'; q.beginPath(); q.arc(64, 64, 62, 0, 7); q.fill(); q.strokeStyle = C.yellow; q.lineWidth = 6; q.beginPath(); q.arc(64, 64, 54, 0, 7); q.stroke();
    q.fillStyle = '#fff'; q.fillRect(38, 32, 12, 64); q.fillRect(78, 32, 12, 64); q.fillRect(44, 58, 40, 12);
    const m = add(new THREE.Mesh(new THREE.CircleGeometry(3.4, 32).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: toTexture(c), transparent: true })), still); m.position.set(20, 0.03, 68.4); m.receiveShadow = true; }
  bake(still);

  /* ---- Props that the jobs change ---- */
  const pile = heap(play, 3.2, 2.2, 28, 0, 78.6, sandM), cargo = heap(play, 1.7, 0.9, -12, 0.72, 79.4, sandM), soil = heap(play, 2.4, 1.7, 12.4, 0, 78.2, soilM);
  const decal = (r, paint, y) => { const [c, q] = newCanvas(128, 128); paint(q); const m = add(new THREE.Mesh(new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: toTexture(c), transparent: true, depthWrite: false }))); m.position.y = y; m.receiveShadow = true; return m; };
  const round = (stops) => (q) => { const g = q.createRadialGradient(64, 64, 4, 64, 64, 63); for (const [p, c] of stops) g.addColorStop(p, c); q.fillStyle = g; q.fillRect(0, 0, 128, 128); };
  const pit = decal(3.1, round([[0, '#1d100a'], [0.6, '#3a2114'], [0.82, '#6d4128'], [0.9, '#a8683f'], [1, 'rgba(168,104,63,0)']]), 0.03), pond = decal(2.5, round([[0, '#1c7f93'], [0.8, '#48b8b6'], [0.94, '#dff7ee'], [1, 'rgba(223,247,238,0)']]), 0.05);
  pit.position.set(8, 0.03, 79.6); pond.position.set(8, 0.05, 79.6);
  const strip = add(new THREE.Group()), tiles = [];
  { // the road to roll: rough stones that turn into tar
    const paint = (smooth) => { const [c, q] = newCanvas(256, 160); q.fillStyle = smooth ? '#3d4145' : '#8b8177'; q.fillRect(0, 0, 256, 160); for (let i = 0; i < 520; i++) { const s = smooth ? 1.5 : 3 + Math.random() * 7; q.fillStyle = smooth ? `rgba(255,255,255,${Math.random() * 0.12})` : ['#6b635b', '#a59b8f', '#514a44', '#bdb3a6'][i % 4]; q.beginPath(); q.arc(Math.random() * 256, Math.random() * 160, s, 0, 7); q.fill(); } if (smooth) { q.fillStyle = C.cream; q.fillRect(78, 75, 100, 9); } return new THREE.MeshLambertMaterial({ map: toTexture(c) }); };
    const rough = paint(false), tar = paint(true), geo = new THREE.PlaneGeometry(8, 5).rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) { const m = add(new THREE.Mesh(geo, rough), strip); m.position.set(-30 + i * 8, 0.025, 70); m.receiveShadow = true; tiles.push({ set: (done) => { m.material = done ? tar : rough; } }); }
  }
  const cones = add(new THREE.Group()), GATES = [[10, 70.5], [19, 65.8], [28, 70.5], [32, 65.6], [20, 72.5], [4, 69], [-10, 72.5], [-22, 67], [-35, 68.5], [-18, 70.6], [0, 66]];
  GATES.forEach(([x, z], i) => { const a = i ? Math.atan2(x - GATES[i - 1][0], z - GATES[i - 1][1]) : Math.PI / 2; for (const s of both) { const px = x + Math.cos(a) * s * 2.6, pz = z - Math.sin(a) * s * 2.6; cyl(cones, 0.05, 0.3, 1, '#ff6a2b', px, 0.5, pz, 12); cyl(cones, 0.15, 0.2, 0.2, '#ffffff', px, 0.6, pz, 12); box(cones, 0.7, 0.07, 0.7, '#ff6a2b', px, 0.04, pz); } });
  bake(cones);
  const RINGS = [[52, 11, 66], [76, 13, 30], [72, 14, -30], [30, 14, -76], [-30, 14, -76], [-76, 13, -26], [-72, 12, 32], [-30, 10, 70]];
  const hoops = RINGS.map(([x, y, z], i) => { const [nx, , nz] = RINGS[(i + 1) % 8], m = add(new THREE.Mesh(new THREE.TorusGeometry(5, 0.45, 10, 40), new THREE.MeshLambertMaterial({ color: C.yellow, emissive: '#ff9d00', emissiveIntensity: 0.35 }))); m.position.set(x, y, z); const [px, , pz] = i ? RINGS[i - 1] : [-20, 0, 67]; m.rotation.y = Math.atan2(nx - px, nz - pz); return m; });

  const person = (color, seated) => {
    const g = new THREE.Group(), skin = mat('#8d5a3a'), y = seated ? 0.2 : 0.8;
    box(g, 0.36, seated ? 0.2 : 0.8, seated ? 0.5 : 0.24, '#3a3f58', 0, seated ? 0.1 : 0.4, seated ? -0.12 : 0);
    box(g, 0.44, 0.58, 0.26, color, 0, y + 0.29, 0);
    for (const s of both) box(g, 0.1, 0.5, 0.12, color, s * 0.28, y + 0.3, 0);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), skin); h.position.y = y + 0.77; h.castShadow = true;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 8, 0, 6.283, 0, 1.45), mat('#15130f')); hair.position.set(0, y + 0.8, 0);
    g.add(h, hair);
    return bake(g);
  };
  const SHIRTS = [C.red, C.yellow, '#8a3f6b', C.cream, '#19a37a', '#e5702a', C.blue];
  const crowd = SHIRTS.map((c) => add(person(c)));
  const rider = person('#8a3f6b', true); // sits in the back of the rickshaw
  const crates = [0, 1, 2].map(() => { const g = new THREE.Group(); box(g, 1.1, 1, 1.1, '#c99a5e', 0, 0.5, 0); box(g, 1.14, 0.16, 1.14, C.red, 0, 0.5, 0); return add(bake(g)); });

  /* Sand in the air: a handful of grains thrown from a to b */
  const N = 46, grains = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 0), mat('#ffffff'), N)), flying = Array.from({ length: N }, () => ({ t: 1 })), o = new THREE.Object3D(), tint = new THREE.Color();
  grains.frustumCulled = false;
  let gi = 0;
  for (let i = 0; i < N; i++) { grains.setColorAt(i, tint.set('#e3bd74')); o.scale.setScalar(0.0001); o.updateMatrix(); grains.setMatrixAt(i, o.matrix); }
  function throwSand(a, b, n = 1, color = '#e3bd74', up = 0.6) {
    for (; n > 0; n--) { const i = gi++ % N; flying[i] = { t: 0, a: a.clone(), b: b.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.3, 0, (Math.random() - 0.5) * 1.3)), up, s: 0.7 + Math.random() }; grains.setColorAt(i, tint.set(color)); }
    grains.instanceColor.needsUpdate = true;
  }

  /* The marker over the place to go to */
  const marker = add(new THREE.Group()), ringM = new THREE.MeshBasicMaterial({ color: C.yellow });
  const hoop = add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48).rotateX(Math.PI / 2), ringM), marker), arrow = add(new THREE.Group(), marker);
  add(new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.3, 4).rotateX(Math.PI), ringM), arrow); add(new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.45), ringM), arrow).position.y = 1.1;

  /* ---- The jobs ---- */
  const V = (x, y, z) => new THREE.Vector3(x, y, z), at = (x, y, z) => w.craft().group.localToWorld(V(x, y, z)); // a point on the vehicle
  const S = Math.PI, E = -Math.PI / 2; // headings: south, east
  let left = {}; // counters of the job being done
  const show = (m, k, y = k) => { m.visible = k > 0.02; m.scale.set(k, y, k); };
  const stand = (i, x, z) => { crowd[i].position.set(x, 0, z); crowd[i].rotation.y = Math.random() * 6; crowd[i].scale.setScalar(1); crowd[i].visible = true; };
  /* People i.. walk to the vehicle and get in */
  const board = (list) => { const from = list.map((i) => crowd[i].position.clone()); return { run: (p) => list.forEach((i, n) => { const q = clamp(p * 1.5 - n * 0.2, 0, 1), to = w.body.position; crowd[i].position.set(from[n].x + (to.x - from[n].x) * q, Math.abs(Math.sin(q * 18)) * 0.12, from[n].z + (to.z - from[n].z) * q); crowd[i].visible = q < 0.9; }) }; };
  const alight = (list, x, z) => ({ begin: () => list.forEach((i) => { crowd[i].visible = false; }), run: (p) => list.forEach((i, n) => { const q = clamp(p * 1.5 - n * 0.2, 0, 1), f = w.body.position, tx = x + (n % 3) * 0.9, tz = z + Math.floor(n / 3) * 0.9; crowd[i].visible = q > 0.08; crowd[i].scale.setScalar(1); crowd[i].position.set(f.x + (tx - f.x) * q, Math.abs(Math.sin(q * 18)) * 0.12, f.z + (tz - f.z) * q); }) });
  const lazy = (make) => { let a; return { begin: () => { a = make(); a.begin?.(); }, run: (p) => a.run(p) }; };

  const MAKE = {
    truck() {
      const c = w.craft(), load = (k) => { c.sand.visible = k > 0.02; c.sand.scale.set(0.9, Math.max(k, 0.01), 1.75); };
      for (const b of c.crates) b.visible = false;
      load(0); pile.visible = false;
      left.end = () => { load(0); c.bed.rotation.x = 0; for (const b of c.crates) b.visible = true; };
      const trip = (n) => [
        { x: -23, z: 75, dock: [-23, 75, E], say: 'Park under the belt for sand', act: 'Load sand', time: 3.4, run: (p) => { load(clamp((p - 0.12) * 1.2, 0, 1)); if (p > 0.05 && p < 0.92) throwSand(V(-24.2, 3.8, 75.3), V(-23.9, 1.6, 75), 1, undefined, 0.1); } },
        { x: 28, z: 73.2, dock: [28, 73.2, 0], say: 'Take the sand to the building site', act: 'Tip the sand', time: 3.6, run: (p) => { const t = p < 0.4 ? p / 0.4 : p > 0.8 ? (1 - p) / 0.2 : 1; c.bed.rotation.x = 0.85 * t; load(clamp((0.8 - p) / 0.5, 0, 1)); if (p > 0.25 && p < 0.8) throwSand(at(0, 1.2, 2.7), V(28, 0.8, 78), 1, undefined, 0.2); show(pile, 0.5 * n + 0.5 * clamp((p - 0.3) / 0.5, 0, 1)); } },
      ];
      return [...trip(0), ...trip(1)];
    },
    backhoe() {
      const c = w.craft();
      cargo.visible = false; c.work('empty');
      left.end = () => c.work('empty');
      return [0, 1, 2].flatMap((n) => [
        { x: -32, z: 71.9, dock: [-32, 71.9, S], say: 'Drive up to the sand heap', act: 'Scoop sand', time: 2.6, run: (p) => { c.work('scoop', p); if (p > 0.3 && p < 0.6) throwSand(V(-32, 0.7, 75.4), V(-32, 0.4, 74.8), 1); } },
        { x: -12, z: 74.5, dock: [-12, 74.5, S], say: 'Take it to the blue trailer', act: 'Empty the bucket', time: 2.8, run: (p) => { c.work('dump', p); if (p > 0.45 && p < 0.65) throwSand(at(0, 2.2, -2.4), V(-12, 1.2, 78.8), 2, undefined, 0.05); const k = (n + clamp((p - 0.5) / 0.2, 0, 1)) / 3; cargo.visible = k > 0.02; cargo.scale.set(0.6 + k * 0.4, k, 0.6 + k * 0.4); } },
      ]);
    },
    excavator() {
      const c = w.craft();
      show(pit, 0); show(pond, 0); soil.visible = false;
      left.end = () => c.work();
      const dig = (n) => ({ x: 8, z: 75.4, dock: [8, 75.4, S], say: n ? 'Keep digging' : 'Drive to the pond site', act: `Dig (${n + 1} of 4)`, time: 4, run: (p) => {
        c.work('dig', p); show(pit, 0.35 + 0.65 * ((n + clamp((p - 0.25) / 0.2, 0, 1)) / 4), 1); if (!n && p < 0.25) pit.visible = false;
        if (p > 0.25 && p < 0.45) throwSand(V(8, 0.1, 79.4), V(8, 0.6, 78.8), 1, '#7a4a2c', 0.3);
        if (p > 0.78 && p < 0.9) throwSand(V(11.6, 2, 77.7), V(12.4, 0.4, 78.2), 2, '#7a4a2c', 0.1);
        show(soil, 0.4 + 0.6 * ((n + clamp((p - 0.8) / 0.1, 0, 1)) / 4)); if (!n && p < 0.8) soil.visible = false; } });
      return [dig(0), dig(1), dig(2), dig(3), { x: 8, z: 75.4, dock: [8, 75.4, S], say: 'The pond is deep enough', act: 'Fill it with water', time: 2.4, run: (p) => { show(pond, 0.2 + 0.8 * p, 1); if (p < 0.8) throwSand(V(8, 1.8, 82.4), V(8, 0.1, 79.8), 1, '#8fe0e6', 0.4); } }];
    },
    roller() {
      strip.visible = true;
      tiles.forEach((t) => t.set(false));
      return tiles.map((t, i) => ({ x: -30 + i * 8, z: 70, r: 3, say: i ? 'Keep rolling along the stones' : 'Start at the west end of the stones', done: () => t.set(true) }));
    },
    // The off-road park on the north shore (offroad.js)
    jeep() {
      w.place(11, -54, 0); // on the track up to the park, facing north
      w.gear('low', false, true); w.gear('lock', false, true);
      left.timed = true;
      return [
        { x: 11, z: -61, dock: [11, -61, 0], say: 'Shift the transfer case into 4x4 Low', act: '4x4 Low', time: 1.4, done: () => w.gear('low', true) },
        { x: 22, z: -65.6, r: 3.2, say: 'Crawl over the logs' },
        { x: 32.2, z: -72.4, r: 3.2, say: 'Pick a line through the rock garden' },
        { x: 19, z: -78, dock: [19, -78, Math.PI / 2], say: 'Mud ahead: lock the differentials', act: 'Lock the diffs', time: 1.6, done: () => w.gear('lock', true) },
        { x: -2.5, z: -78, r: 3.2, say: 'Keep the wheels turning through the mud' },
        { x: HILL.x, z: HILL.z, y: 1.4, r: 3, tall: 0.8, say: 'Climb over the top of the hill' },
        { x: FORD.x, z: FORD.z, r: 3.4, say: 'Splash through the river' },
        { x: -20, z: -63.6, r: 3.2, say: 'Through the finish gate!', done: () => { w.gear('lock', false, true); w.gear('low', false, true); } },
      ];
    },
    car() { cones.visible = true; left.timed = true; return GATES.map(([x, z], i) => ({ x, z, r: 2.9, say: i ? (i === GATES.length - 1 ? 'Last gate!' : 'Next gate') : 'The clock starts at the first gate' })); },
    plane() {
      hoops.forEach((h) => { h.visible = true; });
      w.place(-37, 67, E); // the long side of the yard is the runway
      return RINGS.map(([x, y, z], i) => ({ x, y, z, r: 8, tall: 9, say: i ? 'Fly through the next ring' : 'Climb, then fly through the rings', done: () => { hoops[i].visible = false; } }));
    },
    helicopter() {
      const c = w.craft(), H = [20, 68.4], drops = [[54, 6.3, -55, 'Take the water tank to the college roof'], [-68, 0, -12, 'Take the sports kit to the football pitch'], [0, 0, 24, 'Take the last box to the start']];
      crates.forEach((b) => { b.position.set(H[0], 0, H[1]); b.visible = false; });
      crates[0].visible = true;
      left.end = () => { c.sling.visible = false; };
      return drops.flatMap(([x, y, z, say], i) => [
        { x: H[0], y: 0, z: H[1], r: 4.5, tall: 5, air: true, say: 'Come down low over the box on the H', done: () => { crates[i].visible = false; c.sling.visible = true; } },
        { x, y, z, r: 5, tall: 6, air: true, say: `${say}. Come down low.`, done: () => { c.sling.visible = false; crates[i].position.set(x, y, z); crates[i].visible = true; if (crates[i + 1]) crates[i + 1].visible = true; } },
      ]);
    },
    rickshaw() {
      const c = w.craft();
      if (!rider.parent) { rider.position.set(0, 0.8, 0.62); c.group.add(rider); }
      rider.visible = false;
      stand(2, -13, 63.8); stand(0, 12.5, 38.4); stand(4, 29.5, 54.4);
      left.end = () => { rider.visible = false; };
      const fare = (i, x, z, tx, tz, ox, oz, say) => [
        { x, z, say: 'A passenger is waiting', act: 'Pick up', time: 1.6, ...lazy(() => board([i])), done: () => { rider.visible = true; } },
        { x: tx, z: tz, say, act: 'Drop off', time: 1.6, ...lazy(() => alight([i], ox, oz)), begun: () => { rider.visible = false; } },
      ];
      return [...fare(2, -13, 66.5, 10, 41, 9.4, 44.3, 'She wants to see the skills'), ...fare(0, 12, 41, 27, 51, 25.6, 54.4, 'He wants to contact Sanju'), ...fare(4, 29, 51, 4, 67, 5.6, 63.8, 'Back to the Activity Ground')];
    },
    bus() {
      [0, 1, 2].forEach((i) => stand(i, -18.4 + i * 1.3, 64)); [3, 4].forEach((i, n) => stand(i, 29 + n * 1.3, 54.6)); [5, 6].forEach((i, n) => stand(i, -3.9, 31 + n * 1.2));
      const stop = (list, x, z, say) => ({ x, z, r: 3.8, say, act: 'Open the doors', time: 2.4, ...lazy(() => board(list)) });
      return [stop([0, 1, 2], -17, 67, 'First stop: the shelter'), stop([3, 4], 30, 51, 'Next stop: Contact'), stop([5, 6], 0, 32, 'Next stop: the main road'),
        { x: 12, z: 67, r: 3.8, say: 'Last stop: the Activity Ground', act: 'Everyone off', time: 3, ...lazy(() => alight([0, 1, 2, 3, 4, 5, 6], 12, 71)) }];
    },
  };

  /* ---- Running a job ---- */
  let job = null, steps = [], n = 0, busy = -1, clock = 0, away = false, over = 0, t = 0, thud = 0, doneText = '';
  const best = {};
  const { box: card, title, text, bar, dist, needle } = el;
  const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const start = addPad(START.x, START.z, '', () => begin(), 3.2);
  Object.defineProperty(start, 'label', { get: () => `Start: ${JOBS[w.kind()]}` });
  const spot = { x: 0, z: 0, r: 3.4, label: '', run: act }; // the pad of the step you are on

  function tidy() { // before a job, and when it is left
    left.end?.();
    left = {};
    for (const m of [...crowd, ...crates, ...hoops, pile, cargo, soil, pit, pond, strip, cones]) m.visible = false;
    marker.visible = false;
  }
  function begin() {
    tidy();
    w.hush();
    over = 0;
    job = w.kind(); n = 0; busy = -1; clock = 0;
    steps = MAKE[job]();
    title.textContent = JOBS[job];
    card.hidden = false;
    aim();
    w.beep(523, 0, 0.1); w.beep(784, 0.1, 0.16);
  }
  function aim() {
    const s = steps[n];
    text.textContent = s.say;
    bar.style.transform = `scaleX(${n / steps.length})`;
    Object.assign(spot, { x: s.x, z: s.z, r: s.r || 3.4, label: s.act });
    marker.visible = !away;
    marker.position.set(s.x, s.y || 0, s.z);
    hoop.scale.setScalar((s.r || 3.4) - 0.3);
    hoop.visible = !s.tall || !!s.air;
    if (job === 'plane') hoops.forEach((h, i) => { h.material.emissiveIntensity = i === n ? 1 : 0.1; h.scale.setScalar(i === n ? 1.25 : 0.9); });
  }
  function act() {
    if (busy >= 0 || !steps[n]?.act) return;
    busy = 0; thud = 0;
    steps[n].begun?.(); steps[n].begin?.();
  }
  function next() {
    steps[n].done?.();
    busy = -1;
    n++;
    w.beep(784, 0, 0.09); w.beep(1175, 0.08, 0.14);
    if (n < steps.length) { aim(); return; }
    const s = Math.max(1, Math.round(clock)), record = left.timed && !(best[job] <= s);
    if (record) best[job] = s;
    doneText = left.timed ? `${time(s)}${record ? ', your best time' : `. Best: ${time(best[job])}`}` : `Finished in ${time(s)}`;
    w.toast(`${JOBS[job]}: well done!`);
    for (const [i, f] of [523, 659, 784, 1047].entries()) w.beep(f, 0.2 + i * 0.11, 0.16);
    bar.style.transform = 'scaleX(1)';
    text.textContent = doneText; dist.textContent = ''; needle.hidden = true;
    marker.visible = false;
    left.end?.(); left.end = null;
    job = null; over = 7;
  }
  function quit() { if (job) tidy(); job = null; over = 0; busy = -1; card.hidden = true; }
  el.quit.addEventListener('click', quit);
  tidy();

  return {
    start, quit, begin,
    get busy() { return busy >= 0; },
    get target() { return job && !away ? steps[n] : null; },
    /* The pad under the vehicle at p, if it is one of ours. speed keeps it quiet while you race past. */
    pad(p) {
      if (away || busy >= 0) return null;
      if (job) return steps[n].act && Math.hypot(steps[n].x - p.x, steps[n].z - p.z) < spot.r ? spot : null;
      return Math.hypot(start.x - p.x, start.z - p.z) < start.r ? start : null;
    },
    /* Auto play takes over: put it all away. Back to manual: bring it out again. */
    away(v) { away = v; play.visible = !v; if (v) quit(); },
    step(dt) {
      t += dt;
      for (let i = 0; i < N; i++) {
        const f = flying[i];
        if (f.t >= 1 && !f.a) continue;
        f.t += dt * 1.9;
        if (f.t >= 1) { f.a = null; o.scale.setScalar(0.0001); } else { o.position.lerpVectors(f.a, f.b, f.t); o.position.y += Math.sin(f.t * Math.PI) * f.up; o.scale.setScalar(f.s); }
        o.updateMatrix(); grains.setMatrixAt(i, o.matrix); grains.instanceMatrix.needsUpdate = true;
      }
      if (over > 0 && (over -= dt) <= 0) card.hidden = true;
      if (!job || away) return;
      const s = steps[n], p = w.body.position, d = Math.hypot(s.x - p.x, s.z - p.z);
      if (!left.timed || n) clock += dt;
      if (busy >= 0) {
        busy += dt / s.time;
        if (s.dock) w.dock(...s.dock, dt);
        s.run?.(clamp(busy, 0, 1));
        bar.style.transform = `scaleX(${(n + clamp(busy, 0, 1)) / steps.length})`;
        if ((thud -= dt) < 0) { thud = 0.42; w.thud(0.16, 420); }
        dist.textContent = '';
        needle.hidden = true;
        if (busy >= 1) next();
        return;
      }
      marker.rotation.y = 0;
      arrow.position.y = 4.4 + Math.sin(t * 4) * 0.35; arrow.rotation.y = t * 1.6;
      marker.scale.setScalar(1); arrow.scale.setScalar(w.wide() > 0.5 ? 3 : 1);
      if (!s.act && d < s.r && Math.abs(p.y - 0.7 - (s.y || 0)) < (s.tall || 3)) { next(); return; }
      dist.textContent = `${left.timed ? `${time(clock)} · ` : ''}${n + 1}/${steps.length} · ${Math.round(d)} m`;
      needle.hidden = false;
      const az = w.view(), dx = s.x - p.x, dz = s.z - p.z;
      needle.style.transform = `rotate(${Math.atan2(dx * Math.cos(az) - dz * Math.sin(az), -dx * Math.sin(az) - dz * Math.cos(az))}rad)`;
    },
    state: () => ({ job, n, of: steps.length, busy, away, step: steps[n] && job ? { x: steps[n].x, y: steps[n].y || 0, z: steps[n].z, act: steps[n].act || null } : null }),
    act,
  };
}

/*
 * The 4x4 Trail of World mode: an off-road park on the north shore, behind About and Education.
 *
 * The Jeep's job runs here (see MAKE.jeep in activities.js): shift into 4x4 Low, crawl over
 * logs and rocks, lock the differentials for the mud, climb the hill and splash through the river.
 * Mud and water slow every vehicle down; 4x4 Low and the locked differentials are what get through.
 *
 * Ground: forward is -z (north), the ground is y = 0, sizes are in metres.
 */
import * as THREE from 'three';
import { pbr } from './look.js';

export const TRAIL = { x0: -38, x1: 38, z0: -82, z1: -61 };
// The dirt track from the Education road up to the park, and the loop around it
export const ENTRY = [[11, -44], [11, -63]];
export const LOOP = [[11, -63], [22, -65], [30, -68], [32.5, -73], [26, -77.6], [14, -78], [2, -78], [-10, -78], [-26, -78], [-31.5, -74], [-32, -68], [-26, -64], [-14, -63.4], [0, -63.4], [11, -63]];
export const MUD = { x0: -1, x1: 13, z0: -80.6, z1: -75.4 };
export const FORD = { x: -32, z: -70.5, r: 4 };
export const HILL = { x: -18, z: -78, up: 6.4, top: 4, ang: 0.24, w: 5.4 }; // climbed going west
export const LOGS = [0.42, 0.58, 0.74].map((t) => [14 + 14 * t, -63.8 - 3.4 * t]);
export const ROCKS = [[30.4, -69.6, 0.55], [33.6, -70.4, 0.5], [31.2, -72.2, 0.42], [33.8, -73.6, 0.6], [30.4, -74.6, 0.48], [32.6, -75.4, 0.38]];
export const HEAD = { x: 11, z: -60.5 }; // the trailhead pad

export const inTrail = (x, z, m = 0) => (x > TRAIL.x0 - m && x < TRAIL.x1 + m && z > TRAIL.z0 - m && z < TRAIL.z1 + m) || (Math.abs(x - 11) < 3.5 + m && z > -63 && z < -44);
export const mudAt = (x, z) => x > MUD.x0 && x < MUD.x1 && z > MUD.z0 && z < MUD.z1;
export const fordAt = (x, z) => Math.hypot(x - FORD.x, z - FORD.z) < FORD.r;

/* Painted on the ground canvas: the park, the track, the mud and the river. PX turns metres into pixels, k is pixels per metre */
export function paintTrail(g, PX, k, C, word) {
  const { x0, x1, z0, z1 } = TRAIL;
  g.save();
  const r = 9 * k, a = PX(x0), b = PX(z0), c = PX(x1), e = PX(z1);
  g.beginPath(); g.moveTo(a + r, b); g.arcTo(c, b, c, e, r); g.arcTo(c, e, a, e, r); g.arcTo(a, e, a, b, r); g.arcTo(a, b, c, b, r); g.closePath();
  g.fillStyle = '#7d9a4a'; g.fill();
  g.lineWidth = 0.5 * k; g.strokeStyle = '#6b3f1f'; g.setLineDash([1.6 * k, 1 * k]); g.stroke(); g.setLineDash([]);
  const track = (pts, width, color) => {
    g.strokeStyle = color; g.lineWidth = width * k; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(PX(x), PX(z)) : g.moveTo(PX(x), PX(z)))); g.stroke();
  };
  for (const pts of [ENTRY, LOOP]) { track(pts, 6, '#6b3f1f'); track(pts, 5, '#a26b3f'); }
  g.globalAlpha = 0.4; // tyre marks
  for (const s of [-1, 1]) track(LOOP.map(([x, z]) => [x + s * 0.8, z + s * 0.8]), 0.35, '#5a3418');
  g.globalAlpha = 1;
  // Mud: dark, wet, with puddles
  g.fillStyle = '#4a2e1a'; g.beginPath(); g.roundRect(PX(MUD.x0), PX(MUD.z0), (MUD.x1 - MUD.x0) * k, (MUD.z1 - MUD.z0) * k, 2 * k); g.fill();
  for (let i = 0; i < 22; i++) { const x = MUD.x0 + 1 + ((i * 37) % 12), z = MUD.z0 + 0.6 + ((i * 13) % 4); g.fillStyle = i % 3 ? '#3a2314' : '#5d6d6a'; g.beginPath(); g.ellipse(PX(x), PX(z), (0.5 + (i % 4) * 0.25) * k, 0.35 * k, i, 0, 7); g.fill(); }
  // The river ford
  const grad = g.createRadialGradient(PX(FORD.x), PX(FORD.z), 0, PX(FORD.x), PX(FORD.z), FORD.r * k);
  grad.addColorStop(0, '#2a8fa3'); grad.addColorStop(0.75, '#56bcc0'); grad.addColorStop(1, 'rgba(160,120,80,0)');
  g.fillStyle = grad; g.beginPath(); g.ellipse(PX(FORD.x), PX(FORD.z), FORD.r * k, FORD.r * 0.8 * k, 0.4, 0, 7); g.fill();
  g.restore();
  word('MUD', 6, -78, 1.6, C.cream);
  word('4x4 TRAIL', 0, -70.5, 2.4, '#6b3f1f');
}

/* The obstacles you can drive on. w: what world.js shares */
export function buildTrail(w) {
  const { scene, C, box, cyl, staticBox, signPost, mat } = w;
  const wood = mat('#7a4f2c'), bark = mat('#5b3a1f'), rock = mat('#8d8780', { flatShading: true });
  signPost(-2, -59.6, '4x4 Trail', 4.8, 1.6, { bg: '#6b3f1f', sub: 'Jeep · 4x4 Low · Diff lock', y: 0.9 });
  // Logs across the track: the wheels climb them
  const across = Math.atan2(-14, 3.4); // turns a log's length square to the track
  for (const [x, z] of LOGS) {
    const log = cyl(scene, 0.17, 0.17, 5.2, bark, x, 0.15, z, 10);
    log.rotation.order = 'YXZ'; log.rotation.set(0, across, Math.PI / 2);
    staticBox(x, 0.1, z, 5.2, 0.24, 0.32, across);
  }
  // Rock garden
  for (const [x, z, s] of ROCKS) {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock);
    m.position.set(x, s * 0.35, z); m.rotation.set(x, z, 0); m.scale.y = 0.6; m.castShadow = m.receiveShadow = true;
    scene.add(m);
    staticBox(x, s * 0.35, z, s * 1.3, s * 0.7, s * 1.3, x);
  }
  // The hill: up going west, a flat top, then down
  const { up, top, ang, w: hw } = HILL, rise = Math.sin(ang) * up, east = HILL.x + top / 2 + (Math.cos(ang) * up) / 2, west = HILL.x - top / 2 - (Math.cos(ang) * up) / 2;
  const slab = (x, y, len, rx) => {
    const m = box(scene, hw, 0.4, len, '#9c6a3f', x, y, HILL.z);
    m.rotation.order = 'YXZ'; m.rotation.set(rx, Math.PI / 2, 0);
    staticBox(x, y, HILL.z, hw, 0.4, len, Math.PI / 2, rx);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(m, 0.1, 0.05, 0.5, '#6b3f1f', s * 1.2, 0.21, -len / 2 + 0.9 + i * (len - 1.8) / 2, false);
  };
  slab(east, rise / 2 - 0.12, up, ang);
  slab(west, rise / 2 - 0.12, up, -ang);
  box(scene, top + 0.1, rise + 0.07, hw, '#9c6a3f', HILL.x, (rise + 0.07) / 2, HILL.z);
  staticBox(HILL.x, (rise + 0.07) / 2, HILL.z, top + 0.1, rise + 0.07, hw);
  for (const s of [-1, 1]) { // grassy flanks so the hill looks like earth, not a ramp
    const f = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4), mat('#6f8f3f', { flatShading: true }));
    f.scale.set((top + up * 2) * 0.62, rise + 0.05, 1.6); f.position.set(HILL.x, (rise + 0.05) / 2, HILL.z + s * (hw / 2 + 0.7)); scene.add(f);
  }
  // Checkpoint flags beside the track
  const flag = (x, z, color) => { cyl(scene, 0.04, 0.04, 2.2, C.ink, x, 1.1, z, 6); const f = box(scene, 0.03, 0.42, 0.62, color, x, 1.95, z + 0.32, false); f.castShadow = false; };
  for (const [x, z, c] of [[24, -62.6, C.red], [35, -71, C.yellow], [19, -81, C.red], [-2, -81.2, C.yellow], [-18, -81.6, C.red], [-36, -70, C.yellow], [-20, -61.4, C.ink]]) flag(x, z, c);
  // Finish gate, checkered
  const [fc, fq] = w.newCanvas(256, 64);
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { fq.fillStyle = (i + j) % 2 ? '#1f1a17' : '#fff3d6'; fq.fillRect(i * 16, j * 16, 16, 16); }
  const fin = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.7), pbr({ map: w.toTexture(fc), side: THREE.DoubleSide }));
  fin.position.set(-20, 3.1, -63.6); fin.rotation.y = Math.PI / 2; scene.add(fin);
  for (const s of [-1, 1]) cyl(scene, 0.1, 0.1, 3.4, wood, -20, 1.7, -63.6 + s * 3, 8);
  staticBox(-20, 1.7, -60.6, 0.3, 3.4, 0.3); staticBox(-20, 1.7, -66.6, 0.3, 3.4, 0.3);
}

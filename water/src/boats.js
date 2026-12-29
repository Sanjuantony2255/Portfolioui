/*
 * Boats for the Water and Fishing pages: how they look (drawn in code) and how they move.
 * Models look north (-z); y = 0 is the waterline.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from './kit.js';
import { clamp, damp } from './ui.js';
import { waveY } from './sea.js';
import { bake } from '../../world/src/extras.js';
import { buildBig } from './fleet.js';

/* base works like a wheelbase: longer boats turn wider. tall is how high the boat stands. */
export const BOATS = {
  vallam: { name: 'country boat', len: 8, wid: 1.5, base: 3, top: 10, boostTop: 15, acc: 5, tone: 0.8, plane: 0.03, horn: 1 },
  speedboat: { name: 'speedboat', len: 6.4, wid: 2.3, base: 3, top: 17, boostTop: 27, acc: 9, tone: 1.35, plane: 0.11, horn: 1.15 },
  jetski: { name: 'water scooter', len: 3.3, wid: 1.15, base: 2.2, top: 18, boostTop: 28, acc: 12, tone: 1.9, plane: 0.13, horn: 1.4 },
  fisher: { name: 'fishing boat', len: 8, wid: 1.5, base: 2.6, top: 7, boostTop: 11, acc: 4, tone: 0.8, plane: 0.02, horn: 1 },
  houseboat: { name: 'houseboat', len: 13, wid: 3.8, base: 4.4, top: 7.5, boostTop: 11, acc: 3, tone: 0.55, plane: 0.01, horn: 0.6, tall: 4 },
  ship: { name: 'ship', len: 20, wid: 5, base: 5, top: 9, boostTop: 13, acc: 3, tone: 0.42, plane: 0.004, horn: 0.42, tall: 8 },
  seaplane: { name: 'seaplane', len: 8, wid: 3.4, base: 3.2, top: 13, boostTop: 24, acc: 9, tone: 1.6, plane: 0.05, horn: 1.3, tall: 4.4, flies: true },
  carrier: { name: 'aircraft carrier', len: 24, wid: 5, base: 5, top: 9, boostTop: 13, acc: 2.8, tone: 0.36, plane: 0.002, horn: 0.36, tall: 8.4 },
  metro: { name: 'water metro', len: 15, wid: 4.4, base: 4.6, top: 11, boostTop: 16, acc: 4.5, tone: 0.9, plane: 0.01, horn: 0.85, tall: 4.4 },
};

export function buildBoat(kind, sea) {
  const { mat, box, cyl, signTexture, lampMat } = sea;
  const g = new THREE.Group();
  const s = BOATS[kind];
  /* A hull lofted from bow to stern. rise lifts the bow, tail the stern; blunt is the stern's width. */
  const hull = ({ L, W, H, D, paint, rim, rise = 0.4, tail = 0, blunt = 0.1, sharp = 0.45, floor = 0.1, x = 0, deck = true }) => {
    const N = 30, M = 12, pos = [], idx = [], left = [], right = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N, z = (u - 0.5) * L;
      const w = (W / 2) * Math.sin(Math.min(u / sharp, 1) * Math.PI / 2) ** 0.85 * (1 - (1 - blunt) * THREE.MathUtils.smoothstep(u, 0.6, 1)) + 0.02;
      const top = H + rise * (1 - Math.min(u / 0.4, 1)) ** 2.2 + tail * Math.max(0, (u - 0.68) / 0.32) ** 2.2;
      const keel = -D + (top + D) * 0.92 * (1 - Math.min(u / 0.24, 1)) ** 2 + (tail ? (top + D) * 0.92 * Math.max(0, (u - 0.8) / 0.2) ** 2 : 0);
      for (let j = 0; j <= M; j++) { const a = (j / M - 0.5) * Math.PI; pos.push(w * Math.sign(a) * Math.abs(Math.sin(a)) ** 0.6, top - (top - keel) * Math.cos(a) ** 0.55, z); }
      left.push(new THREE.Vector3(-w, top, z)); right.push(new THREE.Vector3(w, top, z));
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    if (blunt > 0.3) { const o = N * (M + 1); for (let j = 1; j < M; j++) idx.push(o, o + j, o + j + 1); } // transom
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat(paint, { side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = true;
    const edge = new THREE.Mesh(mergeGeometries([left, right].map((p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.055, 6))), mat(rim));
    edge.castShadow = true;
    m.position.x = edge.position.x = x;
    g.add(m, edge);
    if (deck) box(g, W * (blunt > 0.5 ? 0.78 : 0.62), 0.05, L * (blunt > 0.5 ? 0.6 : 0.46), '#a9764a', 0, floor, L * (blunt > 0.5 ? 0.1 : 0.01), false); // floor boards
  };
  const skin = mat('#8d5a3a'), ink = mat('#15130f');
  /* Someone aboard, seated or standing */
  const person = (x, y, z, shirt, { stand = false, cap = null, reach = 0.45 } = {}) => {
    const p = new THREE.Group();
    if (stand) box(p, 0.4, 0.8, 0.26, '#f4efe2', 0, 0.4, 0); else box(p, 0.4, 0.2, 0.62, '#f4efe2', 0, 0.1, -0.16);
    const b = stand ? 0.8 : 0.15;
    box(p, 0.44, 0.56, 0.26, shirt, 0, b + 0.28, 0);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin); h.position.set(0, b + 0.76, -0.01); h.castShadow = true;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.172, 16, 10, 0, 6.283, 0, 1.45), cap ? mat(cap) : ink); hair.position.set(0, b + 0.79, 0.015);
    p.add(h, hair);
    for (const k of [-1, 1]) { const a = box(p, 0.1, 0.1, reach, shirt, k * 0.25, b + 0.38, -reach / 2); a.rotation.x = 0.25; }
    p.position.set(x, y, z);
    g.add(p);
    // The helm view looks out from the helmsman's eyes: the first person aboard, or whoever stands at the wheel
    if (!g.userData.eye || (stand && !g.userData.stood)) { g.userData.eye = new THREE.Vector3(x, y + b + 0.82, z - 0.14); g.userData.stood = stand; }
    return p;
  };
  const motor = (z, y, big = 1) => { box(g, 0.34 * big, 0.5 * big, 0.42 * big, ink, 0, y, z); box(g, 0.36 * big, 0.1, 0.44 * big, C.red, 0, y + 0.18 * big, z, false); cyl(g, 0.06, 0.05, 0.9, '#8f9496', 0, y - 0.6, z + 0.06, 8); };
  const lamp = (x, y, z) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), lampMat); m.position.set(x, y, z); g.add(m); };

  let moving = {};
  if (kind === 'vallam' || kind === 'fisher') {
    hull({ L: 8, W: 1.5, H: 0.42, D: 0.26, paint: '#4a3022', rim: C.yellow, rise: 1.25, tail: 0.95, blunt: 0.04, sharp: 0.5, floor: 0.14 });
    for (const z of [-1.7, -0.3, 1.1]) box(g, 1.28, 0.07, 0.3, '#c08a4e', 0, 0.4, z);
    for (const z of [-3.1, 3.05]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 18), mat(C.red)); b.position.set(0, 0.62, z); b.scale.y = 0.8; g.add(b); }
    motor(2.9, 0.95, 0.8);
    person(0, 0.44, 2.0, C.cream, { cap: '#e5702a' });
    if (kind === 'fisher') { // someone in front with the rod, and a basket for the catch
      person(0, 0.44, -0.75, C.blue, { cap: C.cream, reach: 0.55 });
      const b = cyl(g, 0.36, 0.28, 0.42, '#c9a55c', 0, 0.38, 0.5, 14); b.castShadow = false;
      cyl(g, 0.3, 0.3, 0.02, '#4a3a22', 0, 0.59, 0.5, 14);
    }
    lamp(0, 1.45, -3.55);
  } else if (kind === 'speedboat') {
    hull({ L: 6.4, W: 2.3, H: 0.72, D: 0.34, paint: '#f6f3ea', rim: C.red, rise: 0.32, blunt: 0.86, sharp: 0.62, floor: 0.3 });
    const deck = new THREE.Shape([[-0.98, 0], [0.98, 0], [0.62, 1.25], [0.02, 2.05], [-0.02, 2.05], [-0.62, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)));
    const d = new THREE.Mesh(new THREE.ExtrudeGeometry(deck, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), mat(C.red)); d.position.set(0, 0.74, -0.85); d.rotation.x = 0.07; d.castShadow = true; g.add(d);
    const glass = box(g, 1.7, 0.5, 0.04, new THREE.MeshLambertMaterial({ color: '#8fd0dc', transparent: true, opacity: 0.55 }), 0, 1.06, -0.72, false); glass.rotation.x = 0.55;
    for (const x of [-0.48, 0.48]) { box(g, 0.6, 0.16, 0.56, '#f6f3ea', x, 0.58, 0.45); box(g, 0.6, 0.56, 0.14, C.red, x, 0.84, 0.76); }
    box(g, 1.9, 0.3, 0.6, '#f6f3ea', 0, 0.56, 2.05);
    box(g, 1.6, 0.18, 0.2, ink, 0, 0.84, -0.42);
    person(0.48, 0.66, 0.42, C.blue);
    motor(3.25, 0.8, 1.25);
    lamp(0, 0.98, -2.7);
  } else if (kind === 'jetski') {
    hull({ L: 3.3, W: 1.15, H: 0.42, D: 0.2, paint: C.yellow, rim: C.ink, rise: 0.22, blunt: 0.75, sharp: 0.6, floor: 0.3 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), mat(C.yellow)); nose.scale.set(0.82, 0.62, 1.7); nose.position.set(0, 0.48, -0.65); nose.castShadow = true; g.add(nose);
    box(g, 0.42, 0.32, 1.35, ink, 0, 0.6, 0.55);
    box(g, 0.44, 0.06, 1.0, C.red, 0, 0.42, 0.55);
    cyl(g, 0.05, 0.06, 0.42, ink, 0, 0.92, -0.36, 8).rotation.x = -0.35;
    box(g, 0.78, 0.06, 0.06, ink, 0, 1.12, -0.28);
    person(0, 0.72, 0.42, C.green, { reach: 0.68 });
    lamp(0, 0.6, -1.48);
  } else if (kind === 'houseboat') {
    hull({ L: 13, W: 3.8, H: 0.9, D: 0.4, paint: '#4a3022', rim: '#c98a2e', rise: 1.15, tail: 0.75, blunt: 0.3, sharp: 0.36, floor: 0.72 });
    // Woven cabin with a rolled cane roof
    box(g, 2.9, 1.5, 6.6, '#e3c58a', 0, 1.45, 1.1);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 8.6, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), mat('#c39a55')); roof.scale.set(1, 0.72, 1); roof.position.set(0, 2.05, 0.4); roof.castShadow = roof.receiveShadow = true; g.add(roof);
    for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.77, 0.045, 6, 20, Math.PI), mat('#8d6a35')); r.scale.y = 0.72; r.position.set(0, 2.05, -3.8 + i * 1.05); g.add(r); }
    for (const k of [-1, 1]) {
      for (let i = 0; i < 4; i++) { box(g, 0.05, 0.72, 0.95, C.wood, k * 1.46, 1.55, -1.35 + i * 1.62, false); box(g, 0.06, 0.56, 0.78, lampMat, k * 1.47, 1.55, -1.35 + i * 1.62, false); }
      for (const z of [-3.6, -2.4]) cyl(g, 0.06, 0.06, 1.7, C.wood, k * 1.4, 1.5, z, 8);
      box(g, 0.05, 0.3, 6.5, C.red, k * 1.47, 0.9, 1.1, false);
    }
    const name = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.55), new THREE.MeshLambertMaterial({ map: signTexture('SANJU ANTONY', 4.4, 1.05, { bg: C.green }) })); name.position.set(0, 1.62, 4.42); g.add(name);
    box(g, 1.1, 0.2, 0.7, C.blue, 0, 1.0, -3.0); box(g, 1.1, 0.5, 0.12, C.blue, 0, 1.25, -2.6);
    person(0.75, 0.76, -4.0, C.cream, { stand: true, cap: '#e5702a' });
    lamp(0, 2.3, -5.4);
  } else moving = buildBig(kind, { g, sea, hull, person, lamp });
  bake(g);
  g.userData.kind = kind;
  g.rotation.order = 'YXZ';
  sea.scene.add(g);
  return { group: g, spec: s, ...moving };
}

/* One boat's place and movement. Steering follows the same rule as a car, so auto play can share its driver. */
export function makeHelm(sea, ui, { onHit } = {}) {
  const h = { x: 0, z: 0, a: 0, vx: 0, vz: 0, steer: 0, speed: 0, y: 0, pitch: 0, roll: 0, boat: null, wake: 0, alt: 0, up: 0, bank: 0 };
  h.place = (x, z, a = 0) => Object.assign(h, { x, z, a, vx: 0, vz: 0, steer: 0, speed: 0, alt: 0, up: 0, bank: 0 });
  /* The seaplane in the air. Like the plane in World mode: it holds its height by itself, boost climbs, stop comes
     down and lands. It stays above palms and boards, and turns back before the far bank. */
  const need = (x, z) => (sea.shoreD(x, z) < 7 ? 11 : sea.hit.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 5) ? 8.5 : 0);
  function fly(dt, t, input, live) {
    let gas = live ? input.up - input.down : 0, turn = live ? input.left - input.right : 0;
    if (Math.hypot(h.x, h.z) > 108) { const home = Math.atan2(h.x, h.z) - h.a; turn = Math.cos(home) > 0.9 ? 0 : Math.sin(home) > 0 ? 1 : -1; if (turn) gas = -1; }
    const v = h.speed = damp(h.speed, gas > 0 ? 24 : gas < 0 ? 10 : 16, 1.2, dt);
    h.bank = damp(h.bank, turn * 1.15, 4, dt);
    h.a += h.bank * dt;
    h.vx = -Math.sin(h.a) * v; h.vz = -Math.cos(h.a) * v;
    h.x += h.vx * dt; h.z += h.vz * dt;
    const low = Math.max(need(h.x, h.z), need(h.x + h.vx * 0.8, h.z + h.vz * 0.8), need(h.x + h.vx * 1.6, h.z + h.vz * 1.6));
    let up = live && input.boost ? 7 : live && input.brake ? -7 : 0;
    if (up > 0) up *= clamp((26 - h.alt) / 4, 0, 1);
    if (up < 0) up = Math.max(up, -(h.alt - low) * 0.8 - (low ? 0 : 0.8)); // flare before the floats touch
    if (h.alt < low) up = Math.max(up, (low - h.alt) * 1.6 + 1);
    h.up = damp(h.up, up, h.alt < low ? 6 : 3, dt);
    h.alt += h.up * dt;
    if (h.alt <= 0 && h.up < 0) { h.alt = h.up = 0; onHit?.(5); for (const k of [-1, 1]) sea.foam(h.x + k, h.z, 3, 0.9, 1.6, 1.8); }
    h.steer = 0;
    h.y = Math.max(0, h.alt) + waveY(h.x, h.z, t) * Math.max(0, 1 - h.alt);
    h.pitch = damp(h.pitch, Math.atan2(h.up, v) * 0.75, 5, dt);
    h.roll = damp(h.roll, h.bank * 0.5, 5, dt);
    h.boat.group.position.set(h.x, h.y, h.z);
    h.boat.group.rotation.set(h.pitch, h.a, h.roll);
  }
  h.step = (dt, t, input, live) => {
    const s = h.boat.spec;
    if (h.boat.prop) h.boat.prop.rotation.z -= (live ? 16 + Math.abs(h.speed) : 0) * dt;
    if (s.flies && h.alt <= 0 && live && input.boost && h.speed > 12) { h.alt = 0.01; h.up = 2; }
    if (h.alt > 0) { fly(dt, t, input, live); return; }
    let fx = -Math.sin(h.a), fz = -Math.cos(h.a);
    let v = h.vx * fx + h.vz * fz;
    const gas = !live ? 0 : s.flies && input.boost ? 1 : input.up - input.down, turn = live ? input.left - input.right : 0, boost = live && input.boost && gas > 0;
    const top = boost ? s.boostTop : s.top;
    if (gas > 0) v += gas * s.acc * (boost ? 1.5 : 1) * clamp((top - v) / 4, -0.5, 1) * dt;
    else if (gas < 0) v += (v > 0.6 ? -7 : -s.acc * 0.6 * clamp((4 + v) / 2, 0, 1)) * -gas * dt;
    else v *= Math.exp(-0.55 * dt);
    if (live && input.brake) v = damp(v, 0, 2.6 * input.brake, dt);
    if (!live) v = damp(v, 0, 1.2, dt);
    const lock = 0.6 - 0.4 * clamp(Math.abs(v) / 20, 0, 1);
    h.steer = damp(h.steer, turn * lock, 6, dt);
    const yaw = (v / s.base) * Math.tan(h.steer) + h.steer * 1.1 * clamp(1 - Math.abs(v) / 3, 0, 1); // the motor can swing a slow boat round
    h.a += yaw * dt;
    // Sideways speed fades, so turns slide a little
    const nx = -Math.sin(h.a), nz = -Math.cos(h.a), side = (h.vx * nz - h.vz * nx) * Math.exp(-2.6 * dt);
    fx = nx; fz = nz;
    h.vx = fx * v + fz * side; h.vz = fz * v - fx * side;
    h.x += h.vx * dt; h.z += h.vz * dt;
    // Bumps: two circles along the hull against shores, rafts and jetties
    let bump = 0;
    for (const k of [-1, 1]) {
      const px = h.x + fx * k * s.len * 0.33, pz = h.z + fz * k * s.len * 0.33, r = s.wid * 0.55;
      const push = (ox, oz, depth) => {
        h.x += ox * depth; h.z += oz * depth;
        const vn = h.vx * ox + h.vz * oz;
        if (vn < 0) { h.vx -= ox * vn * 1.25; h.vz -= oz * vn * 1.25; bump = Math.max(bump, -vn); }
        h.a += clamp((fx * oz - fz * ox) * -k, -1, 1) * depth * 0.25;
      };
      const d = sea.shoreD(px, pz) - 0.6;
      if (d < r) { const e = 0.4, gx = sea.shoreD(px + e, pz) - sea.shoreD(px - e, pz), gz = sea.shoreD(px, pz + e) - sea.shoreD(px, pz - e), l = Math.hypot(gx, gz) || 1; push(gx / l, gz / l, r - d); }
      for (const o of sea.hit) { const dx = px - o.x, dz = pz - o.z, q = Math.hypot(dx, dz) || 0.01; if (q < o.r + r) push(dx / q, dz / q, o.r + r - q); }
    }
    if (bump > 1.2) onHit?.(bump);
    v = h.speed = h.vx * fx + h.vz * fz;
    // Ride the waves; lift the bow with speed, lean into turns
    const L = s.len * 0.4, W = s.wid * 0.5;
    const yb = waveY(h.x + fx * L, h.z + fz * L, t), ys = waveY(h.x - fx * L, h.z - fz * L, t), yr = waveY(h.x - fz * W, h.z + fx * W, t), yl = waveY(h.x + fz * W, h.z - fx * W, t);
    h.y = damp(h.y, (yb + ys + yl + yr) / 4 + clamp(v / s.top, 0, 1.4) * s.plane * 1.4, 7, dt);
    h.pitch = damp(h.pitch, Math.atan2(yb - ys, L * 2) + clamp(v / s.top, -0.4, 1.4) * s.plane, 5, dt);
    h.roll = damp(h.roll, Math.atan2(yr - yl, W * 2) * 0.6 + clamp(yaw * v * 0.022, -0.3, 0.3), 5, dt);
    h.boat.group.position.set(h.x, h.y, h.z);
    h.boat.group.rotation.set(h.pitch, h.a, h.roll);
    // Wake: foam from the stern and a V from the bow
    h.wake -= dt * Math.abs(v);
    if (h.wake < 0 && Math.abs(v) > 0.8) {
      h.wake = 0.85;
      const k = clamp(Math.abs(v) / 14, 0.15, 1), b = Math.sign(v) || 1;
      sea.foam(h.x - fx * L * 1.25 * b, h.z - fz * L * 1.25 * b, s.wid * (0.75 + k * 0.5), 0.35 + k * 0.6, 1.3 + k * 1.9, 1.3 + k);
      for (const e of [-1, 1]) sea.foam(h.x + fx * L * 0.35 + fz * e * W * 1.05, h.z + fz * L * 0.35 - fx * e * W * 1.05, 0.7 + k * 0.7, 0.25 + k * 0.6, 0.7 + k * 0.8, 2.6);
    }
  };
  return h;
}

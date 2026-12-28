/*
 * The vehicles you can pick in World mode.
 *
 * VEHICLES holds how each one drives (tall: where the name board floats). The auto-rickshaw's model is built in world.js; the car,
 * truck, bus, plane and helicopter are built here, in code, the first time they are picked; the
 * building-site machines come from machines.js.
 *
 * Physics boxes and wheels: forward is -x, y = 0 is the middle of the chassis, the road is y = -0.74.
 * Models: forward is -z, y = 0 is the road.
 */
import * as THREE from 'three';
import { heap } from './extras.js';
import { buildMachine } from './machines.js';

export const VEHICLES = {
  rickshaw: {
    name: 'rickshaw', mass: 160, r: 0.42, top: 15.5, boostTop: 25, pull: 1, nose: 1.4, tail: 1.2, tone: 1, horn: 1, tall: 2.3,
    wheels: [[-1.12, 0.62], [-1.12, -0.62], [0.95, 0.72], [0.95, -0.72]],
    boxes: [[1.35, 0.42, 0.78, 0, 0.12], [0.95, 0.45, 0.68, 0.2, 0.95], [0.1, 0.58, 0.7, -1.42, 0.08], [0.1, 0.58, 0.7, 1.4, 0.08]],
  },
  car: {
    name: 'car', mass: 200, r: 0.36, top: 19, boostTop: 29, pull: 1.15, nose: 1.95, tail: 1.7, tone: 1.25, horn: 1.1, tall: 1.9,
    wheels: [[-1.24, 0.76], [-1.24, -0.76], [1.2, 0.76], [1.2, -0.76]],
    boxes: [[1.9, 0.29, 0.86, 0, -0.01], [1.05, 0.3, 0.72, 0.5, 0.55], [0.1, 0.5, 0.8, -1.95, 0], [0.1, 0.5, 0.8, 1.93, 0]],
  },
  truck: {
    name: 'truck', mass: 360, r: 0.46, top: 13.5, boostTop: 20, pull: 0.8, nose: 2.7, tail: 2.3, tone: 0.62, horn: 0.62, tall: 3.1,
    wheels: [[-1.75, 0.8], [-1.75, -0.8], [1.6, 0.8], [1.6, -0.8]],
    boxes: [[2.65, 0.5, 0.98, 0, 0.2], [2.6, 0.5, 0.95, 0.05, 1.15], [0.1, 0.62, 0.92, -2.72, 0.12], [0.1, 0.62, 0.92, 2.72, 0.12]],
  },
  bus: {
    name: 'bus', mass: 380, r: 0.46, top: 13, boostTop: 19, pull: 0.75, nose: 3.1, tail: 2.6, tone: 0.7, horn: 0.72, tall: 2.9,
    wheels: [[-1.95, 0.82], [-1.95, -0.82], [1.75, 0.82], [1.75, -0.82]],
    boxes: [[3.05, 0.5, 1.0, 0, 0.2], [3.0, 0.65, 0.98, 0, 1.3], [0.1, 0.62, 0.94, -3.12, 0.12], [0.1, 0.62, 0.94, 3.12, 0.12]],
  },
  // On the ground it taxis like the others; see fly() in world.js for the air
  plane: {
    name: 'plane', mass: 160, r: 0.3, top: 11, boostTop: 24, pull: 1.1, nose: 2.4, tail: 0.6, tone: 1.7, horn: 1.3, tall: 2.8, flies: true,
    wheels: [[-1.5, 0.4], [-1.5, -0.4], [0.55, 0.95], [0.55, -0.95]],
    boxes: [[2.2, 0.42, 0.55, 0, 0.45], [0.75, 0.3, 0.5, -0.05, 1.15], [0.1, 0.55, 0.5, -2.35, 0.2], [0.5, 0.3, 0.3, 2.7, 0.65]],
  },
  // Lifts straight up and can stand still in the air
  helicopter: {
    name: 'helicopter', mass: 160, r: 0.3, top: 0, boostTop: 0, pull: 1, nose: 1.9, tail: 0.6, tone: 1.4, horn: 1.2, tall: 2.9, flies: true, hovers: true,
    wheels: [[-0.95, 0.8], [-0.95, -0.8], [0.95, 0.8], [0.95, -0.8]],
    boxes: [[1.5, 0.6, 0.7, -0.2, 0.55], [1.3, 0.2, 0.2, 2.5, 0.75], [1.2, 0.12, 0.85, 0, -0.35]],
  },
  backhoe: {
    name: 'backhoe loader', mass: 320, r: 0.44, top: 12, boostTop: 17, pull: 0.85, nose: 1.7, tail: 1.8, tone: 0.66, horn: 0.8, tall: 3,
    wheels: [[-1.12, 0.7], [-1.12, -0.7], [1.0, 0.78], [1.0, -0.78]],
    boxes: [[1.7, 0.42, 0.82, 0, 0.15], [0.75, 0.62, 0.62, 0.32, 1.05], [0.1, 0.5, 0.95, -2.55, 0.05], [0.1, 0.5, 0.6, 2.1, 0.2]],
  },
  excavator: {
    name: 'excavator', mass: 380, r: 0.4, top: 9, boostTop: 13, pull: 0.75, nose: 1.7, tail: 1.6, tone: 0.55, horn: 0.7, tall: 3.5,
    wheels: [[-1.15, 0.86], [-1.15, -0.86], [1.15, 0.86], [1.15, -0.86]],
    boxes: [[1.6, 0.36, 1.08, 0, 0], [1.3, 0.6, 0.95, 0.15, 1.0], [0.1, 0.5, 1.0, -1.68, 0], [0.1, 0.5, 1.0, 1.68, 0]],
  },
  roller: {
    name: 'road roller', mass: 380, r: 0.5, top: 9, boostTop: 13, pull: 0.75, nose: 1.0, tail: 1.8, tone: 0.6, horn: 0.75, tall: 2.8,
    wheels: [[-1.35, 0.7], [-1.35, -0.7], [1.1, 0.68], [1.1, -0.68]],
    boxes: [[1.7, 0.42, 0.95, 0, 0.2], [0.8, 0.6, 0.6, 0.35, 1.1], [0.1, 0.5, 0.95, -1.98, 0.05], [0.1, 0.5, 0.75, 1.9, 0.1]],
  },
};

/* kit: helpers and shared materials from world.js. Returns the parts world.js moves every frame. */
export function buildVehicle(kind, kit) {
  const { C, mat, box, cyl, signTexture, headMat, tailMat, indicators, indicatorGlow, meterTex } = kit;
  const spec = VEHICLES[kind];
  const group = new THREE.Group();
  group.rotation.y = Math.PI / 2;
  group.position.y = -0.74;
  const black = mat('#23211f'), dark = mat('#15130f'), chrome = mat('#d9dde0'), glass = mat('#2f4450'), skin = mat('#8d5a3a');
  const hide = []; // hidden while you sit in the driver's seat
  const wheels = [];
  const out = { group, wheels, hide, steer: new THREE.Group(), eye: new THREE.Vector3(), turn: new THREE.Group(), prop: null, disc: null, rotors: null };

  // Side profile as [forward, up] points, extruded across the width
  const side = (pts, w, m, bevel = 0.05, parent = group) => {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -(w - bevel * 2) / 2).rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const wheel = (r, w) => {
    const g = new THREE.Group();
    const tyre = cyl(g, r, r, w, dark, 0, 0, 0, 22);
    tyre.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      cyl(g, r * 0.58, r * 0.58, 0.02, chrome, s * (w / 2 + 0.005), 0, 0, 16).rotation.z = Math.PI / 2;
      box(g, 0.02, r * 0.95, r * 0.2, black, s * (w / 2 + 0.02), 0, 0, false);
    }
    return g;
  };
  // Wheels follow the suspension of the physics wheels listed in `on`
  const addWheel = (x, on, r, w, make = wheel) => {
    const hub = new THREE.Group(), spin = make(r, w);
    hub.position.set(x, r, spec.wheels[on[0]][0]);
    hub.add(spin);
    group.add(hub);
    wheels.push({ hub, spin, on, front: on[0] < 2 });
  };
  const fourWheels = (w) => spec.wheels.forEach(([, z], i) => addWheel(-z, [i], spec.r, i < 2 ? w : w * 1.15));
  const indicator = (s, x, y, z) => {
    const ind = indicators[s < 0 ? 0 : 1];
    box(group, 0.16, 0.12, 0.08, ind.m, s * x, y, z, false);
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: indicatorGlow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    g.position.set(s * (x + 0.06), y, z + Math.sign(z) * 0.1);
    g.scale.setScalar(1.1);
    g.visible = false;
    group.add(g);
    ind.glows.push(g);
  };
  const headlamp = (x, y, z, r) => { cyl(group, r, r, 0.08, headMat, x, y, z, 16).rotation.x = Math.PI / 2; };
  const face = (tex, w, h, x, y, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    group.add(m);
    return m;
  };
  const plate = signTexture('KL 05 QA 2025', 2.6, 0.6, { bg: C.yellow, fg: C.ink, a: C.yellow, b: C.yellow });
  const driver = (x, y, z) => {
    hide.push(box(group, 0.46, 0.5, 0.28, '#b98f4f', x, y - 0.42, z + 0.04));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), skin);
    head.position.set(x, y, z);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 10, 0, 6.283, 0, 1.5), dark);
    hair.position.set(x, y + 0.03, z + 0.03);
    group.add(head, hair);
    hide.push(head, hair);
  };
  // Dashboard, steering wheel with hands, and the same meter the rickshaw has
  const cockpit = (x, y, z, w) => {
    box(group, w, 0.16, 0.3, black, 0, y - 0.1, z - 0.24, false);
    out.steer.position.set(x, y - 0.05, z);
    out.steer.rotation.set(-0.95, 0, 0);
    const turn = out.turn;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 24), dark);
    turn.add(rim);
    box(turn, 0.36, 0.03, 0.02, dark, 0, 0, 0, false);
    for (const s of [-1, 1]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), skin);
      hand.position.set(s * 0.19, 0.03, 0.01);
      turn.add(hand);
    }
    out.steer.add(turn);
    group.add(out.steer);
    const pod = new THREE.Group();
    pod.position.set(x, y + 0.13, z - 0.2);
    pod.rotation.x = -0.35;
    pod.scale.setScalar(0.85);
    box(pod, 0.27, 0.15, 0.05, black, 0, 0, -0.03, false);
    pod.add(new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), new THREE.MeshBasicMaterial({ map: meterTex })));
    group.add(pod);
  };

  if (kind === 'car') {
    const paint = mat('#2f86d1');
    side([[-1.92, 0.34], [-1.86, 0.26], [1.84, 0.24], [1.93, 0.4], [1.88, 0.74], [1.7, 0.84], [1.0, 0.94], [-1.8, 1.0], [-1.94, 0.78]], 1.7, paint, 0.06);
    side([[-1.96, 0.3], [-1.96, 0.46], [1.97, 0.44], [1.97, 0.28]], 1.6, black, 0.03); // bumpers and sills
    for (const z of [-1.24, 1.2]) cyl(group, 0.44, 0.44, 1.765, black, 0, 0.4, z, 24).rotation.z = Math.PI / 2; // wheel arches
    const cabin = side([[-1.72, 0.98], [0.98, 0.94], [0.26, 1.47], [-1.42, 1.5]], 1.46, new THREE.MeshLambertMaterial({ color: '#9fd3de', transparent: true, opacity: 0.45 }), 0.02);
    cabin.castShadow = false;
    hide.push(cabin);
    side([[-1.5, 1.47], [0.3, 1.45], [0.18, 1.54], [-1.36, 1.58]], 1.5, paint, 0.04);
    for (const s of [-1, 1]) {
      for (const [a, b, tilt] of [[0.62, 1.21, 0.95], [-0.42, 1.23, 0], [-1.58, 1.23, -0.5]]) {
        const p = box(group, 0.05, tilt ? 0.68 : 0.52, 0.08, paint, s * 0.725, b, -a);
        p.rotation.x = tilt;
      }
      headlamp(s * 0.62, 0.68, -1.9, 0.13);
      box(group, 0.3, 0.16, 0.06, tailMat, s * 0.64, 0.78, 1.95, false);
      indicator(s, 0.79, 0.56, -1.86);
      indicator(s, 0.74, 0.6, 1.93);
      box(group, 0.2, 0.12, 0.14, paint, s * 0.92, 1.05, -0.72);
      for (const z of [-0.45, 0.42]) box(group, 0.02, 0.5, 0.015, black, s * 0.853, 0.68, z, false);
      box(group, 0.02, 0.03, 0.16, chrome, s * 0.862, 0.84, 0.25, false);
      box(group, 0.5, 0.5, 0.12, '#4b4038', s * 0.36, 1.05, 0.3); // front seats
    }
    box(group, 1.2, 0.42, 0.14, '#4b4038', 0, 1.05, 1.15);
    box(group, 0.7, 0.1, 0.05, dark, 0, 0.62, -1.93, false);
    face(plate, 0.6, 0.14, 0, 0.42, -2.01, Math.PI);
    face(plate, 0.6, 0.14, 0, 0.62, 1.97, 0);
    cockpit(0.36, 1.02, -0.52, 1.36);
    driver(0.36, 1.28, -0.02);
    out.eye.set(0.36, 1.3, -0.05);
    fourWheels(0.24);
  }

  if (kind === 'truck') {
    const paint = mat('#e5702a'), wood = mat(C.green);
    side([[-2.65, 0.48], [2.3, 0.48], [2.3, 0.72], [-2.65, 0.72]], 1.1, black, 0.03); // frame
    side([[1.2, 0.5], [2.6, 0.5], [2.7, 0.95], [2.62, 1.45], [2.42, 2.32], [2.3, 2.4], [1.2, 2.4]], 1.94, paint, 0.06); // cab
    side([[2.5, 0.42], [2.76, 0.42], [2.76, 0.68], [2.5, 0.68]], 1.98, chrome, 0.03); // bumper
    const screen = box(group, 1.66, 0.8, 0.04, glass, 0, 1.88, -2.57);
    screen.rotation.x = 0.225;
    hide.push(screen);
    box(group, 1.2, 0.34, 0.05, dark, 0, 1.12, -2.73, false);
    for (let i = 0; i < 3; i++) box(group, 1.14, 0.035, 0.03, chrome, 0, 1.02 + i * 0.1, -2.76, false);
    const crown = face(signTexture('GOODS CARRIER', 3.6, 0.8, { bg: C.red }), 1.9, 0.42, 0, 2.6, -2.35, Math.PI);
    box(group, 1.94, 0.46, 0.1, C.yellow, 0, 2.6, -2.28);
    hide.push(crown);
    out.crates = [];
    // Load bed with painted sides
    box(group, 2.0, 0.14, 3.72, C.wood, 0, 0.86, 0.78);
    for (const s of [-1, 1]) {
      box(group, 0.08, 1.2, 3.72, wood, s * 0.97, 1.5, 0.78);
      for (let i = 0; i < 5; i++) box(group, 0.05, 1.24, 0.08, C.yellow, s * 1.025, 1.5, -1.02 + i * 0.9);
      face(signTexture('SANJU ANTONY', 7, 1.4, { bg: C.blue }), 3.3, 0.66, s * 1.056, 1.55, 0.78, s * Math.PI / 2);
      const w = box(group, 0.03, 0.56, 0.7, glass, s * 0.965, 1.86, -1.75, false);
      hide.push(w);
      headlamp(s * 0.76, 0.98, -2.72, 0.14);
      indicator(s, 0.76, 1.24, -2.7);
      indicator(s, 0.84, 0.62, 2.66);
      box(group, 0.24, 0.16, 0.06, tailMat, s * 0.58, 0.62, 2.66, false);
      const arm = box(group, 0.24, 0.03, 0.03, chrome, s * 1.06, 1.98, -2.5);
      arm.rotation.z = s * 0.2;
      box(group, 0.06, 0.34, 0.2, black, s * 1.16, 1.86, -2.5);
    }
    box(group, 1.94, 1.5, 0.08, wood, 0, 1.65, -1.06);
    box(group, 1.94, 1.2, 0.08, wood, 0, 1.5, 2.62);
    face(signTexture('HORN OK PLEASE', 3.9, 1.6, { bg: C.red }), 1.8, 0.8, 0, 1.52, 2.67, 0);
    face(plate, 0.6, 0.14, 0, 0.6, 2.33, 0);
    face(plate, 0.6, 0.14, 0, 0.56, -2.8, Math.PI);
    for (const [x, z, h] of [[-0.45, -0.3, 0.9], [0.42, -0.2, 1.1], [-0.4, 0.8, 1.15], [0.45, 0.95, 0.85], [0, 1.95, 1.0]]) out.crates.push(box(group, 0.82, h, 0.95, '#c08a4e', x, 0.93 + h / 2 + 0.1, z));
    // The load bed tips, and can carry sand instead of the crates
    const bed = out.bed = new THREE.Group(), parts = group.children.filter((m) => m.isMesh && m.position.z > -1.1 && m.position.y > 0.84);
    bed.position.set(0, 0.8, 2.55);
    for (const m of parts) { m.position.sub(bed.position); bed.add(m); }
    group.add(bed);
    out.sand = heap(bed, 1, 1.15, 0, 0.1, -1.77, mat('#e3bd74'));
    out.sand.visible = false;
    cockpit(0.46, 1.58, -2.16, 1.7);
    driver(0.93, 2.0, -1.78); // Sanju, leaning out of the driver's window
    out.eye.set(0.46, 1.98, -1.72);
    fourWheels(0.3);
  }

  if (kind === 'bus') {
    const paint = mat(C.red), cream = mat(C.cream);
    side([[-3.05, 0.42], [3.0, 0.42], [3.1, 0.6], [3.08, 1.42], [-3.08, 1.42], [-3.1, 0.6]], 1.98, paint, 0.05);
    side([[-3.12, 1.2], [3.12, 1.2], [3.12, 1.32], [-3.12, 1.32]], 2.0, mat(C.yellow), 0.01);
    const windows = side([[-3.02, 1.4], [3.04, 1.4], [2.9, 2.16], [-3.0, 2.16]], 1.92, glass, 0.02);
    hide.push(windows);
    side([[-3.06, 2.14], [2.98, 2.14], [2.86, 2.46], [2.6, 2.56], [-2.8, 2.56], [-3.04, 2.42]], 1.98, cream, 0.06);
    for (const s of [-1, 1]) {
      for (const z of [-2.05, -1.2, -0.35, 0.5, 1.35, 2.2]) box(group, 0.05, 0.8, 0.09, cream, s * 0.965, 1.78, z);
      for (const z of [-2.93, 2.97]) { const p = box(group, 0.08, 0.82, 0.08, cream, s * 0.93, 1.78, z); if (z < 0) p.rotation.x = 0.18; }
      face(signTexture('SANJU ANTONY', 9, 1.4, { bg: C.green }), 2.7, 0.42, s * 1.013, 0.86, -0.1, s * Math.PI / 2);
      headlamp(s * 0.74, 0.84, -3.12, 0.15);
      indicator(s, 0.8, 1.08, -3.1);
      indicator(s, 0.84, 1.02, 3.12);
      box(group, 0.2, 0.3, 0.05, tailMat, s * 0.84, 0.74, 3.12, false);
      const arm = box(group, 0.26, 0.03, 0.03, chrome, s * 1.08, 2.2, -2.95);
      arm.rotation.z = -s * 0.2;
      box(group, 0.06, 0.36, 0.2, black, s * 1.2, 2.02, -2.98);
    }
    box(group, 0.03, 1.55, 0.72, black, -1.0, 1.22, -2.58, false); // the door, on the left
    box(group, 0.035, 0.7, 0.28, glass, -1.0, 1.72, -2.75, false);
    box(group, 0.035, 0.7, 0.28, glass, -1.0, 1.72, -2.41, false);
    box(group, 1.96, 0.2, 0.12, chrome, 0, 0.5, -3.1);
    box(group, 1.96, 0.2, 0.12, chrome, 0, 0.5, 3.1);
    face(signTexture('WORLD TOUR', 4.4, 0.8, { bg: C.ink, fg: C.yellow }), 1.6, 0.29, 0, 2.31, -2.985, Math.PI);
    face(signTexture('HORN OK PLEASE', 4.4, 0.9, { bg: C.green }), 1.5, 0.31, 0, 1.0, 3.125, 0);
    face(plate, 0.6, 0.14, 0, 0.52, 3.17, 0);
    face(plate, 0.6, 0.14, 0, 0.52, -3.17, Math.PI);
    cockpit(0.46, 1.42, -2.62, 1.7);
    driver(0.95, 1.92, -2.5); // Sanju, leaning out of the driver's window
    out.eye.set(0.46, 1.84, -2.15);
    fourWheels(0.3);
  }

  if (kind === 'plane') {
    const paint = mat(C.cream), trim = mat(C.green), tipC = mat(C.yellow);
    // Narrow the body towards the tail and a little towards the nose
    const taper = (mesh) => {
      const p = mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const f = z > 0.7 ? 1 - 0.8 * Math.min(1, (z - 0.7) / 2.6) : z < -1.3 ? 1 - 0.25 * Math.min(1, (-1.3 - z) / 1) : 1;
        p.setX(i, p.getX(i) * f);
      }
      mesh.geometry.computeVertexNormals();
      return mesh;
    };
    taper(side([[-3.2, 1.28], [-1.2, 0.74], [0.4, 0.68], [1.9, 0.76], [2.22, 0.95], [2.26, 1.3], [2.1, 1.5], [1.0, 1.62], [0.5, 1.64], [-1.0, 1.64], [-3.2, 1.52]], 1.1, paint, 0.08));
    taper(side([[-3.1, 1.32], [-1.1, 1.12], [2.26, 1.02], [2.27, 1.16], [-1.1, 1.26], [-3.1, 1.42]], 1.13, trim, 0.01));
    const cabin = side([[1.0, 1.6], [0.45, 2.12], [-0.65, 2.12], [-1.2, 1.6]], 0.98, new THREE.MeshLambertMaterial({ color: '#7fb7c6', transparent: true, opacity: 0.55 }), 0.03);
    cabin.castShadow = false;
    hide.push(cabin);
    for (const s of [-1, 1]) {
      const p = box(group, 0.05, 0.76, 0.06, paint, s * 0.47, 1.87, -0.74);
      p.rotation.x = 0.82;
      box(group, 0.05, 0.54, 0.07, paint, s * 0.48, 1.87, 0.12);
      const strut = box(group, 0.05, 1.86, 0.1, trim, s * 1.16, 1.58, -0.12);
      strut.rotation.z = -s * 0.86;
      box(group, 0.6, 0.13, 1.2, tipC, s * 3.35, 2.24, -0.1);
      indicator(s, 3.62, 2.24, -0.5);
      const leg = box(group, 0.07, 0.72, 0.1, trim, s * 0.72, 0.52, 0.55);
      leg.rotation.z = s * 0.72;
      box(group, 0.12, 0.1, 0.05, tailMat, s * 0.1, 1.42, 3.26, false);
    }
    box(group, 6.1, 0.13, 1.24, paint, 0, 2.24, -0.1);
    box(group, 6.1, 0.135, 0.16, trim, 0, 2.24, 0.36, false);
    box(group, 2.5, 0.08, 0.66, paint, 0, 1.46, 2.92);
    box(group, 2.52, 0.085, 0.14, trim, 0, 1.46, 3.16, false);
    side([[-2.3, 1.5], [-3.0, 2.42], [-3.34, 2.42], [-3.3, 1.4]], 0.09, trim, 0.02);
    headlamp(0, 0.92, -2.3, 0.1);
    box(group, 0.06, 0.5, 0.08, chrome, 0, 0.56, -1.5);
    // Propeller
    const prop = out.prop = new THREE.Group();
    prop.position.set(0, 1.2, -2.42);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 16).rotateX(-Math.PI / 2), tipC);
    prop.add(cone);
    box(prop, 0.13, 1.7, 0.04, dark);
    for (const s of [-1, 1]) box(prop, 0.135, 0.16, 0.045, tipC, 0, s * 0.77, 0, false);
    group.add(prop);
    out.disc = new THREE.Mesh(new THREE.CircleGeometry(0.86, 32), new THREE.MeshBasicMaterial({ color: '#4a4640', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    out.disc.position.copy(prop.position);
    group.add(out.disc);
    cockpit(0, 1.62, -0.66, 0.92);
    driver(0, 1.88, -0.12);
    out.eye.set(0, 1.94, -0.14);
    addWheel(0, [0, 1], spec.r, 0.16);
    addWheel(-0.95, [2], spec.r, 0.18);
    addWheel(0.95, [3], spec.r, 0.18);
  }

  if (kind === 'helicopter') {
    const paint = mat(C.red), trim = mat(C.cream), tipC = mat(C.yellow);
    side([[-1.3, 0.75], [0.9, 0.62], [1.6, 0.72], [1.85, 1.0], [1.75, 1.22], [-1.3, 1.22]], 1.34, paint, 0.1);
    side([[-1.32, 0.98], [1.86, 0.98], [1.84, 1.08], [-1.32, 1.08]], 1.36, trim, 0.01);
    const cabin = side([[0.1, 1.2], [1.72, 1.2], [1.3, 1.75], [0.75, 2.02], [0.1, 2.05]], 1.24, new THREE.MeshLambertMaterial({ color: '#7fb7c6', transparent: true, opacity: 0.55 }), 0.06);
    cabin.castShadow = false;
    hide.push(cabin);
    side([[-1.3, 1.2], [0.12, 1.2], [0.12, 2.08], [-0.7, 2.08], [-1.3, 1.6]], 1.3, paint, 0.08);
    side([[0.9, 2.02], [0.7, 2.1], [-0.6, 2.24], [-0.9, 2.02]], 0.8, trim, 0.05); // engine cover
    side([[-1.2, 1.2], [-3.7, 1.42], [-3.7, 1.6], [-1.2, 1.62]], 0.32, paint, 0.05); // tail boom
    side([[-3.3, 1.5], [-3.75, 2.3], [-4.05, 2.3], [-3.85, 1.2], [-3.6, 1.2]], 0.1, trim, 0.02);
    box(group, 1.3, 0.07, 0.36, trim, 0, 1.5, 3.05);
    for (const s of [-1, 1]) {
      box(group, 0.09, 0.08, 2.9, dark, s * 0.8, 0.05, 0); // skids
      box(group, 0.09, 0.08, 0.32, dark, s * 0.8, 0.12, -1.55).rotation.x = 0.5;
      for (const z of [-0.8, 0.8]) box(group, 0.07, 0.76, 0.07, chrome, s * 0.68, 0.4, z).rotation.z = s * 0.35;
      box(group, 0.02, 0.44, 0.7, glass, s * 0.655, 1.66, 0.42, false);
      indicator(s, 0.7, 0.9, -1.2);
      box(group, 0.1, 0.1, 0.05, tailMat, s * 0.1, 1.5, 3.76, false);
    }
    headlamp(0, 0.86, -1.74, 0.12);
    // Main rotor on top, small one on the tail
    const top = new THREE.Group(), tail = new THREE.Group();
    top.position.set(0, 2.5, 0);
    cyl(group, 0.07, 0.09, 0.4, chrome, 0, 2.34, 0);
    cyl(top, 0.16, 0.16, 0.12, dark);
    box(top, 0.2, 0.04, 6.4, dark);
    box(top, 6.4, 0.04, 0.2, dark);
    for (const s of [-1, 1]) { box(top, 0.21, 0.045, 0.4, tipC, 0, 0, s * 3, false); box(top, 0.4, 0.045, 0.21, tipC, s * 3, 0, 0, false); }
    tail.position.set(0.14, 1.95, 3.8);
    box(tail, 0.04, 1.1, 0.1, dark);
    box(tail, 0.04, 0.1, 1.1, dark);
    group.add(top, tail);
    out.rotors = [top, tail];
    out.disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4a4640', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    out.disc.position.copy(top.position);
    group.add(out.disc);
    cockpit(0.3, 1.22, -0.98, 1.1);
    driver(0.3, 1.66, -0.42);
    out.eye.set(0.3, 1.7, -0.45);
    // A box on a rope, for the airlift
    const sling = out.sling = new THREE.Group();
    cyl(sling, 0.02, 0.02, 1.6, dark, 0, -0.5, 0, 6); box(sling, 0.9, 0.8, 0.9, '#c99a5e', 0, -1.6, 0); box(sling, 0.94, 0.14, 0.94, C.red, 0, -1.6, 0, false);
    sling.position.y = 0.6; sling.visible = false;
    group.add(sling);
  }

  buildMachine(kind, { group, out, spec, C, mat, box, cyl, side, addWheel, indicator, headlamp, face, driver, cockpit, signTexture, plate, black, dark, chrome, tailMat });
  return out;
}

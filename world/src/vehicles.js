/*
 * The vehicles you can pick in World mode.
 *
 * VEHICLES holds how each one drives (tall: how high the vehicle stands). The auto-rickshaw's model is built in world.js; the car,
 * jeep, truck, bus, plane and helicopter are built here, in code, the first time they are picked; the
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
  // Drives all four wheels in 4x4 Low and can lock its differentials (see driveStep in world.js)
  jeep: {
    name: 'jeep', mass: 240, r: 0.46, top: 16, boostTop: 23, pull: 1.2, nose: 2.05, tail: 2.0, tone: 0.9, horn: 0.95, tall: 2.5, fourByFour: true,
    wheels: [[-1.25, 0.8], [-1.25, -0.8], [1.2, 0.8], [1.2, -0.8]],
    boxes: [[1.95, 0.34, 0.86, 0, 0.12], [1.15, 0.42, 0.8, 0.45, 0.85], [0.1, 0.55, 0.86, -2.02, 0.12], [0.1, 0.55, 0.86, 1.98, 0.12]],
  },
  truck: {
    name: 'truck', mass: 360, r: 0.46, top: 13.5, boostTop: 20, pull: 0.8, nose: 2.7, tail: 2.3, tone: 0.62, horn: 0.62, tall: 3.1,
    wheels: [[-1.75, 0.8], [-1.75, -0.8], [1.6, 0.8], [1.6, -0.8]],
    boxes: [[2.65, 0.5, 0.98, 0, 0.2], [2.6, 0.5, 0.95, 0.05, 1.15], [0.1, 0.62, 0.92, -2.72, 0.12], [0.1, 0.62, 0.92, 2.72, 0.12]],
  },
  bus: {
    name: 'bus', mass: 380, r: 0.46, top: 13, boostTop: 19, pull: 0.75, nose: 3.1, tail: 2.6, tone: 0.7, horn: 0.72, tall: 3.4,
    wheels: [[-1.95, 0.82], [-1.95, -0.82], [1.75, 0.82], [1.75, -0.82]],
    boxes: [[3.05, 0.5, 1.0, 0, 0.2], [3.0, 0.8, 0.98, 0, 1.45], [0.1, 0.62, 0.94, -3.12, 0.12], [0.1, 0.62, 0.94, 3.12, 0.12]],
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
  const { C, mat, box, cyl, signTexture, headMat, tailMat, indicators, indicatorGlow, meterTex, lampGlow, lampBeam } = kit;
  const spec = VEHICLES[kind];
  const group = new THREE.Group();
  group.rotation.y = Math.PI / 2;
  group.position.y = -0.74;
  const black = mat('#23211f'), dark = mat('#15130f'), chrome = mat('#d9dde0'), glass = mat('#2f4450'), skin = mat('#8d5a3a');
  const hide = []; // hidden while you sit in the driver's seat
  const show = []; // only seen from the driver's seat (door cards)
  const wheels = [];
  const out = { group, wheels, hide, show, steer: new THREE.Group(), eye: new THREE.Vector3(), turn: new THREE.Group(), prop: null, disc: null, rotors: null };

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
  /* Plain painted lettering (no lorry border): w x h canvas pixels. led: amber dot-matrix look for destination boards */
  const paintSign = (text, w, h, bg, fg, led = false) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    let px = h * 0.72;
    g.font = `800 ${px}px "Baloo Chettan 2", "Trebuchet MS", sans-serif`;
    while (g.measureText(text).width > w * 0.92 && px > 10) { px -= 2; g.font = `800 ${px}px "Baloo Chettan 2", "Trebuchet MS", sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (led) { g.shadowColor = fg; g.shadowBlur = h * 0.12; }
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + px * 0.06);
    if (led) { g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.5); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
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
  /* Dashboard with a digital cluster (the live meter), a centre screen and a three-spoke wheel.
     x: driver's seat, y and z: the wheel, w: width of the dash. o.trim: dash colour, o.stick: a control stick instead of a wheel */
  const cockpit = (x, y, z, w, o = {}) => {
    const trim = mat(o.trim || '#34302c');
    box(group, w, 0.2, 0.34, trim, 0, y - 0.1, z - 0.26, false);
    box(group, w, 0.035, 0.38, dark, 0, y + 0.01, z - 0.28, false); // soft top
    const pod = new THREE.Group(); // the cluster, tilted up to the driver's eyes
    pod.position.set(x, y + 0.1, z - 0.2);
    pod.rotation.x = -0.55;
    box(pod, 0.4, 0.17, 0.03, dark, 0, 0, -0.02, false);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.15), new THREE.MeshBasicMaterial({ map: meterTex }));
    pod.add(screen);
    group.add(pod);
    if (Math.abs(x) > 0.2 && w > 1) { // centre screen
      const cs = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.17), new THREE.MeshBasicMaterial({ color: '#21506f' }));
      cs.position.set(0, y + 0.11, z - 0.22); cs.rotation.x = -0.4;
      box(group, 0.33, 0.2, 0.02, dark, 0, y + 0.105, z - 0.245, false).rotation.x = -0.4;
      group.add(cs);
    }
    // Door cards with a window sill, armrest and handle, seen only from the driver's seat
    if (o.doors !== false) {
      const off = Math.abs(x) > w * 0.4, cx = off ? x : 0, half = off ? 0.42 : w / 2 + 0.03;
      const card = mat(o.door || '#6a5d50'), len = 1.45, zc = z + 0.32;
      for (const s of [-1, 1]) {
        const dx = cx + s * half;
        const parts = [
          box(group, 0.05, 0.5, len, card, dx, y - 0.18, zc, false), // panel
          box(group, 0.12, 0.045, len, dark, dx - s * 0.02, y + 0.09, zc, false), // window sill
          box(group, 0.1, 0.06, 0.44, trim, dx - s * 0.05, y - 0.12, zc + 0.3, false), // armrest
          box(group, 0.03, 0.04, 0.12, chrome, dx - s * 0.035, y - 0.02, zc - 0.05, false), // handle
        ];
        for (const q of parts) { q.visible = false; show.push(q); }
      }
    }
    const turn = out.turn;
    if (o.stick) {
      out.steer.position.set(x, y - 0.42, z + 0.2);
      cyl(turn, 0.018, 0.024, 0.46, dark, 0, 0.23, 0, 8);
      cyl(turn, 0.035, 0.035, 0.12, black, 0, 0.5, 0, 10); // grip
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), skin);
      hand.position.set(0.02, 0.5, 0.03);
      turn.add(hand);
    } else {
      out.steer.position.set(x, y - 0.04, z);
      out.steer.rotation.set(-0.95, 0, 0);
      turn.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 8, 28), dark));
      box(turn, 0.34, 0.035, 0.025, dark, 0, -0.02, 0, false);
      box(turn, 0.035, 0.16, 0.025, dark, 0, -0.1, 0, false);
      cyl(turn, 0.05, 0.05, 0.04, black, 0, -0.02, 0, 12).rotation.x = Math.PI / 2;
    }
    out.steer.add(turn);
    group.add(out.steer);
  };

  if (kind === 'car') { // Saloon car: long bonnet, twin grille, angel-eye lamps, the kink in the rear pillar
    const paint = mat('#1d4f91'), seat = mat('#2b2522');
    side([[-1.95, 0.32], [-1.9, 0.24], [1.86, 0.22], [1.98, 0.36], [1.99, 0.56], [1.9, 0.7], [1.3, 0.8], [0.8, 0.86], [-1.35, 0.92], [-1.86, 0.92], [-1.98, 0.72]], 1.76, paint, 0.07);
    side([[-1.99, 0.27], [-1.99, 0.42], [1.99, 0.4], [1.99, 0.25]], 1.66, black, 0.03); // bumpers and sills
    for (const z of [-1.24, 1.2]) cyl(group, 0.42, 0.42, 1.79, black, 0, 0.37, z, 24).rotation.z = Math.PI / 2; // wheel arches
    const cabin = side([[0.82, 0.86], [0.05, 1.34], [-0.9, 1.36], [-1.42, 0.93]], 1.46, new THREE.MeshLambertMaterial({ color: '#8fc3d2', transparent: true, opacity: 0.4 }), 0.02);
    cabin.castShadow = false;
    hide.push(cabin);
    hide.push(side([[0.08, 1.33], [-0.93, 1.35], [-0.86, 1.41], [0.02, 1.4]], 1.44, paint, 0.03)); // roof, open from the driver's seat
    box(group, 1.4, 0.04, 0.12, paint, 0, 0.95, 1.86); // boot lip spoiler
    for (const s of [-1, 1]) {
      const a = box(group, 0.05, 0.9, 0.07, paint, s * 0.71, 1.1, -0.435); a.rotation.x = 1.01; // A pillar
      hide.push(a, box(group, 0.05, 0.46, 0.09, black, s * 0.72, 1.13, -0.36)); // and B: both off from the driver's seat
      const c = box(group, 0.05, 0.68, 0.3, paint, s * 0.71, 1.15, 1.12); c.rotation.x = -0.88; // C pillar with the kink
      // Kidney grille: chrome surround, dark slats
      box(group, 0.3, 0.21, 0.04, chrome, s * 0.17, 0.56, -1.985, false);
      box(group, 0.25, 0.16, 0.03, dark, s * 0.17, 0.56, -2.0, false);
      for (let i = -1; i <= 1; i++) box(group, 0.012, 0.15, 0.02, chrome, s * 0.17 + i * 0.07, 0.56, -2.01, false);
      // Slim headlamps with two light rings each
      box(group, 0.42, 0.1, 0.05, dark, s * 0.6, 0.63, -1.94, false);
      box(group, 0.38, 0.07, 0.02, headMat, s * 0.6, 0.63, -1.962, false); // lens behind the rings: the whole lamp lights up
      box(group, 0.36, 0.022, 0.02, headMat, s * 0.6, 0.574, -1.952, false); // LED running-light strip
      for (const x of [0.5, 0.7]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 6, 20), headMat); ring.position.set(s * x, 0.63, -1.97); group.add(ring); }
      box(group, 0.34, 0.12, 0.04, black, s * 0.56, 0.35, -1.99, false); // air intakes
      box(group, 0.44, 0.09, 0.05, tailMat, s * 0.58, 0.82, 1.95, false); // L-shaped tail lamps
      box(group, 0.1, 0.16, 0.05, tailMat, s * 0.78, 0.74, 1.95, false);
      indicator(s, 0.79, 0.52, -1.86);
      indicator(s, 0.7, 0.64, 1.95);
      box(group, 0.2, 0.11, 0.13, paint, s * 0.93, 1.0, -0.62); // mirrors
      box(group, 0.12, 0.04, 0.06, black, s * 0.84, 0.96, -0.62, false);
      for (const z of [-0.42, 0.45]) box(group, 0.02, 0.5, 0.015, black, s * 0.885, 0.66, z, false);
      box(group, 0.02, 0.03, 0.16, chrome, s * 0.89, 0.82, 0.22, false);
      box(group, 0.48, 0.5, 0.12, seat, s * 0.36, 1.03, 0.52); // front seats
    }
    box(group, 0.62, 0.09, 0.05, black, 0, 0.34, -2.0, false);
    box(group, 1.2, 0.42, 0.14, seat, 0, 1.05, 1.15);
    face(plate, 0.56, 0.13, 0, 0.44, -2.02, Math.PI);
    face(plate, 0.56, 0.13, 0, 0.6, 1.97, 0);
    cockpit(0.36, 0.98, -0.32, 1.4, { trim: '#1b1b1d' });
    driver(0.36, 1.25, 0.28);
    out.eye.set(0.36, 1.29, 0.24);
    fourWheels(0.24);
  }

  if (kind === 'jeep') { // Jeep: seven-slot grille, round lamps, flat bonnet, flared arches, spare wheel on the back
    const paint = mat('#4e6b3a'), roof = mat('#1e1f1d'), steel = mat('#2a2a28'), seat = mat('#2b2925');
    box(group, 1.62, 0.6, 3.66, paint, 0, 0.93, 0.02); // tub
    box(group, 1.56, 0.12, 1.36, paint, 0, 1.28, -1.3); // flat bonnet
    box(group, 1.3, 0.56, 0.06, paint, 0, 0.98, -1.86); // grille panel
    for (let i = 0; i < 7; i++) box(group, 0.065, 0.34, 0.03, dark, -0.39 + i * 0.13, 0.98, -1.9, false); // the seven slots
    for (const s of [-1, 1]) {
      headlamp(s * 0.56, 1.0, -1.9, 0.13);
      cyl(group, 0.155, 0.155, 0.04, chrome, s * 0.56, 1.0, -1.875, 18).rotation.x = Math.PI / 2;
      indicator(s, 0.82, 0.9, -1.88);
      // Black flares over the wheels
      for (const c of [1.25, -1.2]) {
        const f = new THREE.Group(); f.position.x = s * 0.86; group.add(f);
        side([[c + 0.7, 0.66], [c + 0.56, 1.08], [c - 0.56, 1.08], [c - 0.7, 0.66], [c - 0.56, 0.66], [c - 0.44, 0.98], [c + 0.44, 0.98], [c + 0.56, 0.66]], 0.2, roof, 0.02, f);
      }
      box(group, 0.14, 0.06, 1.5, steel, s * 0.86, 0.6, 0); // side steps
      cyl(group, 0.52, 0.52, 1.63, black, 0, 0.46, s < 0 ? -1.25 : 1.2, 24).rotation.z = Math.PI / 2; // wheel arches
      for (const z of [-0.6, 0.15]) box(group, 0.03, 0.08, 0.1, steel, s * 0.82, 1.12, z, false); // door hinges
      box(group, 0.02, 0.5, 0.015, dark, s * 0.815, 0.95, 0.18, false); // door gaps
      box(group, 0.02, 0.5, 0.015, dark, s * 0.815, 0.95, 1.0, false);
      // Hard top: pillars and side glass
      hide.push(box(group, 0.06, 0.66, 0.08, roof, s * 0.77, 1.56, 0.25));
      box(group, 0.06, 0.66, 0.4, roof, s * 0.77, 1.56, 1.62);
      for (const [z, d] of [[-0.18, 0.75], [0.84, 1.0]]) hide.push(box(group, 0.03, 0.5, d, glass, s * 0.79, 1.56, z, false));
      box(group, 0.12, 0.3, 0.05, tailMat, s * 0.72, 1.02, 1.86, false);
      indicator(s, 0.72, 0.8, 1.86);
      box(group, 0.16, 0.12, 0.08, roof, s * 0.92, 1.36, -0.62); // mirrors
      box(group, 0.1, 0.07, 0.07, C.red, s * 0.55, 0.6, -2.1, false); // tow hooks
      box(group, 0.48, 0.5, 0.14, seat, s * 0.36, 1.43, 0.58); // seats
    }
    const screen = box(group, 1.44, 0.6, 0.04, glass, 0, 1.58, -0.66); // upright windscreen
    screen.rotation.x = 0.16;
    hide.push(screen);
    for (const s of [-1, 1]) { const p = box(group, 0.07, 0.66, 0.07, paint, s * 0.74, 1.57, -0.66); p.rotation.x = 0.16; hide.push(p); }
    hide.push(box(group, 1.56, 0.08, 0.1, paint, 0, 1.9, -0.6));
    hide.push(box(group, 1.6, 0.08, 2.38, roof, 0, 1.92, 0.62)); // hard top, off when you drive from inside
    hide.push(box(group, 1.36, 0.46, 0.03, glass, 0, 1.6, 1.84, false)); // rear glass
    box(group, 1.92, 0.2, 0.26, steel, 0, 0.62, -2.04); // steel bumpers
    box(group, 1.78, 0.18, 0.2, steel, 0, 0.62, 1.98);
    const spare = wheel(0.4, 0.26); spare.rotation.y = Math.PI / 2; spare.position.set(0, 1.12, 2.06); group.add(spare);
    face(plate, 0.56, 0.13, 0, 0.78, -2.17, Math.PI);
    face(plate, 0.56, 0.13, 0, 0.8, 2.09, 0);
    box(group, 1.2, 0.36, 0.14, seat, 0, 1.38, 1.25);
    cockpit(0.36, 1.32, -0.3, 1.44, { trim: '#2a2a28' });
    driver(0.36, 1.64, 0.3);
    out.eye.set(0.36, 1.68, 0.26);
    fourWheels(0.36);
  }

  if (kind === 'truck') { // Tipper truck: tall flat-fronted cab, sun visor, roof deflector, big chrome-barred grille
    const paint = mat('#eef1f4'), accent = mat('#1d3f73'), wood = mat(C.green), amber = mat('#ffb21a');
    side([[-2.65, 0.48], [2.3, 0.48], [2.3, 0.72], [-2.65, 0.72]], 1.1, black, 0.03); // frame
    side([[1.22, 0.5], [2.72, 0.5], [2.77, 0.92], [2.76, 2.36], [2.62, 2.62], [1.22, 2.62]], 1.98, paint, 0.06); // cab
    side([[1.3, 2.6], [2.45, 2.6], [2.0, 3.05], [1.3, 3.05]], 1.86, paint, 0.08); // roof deflector
    side([[2.5, 0.4], [2.84, 0.4], [2.84, 0.7], [2.5, 0.7]], 2.0, dark, 0.03); // bumper
    const screen = box(group, 1.78, 0.74, 0.04, glass, 0, 1.98, -2.77);
    hide.push(screen);
    box(group, 2.0, 0.08, 0.34, paint, 0, 2.45, -2.86); // sun visor
    for (let i = 0; i < 4; i++) box(group, 0.16, 0.08, 0.06, amber, -0.6 + i * 0.4, 2.53, -2.92, false); // roof lamps
    box(group, 1.38, 0.8, 0.04, dark, 0, 1.18, -2.79, false); // grille
    for (let i = 0; i < 4; i++) box(group, 1.3, 0.045, 0.03, chrome, 0, 0.88 + i * 0.19, -2.815, false);
    out.crates = [];
    // Load bed with painted sides
    box(group, 2.0, 0.14, 3.72, C.wood, 0, 0.86, 0.78);
    for (const s of [-1, 1]) {
      box(group, 0.08, 1.2, 3.72, wood, s * 0.97, 1.5, 0.78);
      for (let i = 0; i < 5; i++) box(group, 0.05, 1.24, 0.08, C.yellow, s * 1.025, 1.5, -1.02 + i * 0.9);
      face(signTexture('SANJU ANTONY', 7, 1.4, { bg: C.blue }), 3.3, 0.66, s * 1.056, 1.55, 0.78, s * Math.PI / 2);
      hide.push(box(group, 0.03, 0.62, 0.78, glass, s * 0.995, 1.92, -1.85, false)); // door windows
      box(group, 0.02, 0.12, 1.42, accent, s * 1.0, 1.38, -2.0, false); // stripe
      box(group, 0.36, 0.18, 0.05, headMat, s * 0.74, 0.86, -2.79, false); // headlamps
      indicator(s, 0.92, 0.86, -2.78);
      indicator(s, 0.84, 0.62, 2.66);
      box(group, 0.24, 0.16, 0.06, tailMat, s * 0.58, 0.62, 2.66, false);
      const arm = box(group, 0.3, 0.03, 0.03, chrome, s * 1.1, 2.1, -2.5);
      arm.rotation.z = s * 0.2;
      box(group, 0.07, 0.46, 0.22, black, s * 1.24, 1.9, -2.5); // mirrors
      box(group, 0.3, 0.06, 0.4, dark, s * 0.86, 0.62, -1.9); // cab step
    }
    box(group, 1.94, 1.5, 0.08, wood, 0, 1.65, -1.06);
    box(group, 1.94, 1.2, 0.08, wood, 0, 1.5, 2.62);
    face(signTexture('SANJU TRAVELS', 3.9, 1.6, { bg: C.red }), 1.8, 0.8, 0, 1.52, 2.67, 0);
    face(plate, 0.6, 0.14, 0, 0.6, 2.33, 0);
    face(plate, 0.6, 0.14, 0, 0.55, -2.85, Math.PI);
    for (const [x, z, h] of [[-0.45, -0.3, 0.9], [0.42, -0.2, 1.1], [-0.4, 0.8, 1.15], [0.45, 0.95, 0.85], [0, 1.95, 1.0]]) out.crates.push(box(group, 0.82, h, 0.95, '#c08a4e', x, 0.93 + h / 2 + 0.1, z));
    // The load bed tips, and can carry sand instead of the crates
    const bed = out.bed = new THREE.Group(), parts = group.children.filter((m) => m.isMesh && m.position.z > -1.1 && m.position.y > 0.84);
    bed.position.set(0, 0.8, 2.55);
    for (const m of parts) { m.position.sub(bed.position); bed.add(m); }
    group.add(bed);
    out.sand = heap(bed, 1, 1.15, 0, 0.1, -1.77, mat('#e3bd74'));
    out.sand.visible = false;
    cockpit(0.46, 1.76, -2.36, 1.8);
    driver(0.93, 2.18, -1.9); // Sanju, leaning out of the driver's window
    out.eye.set(0.46, 2.1, -1.8);
    fourWheels(0.3);
  }

  if (kind === 'bus') { // Kerala state bus look: red body, yellow belt lines, destination board, twin round headlamps
    const red = mat('#c41e1e'), maroon = mat('#8e1414'), yellow = mat('#ffc61a'), roofW = mat('#ece7dc'), tint = mat('#1b2a33'), seat = mat('#2c4a6e');
    side([[-3.1, 0.42], [3.04, 0.42], [3.14, 0.62], [3.14, 1.3], [3.02, 2.9], [2.78, 3.06], [-2.92, 3.06], [-3.12, 2.88], [-3.14, 0.62]], 2.0, red, 0.06);
    side([[-3.1, 0.42], [3.04, 0.42], [3.14, 0.62], [3.14, 0.7], [-3.14, 0.7], [-3.14, 0.62]], 2.03, maroon, 0.03); // darker skirt
    const windows = side([[-2.98, 1.46], [3.0, 1.46], [2.93, 2.62], [-2.98, 2.62]], 2.03, tint, 0.02);
    hide.push(windows);
    box(group, 1.86, 0.05, 5.9, roofW, 0, 3.08, 0.05); // painted roof
    for (const z of [-1.4, 1.2]) box(group, 0.7, 0.08, 0.7, roofW, 0, 3.14, z); // roof hatches
    for (const s of [-1, 1]) box(group, 0.05, 0.05, 5.7, chrome, s * 0.86, 3.14, 0.1); // roof rails

    // Sides: yellow belt under the windows, a thin line below it and one above the glass; red pillars between panes
    for (const s of [-1, 1]) {
      const x = s * 1.013;
      box(group, 0.02, 0.17, 6.1, yellow, x, 1.33, 0.02, false);
      box(group, 0.02, 0.05, 6.1, yellow, x, 1.13, 0.02, false);
      box(group, 0.02, 0.06, 5.95, yellow, x, 2.7, 0.0, false);
      for (let z = -2.15; z <= 2.95; z += 0.85) if (!(s < 0 && z < -2.2)) hide.push(box(group, 0.03, 1.16, 0.09, red, s * 1.02, 2.04, z, false));
      const name = paintSign('SANJU ANTONY', 1024, 128, '#c41e1e', '#ffc61a');
      face(name, 3.2, 0.4, s * 1.016, 0.92, 0.45, s * Math.PI / 2);
      for (const z of [-2.2, 0.2, 2.6]) box(group, 0.03, 0.06, 0.14, mat('#ff9a1a'), s * 1.02, 0.58, z, false); // side markers
      cyl(group, 0.52, 0.52, 0.03, dark, s * 1.0, spec.r, -1.95, 24).rotation.z = Math.PI / 2; // wheel arches
      cyl(group, 0.52, 0.52, 0.03, dark, s * 1.0, spec.r, 1.75, 24).rotation.z = Math.PI / 2;
      // Rabbit-ear mirrors reaching forward from the roof
      const arm = box(group, 0.04, 0.04, 0.56, chrome, s * 0.93, 2.68, -3.3); arm.rotation.x = 0.45;
      box(group, 0.1, 0.34, 0.18, black, s * 0.95, 2.38, -3.52);
      for (let i = 0; i < 6; i++) box(group, 0.42, 0.55, 0.12, seat, s * 0.6, 1.62, -1.6 + i * 0.75); // seats
    }
    hide.push(box(group, 0.035, 1.9, 0.72, tint, -1.012, 1.5, -2.6, false)); // the door, on the left
    box(group, 0.04, 1.96, 0.05, yellow, -1.02, 1.5, -2.98, false);
    box(group, 0.04, 1.96, 0.05, yellow, -1.02, 1.5, -2.22, false);

    // Front: split windscreen, LED destination board, yellow belt, twin round headlamps in black pods, fog lamps
    const FZ = -3.22; // just in front of the bevelled nose
    for (const s of [-1, 1]) {
      const pane = box(group, 0.9, 1.34, 0.04, tint, s * 0.47, 2.02, FZ + 0.02); pane.rotation.x = 0.075;
      hide.push(pane);
      const wiper = box(group, 0.6, 0.03, 0.03, black, s * 0.42, 1.42, FZ - 0.02, false); wiper.rotation.z = s * 0.25;
    }
    const mid = box(group, 0.07, 1.36, 0.06, red, 0, 2.02, FZ); mid.rotation.x = 0.075;
    box(group, 1.62, 0.3, 0.2, dark, 0, 2.8, -3.18, false);
    face(paintSign('KOTTAYAM', 512, 96, '#111111', '#ffb21a', true), 1.5, 0.24, 0, 2.8, -3.285, Math.PI);
    box(group, 2.04, 0.17, 0.03, yellow, 0, 1.33, FZ, false);
    box(group, 2.04, 0.05, 0.03, yellow, 0, 1.13, FZ, false);
    box(group, 1.0, 0.26, 0.04, dark, 0, 0.86, FZ - 0.02, false); // grille
    for (let i = 0; i < 3; i++) box(group, 0.92, 0.025, 0.02, chrome, 0, 0.78 + i * 0.08, FZ - 0.05, false);
    for (const s of [-1, 1]) {
      box(group, 0.5, 0.28, 0.06, dark, s * 0.73, 0.9, FZ - 0.03, false); // lamp pod
      for (const x of [0.6, 0.86]) {
        cyl(group, 0.115, 0.115, 0.03, chrome, s * x, 0.9, FZ - 0.06, 18).rotation.x = Math.PI / 2; // bezel
        headlamp(s * x, 0.9, FZ - 0.08, 0.09);
      }
      cyl(group, 0.07, 0.07, 0.05, mat('#ffd24a', { emissive: '#ffb21a', emissiveIntensity: 0.25 }), s * 0.7, 0.56, FZ - 0.08, 14).rotation.x = Math.PI / 2; // fog lamps
      indicator(s, 0.9, 1.2, FZ + 0.02);
      box(group, 0.12, 0.07, 0.05, headMat, s * 0.86, 3.0, -3.08, false); // marker lamps on the roof corners
    }
    box(group, 2.0, 0.22, 0.16, dark, 0, 0.5, -3.2);
    face(plate, 0.6, 0.14, 0, 0.66, -3.285, Math.PI);

    // Rear: big window, belt line, tall lamp clusters (tail and brake, indicator, reverse) and a high brake light
    const RZ = 3.22; // just behind the bevelled tail
    box(group, 1.7, 0.8, 0.03, tint, 0, 2.3, RZ - 0.02, false); // rear window
    box(group, 2.04, 0.17, 0.03, yellow, 0, 1.33, RZ, false);
    box(group, 2.04, 0.05, 0.03, yellow, 0, 1.13, RZ, false);
    box(group, 0.9, 0.07, 0.05, tailMat, 0, 2.82, RZ - 0.04, false); // high brake light
    for (const s of [-1, 1]) {
      box(group, 0.3, 0.9, 0.05, dark, s * 0.82, 1.0, RZ, false); // cluster housing
      box(group, 0.24, 0.42, 0.04, tailMat, s * 0.82, 1.05, RZ + 0.03, false); // tail and brake
      indicator(s, 0.82, 1.36, RZ + 0.02);
      box(group, 0.22, 0.1, 0.04, mat('#f4f4f0', { emissive: '#ffffff', emissiveIntensity: 0.08 }), s * 0.82, 0.73, RZ + 0.03, false); // reverse
    }
    face(paintSign('SANJU TRAVELS', 768, 128, '#c41e1e', '#ffc61a'), 1.3, 0.22, 0, 1.62, RZ + 0.02, 0);
    box(group, 2.0, 0.22, 0.16, dark, 0, 0.5, 3.2);
    face(plate, 0.6, 0.14, 0, 0.66, 3.285, 0);
    cockpit(0.48, 1.55, -2.66, 1.8);
    driver(0.48, 1.9, -2.08);
    out.eye.set(0.48, 1.9, -2.1);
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

  if (kind === 'helicopter') { // Light twin helicopter: smooth pod, bubble windscreen, a fan in the tail fin (fenestron)
    const paint = mat('#f4f5f7'), blue = mat('#1f3f8f'), tipC = mat(C.yellow), sky = mat('#4fa3d9');
    side([[-1.35, 0.72], [0.9, 0.6], [1.55, 0.68], [1.9, 0.92], [1.95, 1.12], [1.7, 1.2], [-1.35, 1.22]], 1.4, blue, 0.12); // belly
    side([[-1.36, 1.16], [1.88, 1.1], [1.86, 1.2], [-1.36, 1.26]], 1.43, sky, 0.01); // stripe
    const cabin = side([[0.1, 1.18], [1.72, 1.18], [1.5, 1.6], [1.0, 1.95], [0.1, 2.06]], 1.3, new THREE.MeshLambertMaterial({ color: '#7fb7c6', transparent: true, opacity: 0.5 }), 0.08);
    cabin.castShadow = false;
    hide.push(cabin);
    side([[-1.35, 1.2], [0.14, 1.2], [0.14, 2.07], [-0.55, 2.12], [-1.35, 1.72]], 1.36, paint, 0.1); // cabin and engine bay
    side([[0.6, 2.04], [0.3, 2.22], [-0.9, 2.26], [-1.25, 1.95]], 0.9, paint, 0.06); // engine cowling
    side([[-1.2, 1.25], [-3.5, 1.5], [-3.5, 1.68], [-1.2, 1.76]], 0.36, paint, 0.06); // tail boom
    side([[-3.3, 1.2], [-3.5, 2.4], [-4.0, 2.52], [-4.18, 1.22]], 0.22, blue, 0.03); // fin with the fan duct
    for (const s of [-1, 1]) {
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), dark);
      disc.position.set(s * 0.125, 1.74, 3.78); disc.rotation.y = s * Math.PI / 2; group.add(disc);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 8, 28).rotateY(Math.PI / 2), chrome);
      ring.position.set(s * 0.13, 1.74, 3.78); group.add(ring);
      box(group, 0.04, 0.36, 0.36, blue, s * 0.75, 1.62, 3.0); // stabiliser end plates
      box(group, 0.08, 0.07, 2.7, dark, s * 0.78, 0.05, -0.05); // skids
      box(group, 0.08, 0.07, 0.32, dark, s * 0.78, 0.12, -1.48).rotation.x = 0.5;
      for (const z of [-0.75, 0.7]) box(group, 0.06, 0.74, 0.06, dark, s * 0.66, 0.4, z).rotation.z = s * 0.35;
      hide.push(box(group, 0.02, 0.42, 0.62, glass, s * 0.685, 1.62, 0.5, false)); // cabin door window
      indicator(s, 0.72, 0.9, -1.2);
      box(group, 0.1, 0.1, 0.05, tailMat, s * 0.1, 1.55, 3.52, false);
    }
    box(group, 1.5, 0.06, 0.42, paint, 0, 1.55, 3.0); // horizontal stabiliser
    headlamp(0, 0.82, -1.78, 0.11);
    // Four-blade main rotor on top, the fan in the fin
    const top = new THREE.Group(), tail = new THREE.Group();
    top.position.set(0, 2.5, 0);
    cyl(group, 0.07, 0.09, 0.4, chrome, 0, 2.34, 0);
    cyl(top, 0.18, 0.18, 0.12, dark);
    box(top, 0.2, 0.04, 6.4, dark);
    box(top, 6.4, 0.04, 0.2, dark);
    for (const s of [-1, 1]) { box(top, 0.21, 0.045, 0.4, tipC, 0, 0, s * 3, false); box(top, 0.4, 0.045, 0.21, tipC, s * 3, 0, 0, false); }
    tail.position.set(0, 1.74, 3.78);
    for (let i = 0; i < 4; i++) { const b = box(tail, 0.3, 0.5, 0.06, '#6a6e75', 0, 0, 0, false); b.rotation.x = (i * Math.PI) / 4; }
    group.add(top, tail);
    out.rotors = [top, tail];
    out.disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4a4640', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    out.disc.position.copy(top.position);
    group.add(out.disc);
    cockpit(0.32, 1.28, -1.02, 1.1, { stick: true });
    driver(0.32, 1.66, -0.38);
    out.eye.set(0.32, 1.66, -0.44);
    // A box on a rope, for the airlift
    const sling = out.sling = new THREE.Group();
    cyl(sling, 0.02, 0.02, 1.6, dark, 0, -0.5, 0, 6); box(sling, 0.9, 0.8, 0.9, '#c99a5e', 0, -1.6, 0); box(sling, 0.94, 0.14, 0.94, C.red, 0, -1.6, 0, false);
    sling.position.y = 0.6; sling.visible = false;
    group.add(sling);
  }

  buildMachine(kind, { group, out, spec, C, mat, box, cyl, side, addWheel, indicator, headlamp, face, driver, cockpit, signTexture, plate, black, dark, chrome, tailMat });

  // A halo in front of every headlamp and tail lamp, so lights and brakes read from a distance and at night
  if (lampGlow) {
    const lamps = [];
    group.traverse((m) => { if (m.isMesh && (m.material === headMat || m.material === tailMat)) lamps.push(m); });
    for (const m of lamps) {
      const head = m.material === headMat;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      const size = THREE.MathUtils.clamp(m.geometry.boundingSphere.radius * 5, 0.35, 1.1);
      const dz = Math.sign(m.position.z || (head ? -1 : 1)) * 0.1;
      const g = lampGlow(m.parent, head ? 'head' : 'tail', m.position.x, m.position.y, m.position.z + dz, size);
      if (head) hide.push(g);
    }
    // A soft beam of light from the frontmost headlamp on each side (or the single centre lamp)
    if (lampBeam) {
      const front = {};
      for (const m of lamps) {
        if (m.material !== headMat || m.parent !== group || m.position.z > 0 || m.position.y > 1.5) continue; // not roof marker lamps
        const k = Math.abs(m.position.x) < 0.12 ? 0 : Math.sign(m.position.x);
        if (!front[k] || m.position.z < front[k].position.z) front[k] = m;
      }
      const sides = front[-1] && front[1] ? [front[-1], front[1]] : Object.values(front).slice(0, 1);
      for (const m of sides) hide.push(lampBeam(group, m.position.x, m.position.y, m.position.z - 0.05));
    }
  }
  return out;
}

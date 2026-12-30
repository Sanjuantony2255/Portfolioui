/*
 * The building-site machines of World mode: backhoe loader, excavator and road roller. vehicles.js calls
 * buildMachine() with its own drawing helpers. Models look -z; y = 0 is the road.
 *
 * Each one returns work(name, p): the pose for a job (activities.js), with p from 0 to 1. work() alone is the rest pose.
 */
import * as THREE from 'three';
import { heap } from './extras.js';
import { pbr } from './look.js';

const { smoothstep } = THREE.MathUtils;
/* Value at p along [[p, value], ...], easing between the points */
const key = (p, pts) => {
  if (p <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (p <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * smoothstep(p, pts[i - 1][0], pts[i][0]);
  return pts[pts.length - 1][1];
};
const both = [-1, 1];

export function buildMachine(kind, { group, out, spec, C, mat, box, cyl, side, addWheel, indicator, headlamp, face, driver, cockpit, signTexture, plate, black, dark, chrome, tailMat }) {
  const yellow = mat('#ffb511'), steel = mat('#8d979c'), glass = () => pbr({ color: '#9fd3de', transparent: true, opacity: 0.4, depthWrite: false });
  const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const rod = (parent, a, b, w, m) => { // a square bar from a to b, both [y, z] at x
    const [x, y0, z0] = a, [, y1, z1] = b, l = Math.hypot(y1 - y0, z1 - z0), r = box(parent, w, w, l, m, x, (y0 + y1) / 2, (z0 + z1) / 2);
    r.rotation.x = Math.atan2(y0 - y1, z1 - z0);
    return r;
  };
  /* Wheels larger than the physics wheel stand on the same ground */
  const bigWheel = (x, on, r, w, tyre) => { addWheel(x, on, r, w, tyre); const h = out.wheels[out.wheels.length - 1]; h.spin.position.y = r - spec.r; };
  /* A driver's cab: posts, glass, roof */
  const cab = (x, z, w, d, y0, h, parent = group) => {
    const g = box(parent, w - 0.06, h, d - 0.06, glass(), x, y0 + h / 2, z, false);
    out.hide.push(g);
    for (const s of both) for (const e of both) box(parent, 0.08, h, 0.08, black, x + s * (w / 2 - 0.04), y0 + h / 2, z + e * (d / 2 - 0.04));
    box(parent, w + 0.14, 0.12, d + 0.16, yellow, x, y0 + h + 0.05, z);
    cyl(parent, 0.09, 0.1, 0.16, '#ff7a1a', x + w * 0.3, y0 + h + 0.18, z + d * 0.3, 12);
  };
  /* An open bucket, its mouth towards -z, hung from its top edge. Returns the sand in it. */
  const bucket = (parent, w, h, d, m) => {
    box(parent, w, h, 0.08, m, 0, -h / 2, 0.02); box(parent, w, 0.08, d, m, 0, -h, -d / 2);
    for (const s of both) side([[0, 0], [0, -h], [d, -h], [d * 0.9, -h + 0.12]], 0.07, m, 0.01, parent).position.x = s * (w / 2);
    const teeth = Math.round(w / 0.24);
    for (let i = 0; i < teeth; i++) box(parent, 0.09, 0.07, 0.18, steel, (i - (teeth - 1) / 2) * (w / teeth), -h, -d - 0.05, false);
    const sand = heap(parent, w * 0.44, h * 0.6, 0, -h + 0.05, -d * 0.45, mat('#e3bd74'));
    sand.scale.z *= d / w;
    sand.visible = false;
    return sand;
  };

  if (kind === 'backhoe') {
    side([[-1.75, 0.42], [1.55, 0.42], [1.55, 0.72], [-1.75, 0.72]], 0.95, black, 0.03);
    side([[0.35, 0.72], [1.55, 0.72], [1.62, 1.14], [1.48, 1.3], [0.35, 1.4]], 0.9, yellow, 0.05);
    box(group, 0.7, 0.4, 0.05, black, 0, 0.98, -1.61, false);
    for (let i = 0; i < 4; i++) box(group, 0.6, 0.03, 0.03, chrome, 0, 0.85 + i * 0.09, -1.64, false);
    cyl(group, 0.045, 0.045, 0.7, dark, 0.28, 1.65, -1.05, 8);
    side([[-1.0, 0.72], [0.36, 0.72], [0.36, 1.12], [-1.0, 1.12]], 1.25, yellow, 0.04);
    cab(0, 0.32, 1.26, 1.36, 1.1, 1.2);
    for (const s of both) {
      side([[-1.72, 0.95], [-1.45, 1.28], [-0.65, 1.28], [-0.4, 0.95]], 0.42, yellow, 0.03).position.x = s * 0.78; // mudguards
      headlamp(s * 0.36, 1.2, -1.58, 0.09); indicator(s, 0.42, 1.02, -1.6); indicator(s, 0.6, 0.98, 1.72);
      box(group, 0.16, 0.12, 0.05, tailMat, s * 0.38, 0.86, 1.76, false);
      face(signTexture('SANJU', 2.2, 0.8, { bg: C.ink, a: C.ink, b: C.ink, fg: C.yellow }), 0.82, 0.3, s * 0.462, 1.05, -0.95, s * Math.PI / 2);
    }
    // Front loader
    const arm = pivot(group, 0, 1.2, -0.25);
    for (const s of both) { rod(arm, [s * 0.62, 0, 0], [0, -0.12, -1.15], 0.13, yellow); rod(arm, [s * 0.62, -0.12, -1.12], [0, -0.62, -1.75], 0.13, yellow); rod(arm, [s * 0.52, -0.25, 0.05], [0, -0.32, -1.3], 0.07, chrome); }
    box(arm, 1.3, 0.1, 0.1, black, 0, -0.4, -1.5);
    const front = pivot(arm, 0, -0.5, -1.8), sand = bucket(front, 1.95, 0.55, 0.7, yellow);
    // The digging arm at the back, folded
    const back = pivot(group, 0, 0.95, 1.7);
    box(back, 0.9, 0.4, 0.2, black, 0, -0.12, 0);
    rod(back, [0, 0, 0.05], [0, 1.65, 0.35], 0.2, yellow); rod(back, [0, 1.65, 0.35], [0, 0.35, 0.95], 0.16, yellow); rod(back, [0.14, 0.4, 0.2], [0, 1.4, 0.45], 0.06, chrome);
    const claw = pivot(back, 0, 0.42, 0.9); claw.rotation.y = Math.PI; bucket(claw, 0.5, 0.42, 0.42, steel);
    for (const s of both) { rod(back, [s * 0.62, -0.2, 0.05], [0, 0.55, 0.12], 0.11, black); box(back, 0.3, 0.06, 0.3, steel, s * 0.62, -0.25, 0.05); }
    cockpit(0, 1.62, -0.08, 0.95);
    driver(0, 1.98, 0.36);
    out.eye.set(0, 2.0, 0.28);
    bigWheel(-0.7, [0], 0.42, 0.3); bigWheel(0.7, [1], 0.42, 0.3);
    bigWheel(-0.78, [2], 0.6, 0.4); bigWheel(0.78, [3], 0.6, 0.4);
    let full = false;
    out.work = (name, p = 0) => {
      let lift = full ? 0.34 : 0.12, curl = full ? 0.5 : 0.1;
      if (name === 'scoop') { lift = key(p, [[0, 0.12], [0.25, 0], [0.6, 0.02], [1, 0.34]]); curl = key(p, [[0, 0.1], [0.25, -0.05], [0.6, 0.6], [1, 0.5]]); full = p > 0.45; }
      if (name === 'dump') { lift = key(p, [[0, 0.34], [0.4, 1], [0.75, 1], [1, 0.12]]); curl = key(p, [[0, 0.5], [0.4, 0.3], [0.6, -0.95], [0.75, -0.95], [1, 0.1]]); full = p < 0.55; }
      if (name === 'empty') { full = false; lift = 0.12; curl = 0.1; }
      arm.rotation.x = lift; front.rotation.x = curl - lift;
      sand.visible = full;
    };
  }

  if (kind === 'excavator') {
    for (const s of both) {
      side([[-1.62, 0.3], [-1.3, 0], [1.3, 0], [1.62, 0.3], [1.62, 0.52], [1.3, 0.82], [-1.3, 0.82], [-1.62, 0.52]], 0.5, dark, 0.03).position.x = s * 0.86;
      for (let i = 0; i < 11; i++) for (const y of [0.835, -0.01]) box(group, 0.54, 0.05, 0.12, black, s * 0.86, y, -1.3 + i * 0.26, false);
      box(group, 0.06, 0.3, 2.3, yellow, s * 1.12, 0.42, 0, false);
      for (const z of [-0.5, 0, 0.5]) cyl(group, 0.13, 0.13, 0.08, steel, s * 1.14, 0.28, z, 12).rotation.z = Math.PI / 2;
    }
    box(group, 1.4, 0.4, 1.7, black, 0, 0.5, 0);
    cyl(group, 0.6, 0.66, 0.2, steel, 0, 0.9, 0, 22);
    // Everything from here on turns with the cab
    const first = group.children.length, top = new THREE.Group();
    box(group, 2.0, 0.18, 2.5, black, 0, 1.07, 0.15);
    side([[-1.42, 1.16], [-0.15, 1.16], [-0.15, 1.95], [-1.2, 1.95], [-1.42, 1.7]], 1.95, yellow, 0.06);
    side([[-1.62, 1.1], [-1.38, 1.1], [-1.38, 1.8], [-1.62, 1.6]], 1.9, black, 0.04); // counterweight
    cyl(group, 0.06, 0.06, 0.5, dark, 0.55, 2.15, 0.75, 8);
    for (let i = 0; i < 4; i++) box(group, 0.03, 0.04, 0.8, black, 0.99, 1.35 + i * 0.13, 0.75, false);
    for (const s of both) face(signTexture('SANJU', 2.4, 0.8, { bg: C.ink, a: C.ink, b: C.ink, fg: C.yellow }), 1.0, 0.33, s * 0.985, 1.55, 0.62, s * Math.PI / 2);
    cab(-0.52, -0.55, 0.92, 1.25, 1.16, 1.4);
    const boom = pivot(group, 0.42, 1.35, -0.35);
    side([[-0.12, -0.12], [1.5, 1.3], [2.95, 0.95], [3.0, 1.22], [1.42, 1.68], [-0.15, 0.22]], 0.3, yellow, 0.04, boom);
    for (const s of both) rod(boom, [s * 0.2, -0.1, -0.6], [0, 0.95, -1.35], 0.09, chrome);
    rod(boom, [0, 1.75, -1.3], [0, 1.55, -2.7], 0.1, chrome);
    const stick = pivot(boom, 0, 1.1, -2.9);
    side([[-0.14, 0.42], [0.14, 0.42], [0.11, -1.6], [-0.1, -1.6]], 0.24, yellow, 0.03, stick);
    const claw = pivot(stick, 0, -1.55, 0), sand = bucket(claw, 0.9, 0.6, 0.62, steel);
    headlamp(0.42, 1.3, -1.15, 0.09);
    for (const s of both) { box(group, 0.2, 0.12, 0.05, tailMat, s * 0.7, 1.45, 1.64, false); indicator(s, 0.88, 1.22, -1.08); indicator(s, 0.9, 1.25, 1.62); }
    cockpit(-0.52, 1.8, -0.75, 0.7);
    driver(-0.52, 2.12, -0.42);
    top.add(...group.children.slice(first));
    group.add(top);
    out.eye.set(-0.52, 2.16, -0.5);
    for (const [x, on] of [[-0.86, 0], [0.86, 1], [-0.86, 2], [0.86, 3]]) { addWheel(x, [on], 0.31, 0.53); out.wheels[out.wheels.length - 1].front = false; }
    let swing = 0;
    out.work = (name, p = 0) => {
      const dig = name === 'dig';
      swing = dig ? key(p, [[0, 0], [0.58, 0], [0.78, 1], [0.88, 1], [1, 0]]) : 0;
      boom.rotation.x = dig ? key(p, [[0, 0], [0.25, -0.42], [0.45, -0.4], [0.6, 0.08], [1, 0]]) : 0;
      stick.rotation.x = dig ? key(p, [[0, -0.55], [0.25, 0.35], [0.45, -0.35], [0.6, -0.2], [0.8, 0.2], [0.88, 0.2], [1, -0.55]]) : -0.55;
      claw.rotation.x = dig ? key(p, [[0, 0.6], [0.25, -0.2], [0.45, 0.8], [0.76, 0.6], [0.86, -1.2], [1, 0.6]]) : 0.6;
      top.rotation.y = swing;
      sand.visible = dig && p > 0.36 && p < 0.84;
    };
  }

  if (kind === 'roller') {
    side([[-1.7, 0.6], [0.55, 0.6], [0.55, 1.05], [-0.35, 1.12], [-1.7, 1.45], [-1.82, 1.1]], 1.15, yellow, 0.06);
    box(group, 1.0, 0.45, 0.05, black, 0, 1.05, 1.84, false);
    for (const s of both) { // the frame that holds the drum
      rod(group, [s * 0.98, 0.72, 0.1], [0, 0.72, -1.35], 0.16, yellow);
      box(group, 0.14, 0.3, 0.3, black, s * 0.98, 0.66, -1.35);
      headlamp(s * 0.42, 1.18, -0.5, 0.09); indicator(s, 0.5, 0.95, -0.62); indicator(s, 0.52, 1.0, 1.86);
      box(group, 0.2, 0.12, 0.05, tailMat, s * 0.4, 1.32, 1.8, false);
      for (const z of [-0.42, 1.0]) box(group, 0.07, 1.35, 0.07, black, s * 0.56, 1.75, z);
      face(signTexture('SANJU', 2.2, 0.8, { bg: C.ink, a: C.ink, b: C.ink, fg: C.yellow }), 0.9, 0.32, s * 0.592, 0.86, 1.1, s * Math.PI / 2);
    }
    box(group, 2.1, 0.16, 0.18, yellow, 0, 0.72, 0.12);
    box(group, 1.35, 0.1, 1.75, yellow, 0, 2.46, 0.29);
    cyl(group, 0.09, 0.1, 0.16, '#ff7a1a', 0.4, 2.58, 0.9, 12);
    box(group, 0.5, 0.12, 0.45, dark, 0, 1.24, 0.5); box(group, 0.5, 0.45, 0.1, dark, 0, 1.48, 0.74);
    face(plate, 0.6, 0.14, 0, 0.78, 1.872, 0);
    cockpit(0, 1.65, -0.02, 0.9);
    driver(0, 1.98, 0.42);
    out.eye.set(0, 2.02, 0.3);
    bigWheel(0, [0, 1], 0.64, 1.72, (r, w) => { // the steel drum
      const g = new THREE.Group();
      cyl(g, r, r, w, steel, 0, 0, 0, 30).rotation.z = Math.PI / 2;
      for (const s of both) { cyl(g, r * 0.8, r * 0.8, 0.02, black, s * (w / 2 + 0.005), 0, 0, 24).rotation.z = Math.PI / 2; box(g, 0.03, r * 1.5, 0.14, yellow, s * (w / 2 + 0.02), 0, 0, false); box(g, 0.03, 0.14, r * 1.5, yellow, s * (w / 2 + 0.02), 0, 0, false); }
      return g;
    });
    bigWheel(-0.62, [2], 0.6, 0.42); bigWheel(0.62, [3], 0.6, 0.42);
  }
  out.work?.();
}

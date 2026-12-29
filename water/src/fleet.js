/*
 * The bigger craft of Water mode: water metro, ship, seaplane and aircraft carrier. Drawn in code the first
 * time one is picked. boats.js passes in its own helpers. Models look north (-z); y = 0 is the waterline.
 */
import * as THREE from 'three';
import { C } from './kit.js';

export function buildBig(kind, { g, sea, hull, person, lamp }) {
  const { mat, box, cyl, signTexture, lampMat, newCanvas, toTexture, fitText } = sea;
  const white = '#f4f6f2', dark = '#23303a', steel = '#8c98a0', glass = mat('#2b4756');
  // Side profile as [forward, up] points, extruded across the width
  const side = (pts, w, paint, bevel = 0.05, x = 0) => {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }).translate(0, 0, -(w - bevel * 2) / 2).rotateY(Math.PI / 2), paint.isMaterial ? paint : mat(paint));
    m.position.x = x;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const board = (text, w, h, x, y, z, ry, opts) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: signTexture(text, w, h, opts) }));
    m.position.set(x, y, z); m.rotation.y = ry;
    g.add(m);
  };
  const rail = (x0, z0, x1, z1, y, paint = white) => {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), n = Math.max(1, Math.round(len / 1.1));
    for (const h of [0.35, 0.7]) box(g, 0.05, 0.05, len, paint, (x0 + x1) / 2, y + h, (z0 + z1) / 2, false).rotation.y = Math.atan2(dx, dz);
    for (let i = 0; i <= n; i++) box(g, 0.05, 0.72, 0.05, paint, x0 + (dx * i) / n, y + 0.36, z0 + (dz * i) / n, false);
  };
  const both = [-1, 1];

  if (kind === 'metro') {
    const teal = '#12a3a0', clear = new THREE.MeshLambertMaterial({ color: '#a9dfe6', transparent: true, opacity: 0.42, depthWrite: false });
    for (const s of both) hull({ L: 14.6, W: 1.35, H: 0.8, D: 0.45, paint: white, rim: teal, rise: 0.2, blunt: 0.75, sharp: 0.4, x: s * 1.5, deck: false });
    box(g, 4.3, 0.2, 13, '#d3dedd', 0, 0.92, 0.3);
    side([[-5, 1], [4.3, 1], [4.7, 1.62], [-5, 1.62]], 4.1, teal);
    side([[-4.95, 1.62], [4.68, 1.62], [3.9, 2.75], [-4.95, 2.75]], 3.96, clear, 0.02).castShadow = false;
    side([[-5.3, 2.75], [4.5, 2.75], [4.1, 3.0], [-5.1, 3.04]], 4.3, white, 0.06);
    for (let i = 0; i < 3; i++) box(g, 2.9, 0.06, 2.3, '#1c3f78', 0, 3.1, -2.3 + i * 2.6, false); // solar roof
    for (const s of both) {
      for (let i = 0; i < 7; i++) box(g, 0.07, 1.14, 0.14, white, s * 1.99, 2.18, -3.6 + i * 1.42, false);
      board('WATER METRO', 5.2, 0.52, s * 2.062, 1.31, 0.4, s * Math.PI / 2, { bg: teal, a: white, b: teal });
      rail(s * 2.02, -6, s * 2.02, -4.75, 1.02); rail(s * 2.02, 5.4, s * 2.02, 6.7, 1.02);
      lamp(s * 1.5, 1.05, -6.7);
      for (let i = 0; i < 5; i++) box(g, 1.0, 0.7, 0.5, C.blue, s * 1.2, 1.6, -2.4 + i * 1.5, false); // seats
    }
    rail(-2.02, -6, 2.02, -6, 1.02);
    board('SANJU ANTONY', 2.9, 0.5, 0, 1.31, 5.062, 0, { bg: C.green });
    for (const [x, z, c] of [[-1.2, -0.9, C.red], [1.2, 0.6, '#8a3f6b'], [-1.2, 2.1, C.yellow]]) person(x, 1.95, z, c);
    person(0, 1.02, -5.2, C.blue, { stand: true });
    cyl(g, 0.04, 0.05, 1, dark, 0, 3.5, 3.6, 8);
  } else if (kind === 'ship') {
    hull({ L: 20, W: 5, H: 2.1, D: 0.6, paint: '#17406b', rim: white, rise: 0.9, blunt: 0.62, sharp: 0.42, floor: 1.98 });
    side([[-7.2, 2], [4.4, 2], [4.0, 3.2], [-7.0, 3.2]], 4.1, white);
    side([[-6.2, 3.2], [3.2, 3.2], [2.8, 4.3], [-6.0, 4.3]], 3.5, white);
    side([[0.2, 4.3], [2.2, 4.3], [2.5, 5.25], [0.2, 5.25]], 3.8, white);
    side([[2.1, 4.62], [2.42, 4.62], [2.54, 5.05], [2.1, 5.05]], 3.4, glass, 0.02);
    for (const s of both) {
      box(g, 0.04, 0.42, 1.5, glass, s * 1.91, 4.82, -1.2, false);
      for (let i = 0; i < 9; i++) box(g, 0.05, 0.42, 0.62, lampMat, s * 2.055, 2.62, -3.2 + i * 1.18, false);
      for (let i = 0; i < 7; i++) box(g, 0.05, 0.42, 0.62, lampMat, s * 1.755, 3.76, -2.1 + i * 1.18, false);
      for (let i = 0; i < 3; i++) { // lifeboats
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 8), mat('#f07a26')); b.scale.set(0.8, 0.72, 1.9); b.position.set(s * 2.05, 3.5, -0.6 + i * 1.8); b.castShadow = true; g.add(b);
      }
      board('SANJU ANTONY', 4.4, 0.72, s * 2.53, 1.5, 0.2, s * Math.PI / 2, { bg: '#17406b', a: '#17406b', b: '#17406b' });
      rail(s * 1.5, -8.2, s * 2.3, -5.6, 2.02);
      rail(s * 1.95, 7.6, s * 1.55, 9.4, 2.02);
    }
    rail(-1.55, 9.4, 1.55, 9.4, 2.02);
    for (const [y, r, h, c] of [[5.1, 0.72, 1.6, C.red], [5.55, 0.735, 0.34, C.yellow], [6.0, 0.7, 0.22, dark]]) { const f = cyl(g, r * 0.94, r, h, c, 0, y, 2.4 + (y - 5.1) * 0.18, 22); f.rotation.x = 0.18; }
    box(g, 2, 0.06, 1.5, '#4cc3dd', 0, 4.35, 4.9, false); // pool
    cyl(g, 0.05, 0.08, 2.2, white, 0, 6.3, -0.9, 8); box(g, 1.3, 0.06, 0.06, white, 0, 6.7, -0.9, false);
    const tip = new THREE.Vector3(0, 7.4, -0.9), flags = [C.red, C.yellow, '#19a37a', C.cream];
    for (const end of [new THREE.Vector3(0, 3.1, -9.6), new THREE.Vector3(0, 2.8, 9.4)]) for (let i = 1; i < 12; i++) { const p = tip.clone().lerp(end, i / 12); p.y -= Math.sin((i / 12) * Math.PI) * 0.5; box(g, 0.03, 0.3, 0.34, flags[i % 4], p.x, p.y, p.z, false); }
    person(0, 2.02, -7.4, C.blue, { stand: true });
    g.userData.eye.x = 0.9; // the helm view looks past the mast, not into it
    lamp(0, 5.5, -1.9); lamp(0, 3.05, -9.7);
  } else if (kind === 'seaplane') {
    const taper = (m) => { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setX(i, p.getX(i) * (z > 0.9 ? 1 - 0.78 * Math.min(1, (z - 0.9) / 3.2) : z < -1.7 ? 1 - 0.3 * Math.min(1, (-1.7 - z) / 1.3) : 1)); } m.geometry.computeVertexNormals(); return m; };
    for (const s of both) {
      hull({ L: 6.6, W: 0.85, H: 0.3, D: 0.32, paint: C.cream, rim: C.red, rise: 0.22, blunt: 0.2, sharp: 0.35, x: s * 1.3, deck: false });
      box(g, 0.6, 0.05, 4.4, C.cream, s * 1.3, 0.3, 0.1, false);
      for (const z of [-1.4, 1.2]) box(g, 0.09, 1.5, 0.14, steel, s * 0.92, 0.95, z).rotation.z = s * 0.52;
      const strut = box(g, 0.08, 2.5, 0.14, C.red, s * 1.42, 2.45, 0); strut.rotation.z = -s * 0.93;
      box(g, 0.9, 0.17, 1.62, C.red, s * 4.9, 3.28, 0);
      lamp(s * 5.36, 3.28, -0.4);
      board('SANJU', 1.7, 0.42, s * 0.665, 1.98, 0.35, s * Math.PI / 2, { bg: C.red, a: C.red, b: C.red });
    }
    box(g, 2.6, 0.08, 0.12, steel, 0, 0.42, -1.5); box(g, 2.6, 0.08, 0.12, steel, 0, 0.42, 1.3);
    taper(side([[-4.2, 2.18], [-1.6, 1.5], [0.4, 1.38], [2.5, 1.5], [2.95, 1.75], [2.98, 2.15], [2.7, 2.42], [1.6, 2.56], [-1.4, 2.58], [-4.2, 2.5]], 1.3, C.yellow, 0.08));
    taper(side([[-4.1, 2.26], [-1.5, 1.98], [2.96, 1.8], [2.97, 1.92], [-1.5, 2.1], [-4.1, 2.36]], 1.33, C.red, 0.01));
    side([[1.85, 2.5], [1.15, 3.22], [-1.1, 3.22], [-1.9, 2.5]], 1.14, new THREE.MeshLambertMaterial({ color: '#9fd3de', transparent: true, opacity: 0.42, depthWrite: false }), 0.02).castShadow = false;
    box(g, 9, 0.16, 1.6, C.cream, 0, 3.28, 0); box(g, 9, 0.165, 0.18, C.red, 0, 3.28, 0.5, false);
    box(g, 3.5, 0.09, 0.85, C.cream, 0, 2.46, 3.85);
    side([[-3.2, 2.45], [-4.0, 3.75], [-4.4, 3.75], [-4.35, 2.3]], 0.1, C.red, 0.02);
    person(0, 1.98, -0.72, C.blue);
    const prop = new THREE.Group();
    prop.position.set(0, 1.95, -3.14); prop.userData.live = true;
    prop.add(new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 16).rotateX(-Math.PI / 2), mat(C.red)));
    box(prop, 0.15, 2.1, 0.05, dark, 0, 0, 0, false);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 28), new THREE.MeshBasicMaterial({ color: '#4a4640', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    prop.add(disc);
    g.add(prop);
    return { prop };
  } else { // aircraft carrier
    const grey = '#8b979e', deckC = '#4c565d', y = 2.75;
    hull({ L: 23.6, W: 6, H: 2.2, D: 0.6, paint: grey, rim: '#66737b', rise: 0.35, blunt: 0.82, sharp: 0.5, deck: false });
    // Flight deck from above, as [x, forward]
    const plan = new THREE.Shape([[-2.4, 12.2], [2.6, 12.2], [3.7, 8], [3.7, -11.6], [-3.1, -11.6], [-4.6, -7.4], [-4.6, 2.6], [-3.1, 7]].map(([a, b]) => new THREE.Vector2(a, b)));
    const deck = new THREE.Mesh(new THREE.ExtrudeGeometry(plan, { depth: 0.36, bevelEnabled: false }).rotateX(-Math.PI / 2), [mat(deckC), mat(grey)]);
    deck.position.y = y - 0.36; deck.castShadow = deck.receiveShadow = true; g.add(deck);
    box(g, 5.4, 0.5, 19, '#6d7a82', 0, 2.25, 0.6, false);
    side([[7.8, y - 0.02], [12.5, y - 0.02], [12.5, y + 0.95], [10.6, y + 0.36]], 4.6, deckC, 0.02, 0.1); // ski-jump
    for (let i = 0; i < 9; i++) box(g, 0.16, 0.02, 1.1, white, 0.9, y + 0.012, -6.6 + i * 1.95, false);
    const strip = new THREE.Group(); // the angled landing strip
    strip.position.set(-1.9, y + 0.014, 2.4); strip.rotation.y = 0.13;
    for (const s of both) box(strip, 0.12, 0.02, 15, white, s * 1.35, 0, 0, false);
    for (let i = 0; i < 7; i++) box(strip, 0.12, 0.02, 1.1, C.yellow, 0, 0, -6 + i * 2, false);
    for (let i = 0; i < 3; i++) box(strip, 2.6, 0.02, 0.07, dark, 0, 0.005, 3 + i * 0.9, false);
    g.add(strip);
    // Tower on the right
    box(g, 1.4, 1.5, 4.4, grey, 2.9, y + 0.75, 1.2); box(g, 1.25, 1.1, 3, grey, 2.9, y + 2.0, 0.9); box(g, 1.5, 0.5, 1.9, grey, 2.9, y + 2.75, 0.5);
    box(g, 1.52, 0.26, 1.92, glass, 2.9, y + 2.8, 0.49, false); box(g, 1.28, 0.26, 2.4, lampMat, 2.9, y + 2.1, 0.8, false);
    cyl(g, 0.32, 0.4, 0.9, dark, 2.9, y + 2.9, 2.2, 14);
    cyl(g, 0.07, 0.12, 2.2, steel, 2.9, y + 4, 0.6, 8); box(g, 1.5, 0.42, 0.1, steel, 2.9, y + 4.2, 0.6); box(g, 0.9, 0.08, 0.08, steel, 2.9, y + 4.8, 0.6, false);
    const jet = (x, z, a) => {
      const j = new THREE.Group(), p = mat('#c4ced4'), b = mat('#5f7f99');
      cyl(j, 0.2, 0.24, 1.9, p, 0, 0.42, 0.1, 12).rotation.x = -Math.PI / 2;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.8, 12).rotateX(-Math.PI / 2), b); nose.position.set(0, 0.42, -1.25); nose.castShadow = true; j.add(nose);
      const can = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), glass); can.scale.set(0.8, 0.8, 2); can.position.set(0, 0.6, -0.6); j.add(can);
      const wing = new THREE.Shape([[0, 0.75], [1.15, -0.65], [1.15, -0.85], [-1.15, -0.85], [-1.15, -0.65]].map(([q, r]) => new THREE.Vector2(q, r)));
      const w = new THREE.Mesh(new THREE.ExtrudeGeometry(wing, { depth: 0.05, bevelEnabled: false }).rotateX(-Math.PI / 2), p); w.position.y = 0.4; w.castShadow = true; j.add(w);
      for (const s of both) box(j, 0.05, 0.55, 0.45, b, s * 0.24, 0.78, 0.85).rotation.z = -s * 0.25;
      for (const [u, v] of [[0, -0.8], [-0.4, 0.4], [0.4, 0.4]]) box(j, 0.07, 0.3, 0.12, dark, u, 0.15, v, false);
      j.position.set(x, y, z); j.rotation.y = a;
      g.add(j);
    };
    jet(2.4, -4.6, 0.7); jet(2.5, -2.4, 0.7); jet(2.3, 6.4, 0.6); jet(2.3, 8.7, 0.6); jet(0.1, -8.6, 0);
    // His name along the deck
    const [c, q] = newCanvas(1024, 160);
    q.fillStyle = '#fff'; fitText(q, 'SANJU ANTONY', 512, 80, 1000, 150, 140);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.3).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new THREE.MeshLambertMaterial({ map: toTexture(c), transparent: true, depthWrite: false }));
    name.position.set(-3.75, y + 0.02, -0.6); g.add(name);
    for (const s of both) board('SANJU ANTONY', 4.6, 0.7, s * 3.04, 1.45, 1, s * Math.PI / 2, { bg: '#5f6c74', a: '#5f6c74', b: '#5f6c74' });
    person(-1.5, y, -6.4, C.blue, { stand: true, cap: '#f07a26' });
    lamp(2.9, y + 5.2, 0.6); lamp(0, 2.3, -12);
  }
  return {};
}

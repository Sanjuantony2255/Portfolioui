/*
 * Shared by World and Water mode: bake() makes a model cheap to draw, makeRiderTag() is the
 * "Sanju travels by ..." name board that rides above whatever he is in.
 */
import * as THREE from 'three';

/*
 * Joins the parts of a rigid group that share a material into one mesh each. It looks the same but takes
 * far fewer draw calls, which is what slows phones down. Children marked userData.live are left alone.
 */
export function bake(group) {
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert(), m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3();
  const sets = new Map(), old = [];
  let several = false;
  const collect = (o) => {
    for (const c of o.children) {
      if (c.userData.live || !c.visible) continue;
      if (c.isMesh && !c.isInstancedMesh) {
        const many = Array.isArray(c.material), src = c.geometry, all = (src.index || src.attributes.position).count;
        several ||= many;
        for (const { start, count, materialIndex } of many ? src.groups : [{ start: 0, count: all }]) {
          const mat = many ? c.material[materialIndex] : c.material, key = `${mat.id}|${c.castShadow}|${c.receiveShadow}`;
          let lo = Infinity, hi = -1; // the corners this part uses
          if (src.index && many) { const ix = src.index.array; for (let i = start; i < start + count; i++) { if (ix[i] < lo) lo = ix[i]; if (ix[i] > hi) hi = ix[i]; } } else if (src.index) { lo = 0; hi = src.attributes.position.count - 1; } else { lo = start; hi = start + count - 1; }
          let set = sets.get(key);
          if (!set) sets.set(key, set = { mat, like: c, parts: [], corners: 0, points: 0 });
          set.parts.push({ c, src, start, count, lo, hi });
          set.corners += count; set.points += hi - lo + 1;
        }
        old.push(c);
      }
      collect(c);
    }
  };
  collect(group);
  if (old.length < 2 && !several) return group;
  const made = [];
  for (const { mat, like, parts, corners, points } of sets.values()) {
    const P = new Float32Array(points * 3), N = new Float32Array(points * 3), T = new Float32Array(points * 2), I = new (points > 65535 ? Uint32Array : Uint16Array)(corners);
    let v = 0, k = 0;
    for (const { c, src, start, count, lo, hi } of parts) {
      const e = m4.multiplyMatrices(toGroup, c.matrixWorld).elements, q = n3.getNormalMatrix(m4).elements;
      const p = src.attributes.position.array, n = src.attributes.normal.array, t = src.attributes.uv?.array, ix = src.index?.array;
      for (let i = start; i < start + count; i++) I[k++] = (ix ? ix[i] : i) - lo + v;
      for (let i = lo; i <= hi; i++, v++) {
        const a = i * 3, b = v * 3, x = p[a], y = p[a + 1], z = p[a + 2], nx = n[a], ny = n[a + 1], nz = n[a + 2];
        P[b] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[b + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[b + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const rx = q[0] * nx + q[3] * ny + q[6] * nz, ry = q[1] * nx + q[4] * ny + q[7] * nz, rz = q[2] * nx + q[5] * ny + q[8] * nz, l = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
        N[b] = rx / l; N[b + 1] = ry / l; N[b + 2] = rz / l;
        if (t) { T[v * 2] = t[i * 2]; T[v * 2 + 1] = t[i * 2 + 1]; }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(T, 2));
    geo.setIndex(new THREE.BufferAttribute(I, 1));
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = like.castShadow; m.receiveShadow = like.receiveShadow;
    made.push(m);
  }
  for (const o of old) o.removeFromParent();
  if (made.length) group.add(...made);
  return group;
}

/* A soft heap of sand or soil. Scale it to make it grow. */
export function heap(parent, r, h, x, y, z, material) {
  const pts = [];
  for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push(new THREE.Vector2(r * k || 0.001, h * (1 - k * k * (3 - 2 * k)) * (1 - 0.12 * k))); }
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts.reverse(), 18), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/* The name board above the vehicle. It keeps the same size on screen however far the camera is. */
export function makeRiderTag(scene, camera, { photo, font }) {
  const W = 720, H = 168, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = W; c.height = H;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, sizeAttenuation: false, depthTest: false, depthWrite: false, fog: false, transparent: true }));
  tag.center.set(0.5, 0);
  tag.renderOrder = 30;
  tag.visible = false;
  scene.add(tag);
  let name = '', face = null;
  function draw() {
    const big = `800 58px ${font}`, small = `500 34px ${font}`, top = 'Sanju travels by', h = 138, pad = 14, d = h - pad * 2;
    g.clearRect(0, 0, W, H);
    g.font = big; let w = g.measureText(name).width;
    g.font = small; w = Math.max(w, g.measureText(top).width) + d + pad * 2 + 52;
    const x = (W - w) / 2, tx = x + pad + d + 20;
    g.fillStyle = '#1f1a17';
    g.beginPath(); g.moveTo(W / 2 - 20, h - 4); g.lineTo(W / 2 + 20, h - 4); g.lineTo(W / 2, H - 4); g.fill();
    g.beginPath(); g.moveTo(x + h / 2, h / 2); g.lineTo(x + w - h / 2, h / 2); g.strokeStyle = g.fillStyle; g.lineWidth = h; g.lineCap = 'round'; g.stroke();
    g.save();
    g.beginPath(); g.arc(x + pad + d / 2, h / 2, d / 2, 0, 7); g.fillStyle = '#ffc21a'; g.fill(); g.clip();
    if (face) { const s = d / Math.min(face.width, face.height); g.drawImage(face, x + pad + (d - face.width * s) / 2, pad, face.width * s, face.height * s); }
    g.restore();
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = small; g.fillStyle = '#fff3d6'; g.fillText(top, tx, 42);
    g.font = big; g.fillStyle = '#ffc21a'; g.fillText(name, tx, 93);
    tex.needsUpdate = true;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous'; // a picture that cannot be read back is skipped, never tainted
  img.onload = () => { face = img; if (name) draw(); };
  img.src = photo;
  return {
    set(n) { name = n[0].toUpperCase() + n.slice(1); draw(); },
    step(on, x, y, z) {
      tag.visible = on;
      if (!on) return;
      tag.position.set(x, y, z);
      const px = window.innerWidth < 620 || window.innerHeight < 520 ? 42 : 58; // height on screen, in CSS pixels
      const s = (px / window.innerHeight) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      tag.scale.set(s * (W / H), s, 1);
    },
  };
}

/* A size to start fitting text from: never smaller than the answer, and it saves measuring the text at dozens of sizes */
export function startSize(g, text, maxW, maxH, size, font) {
  g.font = font(100);
  const space = g.measureText(' ').width * 0.0098, words = text.split(' ').map((w) => g.measureText(w).width * 0.0098);
  let px = size;
  for (; px > 9; px -= 2) {
    let lines = 1, w = 0, ok = true;
    for (const u of words) { const next = w ? w + space + u : u; if (next * px > maxW && w) { lines++; w = u; } else w = next; if (w * px > maxW) ok = false; }
    if (ok && lines * px * 1.08 <= maxH) break;
  }
  return px;
}

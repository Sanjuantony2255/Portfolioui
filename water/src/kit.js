/*
 * Drawing kit for the Water and Fishing pages: paint colours, boxes, painted signs, picture boards
 * and palms. Same look as World mode (these helpers come from world/src/world.js).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOW, clamp } from './ui.js';
import { startSize } from '../../world/src/extras.js';
import { pbr, upright } from '../../world/src/look.js';

export const C = {
  grass: '#7fae4a', grassDark: '#6a9a3d', sand: '#ecd29a', earth: '#b9552f', earthDark: '#9a4326',
  cream: '#fff3d6', ink: '#1f1a17', yellow: '#ffc21a', red: '#d63c26', green: '#0c7a58', blue: '#1f6fb2',
  wood: '#8a5a34', tile: '#c4502c', wall: '#f6e3bd',
};
export const DISPLAY = '"Baloo Chettan 2", "Trebuchet MS", sans-serif';

export function makeKit(maxAniso) {
  const matCache = new Map();
  const mat = (color, extra) => {
    const key = color + JSON.stringify(extra || {});
    if (!matCache.has(key)) matCache.set(key, pbr({ color, ...extra }));
    return matCache.get(key);
  };
  const glow = []; // materials that light up at night
  const lampMat = pbr({ color: '#ffe9b0', emissive: '#ffb84a', emissiveIntensity: 0 });
  glow.push({ m: lampMat, day: 0, night: 1.6 });

  function box(parent, w, h, d, color, x = 0, y = 0, z = 0, cast = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color.isMaterial ? color : mat(color, upright(color, h > w && h > d)));
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cyl(parent, r1, r2, h, color, x = 0, y = 0, z = 0, seg = 14) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), color.isMaterial ? color : mat(color, upright(color, h > r1 * 2)));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
  }
  function toTexture(c) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  }
  /* Shrinks the type until the text fits, wrapping on spaces */
  function fitText(g, text, cx, cy, maxW, maxH, size, weight = 800) {
    for (let px = startSize(g, text, maxW, maxH, size, (n) => `${weight} ${n}px ${DISPLAY}`); px > 9; px -= 2) {
      g.font = `${weight} ${px}px ${DISPLAY}`;
      const lines = [];
      let line = '';
      for (const word of text.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (g.measureText(next).width > maxW && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
      const lh = px * 1.08;
      if (lines.length * lh <= maxH && lines.every((l) => g.measureText(l).width <= maxW)) {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lh + px * 0.06));
        return;
      }
    }
  }
  /* The painted border used on lorries: a band of alternating triangles */
  function lorryBorder(g, w, h, t, a, b) {
    g.fillStyle = a;
    g.fillRect(0, 0, w, h);
    g.fillStyle = b;
    const nx = Math.max(4, Math.round(w / (t * 1.4)));
    const ny = Math.max(3, Math.round(h / (t * 1.4)));
    const sx = w / nx;
    const sy = h / ny;
    g.beginPath();
    for (let i = 0; i < nx; i++) {
      g.moveTo(i * sx, 0); g.lineTo((i + 0.5) * sx, t); g.lineTo((i + 1) * sx, 0);
      g.moveTo(i * sx, h); g.lineTo((i + 0.5) * sx, h - t); g.lineTo((i + 1) * sx, h);
    }
    for (let i = 0; i < ny; i++) {
      g.moveTo(0, i * sy); g.lineTo(t, (i + 0.5) * sy); g.lineTo(0, (i + 1) * sy);
      g.moveTo(w, i * sy); g.lineTo(w - t, (i + 0.5) * sy); g.lineTo(w, (i + 1) * sy);
    }
    g.fill();
  }
  function signTexture(text, w, h, { bg = C.green, fg = C.cream, a = C.yellow, b = C.red, sub, size } = {}) {
    const px = 128;
    const [c, g] = newCanvas(Math.round(w * px), Math.round(h * px));
    const t = Math.min(c.width, c.height) * 0.11;
    lorryBorder(g, c.width, c.height, t, a, b);
    g.fillStyle = bg;
    g.fillRect(t, t, c.width - 2 * t, c.height - 2 * t);
    g.fillStyle = fg;
    const inH = c.height - 2.6 * t;
    if (sub) {
      fitText(g, text, c.width / 2, t * 1.3 + inH * 0.34, c.width - 3.4 * t, inH * 0.62, size || inH * 0.6);
      g.fillStyle = a;
      fitText(g, sub, c.width / 2, t * 1.3 + inH * 0.82, c.width - 3.4 * t, inH * 0.32, inH * 0.27, 500);
    } else fitText(g, text, c.width / 2, c.height / 2, c.width - 3.4 * t, inH, size || inH * 0.8);
    return toTexture(c);
  }
  function panel(parent, tex, w, h, x, y, z, back = C.wood) {
    const front = pbr({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0 });
    glow.push({ m: front, day: 0.06, night: 0.62 });
    const side = mat(back);
    // Wooden faces first, the painted one last: two draw calls instead of six
    const geo = new THREE.BoxGeometry(w, h, 0.16), ix = geo.index.array, face = ix.slice(24, 30);
    ix.copyWithin(24, 30, 36); ix.set(face, 30);
    geo.clearGroups(); geo.addGroup(0, 30, 0); geo.addGroup(30, 6, 1);
    const m = new THREE.Mesh(geo, [side, front]);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  const lazyArt = []; // {at, go}: pictures load when the boat comes near
  function loadImage(src) {
    return new Promise((res, rej) => {
      const i = new Image();
      i.crossOrigin = 'anonymous'; // a picture that cannot be read back is skipped, never tainted
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
  }

  function hoarding(parent, x, y, z, title, img, { w = 7.4, contain = false, accent = C.green } = {}) {
    const h = w * 0.74;
    const q = LOW ? 72 : 100;
    const [c, x2] = newCanvas(Math.round(w * q), Math.round(h * q));
    const bar = c.height * 0.24;
    const t = c.width * 0.028;
    const draw = (pic) => {
      lorryBorder(x2, c.width, c.height, t, C.yellow, C.red);
      const bw = c.width - 2 * t, bh = c.height - bar - t;
      x2.fillStyle = pic ? '#ffffff' : accent;
      x2.fillRect(t, t, bw, bh);
      if (pic) {
        // A portrait photo on a wide board fits its height, so the whole head shows instead of a cropped strip
        const tall = !contain && pic.height > pic.width;
        const s = tall ? bh / pic.height : (contain ? Math.min : Math.max)((contain ? bw * 0.7 : bw) / pic.width, (contain ? bh * 0.8 : bh) / pic.height);
        const pw = pic.width * s, ph = pic.height * s;
        x2.save();
        x2.beginPath(); x2.rect(t, t, bw, bh); x2.clip();
        x2.drawImage(pic, t + (bw - pw) / 2, t + (bh - ph) * (contain ? 0.5 : 0.25), pw, ph);
        x2.restore();
      }
      x2.fillStyle = accent;
      x2.fillRect(t, c.height - bar, bw, bar - t);
      x2.fillStyle = C.cream;
      fitText(x2, title, c.width / 2, c.height - bar / 2 - t / 2, bw * 0.93, bar - t * 1.6, bar * 0.52);
    };
    draw(null);
    const tex = toTexture(c);
    const grp = new THREE.Group();
    grp.position.set(x, y, z);
    panel(grp, tex, w, h, 0, 1.1 + h / 2, 0);
    for (const s of [-1, 1]) box(grp, 0.24, 1.6 + h * 0.4, 0.24, C.wood, s * w * 0.36, (1.6 + h * 0.4) / 2, -0.2);
    parent.add(grp);
    if (img) lazyArt.push({ at: grp, go: () => loadImage(img).then((i) => { draw(i); tex.needsUpdate = true; }).catch(() => {}) });
    return grp;
  }

  function roof(parent, w, h, d, y, color = C.tile) {
    const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
    const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat(color));
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    for (let i = 0; i < 4; i++) { // tile courses
      const f = (i + 0.5) / 4;
      for (const sgn of [-1, 1]) box(parent, w + 0.1, 0.1, 0.14, C.earthDark, 0, y + h * (1 - f) + 0.05, sgn * (d / 2) * f, false);
    }
  }

  /* Trunk, leaves and coconuts of one palm */
  function palmParts() {
    const trunkParts = [];
    const n = 6;
    let px = 0;
    for (let i = 0; i < n; i++) { // leaning, ringed trunk
      const seg = new THREE.CylinderGeometry(0.17 - i * 0.012, 0.2 - i * 0.012, 1.12, 7);
      const lean = 0.035 * i;
      seg.rotateZ(-lean * 2);
      px += lean * 1.05;
      seg.translate(px, 0.52 + i * 1.02, 0);
      trunkParts.push(seg);
    }
    const trunk = mergeGeometries(trunkParts);
    const topX = px + 0.18, topY = 6.3;
    const leafParts = [];
    for (let i = 0; i < 9; i++) {
      const leaf = new THREE.PlaneGeometry(3.3, 0.95, 5, 2);
      const p = leaf.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const u = (p.getX(j) + 1.65) / 3.3, v = p.getY(j);
        const wide = Math.sin(Math.PI * clamp(u * 0.92 + 0.08, 0, 1)) * 1.05 + 0.05;
        p.setXYZ(j, u * 3.1, 0.55 * u - 1.75 * u * u - Math.abs(v) * 0.55 * wide, v * wide);
      }
      leaf.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.16);
      leaf.translate(topX, topY + (i % 2) * 0.16, 0);
      leafParts.push(leaf);
    }
    const leaves = mergeGeometries(leafParts);
    leaves.computeVertexNormals();
    const nuts = mergeGeometries([0, 2.1, 4.2].map((a) => new THREE.IcosahedronGeometry(0.2, 1).translate(topX + Math.cos(a) * 0.26, topY - 0.24, Math.sin(a) * 0.26)));
    return [trunk, leaves, nuts];
  }
  return { mat, glow, lampMat, box, cyl, newCanvas, toTexture, fitText, signTexture, panel, roof, hoarding, palmParts, lazyArt };
}

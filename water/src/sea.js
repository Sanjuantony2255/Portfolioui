/*
 * The backwater the Water and Fishing pages share: water, sky, light, islands, palms and boats.
 * Units are metres. +x is right, +z is towards the camera; a heading of 0 looks north (-z).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C, DISPLAY, makeKit } from './kit.js';
import { bake } from '../../world/src/extras.js';
import { root, clamp, lerp, damp, LOW, reduceMotion } from './ui.js';

const { smoothstep } = THREE.MathUtils;
/* The same waves in JavaScript (boats ride on them) and in the shaders */
export const waveY = (x, z, t) => 0.11 * Math.sin(x * 0.35 + t * 1.1) + 0.08 * Math.sin(z * 0.42 - t * 0.9 + x * 0.12) + 0.05 * Math.sin((x + z) * 0.8 + t * 1.7);
const WAVE = 'float wave(vec2 p, float t){ return .11*sin(p.x*.35+t*1.1)+.08*sin(p.y*.42-t*.9+p.x*.12)+.05*sin((p.x+p.y)*.8+t*1.7); }';
/* Shores wobble, so islands do not look like coins. s is the island's own number. */
const wobble = (t, s) => 1 + 0.07 * Math.sin(3 * t + s) + 0.045 * Math.sin(5 * t + s * 2.3);
export const shoreAt = (isle, t) => isle.r * wobble(t, isle.s);

export async function startRenderer(canvas) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { root.classList.add('no-webgl'); return null; }
  root.classList.add('has-webgl');
  await Promise.race([
    document.fonts.load(`800 40px ${DISPLAY}`, 'Aa').catch(() => {}),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return renderer;
}

/* islands: [{x, z, r}], bank: distance from the middle to the land all round */
export function makeSea(renderer, { islands, bank }) {
  const kit = makeKit(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const { mat, box, cyl, glow, lampMat, newCanvas, toTexture, signTexture, panel, hoarding, lazyArt } = kit;
  islands.forEach((o, i) => { o.s = i * 1.7 + 0.6; });
  let seed = 4711;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const range = (a, b) => a + (b - a) * rnd();

  const scene = new THREE.Scene();
  const HAZE = { day: new THREE.Color('#ffe4bd'), night: new THREE.Color('#26346a') };
  scene.fog = new THREE.Fog('#ffe4bd', 70, 330);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 1200);
  const hemi = new THREE.HemisphereLight('#fff2dc', '#5f8a66', 1.75);
  const sun = new THREE.DirectionalLight('#ffe0ae', 2.7);
  const SUN = new THREE.Vector3(-0.52, 0.42, -0.74).normalize();
  const LAMP = new THREE.Vector3(-0.5, 0.95, 0.42); // where the light falls from, so faces towards the camera stay lit
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(LOW ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 130 });
  sun.shadow.normalBias = 0.05;
  scene.add(hemi, sun, sun.target);

  /* ---- Sky ---- */
  const U = { uTime: { value: 0 }, uNight: { value: 0 }, uSun: { value: SUN }, uFog: { value: scene.fog.color }, uNear: { value: 70 }, uFar: { value: 330 } };
  const SKY = `uniform float uNight; uniform vec3 uSun;
    vec3 sky(vec3 d){
      float h = clamp(d.y, 0., 1.);
      vec3 day = mix(mix(vec3(1.,.90,.74), vec3(.62,.86,.86), smoothstep(0.,.22,h)), vec3(.27,.62,.78), smoothstep(.15,.8,h));
      vec3 dark = mix(vec3(.15,.20,.42), vec3(.04,.06,.17), smoothstep(0.,.5,h));
      vec3 c = mix(day, dark, uNight);
      float s = max(dot(d, uSun), 0.);
      vec3 glowC = mix(vec3(1.,.72,.36), vec3(.55,.66,1.), uNight);
      c += glowC * (pow(s, 10.)*.26 + pow(s, 90.)*.35);
      return c;
    }`;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; ${SKY}
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec3 d = normalize(vD), c = sky(d);
        float s = dot(d, uSun);
        c = mix(c, mix(vec3(1.,.97,.84), vec3(.95,.97,1.), uNight), smoothstep(.9982,.9987,s));
        // long flat clouds
        vec2 q = vec2(atan(d.x,-d.z)*3., d.y*15.);
        float n = sin(q.x*1.7+sin(q.y*1.3)*1.4)+sin(q.x*.8-q.y*1.1+2.)+sin(q.x*3.1+q.y*2.+1.)*.4;
        float band = smoothstep(.03,.10,d.y)*(1.-smoothstep(.22,.40,d.y));
        c = mix(c, mix(vec3(1.,.96,.88), vec3(.22,.27,.5), uNight), smoothstep(1.0,1.35,n)*band*.65);
        vec2 g = floor(vec2(atan(d.x,d.z)*70., d.y*90.));
        c += step(.985, hash(g))*uNight*smoothstep(.06,.3,d.y)*.7;
        gl_FragColor = vec4(pow(c, vec3(2.2)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  sky.frustumCulled = false;
  scene.add(sky);

  /* ---- Water ---- */
  const N = islands.length;
  U.uIsle = { value: islands.map((o) => new THREE.Vector4(o.x, o.z, o.r, o.s)) };
  U.uBank = { value: bank };
  const seg = LOW ? 110 : 180;
  const water = new THREE.Mesh(new THREE.PlaneGeometry(bank * 2.5, bank * 2.5, seg, seg).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `uniform float uTime; varying vec3 vW; ${WAVE}
      void main(){ vec4 w = modelMatrix*vec4(position,1.); w.y += wave(w.xz, uTime); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime, uNear, uFar, uBank; uniform vec3 uFog; uniform vec4 uIsle[${N}]; varying vec3 vW; ${SKY}
      float wob(float t, float s){ return 1.+.07*sin(3.*t+s)+.045*sin(5.*t+s*2.3); }
      void main(){
        vec2 p = vW.xz;
        float d = uBank*wob(atan(p.y,p.x)*2., 0.4)-length(p);
        for (int i=0;i<${N};i++){ vec2 q = p-uIsle[i].xy; d = min(d, length(q)-uIsle[i].z*wob(atan(q.y,q.x), uIsle[i].w)); }
        vec3 v = cameraPosition-vW; float far = length(v); v /= far;
        // slopes: the big waves, then ripples that fade with distance
        float t = uTime;
        vec2 g = vec2(.0385*cos(p.x*.35+t*1.1)+.0096*cos(p.y*.42-t*.9+p.x*.12)+.04*cos((p.x+p.y)*.8+t*1.7), .0336*cos(p.y*.42-t*.9+p.x*.12)+.04*cos((p.x+p.y)*.8+t*1.7));
        vec2 w = p + vec2(sin(p.y*.7+t*.6), sin(p.x*.6-t*.5))*.7;
        float near = 1./(1.+far*.018);
        g += near*(vec2(.10,.05)*cos(dot(w,vec2(1.9,.9))+t*2.1)+vec2(-.05,.10)*cos(dot(w,vec2(-1.1,2.3))+t*2.6)+vec2(.06,.07)*cos(dot(w,vec2(3.3,3.9))-t*3.1)+vec2(.05,-.04)*cos(dot(w,vec2(6.1,-4.7))+t*3.7));
        vec3 n = normalize(vec3(-g.x, 1., -g.y));
        vec3 r = reflect(-v, n); r.y = abs(r.y);
        float fres = .06+.80*pow(1.-max(dot(n,v),0.), 4.);
        vec3 col = mix(vec3(.50,.80,.62), vec3(.10,.50,.50), smoothstep(0.,7.,d));
        col = mix(col, vec3(.04,.33,.40), smoothstep(5.,30.,d));
        col *= 1.-.06*sin(p.x*.11+sin(p.y*.07)*2.);
        col = mix(col, col*vec3(.18,.24,.46), uNight);
        col = mix(col, sky(r), fres);
        float s = max(dot(r, uSun), 0.);
        vec3 gl = mix(vec3(1.,.90,.66), vec3(.80,.88,1.), uNight);
        col += gl*(smoothstep(.9915,.9965,s)*.6 + pow(s,30.)*.13);
        // foam creeping up the shores
        float e = d+sin(p.x*1.1+t*.8)*.22+sin(p.y*1.4-t*.6)*.22;
        float band = fract(e/3.2+t*.14);
        float foam = smoothstep(0.,.06,band)*(1.-smoothstep(.10,.18,band))*(1.-smoothstep(1.,7.,d))*.7;
        foam = max(foam, 1.-smoothstep(.2,.8,abs(e-.35)));
        col = mix(col, mix(vec3(1.,1.,.95), vec3(.5,.58,.8), uNight), foam*.8);
        gl_FragColor = vec4(mix(pow(col, vec3(2.2)), uFog, smoothstep(uNear, uFar, far)*.9), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  water.frustumCulled = false;
  scene.add(water);

  /* Foam and soft shade lying on the water: a fixed set under things that float, and a trail of wake */
  const MAXD = 420;
  const dg = new THREE.InstancedBufferGeometry();
  { const b = new THREE.PlaneGeometry(1, 1, 5, 5).rotateX(-Math.PI / 2); dg.index = b.index; dg.setAttribute('position', b.attributes.position); }
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAXD * 4), 4), aKind = new THREE.InstancedBufferAttribute(new Float32Array(MAXD * 3), 3);
  dg.setAttribute('aPos', aPos); dg.setAttribute('aKind', aKind); // x, z, width, length | turn, strength (minus = shade), seed
  const decals = new THREE.Mesh(dg, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aPos; attribute vec3 aKind; uniform float uTime; varying vec2 vP; varying vec2 vK; varying float vF; ${WAVE}
      void main(){ vP = position.xz*2.; vK = aKind.yz; float c = cos(aKind.x), s = sin(aKind.x); vec2 q = position.xz*aPos.zw;
        vec2 p = aPos.xy+vec2(q.x*c+q.y*s, -q.x*s+q.y*c); vec4 m = viewMatrix*vec4(p.x, wave(p, uTime)+.05, p.y, 1.); vF = -m.z; gl_Position = projectionMatrix*m; }`,
    fragmentShader: `uniform float uTime, uNight, uFar; varying vec2 vP; varying vec2 vK; varying float vF;
      void main(){
        float r = length(vP), a; vec3 c;
        if (vK.x < 0.) { c = vec3(.0,.06,.09); a = -vK.x*(1.-smoothstep(.45,1.,r)); }
        else {
          float n = sin(vP.x*7.+vK.y*9.+uTime)*sin(vP.y*8.-vK.y*5.)+sin((vP.x+vP.y)*13.+vK.y*3.)*.5;
          c = mix(vec3(1.), vec3(.32,.4,.62), uNight);
          a = vK.x*(1.-smoothstep(.55,1.,r))*smoothstep(-.5,.7,n+(r-.4)*1.2);
        }
        gl_FragColor = vec4(c, a*(1.-smoothstep(uFar*.4,uFar*.8,vF)));
      }`,
  }));
  decals.frustumCulled = false;
  scene.add(decals);
  let fixed = 0;
  const setDecal = (i, x, z, w, l, a, k) => { aPos.setXYZW(i, x, z, w, l); aKind.setXYZ(i, a, k, (i * 0.37) % 1); };
  /* Reserve a patch of shade; returns a function that moves it */
  const shade = (w, l, k = 0.5) => { const i = fixed++; return (x, z, a = 0, w2 = w, l2 = l) => setDecal(i, x, z, w2, l2, a, -k); };
  const wakes = [];
  let wakeI = 0;
  function foam(x, z, size, strength = 0.7, life = 1.8, grow = 1.6, a = Math.random() * 6) {
    const n = MAXD - fixed;
    wakes[wakeI++ % n] = { x, z, size, strength, life, full: life, grow, a };
  }

  /* ---- Land ---- */
  const hit = []; // {x, z, r}: what boats bump into, besides the shores
  function land(cx, cz, radius, s, inner) {
    const A = 72, R = inner ? 9 : 10, pos = [], col = [], idx = [], sand = new THREE.Color('#ecd29a'), grass = new THREE.Color('#79ad48'), deep = new THREE.Color('#5d8f3a'), c = new THREE.Color();
    for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
      const t = (i / A) * Math.PI * 2;
      let r, y;
      if (inner) { const e = radius * wobble(t * 2, 0.4); const k = j / R; r = e - 3 + k * k * 150; y = -1.1 + smoothstep(r - e, -3, 7) * 2.6 + k * k * 9 + Math.sin(t * 11 + k * 3) * k * 1.6; } else {
        const e = radius * wobble(t, s), k = 1 - j / R; r = (e + 2.6) * k; y = -1.3 + smoothstep(e + 2.6 - r, 0, 6.5) * 2.35 + Math.sin(t * 4 + s) * 0.12 * (1 - k); }
      pos.push(cx + Math.cos(t) * r, y, cz + Math.sin(t) * r);
      c.copy(sand).lerp(rndTint(t, j) > 0.5 ? grass : deep, smoothstep(y, 0.35, 0.85));
      col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; if (inner) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    scene.add(m);
  }
  const rndTint = (t, j) => { const v = Math.sin(t * 37.7 + j * 12.9) * 43758.5; return v - Math.floor(v); };
  for (const o of islands) land(o.x, o.z, o.r, o.s, false);
  land(0, 0, bank, 0.4, true);
  const GROUND = 1.05; // height of the flat part of an island

  /* Distance to the nearest shore: minus on land */
  function shoreD(x, z) {
    let d = bank * wobble(Math.atan2(z, x) * 2, 0.4) - Math.hypot(x, z);
    for (const o of islands) d = Math.min(d, Math.hypot(x - o.x, z - o.z) - shoreAt(o, Math.atan2(z - o.z, x - o.x)));
    return d;
  }

  const palms = [];
  function palmsOn(o, n, clear = []) {
    for (let i = 0, k = 0; i < n && k < 400; k++) {
      const a = rnd() * 6.283, r = o.r * range(0.35, 0.86), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (clear.some(([cx, cz, cr]) => Math.hypot(cx - x, cz - z) < cr) || palms.some((p) => Math.hypot(p.x - o.x - x, p.z - o.z - z) < 2.6)) continue;
      palms.push({ x: o.x + x, z: o.z + z, y: 0.85 });
      i++;
    }
  }
  function plant() { // the far bank gets a thick line of palms; then everything goes in at once
    const n = LOW ? 130 : 230;
    for (let i = 0; i < n; i++) { const t = (i / n) * 6.283 + range(-0.02, 0.02), e = bank * wobble(t * 2, 0.4) + 7 + rnd() * rnd() * 46; palms.push({ x: Math.cos(t) * e, z: Math.sin(t) * e, y: 1.2 + (e - bank) * 0.03, big: 1.25 }); }
    const [trunk, leaves, nuts] = kit.palmParts(), o = new THREE.Object3D(), tint = new THREE.Color();
    const parts = [
      new THREE.InstancedMesh(trunk, mat('#9b7650', { flatShading: true }), palms.length),
      new THREE.InstancedMesh(leaves, mat('#3f8f45', { side: THREE.DoubleSide, flatShading: true }), palms.length),
      new THREE.InstancedMesh(nuts, mat('#c98a2e'), palms.length),
    ];
    palms.forEach((p, i) => {
      o.position.set(p.x, p.y - 0.1, p.z); o.rotation.y = rnd() * 6.28; o.scale.setScalar(range(0.85, 1.2) * (p.big || 1)); o.updateMatrix();
      parts.forEach((m) => m.setMatrixAt(i, o.matrix));
      parts[1].setColorAt(i, tint.setHSL(range(0.24, 0.35), range(0.4, 0.55), range(0.72, 0.95)));
    });
    parts.forEach((m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); });
  }

  /* Water lilies: pads and pink flowers in the quiet water near the shores */
  function lilies(n) {
    const pad = new THREE.CircleGeometry(0.5, 14, 0.25, 5.8).rotateX(-Math.PI / 2), spots = [];
    for (let k = 0; spots.length < n && k < 4000; k++) {
      const o = islands[Math.floor(rnd() * islands.length)], a = rnd() * 6.283, e = shoreAt(o, a) + range(2, 5.5), x = o.x + Math.cos(a) * e, z = o.z + Math.sin(a) * e;
      if (z > o.z + o.r * 0.6 && Math.abs(x - o.x) < 7) continue; // leave the jetties open
      for (let i = 0; i < 6; i++) spots.push({ x: x + range(-1.5, 1.5), z: z + range(-1.5, 1.5), s: range(0.5, 1.15), a: rnd() * 6, f: rnd() > 0.72 });
    }
    const m = new THREE.InstancedMesh(pad, mat('#4e9a4a', { side: THREE.DoubleSide }), spots.length);
    const petals = mergeGeometries([0, 1, 2, 3, 4, 5].map((i) => new THREE.ConeGeometry(0.09, 0.36, 4).translate(0, 0.18, 0).rotateZ(0.7).rotateY(i * 1.047)));
    const fl = new THREE.InstancedMesh(petals, mat('#f08bb4'), spots.length), o = new THREE.Object3D();
    m.frustumCulled = fl.frustumCulled = false;
    scene.add(m, fl);
    lilyStep = (t) => {
      spots.forEach((p, i) => {
        o.position.set(p.x, waveY(p.x, p.z, t) + 0.06, p.z); o.rotation.y = p.a; o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
        o.scale.setScalar(p.f ? 1 : 0.0001); o.updateMatrix(); fl.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = fl.instanceMatrix.needsUpdate = true;
    };
  }
  let lilyStep = null;

  /* ---- Things people built ---- */
  function lampPost(parent, x, y, z) {
    cyl(parent, 0.06, 0.09, 2.7, C.ink, x, y + 1.35, z, 8);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), lampMat);
    m.position.set(x, y + 2.8, z);
    parent.add(m);
  }
  /* A plank jetty from the shore of an island out to (x, z), always towards the camera */
  function jetty(x, z0, z1, w = 2.4) {
    const g = new THREE.Group(), len = z1 - z0;
    for (let i = 0; i < len / 0.62; i++) box(g, w, 0.1, 0.5, i % 3 ? '#a9764a' : '#94643c', 0, 0.72, z0 + 0.3 + i * 0.62, false);
    for (let i = 0; i <= Math.floor(len / 3); i++) for (const s of [-1, 1]) cyl(g, 0.13, 0.15, 2.6, C.wood, s * (w / 2), -0.1, z0 + 0.4 + i * 3, 8);
    lampPost(g, -w / 2 - 0.05, 0.7, z1 - 0.4);
    g.position.x = x;
    scene.add(g);
    for (let z = z0; z <= z1; z += 1.6) hit.push({ x, z, r: w / 2 });
    return g;
  }
  function sign(parent, x, y, z, text, w, h, opts = {}) {
    panel(parent, signTexture(text, w, h, opts), w, h, x, y + 1.3 + h / 2, z);
    for (const s of w > 3 ? [-1, 1] : [0]) box(parent, 0.18, 1.5 + h * 0.4, 0.18, C.wood, x + s * w * 0.36, y + (1.5 + h * 0.4) / 2, z - 0.16);
  }
  /* A picture board on a bamboo raft that rides the waves */
  const rafts = [];
  function raftBoard(x, z, title, img, opts) {
    const g = new THREE.Group();
    const w = opts.w || 7.4;
    for (let i = 0; i < 5; i++) { const b = cyl(g, 0.24, 0.24, w + 0.8, i % 2 ? '#c9a55c' : '#b8934c', 0, 0.12, -0.9 + i * 0.46, 8); b.rotation.z = Math.PI / 2; }
    for (const s of [-1, 1]) box(g, 0.14, 0.1, 2.3, C.wood, s * w * 0.36, 0.38, 0);
    hoarding(g, 0, 0, 0, title, img, opts);
    g.position.set(x, 0, z);
    scene.add(g);
    shade(w * 1.25, 3.8, 0.55)(x, z + 0.4);
    rafts.push(g);
    for (const s of [-1, 0, 1]) hit.push({ x: x + s * w * 0.36, z, r: 1.5 });
    return g;
  }
  /* A Chinese fishing net (cheena vala), as at Kochi: it dips and rises */
  const nets = [];
  function chineseNet(x, y, z, a = 0) {
    const g = new THREE.Group(), arm = new THREE.Group(), wood = mat('#6b4a30');
    for (const s of [-1, 1]) { const p = cyl(g, 0.1, 0.13, 6.2, wood, s * 1.3, 2.6, 0.4, 8); p.rotation.z = s * 0.2; }
    box(g, 3.6, 0.16, 5, '#94643c', 0, 0.1, 1.2);
    const boom = cyl(arm, 0.09, 0.14, 11, wood, 0, 0, -5.2, 8); boom.rotation.x = Math.PI / 2;
    const tip = new THREE.Vector3(0, 0, -10.4), corners = [[-4, -14.2], [4, -14.2], [4, -6.4], [-4, -6.4]].map(([cx, cz]) => new THREE.Vector3(cx, -4.6, cz));
    for (const c of corners) arm.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(tip, new THREE.Vector3(c.x * 0.9, -0.4, (c.z + tip.z) / 2 + (c.z - tip.z) * 0.4), c), 12, 0.06, 5), wood));
    const n = 14, pts = [], P = (u, v) => new THREE.Vector3(lerp(-4, 4, u), -4.6 - Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 1.5, lerp(-14.2, -6.4, v));
    for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) { pts.push(P(i / n, j / n), P(i / n, (j + 1) / n), P(j / n, i / n), P((j + 1) / n, i / n)); }
    arm.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#f3e7c8', transparent: true, opacity: 0.55 })));
    for (const s of [-0.5, 0.5]) { const r = cyl(arm, 0.02, 0.02, 7, C.ink, s, 1.2, 2.6, 5); r.rotation.x = 1.2; }
    for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), mat('#8d8578')); st.position.set(0, -0.9 - i * 0.7, 3.4); arm.add(st); }
    arm.position.y = 4.6;
    g.add(arm);
    g.position.set(x, y, z);
    g.rotation.y = a;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    arm.userData.live = true;
    bake(arm);
    scene.add(g);
    nets.push({ arm, p: nets.length * 2.1 });
  }
  function hut(parent, x, y, z, w, h, d, wall = C.wall) {
    const g = new THREE.Group();
    box(g, w, h, d, wall, 0, h / 2, 0);
    box(g, w + 0.3, 0.3, d + 0.3, C.earthDark, 0, 0.15, 0);
    kit.roof(g, w + 1.4, h * 0.62, d + 1.8, h);
    box(g, 1.1, h * 0.72, 0.1, C.wood, 0, h * 0.36 + 0.1, d / 2 + 0.03);
    for (const s of [-1, 1]) box(g, w * 0.17, h * 0.34, 0.1, '#3d6f82', s * w * 0.32, h * 0.55, d / 2 + 0.03, false);
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  /* Egrets gliding over the water */
  const birds = Array.from({ length: LOW ? 5 : 9 }, (_, i) => {
    const g = new THREE.Group(), white = mat('#ffffff', { side: THREE.DoubleSide, emissive: '#8a8a80' });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.9, 6).rotateX(-Math.PI / 2), white);
    const wing = (s) => { const w = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([[0, 0, -0.2], [s * 1.15, 0, 0.12], [0, 0, 0.3]].map((p) => new THREE.Vector3(...p))), white); w.geometry.computeVertexNormals(); g.add(w); return w; };
    g.add(body);
    g.userData.live = true;
    scene.add(g);
    return { g, w: [wing(-1), wing(1)], r: 26 + i * 9, h: 9 + (i % 4) * 2.6, s: 0.1 + (i % 3) * 0.03, a: i * 1.9 };
  });

  /* ---- Day and night ---- */
  let night = 0, nightTo = 0;
  const DAY = { sun: new THREE.Color('#ffe0ae'), hemi: new THREE.Color('#fff2dc') }, NIGHT = { sun: new THREE.Color('#93abff'), hemi: new THREE.Color('#5a6bb0') };
  function light() {
    scene.fog.color.lerpColors(HAZE.day, HAZE.night, night);
    sun.color.lerpColors(DAY.sun, NIGHT.sun, night); sun.intensity = lerp(2.7, 0.9, night);
    hemi.color.lerpColors(DAY.hemi, NIGHT.hemi, night); hemi.intensity = lerp(1.75, 1.15, night);
    for (const e of glow) e.m.emissiveIntensity = lerp(e.day, e.night, night);
    lampMat.emissiveIntensity = night * 2.2;
    U.uNight.value = night;
  }

  const at3 = new THREE.Vector3();
  let artT = 0;
  function step(dt, t, focus) {
    U.uTime.value = t;
    if (Math.abs(night - nightTo) > 0.001) { night = damp(night, nightTo, 3, dt); light(); }
    sky.position.set(camera.position.x, 0, camera.position.z);
    sun.target.position.set(focus.x, 0, focus.z - 6);
    sun.position.copy(LAMP).multiplyScalar(58).add(sun.target.position);
    const n = MAXD - fixed;
    for (let i = 0; i < n; i++) {
      const w = wakes[i];
      if (!w || w.life <= 0) { setDecal(fixed + i, 0, -999, 0, 0, 0, 0); continue; }
      w.life -= dt;
      const k = Math.max(0, w.life / w.full), s = w.size * (1 + (1 - k) * w.grow);
      setDecal(fixed + i, w.x, w.z, s, s, w.a, w.strength * k);
    }
    aPos.needsUpdate = aKind.needsUpdate = true;
    lilyStep?.(t);
    for (const g of rafts) { const { x, z } = g.position; g.position.y = waveY(x, z, t); g.rotation.z = (waveY(x + 3, z, t) - waveY(x - 3, z, t)) / 9; g.rotation.x = (waveY(x, z - 1, t) - waveY(x, z + 1, t)) / 4; }
    for (const o of nets) o.arm.rotation.x = reduceMotion ? -0.05 : 0.03 - 0.1 * Math.sin(t * 0.35 + o.p);
    for (const b of birds) {
      const a = b.a + t * b.s;
      b.g.position.set(Math.cos(a) * b.r, b.h + Math.sin(t * 0.5 + b.a), Math.sin(a) * b.r * 0.8 - 8);
      b.g.rotation.y = -a - Math.PI;
      const f = reduceMotion ? 0.2 : Math.sin(t * 5 + b.a * 3) * (Math.sin(t * 0.4 + b.a) > 0 ? 0.6 : 0.12) + 0.15;
      b.w[0].rotation.z = -f; b.w[1].rotation.z = f;
    }
    artT -= dt;
    if (artT < 0 && lazyArt.length) {
      artT = 0.25;
      const d = (o) => { o.at.getWorldPosition(at3); return Math.hypot(at3.x - focus.x, at3.z - focus.z); };
      lazyArt.sort((a, b) => d(b) - d(a));
      for (let i = 0; i < 3 && lazyArt.length && d(lazyArt[lazyArt.length - 1]) < 75; i++) lazyArt.pop().go();
    }
  }
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 56 : 42;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  /* Draws every frame, and drops picture quality if the device cannot keep up */
  function run(update) {
    resize(); light();
    let slow = 0, last = performance.now();
    renderer.setAnimationLoop((now) => {
      const raw = (now - last) / 1000;
      last = now;
      update(clamp(raw, 0.001, 1 / 15));
      renderer.render(scene, camera);
      if (raw > 1 / 28 && raw < 0.5) slow++; else slow = Math.max(0, slow - 1);
      if (slow > 90 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(1); resize(); slow = 0; }
    });
  }

  /* The round map: water, islands and names. dots: [{x, z, c}], names: [[text, x, z]] */
  function mapBase(size, dots, names) {
    const [c, q] = newCanvas(size, size), S = (bank * 1.12) * 2, P = (v) => (0.5 + v / S) * size;
    const blob = (ox, oz, r, s, twice) => { q.beginPath(); for (let i = 0; i <= 90; i++) { const t = (i / 90) * 6.2832, e = r * wobble(twice ? t * 2 : t, s); q.lineTo(P(ox + Math.cos(t) * e), P(oz + Math.sin(t) * e)); } };
    q.fillStyle = '#6f9f45'; q.fillRect(0, 0, size, size);
    blob(0, 0, bank, 0.4, true); q.fillStyle = '#1f8f92'; q.fill(); q.lineWidth = size * 0.012; q.strokeStyle = C.sand; q.stroke();
    for (const o of islands) { blob(o.x, o.z, o.r, o.s); q.fillStyle = C.grass; q.fill(); q.lineWidth = size * 0.01; q.stroke(); }
    for (const d of dots) { q.fillStyle = d.c; q.fillRect(P(d.x) - size * 0.014, P(d.z) - size * 0.006, size * 0.028, size * 0.012); }
    q.font = `800 ${size * 0.058}px ${DISPLAY}`; q.textAlign = 'center'; q.lineJoin = 'round'; q.lineWidth = size * 0.017; q.strokeStyle = C.cream; q.fillStyle = C.ink;
    for (const [text, x, z] of names) { q.strokeText(text, P(x), P(z)); q.fillText(text, P(x), P(z)); }
    return { c, P };
  }
  function drawMap(g, base, boat, marks = []) {
    const m = base.c.width;
    g.drawImage(base.c, 0, 0);
    for (const d of marks) { g.fillStyle = d.c; g.beginPath(); g.arc(base.P(d.x), base.P(d.z), m * 0.011, 0, 7); g.fill(); }
    g.save(); g.translate(base.P(boat.x), base.P(boat.z)); g.rotate(-boat.a);
    const s = m * 0.045;
    g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.8); g.lineTo(0, s * 0.4); g.lineTo(-s * 0.72, s * 0.8); g.closePath();
    g.fillStyle = C.yellow; g.strokeStyle = C.ink; g.lineWidth = m * 0.014; g.stroke(); g.fill(); g.restore();
  }

  return {
    ...kit, scene, camera, islands, bank, hit, foam, shade, shoreD, palmsOn, plant, lilies, lampPost, rafts, jetty, sign, raftBoard, chineseNet, hut, rnd, range,
    GROUND, step, run, mapBase, drawMap, setNight: (v) => { nightTo = v ? 1 : 0; },
  };
}

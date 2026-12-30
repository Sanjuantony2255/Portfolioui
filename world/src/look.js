/*
 * The realistic look shared by Drive, World and Water mode.
 *   pbr()       a MeshStandardMaterial with a PBR surface (colour, normal and roughness) picked from its colour
 *   surface()   adds the same surface detail to a material that already exists
 *   coated()    drawing helpers for vehicles: car paint, chrome and rubber instead of plaster and rock
 *   waterPbr()  water as a MeshStandardMaterial: waves, foam and sky reflections
 *   skyLight()  sky reflections for every material
 *   makeGrade() the last pass: ACES tone mapping, cool shadows, warm highlights, vignette and film grain
 * The surface textures are painted by code when the page starts, so there is nothing to download.
 */
import * as THREE from 'three';

/* name: [roughness, metalness, metres per tile, bump, colour variation] */
const KINDS = {
  plaster: [0.92, 0, 1.7, 0.45, 0.5],
  wood: [0.72, 0, 1.15, 0.6, 0.85],
  woodUp: [0.72, 0, 1.15, 0.6, 0.85], // the same grain, for posts
  bark: [0.95, 0, 0.9, 1, 0.85],
  paint: [0.36, 0.12, 0.8, 0.05, 0.14],
  metal: [0.36, 0.82, 0.6, 0.12, 0.25],
  rubber: [0.84, 0, 0.32, 0.35, 0.4],
  rock: [0.95, 0, 1.7, 1.1, 0.8],
  soil: [1, 0, 1.9, 1.3, 1.1],
  grass: [0.96, 0, 1.6, 1.5, 1.15],
  asphalt: [0.9, 0, 1.1, 0.6, 0.6],
  leaf: [0.6, 0, 0.7, 0.45, 0.6],
  tile: [0.78, 0, 1, 0.9, 0.6],
  cloth: [0.95, 0, 0.12, 0.5, 0.35],
};
const LAYERS = Object.keys(KINDS);
const SMOOTH = { glass: [0.08, 0], lamp: [0.25, 0] }; // no texture on these

/* ---------------- Painting the textures ---------------- */
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/* Noise that repeats: u and v run from 0 to 1, with px by py cells */
function noise(u, v, px, py, s) {
  const x = u * px, y = v * py, x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b);
  const l = x0 % px, r = (x0 + 1) % px, t = y0 % py, d = (y0 + 1) % py;
  return (hash(l, t, s) * (1 - f) + hash(r, t, s) * f) * (1 - g) + (hash(l, d, s) * (1 - f) + hash(r, d, s) * f) * g;
}
const fbm = (u, v, p, s) => noise(u, v, p, p, s) * 0.5 + noise(u, v, p * 2, p * 2, s + 1) * 0.27 + noise(u, v, p * 4, p * 4, s + 2) * 0.15 + noise(u, v, p * 8, p * 8, s + 3) * 0.08;
/* Distance to the nearest stone, and which stone it is */
function stones(u, v, p, s) {
  const x = u * p, y = v * p, x0 = Math.floor(x), y0 = Math.floor(y);
  let best = 9, id = 0;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const cx = (x0 + i + p) % p, cy = (y0 + j + p) % p, dx = x0 + i + hash(cx, cy, s) - x, dy = y0 + j + hash(cx, cy, s + 1) - y, d = dx * dx + dy * dy;
    if (d < best) { best = d; id = hash(cx, cy, s + 2); }
  }
  return [Math.sqrt(best), id];
}
const grain = (u, v) => { // along u
  const bend = noise(u, v, 2, 3, 40) * 0.08, line = noise(u, (v + bend) % 1, 2, 26, 41), fine = noise(u, v, 6, 90, 42);
  const seam = Math.abs(((v * 4) % 1) - 0.5) > 0.485 ? 1 : 0;
  return [line * 0.5 + fine * 0.3 - seam, 0.42 + fine * 0.2 + seam * 0.2, 0.34 + line * 0.24 + fine * 0.12 - seam * 0.16];
};
/* Each gives [height, roughness, colour]; 0.5 leaves roughness and colour as they are */
const PAINTERS = {
  plaster: (u, v) => { const a = fbm(u, v, 4, 1), b = noise(u, v, 64, 64, 5); return [a * 0.6 + b * 0.18, 0.4 + a * 0.2, 0.4 + a * 0.18 + b * 0.03]; },
  wood: grain,
  woodUp: (u, v) => grain(v, u),
  bark: (u, v) => { const r = Math.abs(((v * 7 + noise(u, v, 5, 7, 9) * 0.5) % 1) - 0.5) * 2, c = noise(u, v, 24, 6, 10); return [r * 0.7 + c * 0.4, 0.5, 0.3 + r * 0.16 + c * 0.16]; },
  paint: (u, v) => { const a = fbm(u, v, 3, 12), b = noise(u, v, 48, 48, 16); return [b * 0.5, 0.36 + a * a * 0.5, 0.46 + a * 0.08]; },
  metal: (u, v) => { const l = noise(u, v, 3, 120, 18), a = fbm(u, v, 4, 19); return [l * 0.5, 0.3 + l * 0.2 + a * 0.24, 0.42 + l * 0.08 + a * 0.08]; },
  rubber: (u, v) => { const [d, i] = stones(u, v, 26, 22); return [d * 0.6, 0.42 + i * 0.12, 0.42 + d * 0.16]; },
  rock: (u, v) => { const a = fbm(u, v, 4, 25), [d] = stones(u, v, 6, 29), c = Math.abs(noise(u, v, 7, 7, 32) - 0.5) < 0.03 ? 1 : 0; return [a * 1.2 + d * 0.5 - c * 0.4, 0.5, 0.26 + a * 0.4 + d * 0.08 - c * 0.12]; },
  soil: (u, v) => { const a = fbm(u, v, 5, 33), [d, i] = stones(u, v, 22, 37), s = i > 0.72 ? Math.max(0, 0.42 - d) * 2 : 0; return [a * 0.7 + s * 0.8, 0.5 - s * 0.12, 0.34 + a * 0.28 + s * 0.12]; },
  grass: (u, v) => { const a = fbm(u, v, 4, 43), b = noise(u, v, 90, 22, 47), c = noise(u, v, 26, 80, 48), m = Math.max(b, c); return [m * 0.9 + a * 0.4, 0.44 + a * 0.12, 0.2 + m * 0.26 + a * 0.24]; },
  asphalt: (u, v) => { const [d, i] = stones(u, v, 34, 51), a = fbm(u, v, 3, 54); return [Math.max(0, 0.6 - d) * 0.8, 0.4 + a * 0.2, 0.38 + i * 0.14 + a * 0.1]; },
  leaf: (u, v) => { const a = fbm(u, v, 5, 57), r = Math.abs(((u * 9 + v * 3) % 1) - 0.5) * 2; return [r * 0.35 + a * 0.5, 0.38 + a * 0.24, 0.32 + a * 0.28 + r * 0.07]; },
  tile: (u, v) => { const c = Math.abs(Math.sin(u * Math.PI * 4)), r = (v * 3) % 1, a = fbm(u, v, 5, 61); return [c * 0.9 + r * 0.7, 0.4 + a * 0.2, 0.26 + a * 0.26 + c * 0.06 + r * 0.06]; },
  cloth: (u, v) => { const w = Math.sin(u * Math.PI * 16) * Math.sin(v * Math.PI * 16), a = noise(u, v, 30, 30, 65); return [w * 0.5 + a * 0.2, 0.5, 0.44 + w * 0.05 + a * 0.06]; },
};

let atlas = null;
/* One texture with a layer per surface. Red and green: slope, blue: roughness, alpha: colour. */
function textures() {
  if (atlas) return atlas;
  const small = window.matchMedia('(pointer: coarse)').matches, n = small ? 128 : 256, data = new Uint8Array(n * n * 4 * LAYERS.length), H = new Float32Array(n * n);
  LAYERS.forEach((name, l) => {
    const at = l * n * n * 4, paint = PAINTERS[name];
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const [h, r, c] = paint(x / n, y / n);
      H[i] = h; data[at + i * 4 + 2] = Math.min(255, Math.max(0, r * 255)); data[at + i * 4 + 3] = Math.min(255, Math.max(0, c * 255));
    }
    const k = 127 * (n / 256);
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const dx = H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)], dy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x];
      data[at + i * 4] = Math.min(255, Math.max(0, 127.5 + dx * k * 1.6)); data[at + i * 4 + 1] = Math.min(255, Math.max(0, 127.5 + dy * k * 1.6));
    }
  });
  atlas = new THREE.DataArrayTexture(data, n, n, LAYERS.length);
  atlas.wrapS = atlas.wrapT = THREE.RepeatWrapping;
  atlas.magFilter = THREE.LinearFilter; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true; atlas.anisotropy = small ? 2 : 6;
  atlas.needsUpdate = true;
  return atlas;
}

/* ---------------- Surface detail ---------------- */
/* The models have no useful UVs, so the texture is laid on from three sides, in metres. PBR_GROUND: from above,
   as grass, soil or asphalt depending on the colour painted there. */
const VERT_PARS = 'varying vec3 vPp; varying vec3 vPn; varying mat3 vPm;\nvoid main() {';
const VERT = `#include <begin_vertex>
  {
    mat4 pM = modelMatrix;
    #ifdef USE_INSTANCING
      pM = pM * instanceMatrix;
    #endif
    vec3 pS = max(vec3(length(pM[0].xyz), length(pM[1].xyz), length(pM[2].xyz)), 1e-5);
    #ifdef PBR_GROUND
      vPp = (pM * vec4(position, 1.)).xyz; vPn = vec3(0., 1., 0.); vPm = mat3(viewMatrix);
    #else
      vPp = position * pS; vPn = normal; vPm = mat3(viewMatrix) * mat3(pM[0].xyz / pS.x, pM[1].xyz / pS.y, pM[2].xyz / pS.z);
    #endif
  }`;
const FRAG_PARS = `uniform highp sampler2DArray tPbr; uniform vec4 uPbr; // layer, tiles per metre, bump, colour
varying vec3 vPp; varying vec3 vPn; varying mat3 vPm;
void main() {`;
const FRAG = `#include <color_fragment>
  vec4 pT; vec3 pG;
  #ifdef PBR_GROUND
  {
    float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
    float green = smoothstep(.0, .05, diffuseColor.g - max(diffuseColor.r, diffuseColor.b)), grey = 1. - smoothstep(.12, .3, (hi - lo) / max(hi, .001));
    vec2 q = vPp.xz * uPbr.y;
    pT = mix(mix(texture(tPbr, vec3(q, ${LAYERS.indexOf('soil')}.)), texture(tPbr, vec3(q * 1.7, ${LAYERS.indexOf('asphalt')}.)), grey), texture(tPbr, vec3(q * 1.2, ${LAYERS.indexOf('grass')}.)), green);
    pT.a *= .72 + .56 * texture(tPbr, vec3(q * .083, ${LAYERS.indexOf('plaster')}.)).a; // large patches hide the repeat
    pG = vec3(pT.r - .5, 0., pT.g - .5) * 2.;
  }
  #else
  {
    vec3 w = pow(abs(normalize(vPn)) + 1e-4, vec3(6.)), q = vPp * uPbr.y; w /= w.x + w.y + w.z;
    vec4 a = texture(tPbr, vec3(q.zy, uPbr.x)), b = texture(tPbr, vec3(q.xz, uPbr.x)), c = texture(tPbr, vec3(q.xy, uPbr.x));
    pT = a * w.x + b * w.y + c * w.z;
    pG = (vec3(0., a.g - .5, a.r - .5) * w.x + vec3(b.r - .5, 0., b.g - .5) * w.y + vec3(c.r - .5, c.g - .5, 0.) * w.z) * 2.;
  }
  #endif
  diffuseColor.rgb *= mix(1., pT.a * 2., uPbr.w);`;

export function surface(material, kind, { bump = 1, tint = 1, size = 1 } = {}) {
  const ground = kind === 'ground', [, , metres, b, t] = KINDS[ground ? 'soil' : kind];
  const uPbr = { value: new THREE.Vector4(ground ? 0 : LAYERS.indexOf(kind), 1 / (metres * size), b * bump, t * tint) };
  if (ground) material.defines = { ...material.defines, PBR_GROUND: '' };
  material.onBeforeCompile = (s) => {
    s.uniforms.tPbr = { value: textures() };
    s.uniforms.uPbr = uPbr;
    s.vertexShader = s.vertexShader.replace('void main() {', VERT_PARS).replace('#include <begin_vertex>', VERT);
    s.fragmentShader = s.fragmentShader.replace('void main() {', FRAG_PARS).replace('#include <color_fragment>', FRAG)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor * (.2 + pT.b * 1.6), .04, 1.);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  { vec3 g = vPm * pG; normal = normalize(normal - uPbr.z * (g - dot(g, normal) * normal)); }');
  };
  return material;
}

/* What a thing is made of, going by its paint. coat: it is part of a vehicle. */
const KNOWN = {
  '#c4502c': 'tile', '#b9552f': 'soil', '#9a4326': 'soil', '#a8553a': 'soil', '#e3bd74': 'soil', '#ecd29a': 'soil', '#1f1a17': 'paint', '#8d5a3a': 'plaster',
  '#9b7650': 'bark', '#5b3a1f': 'bark', '#8d8780': 'rock', '#8d8578': 'rock', '#8d979c': 'metal', '#8f9496': 'metal', '#6d7a82': 'metal', '#6a6e75': 'metal',
  '#d9dde0': 'metal', '#dfe6ec': 'metal', '#c4ced4': 'metal', '#c9ced3': 'metal', '#d3dedd': 'metal', '#3d6f82': 'glass', '#2f4450': 'glass', '#1b2a33': 'glass',
};
const hsl = {}, tone = new THREE.Color();
function kindOf(color, coat) {
  const key = String(color).toLowerCase();
  if (KNOWN[key]) return KNOWN[key];
  tone.set(color).getHSL(hsl, THREE.SRGBColorSpace);
  const h = hsl.h * 360, { s, l } = hsl;
  if (l < 0.2 && s < 0.3) return 'rubber';
  if (coat) return 'paint';
  if (h > 65 && h < 155 && s > 0.15) return 'leaf';
  if (h > 16 && h < 46 && s > 0.2 && s < 0.78 && l < 0.64) return 'wood';
  if (s > 0.45 && l < 0.7) return 'paint';
  return s < 0.16 && l < 0.65 ? 'rock' : 'plaster';
}

/* A MeshStandardMaterial. Takes the usual settings, plus pbr: a surface name, and coat: part of a vehicle */
export function pbr({ pbr: kind, coat, ...p } = {}) {
  kind ||= p.map ? 'print' : p.transparent && p.opacity < 0.7 ? 'glass' : p.emissive && !p.side ? 'lamp' : p.flatShading && p.color === '#ffffff' ? 'leaf' : kindOf(p.color ?? '#ffffff', coat);
  const [roughness, metalness] = SMOOTH[kind] || (kind === 'print' ? [0.58, 0] : KINDS[kind === 'ground' ? 'soil' : kind]);
  const m = new THREE.MeshStandardMaterial({ roughness, metalness, ...p });
  if (SMOOTH[kind]) return m;
  return kind === 'print' ? surface(m, 'paint', { bump: 0.6 }) : surface(m, kind);
}

/* box() and cyl() turn the grain of wooden posts upright */
export const upright = (color, tall) => (tall && kindOf(color) === 'wood' ? { pbr: 'woodUp' } : undefined);

export function coated(kit) {
  const mat = (color, extra) => kit.mat(color, { ...extra, coat: true }), own = (c) => (c.isMaterial ? c : mat(c));
  return { ...kit, mat, box: (g, w, h, d, c, ...at) => kit.box(g, w, h, d, own(c), ...at), cyl: (g, a, b, h, c, ...at) => kit.cyl(g, a, b, h, own(c), ...at) };
}

/* ---------------- Water ---------------- */
/* vertex: GLSL that may move `w` (world position). fragment: GLSL that sets wC (colour), wN (normal, world), wF (foam 0-1) and wE (extra light) */
export function waterPbr({ uniforms, pars, vertexPars = '', vertex = '', fragment }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('void main() {', `varying vec3 vW; ${vertexPars}\nvoid main() {`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;\n { vec4 w = modelMatrix * vec4(position, 1.); ${vertex} transformed.y += w.y - (modelMatrix * vec4(position, 1.)).y; vW = w.xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vW; ${pars}\nvoid main() {`)
      .replace('#include <color_fragment>', `vec3 wC, wN = vec3(0., 1., 0.), wE = vec3(0.); float wF = 0., wFar = length(cameraPosition - vW);\n { ${fragment} }\n diffuseColor.rgb = pow(max(wC, 0.), vec3(2.2));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(.07 + wFar * .0012, .07, .32), .95, wF);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += wE;');
  };
  return m;
}

/* ---------------- Sky reflections ---------------- */
/* Draws a sky into an environment map. sky: a material for the inside of a ball, or { top, horizon, ground, sun, sunDir } */
export function skyLight(renderer, sky) {
  const mat = sky.isMaterial ? sky : new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { a: { value: new THREE.Color(sky.top) }, b: { value: new THREE.Color(sky.horizon) }, c: { value: new THREE.Color(sky.ground) }, d: { value: new THREE.Color(sky.sun) }, s: { value: sky.sunDir.clone().normalize() }, k: { value: sky.power ?? 6 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 a, b, c, d, s; uniform float k;
      void main(){ vec3 v = normalize(vD); vec3 o = v.y > 0. ? mix(b, a, smoothstep(0., .6, v.y)) : mix(b*.8, c, smoothstep(0., .12, -v.y));
        gl_FragColor = vec4(o + d*k*pow(max(dot(v, s), 0.), 220.), 1.); }`,
  });
  const scene = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mat), gen = new THREE.PMREMGenerator(renderer);
  scene.add(ball);
  const tex = gen.fromScene(scene, 0, 0.1, 100).texture;
  gen.dispose(); ball.geometry.dispose();
  if (mat !== sky) mat.dispose();
  return tex;
}

/* ---------------- The last pass ---------------- */
/* Draws the scene in high range first, then onto the page. still: no moving grain (reduced motion) */
export function makeGrade(renderer, { low = false, still = false, exposure = 1.1 } = {}) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.info.autoReset = false; // so the counts still cover the scene, not only this pass
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: low ? 2 : 4 });
  const U = { tScene: { value: rt.texture }, uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D tScene; uniform float uTime; varying vec2 vUv;
      float rand(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec3 c = max(texture2D(tScene, vUv).rgb, 0.);
        c *= 1.-.42*smoothstep(.35, 1.05, length((vUv-.5)*vec2(1.35, 1.25)));         // soft vignette
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        c = gl_FragColor.rgb;
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = mix(vec3(l), c, 1.08);                                                     // ACES takes some colour away
        c *= mix(vec3(.92, .98, 1.10), vec3(1.), smoothstep(.0, .5, l));               // cool shadows
        c *= mix(vec3(1.), vec3(1.03, 1.005, .955), smoothstep(.45, .95, l));           // warm highlights
        c += (rand(gl_FragCoord.xy+uTime)-.5)*mix(.026, .016, l);                       // light film grain
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }`,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(geo, mat), stage = new THREE.Scene(), eye = new THREE.Camera(), size = new THREE.Vector2();
  quad.frustumCulled = false;
  stage.add(quad);
  return {
    render(scene, camera) {
      renderer.info.reset();
      renderer.getDrawingBufferSize(size);
      if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      if (!still) U.uTime.value = (U.uTime.value + 7.13) % 611;
      renderer.setRenderTarget(rt);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(stage, eye);
    },
    /* For slow devices: gives up smooth edges */
    relax() { if (rt.samples) { rt.samples = 0; rt.dispose(); } },
  };
}

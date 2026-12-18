/*
 * Sanju Antony — 3D mode scene (Three.js)
 *
 * Source file. The page loads the bundled, minified copy: ../assets/js/scene.min.js
 * Rebuild after editing (from the repository root):
 *   npm install three esbuild
 *   npx esbuild 3d/src/scene.js --bundle --minify --format=iife --target=es2020 --outfile=3d/assets/js/scene.min.js
 *
 * What it draws:
 *   1. #scene (fixed, full screen): a shape-shifting crystal anchored to .hero-visual,
 *      orbit rings, and a star field that drifts as the page scrolls.
 *   2. .globe canvas: the skills from .skill-groups as badges on a sphere you can drag.
 * If WebGL is unavailable it adds .no-webgl to <html> and the CSS fallbacks take over.
 */
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  Color,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => window.innerWidth < 760;

const COLORS = {
  ember: new Color('#ff7a45'),
  rose: new Color('#ff3d8b'),
  violet: new Color('#7c5cff'),
  cyan: new Color('#7fe7ff'),
  white: new Color('#f4f1ff'),
};

/* 3D simplex noise — Ian McEwan, Ashima Arts (MIT licence) */
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

/* A sphere whose surface flows with noise; colour shifts ember → rose → violet with an iridescent rim. */
function crystalMaterial(amp) {
  return new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAmp: { value: amp },
      uC1: { value: COLORS.ember },
      uC2: { value: COLORS.rose },
      uC3: { value: COLORS.violet },
    },
    vertexShader: NOISE + /* glsl */ `
      uniform float uTime;
      uniform float uAmp;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vDisp;

      float field(vec3 p) {
        float n = snoise(p * 0.95 + vec3(uTime * 0.16, uTime * 0.11, 0.0));
        n += 0.35 * snoise(p * 2.3 - vec3(0.0, uTime * 0.22, uTime * 0.09));
        return n * uAmp;
      }

      void main() {
        vec3 p = position;
        vec3 n = normalize(normal);
        vec3 t = normalize(abs(n.y) > 0.99 ? cross(n, vec3(1.0, 0.0, 0.0)) : cross(n, vec3(0.0, 1.0, 0.0)));
        vec3 b = normalize(cross(n, t));
        float e = 0.02;
        vec3 p0 = p + n * field(p);
        vec3 pt = (p + t * e) + n * field(p + t * e);
        vec3 pb = (p + b * e) + n * field(p + b * e);
        vec3 dn = normalize(cross(pt - p0, pb - p0));
        if (dot(dn, n) < 0.0) dn = -dn;

        vDisp = field(p);
        vec4 mv = modelViewMatrix * vec4(p0, 1.0);
        vNormal = normalize(normalMatrix * dn);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAmp;
      uniform vec3 uC1;
      uniform vec3 uC2;
      uniform vec3 uC3;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vDisp;

      void main() {
        vec3 n = normalize(vNormal);
        float fres = pow(1.0 - max(dot(n, normalize(vView)), 0.0), 2.4);
        float k = clamp(vDisp / max(uAmp, 0.001) * 0.5 + 0.5, 0.0, 1.0);
        vec3 base = mix(uC3, uC2, smoothstep(0.1, 0.6, k));
        base = mix(base, uC1, smoothstep(0.55, 0.95, k));
        float band = 0.5 + 0.5 * sin(dot(n, vec3(2.0, 3.0, 1.2)) * 3.0 + uTime * 0.7);
        vec3 light = normalize(vec3(-0.5, 0.8, 0.6));
        float diff = max(dot(n, light), 0.0);
        float spec = pow(max(dot(reflect(-light, n), normalize(vView)), 0.0), 28.0);
        vec3 col = base * (0.35 + 0.55 * diff) + base * band * 0.18;
        col += fres * mix(vec3(1.0, 0.75, 0.9), vec3(0.6, 0.85, 1.0), band) * 0.85;
        col += spec * 0.5;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function makeRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/* ------------------------------------------------------------------ */
/* 1. Background: crystal + rings + star field                         */
/* ------------------------------------------------------------------ */
function initBackground() {
  const canvas = document.getElementById('scene');
  const anchor = document.querySelector('.hero-visual');
  if (!canvas) return false;

  let renderer;
  try {
    renderer = makeRenderer(canvas);
  } catch (err) {
    return false;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(0, 0, 12);

  /* crystal */
  const crystal = new Group();
  scene.add(crystal);
  const crystalMat = crystalMaterial(0.3);
  const core = new Mesh(new IcosahedronGeometry(1, small() ? 20 : 36), crystalMat);
  crystal.add(core);

  const shell = new LineSegments(
    new EdgesGeometry(new IcosahedronGeometry(1.42, 1)),
    new LineBasicMaterial({ color: COLORS.violet, transparent: true, opacity: 0.32 })
  );
  crystal.add(shell);

  const ringA = new Mesh(
    new TorusGeometry(1.82, 0.007, 8, 240),
    new MeshBasicMaterial({ color: COLORS.rose, transparent: true, opacity: 0.6 })
  );
  ringA.rotation.set(1.2, 0.2, 0);
  crystal.add(ringA);

  const ringB = new Mesh(
    new TorusGeometry(2.08, 0.005, 8, 240),
    new MeshBasicMaterial({ color: COLORS.ember, transparent: true, opacity: 0.38 })
  );
  ringB.rotation.set(0.35, 0.95, 0);
  crystal.add(ringB);

  // two small moons riding the rings
  const moonGeo = new IcosahedronGeometry(0.075, 1);
  const moonA = new Mesh(moonGeo, new MeshBasicMaterial({ color: COLORS.cyan }));
  const moonB = new Mesh(moonGeo, new MeshBasicMaterial({ color: COLORS.ember }));
  ringA.add(moonA);
  ringB.add(moonB);

  /* star field: wraps vertically so it never runs out while scrolling */
  const count = small() ? 650 : 1500;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const palette = [COLORS.ember, COLORS.rose, COLORS.violet, COLORS.cyan, COLORS.white, COLORS.white];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 70;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 80;
    pos[i * 3 + 2] = -Math.random() * 44 + 4;
    const c = palette[(Math.random() * palette.length) | 0];
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
    size[i] = Math.random() * 1.6 + 0.5;
  }
  const starGeo = new BufferGeometry();
  starGeo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  starGeo.setAttribute('aColor', new Float32BufferAttribute(col, 3));
  starGeo.setAttribute('aSize', new Float32BufferAttribute(size, 1));
  const starMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uPixel: { value: renderer.getPixelRatio() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScroll;
      uniform float uPixel;
      attribute vec3 aColor;
      attribute float aSize;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uScroll + 40.0, 80.0) - 40.0;
        p.x += sin(uTime * 0.12 + position.y * 0.25) * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uPixel * (22.0 / -mv.z) * 3.0;
        gl_Position = projectionMatrix * mv;
        vColor = aColor;
        float twinkle = 0.6 + 0.4 * sin(uTime * 1.3 + position.x * 4.0 + position.z);
        vAlpha = twinkle * smoothstep(-48.0, -6.0, mv.z) * 0.9;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor, a * a * vAlpha);
        #include <colorspace_fragment>
      }`,
  });
  const stars = new Points(starGeo, starMat);
  scene.add(stars);

  /* interaction state */
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let hover = 0;
  let hoverTarget = 0;
  let pulse = 0;
  let scrollVel = 0;
  let lastScroll = window.scrollY;

  window.addEventListener('pointermove', (e) => {
    mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });
  if (anchor) {
    anchor.addEventListener('pointerenter', () => { hoverTarget = 1; });
    anchor.addEventListener('pointerleave', () => { hoverTarget = 0; });
    anchor.addEventListener('click', () => { pulse = 1; requestRender(); });
  }

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  /* keep the crystal centred on .hero-visual and sized to it */
  function placeCrystal() {
    if (!anchor) {
      crystal.visible = false;
      return;
    }
    const r = anchor.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.bottom < -80 || r.top > vh + 80) {
      crystal.visible = false;
      return;
    }
    crystal.visible = true;
    const halfH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const halfW = halfH * camera.aspect;
    const cx = ((r.left + r.width / 2) / window.innerWidth) * 2 - 1;
    const cy = -(((r.top + r.height / 2) / vh) * 2 - 1);
    crystal.position.set(cx * halfW, cy * halfH, 0);
    const diameter = (Math.min(r.width, r.height) / vh) * 2 * halfH;
    crystal.scale.setScalar(diameter / 4.6);
  }

  /* slow device? render fewer pixels (checked over ~2 s, at most twice) */
  const ratios = [Math.min(window.devicePixelRatio || 1, 1.75), 1, 0.75].filter((r, i, all) => i === 0 || r < all[0]);
  let ratioStep = 0;
  let frames = 0;
  let since = 0;
  function adapt(now) {
    if (ratioStep >= ratios.length - 1 || document.hidden) return;
    if (!since) since = now;
    frames += 1;
    if (now - since < 2000) return;
    const fps = (frames * 1000) / (now - since);
    frames = 0;
    since = now;
    if (fps < 30) {
      ratioStep += 1;
      renderer.setPixelRatio(ratios[ratioStep]);
      starMat.uniforms.uPixel.value = ratios[ratioStep];
      resize();
    }
  }
  document.addEventListener('visibilitychange', () => { frames = 0; since = 0; });

  let needsRender = true;
  function requestRender() {
    needsRender = true;
    if (reduceMotion) requestAnimationFrame(draw);
  }

  function draw(now) {
    const t = reduceMotion ? 6 : (now || 0) / 1000;
    const y = window.scrollY;
    scrollVel += (y - lastScroll - scrollVel) * 0.2;
    lastScroll = y;

    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    hover += (hoverTarget - hover) * 0.06;
    pulse *= 0.94;

    placeCrystal();
    crystalMat.uniforms.uTime.value = t;
    crystalMat.uniforms.uAmp.value = 0.3 + hover * 0.14 + pulse * 0.35;

    if (!reduceMotion) {
      core.rotation.y = t * 0.15 + mouse.x * 0.5;
      core.rotation.x = mouse.y * 0.35;
      shell.rotation.y = -t * 0.08 + mouse.x * 0.25;
      shell.rotation.x = t * 0.05;
      ringA.rotation.z = t * 0.35;
      ringB.rotation.z = -t * 0.25 - scrollVel * 0.002;
      moonA.position.set(Math.cos(t * 0.9) * 1.82, Math.sin(t * 0.9) * 1.82, 0);
      moonB.position.set(Math.cos(-t * 0.6 + 2) * 2.08, Math.sin(-t * 0.6 + 2) * 2.08, 0);
      stars.rotation.y = mouse.x * 0.05;
      stars.rotation.x = mouse.y * 0.03;
    } else {
      moonA.position.set(1.82, 0, 0);
      moonB.position.set(-2.08, 0, 0);
    }
    starMat.uniforms.uTime.value = t;
    starMat.uniforms.uScroll.value = y * 0.012;

    renderer.render(scene, camera);
    needsRender = false;
    if (!reduceMotion) {
      adapt(now);
      requestAnimationFrame(draw);
    }
  }

  resize();
  window.addEventListener('resize', () => { resize(); requestRender(); });
  if (reduceMotion) {
    window.addEventListener('scroll', requestRender, { passive: true });
  }
  requestAnimationFrame(draw);
  return true;
}

/* ------------------------------------------------------------------ */
/* 2. Skills globe                                                     */
/* ------------------------------------------------------------------ */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* draws one skill badge (icon + name) onto a canvas texture */
function badgeTexture(name, iconSrc) {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  let icon = null;

  function paint() {
    ctx.clearRect(0, 0, S, S);
    roundRect(ctx, 10, 10, S - 20, S - 20, 46);
    ctx.fillStyle = 'rgba(18, 14, 36, 0.92)';
    ctx.fill();
    const g = ctx.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#ff7a45');
    g.addColorStop(0.5, '#ff3d8b');
    g.addColorStop(1, '#7c5cff');
    ctx.lineWidth = 5;
    ctx.strokeStyle = g;
    ctx.stroke();

    // white disc behind the logo keeps every icon readable
    ctx.beginPath();
    ctx.arc(S / 2, 104, 62, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    if (icon) {
      const box = 84;
      const k = Math.min(box / icon.naturalWidth, box / icon.naturalHeight);
      const w = icon.naturalWidth * k;
      const h = icon.naturalHeight * k;
      ctx.drawImage(icon, S / 2 - w / 2, 104 - h / 2, w, h);
    }

    let fontSize = 30;
    ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    while (ctx.measureText(name).width > S - 44 && fontSize > 18) {
      fontSize -= 1;
      ctx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
    }
    ctx.fillStyle = '#f4f1ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, S / 2, 206);
    texture.needsUpdate = true;
  }

  paint();
  const img = new Image();
  img.onload = () => {
    icon = img;
    paint();
  };
  img.src = iconSrc;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);
  return texture;
}

function initGlobe() {
  const wrap = document.querySelector('.globe');
  const chips = Array.from(document.querySelectorAll('.skill-groups .chip'));
  if (!wrap || !chips.length) return;
  const canvas = wrap.querySelector('canvas');

  let renderer;
  try {
    renderer = makeRenderer(canvas);
  } catch (err) {
    wrap.hidden = true;
    return;
  }

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  camera.position.z = 11.6;
  const world = new Group();
  scene.add(world);
  world.rotation.x = 0.25;

  const coreMat = crystalMaterial(0.22);
  world.add(new Mesh(new IcosahedronGeometry(0.95, 20), coreMat));
  world.add(new LineSegments(
    new EdgesGeometry(new IcosahedronGeometry(2.62, 2)),
    new LineBasicMaterial({ color: COLORS.violet, transparent: true, opacity: 0.12, depthWrite: false })
  ));

  const R = 2.62;
  const sprites = [];
  const n = chips.length;
  chips.forEach((chip, i) => {
    const yy = 1 - ((i + 0.5) / n) * 2;
    const rad = Math.sqrt(1 - yy * yy);
    const th = i * Math.PI * (3 - Math.sqrt(5));
    const img = chip.querySelector('img');
    const name = chip.textContent.trim();
    const sprite = new Sprite(new SpriteMaterial({
      map: badgeTexture(name, img.currentSrc || img.src),
      transparent: true,
      depthWrite: false,
    }));
    sprite.position.set(Math.cos(th) * rad * R, yy * R, Math.sin(th) * rad * R);
    world.add(sprite);
    sprites.push(sprite);
  });

  /* dragging with inertia */
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let velX = reduceMotion ? 0 : 0.004;
  let velY = 0;
  const auto = reduceMotion ? 0 : 0.0035;

  wrap.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    wrap.classList.add('dragging');
    wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    velX = dx * 0.006;
    velY = dy * 0.004;
    world.rotation.y += velX;
    world.rotation.x = MathUtils.clamp(world.rotation.x + velY, -0.9, 0.9);
    if (reduceMotion) render();
  });
  const stop = () => {
    dragging = false;
    wrap.classList.remove('dragging');
  };
  wrap.addEventListener('pointerup', stop);
  wrap.addEventListener('pointercancel', stop);

  function resize() {
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const v = new Vector3();
  function render(now) {
    coreMat.uniforms.uTime.value = reduceMotion ? 6 : (now || 0) / 1000;
    for (const s of sprites) {
      s.getWorldPosition(v);
      const depth = (v.z + R) / (2 * R); // 0 = back, 1 = front
      s.material.opacity = 0.22 + 0.78 * depth;
      const k = 0.62 + 0.36 * depth;
      s.scale.set(k, k, 1);
    }
    renderer.render(scene, camera);
  }

  let visible = false;
  let running = false;
  function loop(now) {
    if (!visible) {
      running = false;
      return;
    }
    if (!dragging) {
      velX += (auto - velX) * 0.03;
      velY *= 0.92;
      world.rotation.y += velX;
      world.rotation.x = MathUtils.clamp(world.rotation.x + velY, -0.9, 0.9);
    }
    render(now);
    requestAnimationFrame(loop);
  }

  // only animate while the globe is on screen
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible && !running && !reduceMotion) {
      running = true;
      requestAnimationFrame(loop);
    } else if (visible && reduceMotion) {
      render();
    }
  }, { rootMargin: '100px' }).observe(wrap);

  new ResizeObserver(() => {
    resize();
    render();
  }).observe(wrap);
  resize();
  render();

  // repaint once the badge icons and fonts have arrived (needed when nothing is animating)
  window.addEventListener('load', () => render());
}

/* ------------------------------------------------------------------ */
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch (err) {
    return false;
  }
}

function start() {
  const ok = webglAvailable() && initBackground();
  if (!ok) {
    document.documentElement.classList.add('no-webgl');
    return;
  }
  initGlobe();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}

/*
 * What the Water and Fishing pages share around the 3D scene: page content, keys and on-screen
 * buttons, menus, the panel, camera dragging and sound. The markup and styles match World mode.
 */
export const root = document.documentElement;
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarse = window.matchMedia('(pointer: coarse)').matches;
export const LOW = coarse || (navigator.hardwareConcurrency || 8) <= 4;

/* The profile, read from the page so there is one copy of the text per page */
export const projects = $$('#work .project').map((el) => ({
  el, title: $('h3', el).textContent.trim(), img: $('img', el)?.getAttribute('src'), contain: !!$('.logo-img', el), qa: el.dataset.category === 'qa',
}));
export const certs = $$('#certifications .cert').map((el) => ({
  title: $('span', el).textContent.trim(), img: $('img', el).getAttribute('src'), full: el.dataset.full, name: el.dataset.title,
}));
export const skills = $$('#skills .chip').map((el) => ({ title: el.textContent.trim(), img: $('img', el).getAttribute('src'), group: $('h3', el.closest('.skill-group'))?.textContent.trim() || 'Skills' }));
export const jobs = $$('#experience .timeline > li').map((el) => ({ el, title: $('h3', el).textContent.trim(), org: $('.org', el).textContent.trim().split('·')[0].replace(/,.*/, '').trim() }));
export const studies = $$('#education .edu');

const KEYS = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'brake', ShiftLeft: 'boost', ShiftRight: 'boost',
};

/* on: { key(code, e), steer(), } called for other keys, and when the visitor takes the controls */
export function makeUI(canvas, on) {
  const ui = { playing: false, paused: false, input: { up: 0, down: 0, left: 0, right: 0, brake: 0, boost: 0 } };
  const { input } = ui;
  const press = ui.press = (sel, v) => $(sel).setAttribute('aria-pressed', String(v));

  /* ---- Keys and held buttons ---- */
  const keysDown = new Set(), held = new Map(), holdButtons = $$('[data-hold]');
  function sync() {
    if (keysDown.size || held.size) on.steer?.();
    for (const k of Object.keys(input)) input[k] = 0;
    for (const c of keysDown) input[KEYS[c]] = 1;
    for (const b of held.values()) input[b.dataset.hold] = 1;
    for (const b of holdButtons) b.classList.toggle('is-active', !!input[b.dataset.hold]);
  }
  const releaseAll = ui.release = () => { keysDown.clear(); held.clear(); sync(); on.release?.(); };
  window.addEventListener('blur', releaseAll);
  window.addEventListener('keydown', (e) => {
    if (!ui.playing || ui.paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target.closest?.('button, a');
    if (e.code === 'Space' || e.code === 'Enter') {
      if (onButton) return;
      if (on.key(e.code, e)) { e.preventDefault(); return; }
    }
    if (KEYS[e.code]) { keysDown.add(e.code); sync(); e.preventDefault(); return; }
    if (!e.repeat) on.key(e.code, e);
  });
  window.addEventListener('keyup', (e) => { on.keyup?.(e.code); if (keysDown.delete(e.code)) sync(); });
  const letGo = (e) => { if (held.delete(e.pointerId)) sync(); };
  for (const b of holdButtons) {
    b.addEventListener('pointerdown', (e) => { if (e.button || ui.paused) return; e.preventDefault(); b.setPointerCapture(e.pointerId); held.set(e.pointerId, b); sync(); });
    b.addEventListener('pointermove', (e) => { // slide from one arrow to the next
      const now = held.get(e.pointerId), over = now && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-hold]');
      if (over && over !== now) { held.set(e.pointerId, over); sync(); }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, letGo);
  }
  $('.hud').addEventListener('contextmenu', (e) => e.preventDefault());

  /* ---- Drag to look around, wheel or pinch to zoom ---- */
  const view = ui.view = { az: 0, zoom: 1, dragging: false };
  const touches = new Map();
  let pinch = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointerdown', (e) => { if (!ui.playing) return; touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); if (touches.size === 2) pinch = spread(); view.dragging = true; });
  canvas.addEventListener('pointermove', (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    const dx = e.clientX - t.x;
    t.x = e.clientX; t.y = e.clientY;
    if (touches.size === 1) view.az = clamp(view.az - dx * 0.006, -2.4, 2.4);
    else { const d = spread(); if (pinch > 0 && d > 0) view.zoom = clamp((view.zoom * pinch) / d, 0.6, 1.9); pinch = d; }
  });
  const endDrag = (e) => { touches.delete(e.pointerId); pinch = touches.size === 2 ? spread() : 0; view.dragging = touches.size > 0; };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, endDrag);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoom = clamp(view.zoom * Math.exp(e.deltaY * 0.0011), 0.6, 1.9); }, { passive: false });

  /* ---- Panel ---- */
  const dlg = $('.panel'), body = $('.panel-body');
  function show(node, wide, head) {
    releaseAll();
    ui.paused = true;
    dlg.classList.toggle('panel-wide', !!wide);
    body.replaceChildren(...(head ? [head, node] : [node]));
    if (!dlg.open) dlg.showModal();
    body.scrollTop = 0;
  }
  const bare = (el) => { const c = el.cloneNode(true); c.removeAttribute('id'); c.removeAttribute('aria-labelledby'); $$('[id]', c).forEach((e) => e.removeAttribute('id')); return c; };
  const make = ui.make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  ui.show = show;
  ui.section = (id, head) => show(bare($(`#${id}`)), id === 'education', head);
  ui.project = (p, head) => { const c = bare(p.el); c.classList.add('project-solo'); show(c, false, head); };
  ui.cert = (c, head) => {
    const f = make('figure', 'cert-view'), i = new Image();
    i.src = c.full; i.alt = c.name;
    f.append(i, make('figcaption', '', c.name));
    show(f, true, head);
  };
  ui.close = () => dlg.close();
  ui.text = () => body.textContent.trim();
  dlg.addEventListener('close', () => { ui.paused = false; body.replaceChildren(); on.closed?.(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  $('.panel-close').addEventListener('click', () => dlg.close());
  for (const t of ['pointerdown', 'wheel', 'keydown']) dlg.addEventListener(t, () => on.reading?.(), { passive: true });
  const bar = $('.auto-bar'), barText = $('span', bar), barBtn = $('button', bar);
  ui.bar = (t, stay) => { bar.hidden = !t; if (barText.textContent !== t) barText.textContent = t; barBtn.hidden = !!stay; };

  /* ---- Toast and menus ---- */
  const toastEl = $('.toast');
  let toastT;
  ui.toast = (t) => { toastEl.textContent = t; toastEl.classList.add('is-on'); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-on'), 2800); };
  const menus = [];
  ui.menu = (btnSel, listSel, attr, pick) => {
    const btn = $(btnSel), list = $(listSel);
    const m = { set: (v) => { if (v) menus.forEach((o) => o !== m && o.set(false)); list.hidden = !v; btn.setAttribute('aria-expanded', String(v)); } };
    menus.push(m);
    btn.addEventListener('click', () => m.set(list.hidden));
    list.addEventListener('click', (e) => { const b = e.target.closest(`[data-${attr}]`); if (!b) return; pick(b.dataset[attr], b); m.set(false); b.blur(); });
    window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && !list.hidden) { m.set(false); btn.focus(); } });
  };
  const map = $('.map');
  map?.addEventListener('click', () => map.classList.toggle('is-big'));
  // Mouse clicks should not leave a button focused, or Space would press it again
  $$('.hud button').forEach((b) => b.addEventListener('click', (e) => { if (e.detail) b.blur(); }));

  /* ---- Sound: made in code, starts with the first click ---- */
  let audio = null, soundOn = true;
  const sound = ui.sound = {
    start() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (audio || !AC) return;
      const ctx = new AC(), master = ctx.createGain();
      master.gain.value = soundOn ? 0.5 : 0;
      master.connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (freq, vol) => {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
        s.connect(f).connect(g).connect(master); s.start();
        return { f, g };
      };
      const lap = loop(380, 0.05), wash = loop(900, 0);
      const swell = ctx.createOscillator(), sg = ctx.createGain(); // water slapping the hull
      swell.frequency.value = 0.35; sg.gain.value = 0.03; swell.connect(sg).connect(lap.g.gain); swell.start();
      const osc = ctx.createOscillator(), eng = ctx.createGain(), lp = ctx.createBiquadFilter();
      osc.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 300; eng.gain.value = 0;
      osc.connect(lp).connect(eng).connect(master); osc.start();
      audio = { ctx, master, noise, wash, osc, eng, lp };
    },
    engine(v, tone, vol = 1) {
      if (!audio) return;
      const t = audio.ctx.currentTime, live = ui.playing && !ui.paused ? 1 : 0;
      audio.osc.frequency.setTargetAtTime((38 + v * 5) * tone, t, 0.08);
      audio.lp.frequency.setTargetAtTime(220 + v * 40, t, 0.1);
      audio.eng.gain.setTargetAtTime(live * vol * (0.035 + clamp(v / 90, 0, 0.07)), t, 0.1);
      audio.wash.g.gain.setTargetAtTime(live * clamp(v / 60, 0, 0.16), t, 0.15);
    },
    splash(v = 0.5, tone = 1200) {
      if (!audio) return;
      const s = audio.ctx.createBufferSource(), f = audio.ctx.createBiquadFilter(), g = audio.ctx.createGain(), t = audio.ctx.currentTime;
      s.buffer = audio.noise; f.type = 'bandpass'; f.frequency.value = tone; f.Q.value = 0.7;
      g.gain.setValueAtTime(clamp(v, 0, 1) * 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      s.connect(f).connect(g).connect(audio.master); s.start(t, Math.random(), 0.5);
    },
    beep(freq, at = 0, len = 0.1, type = 'triangle', vol = 0.15) {
      if (!audio) return;
      const t = audio.ctx.currentTime + at, o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(g).connect(audio.master); o.start(t); o.stop(t + len);
    },
    toggle() {
      soundOn = !soundOn;
      press('.btn-sound', soundOn);
      $('.btn-sound i').className = `fas ${soundOn ? 'fa-volume-up' : 'fa-volume-mute'}`;
      if (audio) audio.master.gain.setTargetAtTime(soundOn ? 0.5 : 0, audio.ctx.currentTime, 0.05);
    },
  };
  $('.btn-sound').addEventListener('click', sound.toggle);
  document.addEventListener('visibilitychange', () => { if (audio) (document.hidden ? audio.ctx.suspend() : audio.ctx.resume()); });

  $('.start-btn').addEventListener('click', () => {
    if (ui.playing) return;
    ui.playing = true;
    root.classList.add('is-playing');
    $('.intro').inert = true;
    $('.hud').inert = false;
    sound.start();
    canvas.focus({ preventScroll: true });
    on.begin?.();
  });
  return ui;
}

/*
 * Small helpers for older phones and browsers (old Android Chrome / WebView, older Safari).
 * Loaded before the 3D bundles on the World, Water, Drive and 3D pages. Plain ES5 on purpose,
 * so it runs everywhere. Each helper only fills a gap; modern browsers skip all of it.
 */
(function () {
  'use strict';
  var root = document.documentElement;

  function define(obj, name, fn) {
    if (obj && !obj[name]) Object.defineProperty(obj, name, { value: fn, writable: true, configurable: true });
  }

  // globalThis (Chrome 71)
  if (typeof globalThis === 'undefined') window.globalThis = window;

  // Array / String / TypedArray .at() (Chrome 92, Safari 15.4): three.js uses it
  function at(n) {
    n = Math.trunc ? Math.trunc(n) || 0 : parseInt(n, 10) || 0;
    if (n < 0) n += this.length;
    return n < 0 || n >= this.length ? undefined : this[n];
  }
  define(Array.prototype, 'at', at);
  define(String.prototype, 'at', at);
  if (window.Int8Array) define(Object.getPrototypeOf(Int8Array.prototype), 'at', at);

  // flat / flatMap (Chrome 69)
  define(Array.prototype, 'flatMap', function (fn, self) {
    return Array.prototype.concat.apply([], this.map(fn, self));
  });
  define(Array.prototype, 'flat', function (depth) {
    depth = depth === undefined ? 1 : Math.floor(depth);
    if (depth < 1) return Array.prototype.slice.call(this);
    return Array.prototype.reduce.call(this, function (all, v) {
      return all.concat(Array.isArray(v) ? v.flat(depth - 1) : v);
    }, []);
  });

  // Object.fromEntries (Chrome 73)
  define(Object, 'fromEntries', function (list) {
    var o = {};
    Array.from(list, function (e) { o[e[0]] = e[1]; });
    return o;
  });

  // Element.replaceChildren (Chrome 86, Safari 14)
  define(Element.prototype, 'replaceChildren', function () {
    while (this.firstChild) this.removeChild(this.firstChild);
    this.append.apply(this, arguments);
  });

  // <dialog> (Safari before 15.4): open and close it as a plain fixed box
  if (typeof document.createElement('dialog').showModal !== 'function') {
    var P = HTMLElement.prototype;
    var openOne = function () { this.setAttribute('open', ''); this.open = true; };
    define(P, 'showModal', openOne);
    define(P, 'show', openOne);
    define(P, 'close', function () {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.open = false;
      var ev = document.createEvent('Event');
      ev.initEvent('close', false, false);
      this.dispatchEvent(ev);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;
      var d = document.querySelector('dialog[open]');
      if (d) d.close();
    });
    var css = document.createElement('style');
    css.textContent =
      'dialog{display:none}' +
      'dialog[open]{display:block;position:fixed;top:50%;left:50%;z-index:1000;margin:0;' +
      '-webkit-transform:translate(-50%,-50%);transform:translate(-50%,-50%);' +
      'max-width:calc(100vw - 24px);max-height:86vh;overflow:auto;box-shadow:0 0 0 100vmax rgba(31,26,23,.55)}';
    document.head.appendChild(css);
  }

  // If the 3D view cannot start (no WebGL 2, or the script failed), say why above the normal page
  var failed = false;
  window.addEventListener('error', function (e) {
    // Only a bundle that could not even be read counts (old browsers stop at new syntax)
    if (!e || !e.filename || !/\.min\.js/.test(e.filename)) return;
    if ((e.error && e.error.name === 'SyntaxError') || /SyntaxError|Unexpected/.test(e.message || '')) failed = true;
  });
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (root.classList.contains('has-webgl')) return;
      if (!failed && !root.classList.contains('no-webgl')) return;
      root.classList.add('no-webgl');
      var gl2 = false;
      try { gl2 = !!(window.WebGL2RenderingContext && document.createElement('canvas').getContext('webgl2')); } catch (err) { gl2 = false; }
      var note = document.createElement('p');
      note.setAttribute('role', 'note');
      note.style.cssText = 'position:relative;z-index:20;margin:0;padding:10px 16px;background:#ffd23f;color:#1f1a17;' +
        'font:600 14px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center';
      note.textContent = gl2
        ? 'The 3D view could not start in this browser, so here is the same profile as a normal page.'
        : 'This browser cannot show the 3D view (it needs WebGL 2). Update Chrome or Android System WebView, or try another browser. The same profile is below.';
      document.body.insertBefore(note, document.body.firstChild);
    }, 1200);
  });
})();

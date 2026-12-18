/* Sanju Antony — 3D mode: page behaviour (the Three.js scene lives in scene.min.js) */
(function () {
    'use strict';

    var root = document.documentElement;
    root.classList.add('js');
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Mobile menu ---------- */
    var nav = document.getElementById('site-nav');
    var menuBtn = document.querySelector('.menu-btn');

    function setMenu(open) {
        if (!nav || !menuBtn) return;
        nav.classList.toggle('open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
        menuBtn.querySelector('i').className = open ? 'fas fa-times' : 'fas fa-bars';
    }

    if (menuBtn) {
        menuBtn.addEventListener('click', function () {
            setMenu(!nav.classList.contains('open'));
        });
        nav.querySelectorAll('a').forEach(function (a) {
            a.addEventListener('click', function () { setMenu(false); });
        });
        document.addEventListener('click', function (e) {
            if (nav.classList.contains('open') && !nav.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false);
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') setMenu(false);
        });
    }

    /* ---------- Scroll: progress bar, back-to-top, active link, reveal ---------- */
    var progress = document.querySelector('.progress');
    var toTop = document.querySelector('.to-top');
    var navLinks = nav ? Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]')) : [];
    var sections = navLinks.map(function (a) { return document.querySelector(a.getAttribute('href')); }).filter(Boolean);

    // stagger items that share a parent (cards in a grid)
    var pending = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
    pending.forEach(function (el) {
        var siblings = Array.prototype.filter.call(el.parentElement.children, function (c) { return c.hasAttribute('data-reveal'); });
        var i = siblings.indexOf(el);
        if (siblings.length > 1) el.style.setProperty('--d', ((i % 3) * 90) + 'ms');
    });

    function reveal(el) {
        el.classList.add('is-in');
        // drop the stagger once shown so hover effects respond instantly
        setTimeout(function () { el.style.setProperty('--d', '0ms'); }, 1100);
    }

    var ticking = false;
    function onScroll() {
        ticking = false;
        var y = window.scrollY;
        var max = document.documentElement.scrollHeight - window.innerHeight;
        if (progress) progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
        if (toTop) toTop.classList.toggle('show', y > window.innerHeight * 0.6);

        if (sections.length) {
            var current = sections[0];
            sections.forEach(function (s) {
                if (s.getBoundingClientRect().top <= window.innerHeight * 0.35) current = s;
            });
            if (y >= max - 4) current = sections[sections.length - 1];
            navLinks.forEach(function (a) {
                a.classList.toggle('active', a.getAttribute('href') === '#' + current.id);
            });
        }

        // reveal anything that has reached the viewport, or that a fast scroll jumped past
        if (pending.length) {
            var limit = window.innerHeight * 0.92;
            pending = pending.filter(function (el) {
                if (el.getBoundingClientRect().top < limit) { reveal(el); return false; }
                return true;
            });
        }
    }

    function requestScroll() {
        if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
    }

    if (reduceMotion) {
        pending.forEach(function (el) { el.classList.add('is-in'); });
        pending = [];
    }
    window.addEventListener('scroll', requestScroll, { passive: true });
    window.addEventListener('resize', requestScroll);
    window.addEventListener('load', requestScroll);
    onScroll();

    /* ---------- Typing roles ---------- */
    var typed = document.querySelector('.typed');
    if (typed) {
        var roles = JSON.parse(typed.getAttribute('data-roles'));
        var r = 0;
        if (reduceMotion) {
            typed.textContent = roles[0];
            setInterval(function () { r = (r + 1) % roles.length; typed.textContent = roles[r]; }, 2600);
        } else {
            var c = 0, deleting = false;
            (function tick() {
                var word = roles[r];
                c += deleting ? -1 : 1;
                typed.textContent = word.slice(0, c);
                var wait = deleting ? 32 : 70;
                if (!deleting && c === word.length) { deleting = true; wait = 1500; }
                else if (deleting && c === 0) { deleting = false; r = (r + 1) % roles.length; wait = 350; }
                setTimeout(tick, wait);
            })();
        }
    }

    /* ---------- Project filters ---------- */
    var filters = document.querySelectorAll('.filter');
    var projects = document.querySelectorAll('.project');
    filters.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var f = btn.getAttribute('data-filter');
            filters.forEach(function (b) {
                var on = b === btn;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-pressed', String(on));
            });
            projects.forEach(function (p) {
                p.hidden = !(f === 'all' || p.getAttribute('data-category') === f);
            });
            requestScroll();
        });
    });

    /* ---------- Card tilt (mouse only) ---------- */
    if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        document.querySelectorAll('[data-tilt]').forEach(function (card) {
            card.addEventListener('pointermove', function (e) {
                var rect = card.getBoundingClientRect();
                var x = (e.clientX - rect.left) / rect.width - 0.5;
                var y = (e.clientY - rect.top) / rect.height - 0.5;
                card.style.transform = 'perspective(900px) rotateX(' + (-y * 6).toFixed(2) + 'deg) rotateY(' + (x * 8).toFixed(2) + 'deg) translateY(-4px)';
                card.style.setProperty('--mx', ((x + 0.5) * 100).toFixed(1) + '%');
                card.style.setProperty('--my', ((y + 0.5) * 100).toFixed(1) + '%');
            });
            card.addEventListener('pointerleave', function () {
                card.style.transform = '';
            });
        });
    }

    /* ---------- Certificate viewer ---------- */
    var dialog = document.querySelector('.lightbox');
    if (dialog) {
        var dImg = dialog.querySelector('img');
        var dCap = dialog.querySelector('figcaption');
        document.querySelectorAll('.cert').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var full = btn.getAttribute('data-full');
                if (typeof dialog.showModal !== 'function') { window.open(full, '_blank', 'noopener'); return; }
                dImg.src = full;
                dImg.alt = btn.querySelector('img').alt;
                dCap.textContent = btn.getAttribute('data-title');
                dialog.showModal();
            });
        });
        dialog.addEventListener('click', function (e) {
            if (e.target === dialog) dialog.close();
        });
        dialog.querySelector('.lightbox-close').addEventListener('click', function () { dialog.close(); });
    }
})();

// disable developer mode (same behaviour as the light and dark modes)
document.onkeydown = function (e) {
    if (e.keyCode == 123) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'I'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'C'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'J'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.keyCode == 'U'.charCodeAt(0)) {
        return false;
    }
}

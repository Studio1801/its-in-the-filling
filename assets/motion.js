/* It's in the Filling! — motion layer for the shop page.
   Reveals, word-by-word headings, magnetic buttons, eased anchor scrolling, animated carousels,
   drag-to-scroll reels, tilting shop cards and the "fly into your box" moment.
   Everything checks prefers-reduced-motion and simply does nothing when motion is off. */
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const GLIDE = 'cubic-bezier(.16,1,.3,1)';
  const SPRING = 'cubic-bezier(.34,1.56,.64,1)';
  const anim = (el, kf, o) => (still || !el || !el.animate ? null : el.animate(kf, o));

  // ---------- reveal on scroll ----------
  const io = still ? null : new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target; io.unobserve(el);
      if (el._group) { el._group.forEach((c) => c.classList.add('in')); setTimeout(() => el._group.forEach((c) => { c.classList.remove('rv', 'rv-pop', 'in'); c.style.removeProperty('--rd'); }), 2200); return; }
      el.classList.add(el.classList.contains('sw-h') ? 'sw-in' : 'in');
      const ms = 1500 + (parseFloat(el.style.getPropertyValue('--rd')) || 0);
      setTimeout(() => { el.classList.remove('rv', 'rv-pop', 'in'); el.style.removeProperty('--rd'); }, ms);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

  function reveal(els, { pop = false, step = 70, start = 0 } = {}) {
    if (still) return;
    els.forEach((el, i) => {
      if (!el || el.dataset.rv) return;
      el.dataset.rv = '1';
      el.classList.add(pop ? 'rv-pop' : 'rv');
      el.style.setProperty('--rd', `${start + i * step}ms`);
      io.observe(el);
    });
  }

  // children that can sit off to the side (a sideways slider) play when their container comes into view
  function revealGroup(box, kids, step = 110) {
    if (still || !box || !kids.length) return;
    kids.forEach((k, i) => { k.dataset.rv = '1'; k.classList.add('rv'); k.style.setProperty('--rd', `${i * step}ms`); });
    box._group = kids; io.observe(box);
  }

  function splitHeading(h) {
    if (still || h.dataset.sw || h.children.length) return;
    const words = h.textContent.trim().split(/\s+/);
    h.setAttribute('aria-label', h.textContent.trim());
    h.innerHTML = words.map((w, i) => `<span class="sw" aria-hidden="true"><span style="--wd:${i * 55}ms">${w.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</span></span>`).join(' ');
    h.dataset.sw = '1'; h.classList.add('sw-h');
    io.observe(h);
  }

  function setupReveals() {
    const root = document.body.firstElementChild;
    if (!root) return;
    [...root.children].slice(1).forEach((sec) => {
      $$('h2', sec).forEach(splitHeading);
      const text = $$('p, [data-part$="-C-name"], .shop-tag', sec).filter((el) => !el.closest('.pcard'));
      reveal(text, { step: 90, start: 120 });
      reveal($$('.fact', sec), { step: 60, start: 200 });
      reveal($$('.car-stage', sec), { pop: true });
      reveal($$('.hero-row > div', sec), { step: 140 });
    });
    const track = $('#reelTrack'); if (track) revealGroup(track, $$('.reel', track).slice(0, 6));
  }

  // ---------- magnetic buttons ----------
  function magnetize(el, strength = 0.28) {
    if (still || !finePointer || el.dataset.mag) return;
    el.dataset.mag = '1'; el.classList.add('mag');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - (r.left + r.width / 2)) * strength;
      const y = (e.clientY - (r.top + r.height / 2)) * strength;
      el.classList.add('mag-on');
      el.style.setProperty('--mgx', `${Math.max(-14, Math.min(14, x)).toFixed(1)}px`);
      el.style.setProperty('--mgy', `${Math.max(-10, Math.min(10, y)).toFixed(1)}px`);
    });
    el.addEventListener('pointerleave', () => { el.classList.remove('mag-on'); el.style.setProperty('--mgx', '0px'); el.style.setProperty('--mgy', '0px'); });
  }
  const magnetizeAll = (root = document) => $$('.blob-btn, .cta-blob, .arrow-btn, [data-reels], .d-close', root).forEach((b) => magnetize(b));

  // ---------- eased anchor scrolling ----------
  let scrollAnim = 0;
  function scrollToY(y, dur) {
    cancelAnimationFrame(scrollAnim);
    const from = window.scrollY, dist = y - from;
    if (still || Math.abs(dist) < 4) { window.scrollTo(0, y); return; }
    dur = dur || Math.min(1400, Math.max(650, Math.abs(dist) * 0.45));
    const t0 = performance.now();
    const ease = (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
    const stop = () => { cancelAnimationFrame(scrollAnim); off(); };
    const off = () => { removeEventListener('wheel', stop); removeEventListener('touchstart', stop); };
    addEventListener('wheel', stop, { passive: true }); addEventListener('touchstart', stop, { passive: true });
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + dist * ease(t));
      if (t < 1) scrollAnim = requestAnimationFrame(tick); else off();
    };
    scrollAnim = requestAnimationFrame(tick);
  }
  function setupAnchors() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.hasAttribute('data-open-box') || e.defaultPrevented) return;
      const id = a.getAttribute('href').slice(1);
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      e.preventDefault();
      scrollToY(target.getBoundingClientRect().top + window.scrollY - (id === 'home' ? 0 : 10));
      history.replaceState(null, '', '#' + id);
    });
  }

  // ---------- carousels: animate each change, swipe on phones ----------
  function carouselSwap(key, dir, apply) {
    const C = $(`[data-part="${key}-C-img"]`), L = $(`[data-part="${key}-L-img"]`), R = $(`[data-part="${key}-R-img"]`), N = $(`[data-part="${key}-C-name"]`);
    if (still || !C || !C.animate) { apply(); return; }
    const out = { duration: 260, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' };
    const outs = [
      C.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 38}%) rotate(${-dir * 22}deg) scale(.72)`, opacity: 0 }], out),
      N && N.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-60%)', opacity: 0 }], { ...out, duration: 200 }),
      L && L.animate([{ opacity: 1 }, { opacity: 0, transform: `rotate(-6deg) translateX(${-dir * 14}%) scale(.9)` }], out),
      R && R.animate([{ opacity: 1 }, { opacity: 0, transform: `rotate(6deg) translateX(${-dir * 14}%) scale(.9)` }], out),
    ].filter(Boolean);
    Promise.all(outs.map((a) => a.finished.catch(() => {}))).then(() => {
      apply();
      outs.forEach((a) => a.cancel());
      C.animate([{ transform: `translateX(${dir * 42}%) rotate(${dir * 26}deg) scale(.7)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: SPRING });
      N && N.animate([{ transform: 'translateY(70%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: GLIDE, delay: 80 });
      [L, R].forEach((s, i) => s && s.animate([{ opacity: 0, transform: `rotate(${i ? 6 : -6}deg) translateY(16px) scale(.85)` }, { opacity: 1, transform: `rotate(${i ? 6 : -6}deg)` }], { duration: 700, easing: GLIDE, delay: 120 + i * 60 }));
      const flower = C.parentElement && $('svg', C.parentElement);
      flower && flower.animate([{ transform: 'rotate(0) scale(1)' }, { transform: `rotate(${dir * 45}deg) scale(1.05)` }, { transform: `rotate(${dir * 45}deg) scale(1)` }], { duration: 900, easing: GLIDE, fill: 'forwards' });
    });
  }
  function setupCarouselSwipe() {
    $$('[data-part$="-C-img"]').forEach((img) => {
      const stage = img.parentElement; const key = img.dataset.part.split('-')[0];
      stage.classList.add('car-stage');
      let x0 = null;
      stage.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
      stage.addEventListener('pointerup', (e) => {
        if (x0 == null) return; const dx = e.clientX - x0; x0 = null;
        if (Math.abs(dx) < 40) return;
        const btn = $(`[data-carousel="${key}"][data-step="${dx < 0 ? 1 : -1}"]`);
        btn && btn.click();
      });
      stage.addEventListener('pointercancel', () => { x0 = null; });
    });
  }

  // ---------- reels: drag to scroll on desktop, play only what's on screen ----------
  function setupReels() {
    const track = $('#reelTrack'); if (!track) return;
    let down = null, moved = 0;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      down = { x: e.clientX, left: track.scrollLeft }; moved = 0;
    });
    addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x; moved = Math.max(moved, Math.abs(dx));
      if (moved > 4) { track.classList.add('dragging'); track.scrollLeft = down.left - dx; }
    });
    addEventListener('pointerup', () => {
      if (!down) return; down = null;
      if (!track.classList.contains('dragging')) return;
      const left = track.scrollLeft; track.classList.remove('dragging');
      // let snapping glide from where the drag let go
      track.scrollLeft = left; track.scrollBy({ left: 1, behavior: 'smooth' });
    });
    if (!('IntersectionObserver' in window)) return;
    const vio = new IntersectionObserver((es) => es.forEach((e) => {
      const v = e.target; if (e.isIntersecting) { const p = v.play(); p && p.catch && p.catch(() => {}); } else v.pause();
    }), { threshold: 0.2 });
    $$('video[data-reel]').forEach((v) => vio.observe(v));
  }

  // ---------- shop cards: tilt + light ----------
  function tilt(card) {
    if (still || !finePointer || card.dataset.tilt) return;
    card.dataset.tilt = '1';
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.classList.add('tilting');
      card.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`);
      card.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`);
      card.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.classList.remove('tilting');
      card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg');
    });
  }

  // ---------- fly a treat into the box ----------
  function flyToBox(img, done) {
    const fab = $('#boxFab');
    if (still || !img || !fab || !document.body.animate) { done && done(); return; }
    const from = img.getBoundingClientRect();
    if (!from.width) { done && done(); return; }
    // where the floating box button ends up once it has slid in
    const btn = $('button', fab);
    const r = btn.getBoundingClientRect();
    const ty = new DOMMatrix(getComputedStyle(fab).transform).m42 || 0;
    const to = { x: r.left + 34, y: r.top - ty + r.height / 2 };
    const c = img.cloneNode(); c.removeAttribute('loading'); c.className = 'fly'; c.alt = '';
    Object.assign(c.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.appendChild(c);
    const dx = to.x - (from.left + from.width / 2), dy = to.y - (from.top + from.height / 2);
    const lift = Math.min(220, 80 + Math.abs(dx) * 0.18);
    const a = c.animate([
      { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate(${dx * 0.12}px, ${-36}px) scale(1.08) rotate(-8deg)`, opacity: 1, offset: 0.16 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - lift}px) scale(.62) rotate(14deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(32deg)`, opacity: 0.4 },
    ], { duration: 900, easing: 'cubic-bezier(.55,.06,.38,1)' });
    a.finished.then(() => { c.remove(); done && done(); }).catch(() => { c.remove(); done && done(); });
  }

  // ---------- small number roll ----------
  function roll(el, text, dir = 1) {
    if (!el || el.textContent === String(text)) return;
    if (still || !el.animate) { el.textContent = text; return; }
    el.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-dir * 70}%)`, opacity: 0 }], { duration: 140, easing: 'ease-in' }).finished.then(() => {
      el.textContent = text;
      el.animate([{ transform: `translateY(${dir * 70}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: SPRING });
    }).catch(() => { el.textContent = text; });
  }

  // ---------- money count ----------
  function countTo(el, from, to, fmt, dur = 550) {
    if (!el) return;
    if (still || from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur); const e = 1 - (1 - t) ** 4;
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- stagger a group in ----------
  function enter(els, { x = 0, y = 18, step = 45, delay = 0, dur = 650 } = {}) {
    els.forEach((el, i) => anim(el, [{ opacity: 0, transform: `translate(${x}px, ${y}px)` }, { opacity: 1, transform: 'none' }], { duration: dur, delay: delay + i * step, easing: GLIDE, fill: 'backwards' }));
  }

  window.ITFMotion = { reveal, tilt, magnetize, magnetizeAll, flyToBox, roll, countTo, enter, carouselSwap, scrollToY, still };

  // ---------- boot ----------
  function boot() {
    const ready = () => document.documentElement.classList.add('m-ready');
    const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fonts, new Promise((r) => setTimeout(r, 700))]).then(() => requestAnimationFrame(ready));
    setupReveals(); setupAnchors(); setupCarouselSwipe(); setupReels(); magnetizeAll();
    // preload carousel pictures so swaps never flash
    $$('[data-carousel] img, [data-part$="-C-img"]').forEach((i) => { const p = new Image(); p.src = i.src; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

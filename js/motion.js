// Motion layer for the storefront: scroll effects, petals, tilt, magnetic buttons.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  // ---- top bar + scroll progress ----
  const bar = $('#topbar'), prog = $('#progress'), hero = $('.hero');
  let ticking = false;
  function onScroll() {
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    bar.classList.toggle('solid', y > hero.offsetHeight - 90);
    prog.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    if (!reduce) {
      // gentle parallax on hero photos
      const k = Math.min(y, innerHeight);
      $$('.hero-art .ph').forEach((el, i) => (el.style.transform = `translateY(${k * (0.08 + i * 0.06)}px)`));
    }
    ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // ---- reveal on scroll (staggered within each parent) ----
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); io.unobserve(e.target);
  }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    el.style.setProperty('--d', sibs.indexOf(el) * 0.08 + 's');
    io.observe(el);
  });

  // ---- count-up stats ----
  const co = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return; co.unobserve(e.target);
    const el = e.target, to = +el.dataset.count, t0 = performance.now(), dur = reduce ? 1 : 1800;
    const step = (now) => { const k = Math.min(1, (now - t0) / dur); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 4))).toLocaleString('en-US'); if (k < 1) requestAnimationFrame(step); };
    setTimeout(() => requestAnimationFrame(step), 700);
  }));
  $$('[data-count]').forEach((el) => co.observe(el));

  // ---- falling petals in the hero ----
  if (!reduce) {
    const box = $('#petals');
    const n = innerWidth < 700 ? 10 : 20;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i'); p.className = 'petal';
      const s = 8 + Math.random() * 14;
      p.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s * .85}px;animation-duration:${9 + Math.random() * 10}s;animation-delay:${-Math.random() * 18}s;opacity:${.35 + Math.random() * .5};filter:blur(${Math.random() < .3 ? 1.5 : 0}px)`;
      box.appendChild(p);
    }
  }

  // ---- nav: sliding pill indicator + active section ----
  const nav = $('#nav'), ind = $('#navInd');
  const moveInd = (a) => {
    if (!a) { ind.style.opacity = 0; return; }
    ind.style.opacity = 1; ind.style.left = a.offsetLeft + 'px'; ind.style.width = a.offsetWidth + 'px';
  };
  let active = null;
  nav.addEventListener('mouseover', (e) => { const a = e.target.closest('a'); if (a) moveInd(a); });
  nav.addEventListener('mouseleave', () => moveInd(active));
  const so = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    active = nav.querySelector(`a[href="#${e.target.id}"]`);
    $$('#nav a').forEach((a) => a.classList.toggle('on', a === active)); moveInd(active);
  }), { rootMargin: '-45% 0px -50% 0px' });
  ['shop', 'build', 'services', 'gallery', 'track', 'visit'].forEach((id) => { const el = document.getElementById(id); if (el) so.observe(el); });
  new IntersectionObserver(([e]) => { if (e.isIntersecting) { active = null; $$('#nav a').forEach((a) => a.classList.remove('on')); moveInd(null); } }, { threshold: .5 }).observe(hero);

  if (reduce || !fine) return;

  // ---- 3D tilt on cards (works for cards rendered later too) ----
  let tiltEl = null;
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest('.tilt');
    if (tiltEl && tiltEl !== el) { tiltEl.style.transform = ''; tiltEl = null; }
    if (!el) return;
    tiltEl = el;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    el.style.transform = `perspective(900px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg) translateY(-6px)`;
  });

  // ---- magnetic buttons ----
  document.addEventListener('pointermove', (e) => {
    $$('.magnetic').forEach((b) => {
      const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
      b.style.transform = d < 120 ? `translate(${dx * .25}px, ${dy * .3}px)` : '';
    });
  });

  // ---- hero photos follow the mouse a little ----
  const art = $('#heroArt');
  hero.addEventListener('pointermove', (e) => {
    const x = e.clientX / innerWidth - .5, y = e.clientY / innerHeight - .5;
    art.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 6}deg)`;
  });
  hero.addEventListener('pointerleave', () => (art.style.transform = ''));
})();

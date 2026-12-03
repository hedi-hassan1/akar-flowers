// Akar Flowers storefront
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = {
    lang: localStorage.getItem('akar_lang') || 'ku',
    shop: null, products: [], parts: null, cat: 'all',
    cart: JSON.parse(localStorage.getItem('akar_cart') || '[]'),
    bq: { look: null, own: false, budget: 50000, card: '', note: '' },
  };
  const t = (k) => (I18N[state.lang] || I18N.en)[k] ?? I18N.en[k] ?? k;
  const nm = (o) => (state.lang === 'ku' ? o.name_ku : o.name_en) || o.name_en;
  const money = (n) => (state.lang === 'ku' ? `${Number(n).toLocaleString('en-US')} د.ع` : `${Number(n).toLocaleString('en-US')} IQD`);

  // On GitHub Pages there is no server: the data is baked into data/*.json at build
  // time and anything that would write goes to WhatsApp instead.
  const STATIC = !!window.AKAR_STATIC;
  const STATIC_FILES = { '/api/shop': 'data/shop.json', '/api/products': 'data/products.json', '/api/builder': 'data/builder.json' };
  async function api(url, opts = {}) {
    if (STATIC) {
      const file = STATIC_FILES[url.split('?')[0]];
      if (!file || (opts.method && opts.method !== 'GET')) throw new Error(t('wa_only'));
      const r = await fetch(file);
      if (!r.ok) throw new Error('Could not load ' + file);
      return r.json();
    }
    const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong');
    return data;
  }
  function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); }

  // ---------------- language ----------------
  function applyLang() {
    document.documentElement.lang = state.lang === 'ku' ? 'ckb' : 'en';
    document.documentElement.classList.add('flip');
    document.documentElement.dir = state.lang === 'ku' ? 'rtl' : 'ltr';
    setTimeout(() => document.documentElement.classList.remove('flip'), 60);
    $('#langBtn').textContent = state.lang === 'ku' ? 'EN' : 'کوردی';
    $$('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t)));
    $$('[data-ph]').forEach((el) => (el.placeholder = t(el.dataset.ph)));
    if (state.shop) {
      const s = state.shop;
      $$('[data-shop="name"]').forEach((el) => (el.textContent = state.lang === 'ku' ? s.name_ku : s.name_en));
      $$('[data-shop="address"]').forEach((el) => (el.textContent = state.lang === 'ku' ? s.address_ku : s.address_en));
      $$('[data-shop="phone"]').forEach((el) => { el.textContent = s.phone; el.href = 'tel:' + s.phone.replace(/\s/g, ''); });
      $('#igLink').href = 'https://instagram.com/' + s.instagram;
      $('#waLink').href = $('#fab').href = 'https://wa.me/' + s.whatsapp;
      // map: exact pin (lat,lng) if set in Settings, otherwise the town
      const q = encodeURIComponent(s.map_query || '36.2550,44.8836');
      const src = `https://maps.google.com/maps?q=${q}&z=${s.map_query ? 17 : 14}&hl=${state.lang === 'ku' ? 'ckb' : 'en'}&output=embed`;
      if ($('#mapFrame').getAttribute('src') !== src) $('#mapFrame').src = src;
      $('#dirBtn').href = `https://www.google.com/maps/dir/?api=1&destination=${q}`;
      $('#callBtn').href = 'tel:' + s.phone.replace(/\s/g, '');
    }
    renderAll();
  }
  $('#langBtn').onclick = () => { state.lang = state.lang === 'ku' ? 'en' : 'ku'; localStorage.setItem('akar_lang', state.lang); applyLang(); };

  // ---------------- products ----------------
  function renderProducts() {
    const cats = ['all', ...new Set(state.products.map((p) => p.category))];
    $('#catChips').innerHTML = cats.map((c) => `<button class="chip ${c === state.cat ? 'on' : ''}" data-cat="${c}">${esc(t('cat_' + c))}</button>`).join('');
    const list = state.products.filter((p) => state.cat === 'all' || p.category === state.cat);
    $('#productGrid').innerHTML = list.map((p, i) => `
      <article class="card tilt" style="--d:${(i % 8) * 0.07}s">
        <img src="${esc(p.image || 'images/logo.jpg')}" alt="${esc(nm(p))}" loading="lazy" />
        <span class="tag">${esc(t('cat_' + p.category))}</span>${p.featured ? '<span class="star">★</span>' : ''}
        <div class="body">
          <h3>${esc(nm(p))}</h3>
          <p>${esc(state.lang === 'ku' ? p.desc_ku : p.desc_en)}</p>
          <div class="row"><span class="price">${money(p.price)}</span>
          <button class="add" data-add="${p.id}" aria-label="${esc(t('add_to_cart'))}" title="${esc(t('add_to_cart'))}">+</button></div>
        </div>
      </article>`).join('');
  }
  // ---- gallery: photos from the shop's Instagram (see js/gallery-data.js) ----
  const GALLERY = (window.AKAR_GALLERY || []).map((g, i) => ({
    n: i, src: 'images/ig/' + g.f, cat: g.c, post: g.p, hl: !!g.h,
  }));
  const GAL_CATS = ['all', 'bouquet', 'wedding', 'box', 'event'];
  const gal = { cat: 'all', shown: 0, list: [], idx: 0 };
  const GAL_PAGE = 24;

  function renderGallery(keep) {
    $('#galChips').innerHTML = GAL_CATS.map((c) => {
      const count = c === 'all' ? GALLERY.length : GALLERY.filter((g) => g.cat === c).length;
      return `<button class="chip ${c === gal.cat ? 'on' : ''}" data-gcat="${c}">${esc(t('gal_' + c))} <small>${count}</small></button>`;
    }).join('');
    gal.list = GALLERY.filter((g) => gal.cat === 'all' || g.cat === gal.cat);
    if (!keep) gal.shown = Math.min(GAL_PAGE, gal.list.length);
    const shown = gal.list.slice(0, gal.shown);
    $('#galGrid').innerHTML = shown.map((g, i) => `
      <button class="tile-g" type="button" data-gi="${i}" style="--d:${(i % GAL_PAGE) * 0.04}s" aria-label="${esc(t('gal_' + g.cat))}">
        <img src="${g.src}" alt="${esc(t('gal_' + g.cat))}" loading="lazy" />
        <span class="tg-zoom" aria-hidden="true">⤢</span>
      </button>`).join('');
    const left = gal.list.length - gal.shown;
    const more = $('#galMore');
    more.hidden = left <= 0;
    more.textContent = `${t('gal_more')} (+${left})`;
  }
  $('#galChips').onclick = (e) => { const b = e.target.closest('[data-gcat]'); if (b) { gal.cat = b.dataset.gcat; renderGallery(); } };
  $('#galMore').onclick = () => { gal.shown = Math.min(gal.shown + GAL_PAGE, gal.list.length); renderGallery(true); };
  $('#galGrid').onclick = (e) => { const b = e.target.closest('[data-gi]'); if (b) openLightbox(+b.dataset.gi); };

  function showLb() {
    const g = gal.list[gal.idx], s = state.shop || {};
    const img = $('#lbImg');
    img.classList.remove('in'); void img.offsetWidth;
    img.src = g.src; img.alt = t('gal_' + g.cat); img.classList.add('in');
    $('#lbCount').textContent = `${gal.idx + 1} / ${gal.list.length} · ${t('gal_' + g.cat)}`;
    $('#lbIg').textContent = t(g.hl ? 'gal_view_hl' : 'gal_view_ig');
    const msg = encodeURIComponent(t('gal_ask_msg') + ' ' + g.post);
    $('#lbAsk').href = `https://wa.me/${s.whatsapp || ''}?text=${msg}`; $('#lbAsk').textContent = t('gal_ask');
    $('#lbIg').href = g.post;
    // warm the cache for the neighbours
    [1, -1].forEach((d) => { const nb = gal.list[(gal.idx + d + gal.list.length) % gal.list.length]; if (nb) new Image().src = nb.src; });
  }
  function openLightbox(i) { gal.idx = Math.max(0, i); showLb(); $('#lightbox').classList.add('on'); $('#lightbox').setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; }
  function closeLightbox() { $('#lightbox').classList.remove('on'); $('#lightbox').setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; }
  const stepLb = (d) => { gal.idx = (gal.idx + d + gal.list.length) % gal.list.length; showLb(); };
  // buttons sit in reading order (RTL grid puts "next" on the left); keys and swipes follow the reading direction
  const rtl = () => document.documentElement.dir === 'rtl';
  $('#lbPrev').onclick = () => stepLb(-1);
  $('#lbNext').onclick = () => stepLb(1);
  $('#lbClose').onclick = closeLightbox;
  $('#lightbox').onclick = (e) => { if (e.target.id === 'lightbox') closeLightbox(); };
  document.addEventListener('keydown', (e) => {
    if (!$('#lightbox').classList.contains('on')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowRight') stepLb(rtl() ? -1 : 1);
    if (e.key === 'ArrowLeft') stepLb(rtl() ? 1 : -1);
  });
  let sx = null;
  $('#lightbox').addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  $('#lightbox').addEventListener('touchend', (e) => {
    if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) stepLb((dx < 0) !== rtl() ? 1 : -1);
  });

  function renderStrips() {
    const words = t('marquee');
    const run = words.map((w) => `<span>${esc(w)}</span>`).join('');
    $('#marquee').innerHTML = run + run + run + run;
    const link = 'https://instagram.com/' + (state.shop ? state.shop.instagram : 'akar_flowers');
    const g = GALLERY.slice(0, 16).map((x) => `<a href="#gallery" data-strip="${x.n}"><img src="${x.src}" alt="" loading="lazy"></a>`).join('');
    $('#galTrack').innerHTML = g + g;
    $('#igBtn').href = link;
    renderGallery();
  }
  $('#galTrack').onclick = (e) => {
    const a = e.target.closest('[data-strip]'); if (!a) return; e.preventDefault();
    gal.cat = 'all'; renderGallery();
    openLightbox(gal.list.findIndex((g) => g.n === +a.dataset.strip));
  };
  $('#catChips').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) { state.cat = b.dataset.cat; renderProducts(); } };
  $('#productGrid').onclick = (e) => { const b = e.target.closest('[data-add]'); if (b) { flyToCart(b); addToCart({ type: 'product', id: +b.dataset.add }); } };

  // little glowing dot that flies from the button to the cart
  function flyToCart(from) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = from.getBoundingClientRect(), b = $('#cartBtn').getBoundingClientRect();
    const dot = document.createElement('div'); dot.className = 'fly'; document.body.appendChild(dot);
    const x0 = a.left + a.width / 2 - 9, y0 = a.top + a.height / 2 - 9, x1 = b.left + b.width / 2 - 9, y1 = b.top + b.height / 2 - 9;
    dot.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(1)` },
      { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 120}px) scale(1.4)`, offset: .5 },
      { transform: `translate(${x1}px, ${y1}px) scale(.4)`, opacity: .6 },
    ], { duration: 750, easing: 'cubic-bezier(.5,0,.5,1)' }).onfinish = () => dot.remove();
  }
  // animated number for the price
  function tweenMoney(el, to) {
    const from = +(el.dataset.v || 0); el.dataset.v = to;
    if (from === to) { el.textContent = money(to); return; }
    const t0 = performance.now(), dur = 450;
    cancelAnimationFrame(el._raf);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = money(Math.round((from + (to - from) * e) / 250) * 250);
      if (k < 1) el._raf = requestAnimationFrame(step); else el.textContent = money(to);
    };
    el._raf = requestAnimationFrame(step);
  }

  // ---------------- order from a photo ----------------
  const STEPS = 3;
  let step = 0, stepDir = 1;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const BUDGETS = [25000, 50000, 75000, 100000, 150000, 200000];
  const LOOK_CATS = ['bouquet', 'wedding', 'box', 'event'];
  const LOOK_PAGE = 12;
  const BUD_MIN = 15000, BUD_MAX = 400000, BUD_STEP = 5000;
  const looks = { cat: 'bouquet', shown: LOOK_PAGE };
  const lookPool = () => (window.AKAR_GALLERY || []).filter((g) => g.c === looks.cat);
  const lookOf = (f) => (f ? (window.AKAR_GALLERY || []).find((x) => x.f === f) : null);
  const clampBudget = (n) => Math.min(BUD_MAX, Math.max(BUD_MIN, Math.round((+n || 0) / BUD_STEP) * BUD_STEP));

  function osLines() {
    const bq = state.bq, g = lookOf(bq.look);
    const look = bq.own ? t('os_own_short') : g ? t('gal_' + g.c) : '—';
    const out = [
      `<span><i>${esc(t('os_line_look'))}</i>${esc(look)}</span>`,
      `<span><i>${esc(t('os_line_budget'))}</i>${esc(money(bq.budget))}</span>`,
    ];
    const card = (bq.card || '').trim();
    if (card) out.push(`<span class="full"><i>${esc(t('os_line_card'))}</i>“${esc(card)}”</span>`);
    $('#osLines').innerHTML = out.join('');
  }

  function renderBuilder() {
    const bq = state.bq;
    // 01 — the look: his own photos, plus "I will send my own"
    $('#osCats').innerHTML = LOOK_CATS.map((c) =>
      `<button class="chip ${c === looks.cat ? 'on' : ''}" data-lcat="${c}" type="button">${esc(t('gal_' + c))}</button>`).join('');
    const pool = lookPool(), shown = pool.slice(0, looks.shown);
    $('#lookGrid').innerHTML = `<button class="look own ${bq.own ? 'on' : ''}" data-look="own" type="button">
        <span class="look-own"><i aria-hidden="true">📷</i><b>${esc(t('os_own'))}</b></span>
        <span class="look-tick" aria-hidden="true">✓</span>
      </button>` + shown.map((g, i) => `<button class="look ${!bq.own && bq.look === g.f ? 'on' : ''}" data-look="${g.f}" style="--d:${(i % LOOK_PAGE) * 0.03}s" type="button">
        <img src="images/ig/${g.f}" alt="${esc(t('gal_' + g.c))}" loading="lazy" />
        <span class="look-tick" aria-hidden="true">✓</span>
      </button>`).join('');
    const left = pool.length - shown.length;
    $('#lookMore').hidden = left <= 0;
    $('#lookMore').textContent = `${t('os_more')} (+${left})`;
    // 02 — budget
    $('#budgetList').innerHTML = BUDGETS.map((b) =>
      `<button class="bud ${bq.budget === b ? 'on' : ''}" data-bud="${b}" type="button"><b>${money(b)}</b></button>`).join('');
    const r = $('#budgetRange');
    if (document.activeElement !== r) r.value = bq.budget;
    r.style.setProperty('--p', ((bq.budget - BUD_MIN) / (BUD_MAX - BUD_MIN)) * 100 + '%');
    $('#budgetVal').textContent = money(bq.budget);
    // the live summary card
    const g = lookOf(bq.look), img = $('#osImg');
    $('#osOwn').hidden = !bq.own;
    img.hidden = bq.own || !g;
    if (g && !bq.own) {
      const src = 'images/ig/' + g.f;
      if (!img.src.endsWith(src)) { img.src = src; img.classList.remove('in'); void img.offsetWidth; img.classList.add('in'); }
    }
    const picked = bq.own || !!g;
    $('#osPhoto').classList.toggle('empty', !picked);
    $('#osTag').textContent = bq.own ? t('os_own_short') : g ? t('gal_' + g.c) : t('os_pick');
    osLines();
    tweenMoney($('#bqPrice'), bq.budget);
    tweenMoney($('#dockPrice'), bq.budget);
    $('#bqStems').textContent = picked ? t('os_ready') : t('os_pick_hint');
    $('#bqAdd').disabled = $('#dockAdd').disabled = !picked;
    if (document.activeElement !== $('#bqCard')) $('#bqCard').value = bq.card || '';
    if (document.activeElement !== $('#bqNote')) $('#bqNote').value = bq.note || '';
    setStep(step, false);
  }

  function setStep(i, animate = true) {
    i = Math.max(0, Math.min(STEPS - 1, i));
    stepDir = i >= step ? 1 : -1; step = i;
    $$('#stepTabs [data-step]').forEach((b) => { b.classList.toggle('on', +b.dataset.step === step); b.classList.toggle('done', +b.dataset.step < step); });
    const on = $(`#stepTabs [data-step="${step}"]`), ind = $('#tabInd');
    if (on && on.offsetWidth) { ind.style.left = on.offsetLeft + 'px'; ind.style.width = on.offsetWidth + 'px'; }
    $('#stepBar').style.width = ((step + 1) / STEPS) * 100 + '%';
    $$('#panes .pane').forEach((p) => {
      const act = +p.dataset.pane === step;
      if (act && animate && !p.classList.contains('on')) { p.style.setProperty('--dir', stepDir); p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); }
      p.classList.toggle('on', act);
    });
    $('#stepBack').disabled = step === 0;
    $('#stepNext').innerHTML = step === STEPS - 1 ? `${esc(t('os_add'))} ✓` : `${esc(t('next'))} ${state.lang === 'ku' ? '←' : '→'}`;
  }

  // the chosen photo lands in the summary card
  function pickPop() {
    if (reduced()) return;
    const card = $('#osPhoto');
    card.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.035)' }, { transform: 'scale(1)' }],
      { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  }

  function addCustom() {
    const bq = state.bq;
    if (!bq.own && !bq.look) { setStep(0); toast(t('os_pick')); return; }
    const g = lookOf(bq.look);
    flyToCart($('#bqAdd'));
    addToCart({
      type: 'custom', budget: clampBudget(bq.budget),
      ref: bq.own ? '' : bq.look, refPost: g ? g.p : '', occasion: g ? g.c : 'bouquet', own: !!bq.own,
      note: (bq.note || '').trim(), card: (bq.card || '').trim(),
    });
    Object.assign(state.bq, { card: '', note: '' });
    step = 0; renderBuilder();
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#build')) return;
    const g = (sel) => e.target.closest(sel);
    let b;
    if ((b = g('[data-lcat]'))) { looks.cat = b.dataset.lcat; looks.shown = LOOK_PAGE; renderBuilder(); }
    else if ((b = g('[data-look]'))) {
      const v = b.dataset.look;
      Object.assign(state.bq, v === 'own' ? { own: true, look: null } : { own: false, look: v });
      renderBuilder(); pickPop();
    }
    else if (g('#lookMore')) { looks.shown += LOOK_PAGE; renderBuilder(); }
    else if ((b = g('[data-bud]'))) { state.bq.budget = +b.dataset.bud; renderBuilder(); }
    else if ((b = g('[data-step]'))) setStep(+b.dataset.step);
    else if (g('#stepBack')) setStep(step - 1);
    else if (g('#stepNext')) { if (step === STEPS - 1) addCustom(); else setStep(step + 1); }
    else if (g('#bqAdd')) addCustom();
  });
  $('#budgetRange').oninput = (e) => { state.bq.budget = clampBudget(e.target.value); renderBuilder(); };
  $('#dockAdd').onclick = addCustom;
  $('#bqNote').oninput = (e) => (state.bq.note = e.target.value);
  $('#bqCard').oninput = (e) => { state.bq.card = e.target.value; osLines(); };
  addEventListener('resize', () => setStep(step, false));
  // mobile price dock while the studio is on screen
  new IntersectionObserver(([e]) => $('#dock').classList.toggle('show', e.isIntersecting), { threshold: 0.1 }).observe($('.studio'));

  // ---------------- cart ----------------
  const saveCart = () => localStorage.setItem('akar_cart', JSON.stringify(state.cart));
  function lineInfo(l) {
    const P = state.parts || { flower: [], wrap: [], ribbon: [], addon: [], size_fee: {} };
    if (l.type === 'product') {
      const p = state.products.find((x) => x.id === l.id);
      return p ? { name: nm(p), price: p.price, img: p.image, sub: t('cat_' + p.category) } : null;
    }
    if (l.type === 'addon') {
      const a = P.addon.find((x) => x.id === l.id);
      return a ? { name: nm(a), price: a.price, color: a.color, sub: '' } : null;
    }
    if (l.type === 'custom') {
      if (!l.budget) return null;                       // an order from the old stem-by-stem builder
      const parts = [l.own ? t('os_own_short') : t('gal_' + (l.occasion || 'bouquet'))];
      if (l.card) parts.push('💌 “' + l.card + '”');
      if (l.note) parts.push(l.note);
      return { name: t('os_request'), price: Math.max(0, +l.budget || 0), custom: true,
        img: l.ref ? 'images/ig/' + l.ref : null, sub: parts.join(' · ') };
    }
    return null;
  }
  function totals() {
    const sub = state.cart.reduce((s, l) => s + ((lineInfo(l) || {}).price || 0) * l.qty, 0);
    return { sub };
  }
  function addToCart(item) {
    if (item.type !== 'custom') {
      const ex = state.cart.find((l) => l.type === item.type && l.id === item.id);
      if (ex) ex.qty++; else state.cart.push({ ...item, qty: 1, key: Date.now() + Math.random() });
    } else state.cart.push({ ...item, qty: 1, key: Date.now() + Math.random() });
    saveCart(); renderCart(); toast(t('added'));
  }
  function renderCart() {
    const count = state.cart.reduce((s, l) => s + l.qty, 0);
    const badge = $('#cartCount');
    if (+badge.textContent !== count) { badge.classList.remove('bump'); void badge.offsetWidth; badge.classList.add('bump'); }
    badge.textContent = count; badge.dataset.n = count;
    state.cart = state.cart.filter((l) => lineInfo(l) || !state.parts);
    if (!state.cart.length) { $('#cartBody').innerHTML = `<div class="empty">${esc(t('cart_empty'))}</div>`; $('#cartFoot').innerHTML = `<button class="btn ghost wide" data-close>${esc(t('continue'))}</button>`; return; }
    $('#cartBody').innerHTML = state.cart.map((l) => {
      const i = lineInfo(l); if (!i) return '';
      const thumb = i.img ? `<img class="thumb" src="${esc(i.img)}" alt="">` : `<span class="thumb" style="background:${i.color || 'var(--blush)'}">${i.custom ? '💐' : ''}</span>`;
      return `<div class="line">${thumb}<div class="info"><b>${esc(i.name)}</b><small>${esc(i.sub)}</small>
        <span class="stepper" style="margin-top:6px"><button data-cq="${l.key}" data-d="-1">−</button><input value="${l.qty}" readonly><button data-cq="${l.key}" data-d="1">+</button></span></div>
        <div class="end"><span class="price">${money(i.price * l.qty)}</span><button class="rm" data-rm="${l.key}">${esc(t('remove'))}</button></div></div>`;
    }).join('') + addonsBlock();
    const { sub } = totals(); const s = state.shop;
    $('#cartFoot').innerHTML = `<div class="sum-row big"><span>${esc(t('subtotal'))}</span><span>${money(sub)}</span></div>
      ${s ? `<div class="hint">${esc(t('free_over'))} ${money(s.free_delivery_over)}</div>` : ''}
      <button class="btn primary wide" id="goCheckout">${esc(t('checkout'))}</button>`;
  }
  function addonsBlock() {
    const A = (state.parts?.addon || []).filter((a) => a.available);
    if (!A.length) return '';
    return `<h4 style="margin:18px 0 0">${esc(t('addons_title'))}</h4><div class="addons">${A.map((a) =>
      `<button class="addon" data-addon="${a.id}"><span class="dot" style="background:${a.color}"></span><span>${esc(nm(a))}<small>+${money(a.price)}</small></span></button>`).join('')}</div>`;
  }
  function openDrawer() { $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); renderCart(); }
  function closeAll() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); $('#modal').classList.remove('on'); }
  $('#cartBtn').onclick = openDrawer;
  $('#scrim').onclick = closeAll;
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeAll());
  $('#drawer').onclick = (e) => {
    if (e.target.closest('[data-close]')) return closeAll();
    const q = e.target.closest('[data-cq]');
    if (q) { const l = state.cart.find((x) => String(x.key) === q.dataset.cq); l.qty = Math.max(1, l.qty + +q.dataset.d); saveCart(); renderCart(); }
    const rm = e.target.closest('[data-rm]');
    if (rm) { state.cart = state.cart.filter((x) => String(x.key) !== rm.dataset.rm); saveCart(); renderCart(); }
    const ad = e.target.closest('[data-addon]');
    if (ad) addToCart({ type: 'addon', id: +ad.dataset.addon });
    if (e.target.id === 'goCheckout') openCheckout();
  };

  // ---------------- modal helpers ----------------
  function openModal(html) { $('#modalCard').innerHTML = `<button class="x" data-mclose>&times;</button>` + html; $('#modal').classList.add('on'); }
  $('#modal').onclick = (e) => { if (e.target.id === 'modal' || e.target.closest('[data-mclose]')) $('#modal').classList.remove('on'); };

  // ---------------- WhatsApp fallback (static build) ----------------
  function waLink(text) { return `https://wa.me/${state.shop.whatsapp}?text=${encodeURIComponent(text)}`; }
  function waOrderText(fd) {
    const s = state.shop, { sub } = totals();
    const delivery = fd.fulfilment === 'delivery';
    const fee = delivery ? (sub >= s.free_delivery_over ? 0 : s.delivery_fee) : 0;
    const lines = state.cart.map((l) => {
      const i = lineInfo(l); if (!i) return '';
      let out = `• ${l.qty}× ${i.name} — ${money(i.price * l.qty)}`;
      if (l.type === 'custom') {
        if (l.ref) out += `\n  ${new URL('images/ig/' + l.ref, location.href).href}`;
        else if (l.own) out += `\n  (${t('os_own_short')})`;
        if (l.refPost) out += `\n  ${l.refPost}`;
        if (l.note) out += `\n  ${l.note}`;
      }
      return out;
    }).filter(Boolean).join('\n');
    return [
      `${t('wa_order')} — ${state.lang === 'ku' ? s.name_ku : s.name_en}`,
      `${fd.customer_name} · ${fd.phone}`,
      delivery ? `${t('co_delivery')}: ${fd.address}` : t('co_pickup'),
      `${fd.delivery_date} · ${fd.delivery_slot}`,
      `${t('co_pay')}: ${t('pay_' + fd.payment_method)}`,
      '',
      lines,
      '',
      `${t('subtotal')}: ${money(sub)}`,
      delivery ? `${t('delivery')}: ${fee ? money(fee) : t('free')}` : '',
      `${t('total')}: ${money(sub + fee)}`,
      (fd.card_message || '').trim() ? `${t('co_card')}: “${fd.card_message.trim()}”` : '',
      (fd.notes || '').trim() ? `${t('co_notes')}: ${fd.notes.trim()}` : '',
    ].filter(Boolean).join('\n');
  }
  function waDone(href) {
    state.cart = []; saveCart(); renderCart();
    $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on');
    openModal(`<div class="success"><div class="tick"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12 5 5 9-10"/></svg></div>
      <h2>${esc(t('wa_title'))}</h2><p>${esc(t('wa_sub'))}</p>
      <a class="btn primary" target="_blank" rel="noopener" href="${esc(href)}">${esc(t('wa_send'))}</a>
      <button class="btn ghost" data-mclose>${esc(t('ok_close'))}</button></div>`);
    confetti();
  }

  // ---------------- checkout ----------------
  function openCheckout() {
    $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on');
    const s = state.shop; const todayStr = new Date().toLocaleDateString('sv-SE');
    const pays = s.payment_methods.map((m, i) => `<label><input type="radio" name="payment_method" value="${m}" ${i ? '' : 'checked'}> ${esc(t('pay_' + m))}</label>`).join('');
    openModal(`<h2>${esc(t('co_title'))}</h2>
      <form class="form" id="coForm">
        <label class="field"><span>${esc(t('co_name'))}</span><input name="customer_name" required autocomplete="name"></label>
        <label class="field"><span>${esc(t('co_phone'))}</span><input name="phone" required inputmode="tel" dir="ltr" placeholder="0750 000 0000" autocomplete="tel"></label>
        <div class="field full"><span>${esc(t('co_how'))}</span><div class="radio-row">
          <label><input type="radio" name="fulfilment" value="delivery" checked> ${esc(t('co_delivery'))}</label>
          <label><input type="radio" name="fulfilment" value="pickup"> ${esc(t('co_pickup'))}</label></div></div>
        <label class="field full" id="addrField"><span>${esc(t('co_address'))}</span><input name="address" placeholder="${esc(t('co_address_ph'))}"></label>
        <label class="field"><span>${esc(t('co_date'))}</span><input type="date" name="delivery_date" min="${todayStr}" value="${todayStr}" required></label>
        <label class="field"><span>${esc(t('co_slot'))}</span><select name="delivery_slot">${s.slots.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
        <label class="field full"><span>${esc(t('co_card'))}</span><textarea name="card_message" rows="2" placeholder="${esc(t('co_card_ph'))}">${esc(state.cart.filter((l) => l.card).map((l) => l.card).join(' / '))}</textarea></label>
        <div class="field full"><span>${esc(t('co_pay'))}</span><div class="radio-row">${pays}</div><small class="muted">${esc(t('pay_note'))}</small></div>
        <label class="field full"><span>${esc(t('co_notes'))}</span><input name="notes"></label>
        <div class="co-sum" id="coSum"></div>
        <div class="err" id="coErr"></div>
        <button class="btn primary wide field full" id="coBtn">${esc(t('place_order'))}</button>
      </form>`);
    const form = $('#coForm');
    const update = () => {
      const delivery = form.fulfilment.value === 'delivery';
      $('#addrField').style.display = delivery ? '' : 'none';
      form.address.required = delivery;
      const { sub } = totals();
      const fee = delivery ? (sub >= s.free_delivery_over ? 0 : s.delivery_fee) : 0;
      $('#coSum').innerHTML = `<div class="sum-row"><span>${esc(t('subtotal'))}</span><span>${money(sub)}</span></div>
        ${delivery ? `<div class="sum-row"><span>${esc(t('delivery'))}</span><span>${fee ? money(fee) : esc(t('free'))}</span></div>` : ''}
        <div class="sum-row big"><span>${esc(t('total'))}</span><span>${money(sub + fee)}</span></div>`;
    };
    form.onchange = update; update();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(form));
      if (STATIC) { const href = waLink(waOrderText(fd)); window.open(href, '_blank', 'noopener'); waDone(href); return; }
      const items = state.cart.map((l) => l.type === 'custom'
        ? { type: 'custom', budget: l.budget, ref: l.ref, refPost: l.refPost, occasion: l.occasion, own: l.own, note: l.note, card: l.card, qty: l.qty }
        : { type: l.type, id: l.id, qty: l.qty });
      $('#coBtn').disabled = true; $('#coBtn').textContent = t('placing'); $('#coErr').textContent = '';
      try {
        const r = await api('/api/orders', { method: 'POST', body: { ...fd, items } });
        state.cart = []; saveCart(); renderCart(); $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on');
        const msg = encodeURIComponent(`Akar Flowers — ${r.code}\n${fd.customer_name} · ${fd.phone}\n${money(r.total)}`);
        openModal(`<div class="success"><div class="tick"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12 5 5 9-10"/></svg></div>
          <h2>${esc(t('ok_title'))}</h2><p>${esc(t('ok_sub'))}</p><div class="code">${esc(r.code)}</div><p class="muted">${esc(t('ok_call'))}</p>
          <a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/${s.whatsapp}?text=${msg}">${esc(t('ok_wa'))}</a>
          <button class="btn primary" data-mclose>${esc(t('ok_close'))}</button></div>`);
        confetti();
        // refresh stock availability
        state.parts = await api('/api/builder'); renderBuilder();
      } catch (err) {
        $('#coErr').textContent = err.message; $('#coBtn').disabled = false; $('#coBtn').textContent = t('place_order');
      }
    };
  }

  // ---------------- bookings ----------------
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-book]'); if (!b) return;
    openModal(`<h2>${esc(t('bk_title'))}</h2><form class="form" id="bkForm">
      <label class="field full"><span>${esc(t('bk_type'))}</span><select name="type">
        ${['car', 'wedding', 'event'].map((x) => `<option value="${x}" ${x === b.dataset.book ? 'selected' : ''}>${esc(t('svc_' + x))}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(t('co_name'))}</span><input name="customer_name" required></label>
      <label class="field"><span>${esc(t('co_phone'))}</span><input name="phone" required inputmode="tel" dir="ltr"></label>
      <label class="field"><span>${esc(t('bk_date'))}</span><input type="date" name="date" min="${new Date().toLocaleDateString('sv-SE')}" required></label>
      <label class="field"><span>${esc(t('bk_location'))}</span><input name="location"></label>
      <label class="field full"><span>${esc(t('bk_details'))}</span><textarea name="details" rows="3"></textarea></label>
      <div class="err" id="bkErr"></div><button class="btn primary wide field full">${esc(t('bk_send'))}</button></form>`);
    $('#bkForm').onsubmit = async (ev) => {
      ev.preventDefault();
      const bf = Object.fromEntries(new FormData(ev.target));
      if (STATIC) {
        const text = [`${t('bk_title')} — ${t('svc_' + bf.type)}`, `${bf.customer_name} · ${bf.phone}`,
          `${t('bk_date')}: ${bf.date}`, bf.location && `${t('bk_location')}: ${bf.location}`, bf.details].filter(Boolean).join('\n');
        window.open(waLink(text), '_blank', 'noopener'); $('#modal').classList.remove('on'); toast(t('bk_ok')); return;
      }
      try { await api('/api/bookings', { method: 'POST', body: bf }); $('#modal').classList.remove('on'); toast(t('bk_ok')); }
      catch (err) { $('#bkErr').textContent = err.message; }
    };
  });

  // ---------------- tracking ----------------
  if ($('#trackForm')) $('#trackForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const out = $('#trackResult');
    try {
      const o = await api(`/api/track?code=${encodeURIComponent(fd.get('code').trim())}&phone=${encodeURIComponent(fd.get('phone'))}`);
      const flow = ['new', 'preparing', 'ready', 'out', 'delivered'];
      const idx = flow.indexOf(o.status);
      out.innerHTML = o.status === 'cancelled'
        ? `<p class="track-err">${esc(o.code)} — ${esc(t('st_cancelled'))}</p>`
        : `<div class="track-meta">${esc(o.code)} · ${esc(o.delivery_date)} ${esc(o.delivery_slot)} · ${money(o.total)}</div>
           <div class="timeline">${flow.map((s, i) => `<div style="--i:${i}">${esc(t('st_' + s))}</div>`).join('')}</div>`;
      // fill the progress bars one after another
      requestAnimationFrame(() => requestAnimationFrame(() => $$('.timeline div', out).forEach((d, i) => i <= idx && d.classList.add('done'))));
    } catch { out.innerHTML = `<p class="track-err">${esc(t('track_nf'))}</p>`; }
  };

  function renderAll() { renderProducts(); renderBuilder(); renderCart(); renderStrips(); }

  function confetti() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#ff3d7f', '#ff8a5c', '#ffc56b', '#8b5cf6', '#d9f99d', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      const c = document.createElement('i'); c.className = 'confetti';
      c.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % colors.length]};--x:${(Math.random() - .5) * 300}px;--r:${Math.random() * 900}deg;animation-delay:${Math.random() * .5}s;animation-duration:${2 + Math.random() * 1.5}s`;
      document.body.appendChild(c); setTimeout(() => c.remove(), 4200);
    }
  }

  // ---------------- boot ----------------
  (async () => {
    applyLang();
    const [shop, products, parts] = await Promise.all([api('/api/shop'), api('/api/products'), api('/api/builder')]);
    Object.assign(state, { shop, products, parts });
    applyLang();
  })().catch((e) => toast(e.message));
})();

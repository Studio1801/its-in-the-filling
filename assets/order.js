/* It's in the Filling! — in-house ordering (cart, pickup/delivery, details, Stripe checkout) */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (c) => '$' + (c / 100).toFixed(c % 100 ? 2 : 0);
  const STORE = 'itf-box-v1';

  // ---------- shapes ----------
  const BLOB = 'M18 10C52 0 96 12 138 6s88-6 116 4c20 8 24 30 20 48-4 16-24 22-62 20s-80 4-120 2S16 76 8 60C0 44 2 18 18 10Z';
  const blobBg = (fill = '#6E0B3E', shadow = '#E33C8C') =>
    `<svg class="bg" viewBox="0 0 280 80" preserveAspectRatio="none" aria-hidden="true"><path d="${BLOB}" fill="${shadow}" transform="translate(5 7)"/><path d="${BLOB}" fill="${fill}"/></svg>`;
  const WAVY = 'M22 18C52 3 76 24 108 11S158 24 190 9c22-6 28 26 20 38-11 17-38 6-65 17-27 10-48-6-77 6-27 10-58 4-62-17-3-15 4-27 18-33Z';
  const flower = (fill) =>
    `<svg class="flower" viewBox="0 0 200 200" aria-hidden="true"><g fill="${fill}"><circle cx="100" cy="30" r="40"/><circle cx="149.5" cy="50.5" r="40"/><circle cx="170" cy="100" r="40"/><circle cx="149.5" cy="149.5" r="40"/><circle cx="100" cy="170" r="40"/><circle cx="50.5" cy="149.5" r="40"/><circle cx="30" cy="100" r="40"/><circle cx="50.5" cy="50.5" r="40"/><circle cx="100" cy="100" r="74"/></g></svg>`;
  const miniFlower = (fill, stroke) =>
    `<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="${fill}" stroke="${stroke}" stroke-width="1.4"><circle cx="20" cy="8" r="8"/><circle cx="31" cy="15" r="8"/><circle cx="28" cy="29" r="8"/><circle cx="12" cy="29" r="8"/><circle cx="9" cy="15" r="8"/></g><circle cx="20" cy="20" r="12" fill="${fill}"/></svg>`;
  const ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  const BOX = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h18l-1.5 11h-15z"/><path d="M8 9V7a4 4 0 0 1 8 0v2"/></svg>';
  const LOCK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  let MENU = null;
  let LEFT = {}; // remaining stock per item id
  const leftOf = (id) => (id in LEFT ? LEFT[id] : (byId(id)?.stock ?? 99));
  const capOf = (id) => Math.min(byId(id).maxPerOrder || 99, leftOf(id));
  const byId = (id) => MENU.items.find((i) => i.id === id);

  // ---------- state ----------
  const blank = () => ({ lines: [], method: 'pickup', date: '', window: '', address: { line1: '', city: 'San Diego', zip: '' }, name: '', email: '', phone: '', notes: '' });
  let S = blank();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* storage off */ } };
  const load = () => { try { const v = JSON.parse(localStorage.getItem(STORE) || 'null'); if (v && Array.isArray(v.lines)) S = { ...blank(), ...v }; } catch (e) { /* ignore */ } };
  const count = () => S.lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = () => S.lines.reduce((n, l) => n + (byId(l.id)?.price || 0) * l.qty, 0);
  const fee = () => (S.method === 'delivery' && MENU.drop.delivery?.enabled ? MENU.drop.delivery.fee : 0);
  const total = () => subtotal() + fee();
  const qtyOf = (id) => S.lines.filter((l) => l.id === id).reduce((n, l) => n + l.qty, 0);

  function add(id, option, qty) {
    const item = byId(id);
    const room = capOf(id) - qtyOf(id);
    const n = Math.max(0, Math.min(qty, room));
    if (!n) return 0;
    const hit = S.lines.find((l) => l.id === id && l.option === option);
    if (hit) hit.qty += n; else S.lines.push({ id, option, qty: n });
    save(); syncFab(true);
    return n;
  }

  // ---------- shop cards ----------
  function renderShop() {
    const grid = $('#shopGrid');
    if (!grid) return;
    grid.innerHTML = MENU.items.map((it, i) => `
      <article class="pcard" data-id="${it.id}">
        <div class="p-art">
          ${flower(['#FFE3EE', '#FFF1D6', '#FCE0EA'][i % 3])}
          <img src="${it.image}" alt="${esc(it.name)}" loading="lazy">
          <div class="p-price"><svg viewBox="0 0 220 76" aria-hidden="true"><path d="${WAVY}" fill="#6E0B3E" transform="translate(4 5)"/><path d="${WAVY}" fill="#E33C8C"/><text x="110" y="51" text-anchor="middle" font-family="Gluten" font-weight="900" font-size="36" fill="#fff">${money(it.price)}</text></svg></div>
          ${it.tag ? `<span class="p-tag">${esc(it.tag)}</span>` : ''}
          <span class="p-left" data-left="${it.id}"></span>
        </div>
        <div class="p-body">
          <h3 class="p-name">${esc(it.name)}</h3>
          <p class="p-desc">${esc(it.desc)}</p>
          ${it.option ? `<div><div class="p-opt-l" id="opt-${it.id}">${esc(it.option.label)}</div>
            <div class="chips" role="radiogroup" aria-labelledby="opt-${it.id}">${it.option.choices.map((c, k) =>
              `<button type="button" class="chip" role="radio" aria-checked="${k === 0}" data-opt="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>` : ''}
          <div class="p-foot">
            <div class="qty" aria-label="Quantity">
              <button type="button" data-q="-1" aria-label="One fewer">–</button><output>1</output><button type="button" data-q="1" aria-label="One more">+</button>
            </div>
            <button type="button" class="blob-btn" data-add>${blobBg()}<span>Add to box</span></button>
          </div>
        </div>
      </article>`).join('');

    $$('.pcard', grid).forEach((card) => {
      const id = card.dataset.id; let q = 1;
      const out = $('output', card);
      const max = () => Math.max(1, capOf(id) - qtyOf(id));
      card.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (chip) { $$('.chip', card).forEach((c) => c.setAttribute('aria-checked', String(c === chip))); return; }
        const step = e.target.closest('[data-q]');
        if (step) { q = Math.min(max(), Math.max(1, q + Number(step.dataset.q))); out.textContent = q; return; }
        const btn = e.target.closest('[data-add]');
        if (btn) {
          const opt = $('.chip[aria-checked="true"]', card)?.dataset.opt || '';
          const added = add(id, opt, q);
          const label = $('span', btn);
          if (added) {
            label.textContent = `Added ${added}!`;
            card.classList.remove('added'); void card.offsetWidth; card.classList.add('added');
          } else {
            label.textContent = 'Max reached';
          }
          clearTimeout(btn._t); btn._t = setTimeout(() => { label.textContent = 'Add to box'; }, 1500);
          q = 1; out.textContent = 1;
        }
      });
    });
  }

  function paintStock() {
    MENU.items.forEach((it) => {
      const n = leftOf(it.id);
      const badge = $(`[data-left="${it.id}"]`); const card = $(`.pcard[data-id="${it.id}"]`);
      if (!badge || !card) return;
      badge.textContent = n <= 0 ? 'Sold out' : `${n} left`;
      badge.classList.toggle('low', n > 0 && n <= 5);
      card.classList.toggle('soldout', n <= 0);
      const btn = $('[data-add]', card); btn.disabled = n <= 0;
      if (n <= 0) $('span', btn).textContent = 'Sold out';
    });
  }
  async function loadStock() {
    try {
      const r = await fetch('/api/stock', { cache: 'no-store' });
      if (r.ok) { const j = await r.json(); if (j && j.left) LEFT = j.left; }
    } catch (e) { /* static preview: fall back to menu.json stock */ }
    paintStock();
  }

  // ---------- floating cart ----------
  function syncFab(bump) {
    const fab = $('#boxFab'); if (!fab) return;
    const n = count();
    fab.classList.toggle('show', n > 0);
    $('.count', fab).textContent = n;
    $('.fab-total', fab).textContent = money(subtotal());
    $('button', fab).setAttribute('aria-label', `Open your box: ${n} item${n === 1 ? '' : 's'}, ${money(subtotal())}`);
    if (bump) { fab.classList.remove('bump'); void fab.offsetWidth; fab.classList.add('bump'); }
    $$('[data-box-count]').forEach((el) => { el.textContent = n; el.hidden = !n; });
  }

  // ---------- drawer ----------
  const STEPS = ['Box', 'When', 'You', 'Pay'];
  let step = 0; let lastFocus = null;
  const drawer = () => $('#boxDrawer');

  function open(at = 0) {
    lastFocus = document.activeElement;
    step = S.lines.length ? at : 0;
    drawer().classList.add('open'); drawer().setAttribute('aria-hidden', 'false');
    $('#boxScrim').classList.add('open');
    document.body.classList.add('o-lock');
    render();
    setTimeout(() => $('.d-close', drawer()).focus(), 60);
  }
  function close() {
    drawer().classList.remove('open'); drawer().setAttribute('aria-hidden', 'true');
    $('#boxScrim').classList.remove('open');
    document.body.classList.remove('o-lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function stepper() {
    return STEPS.map((name, i) => {
      const cls = i < step ? 'done' : i === step ? 'cur' : '';
      const fill = i <= step ? '#E33C8C' : '#FFFFFF';
      return `<li class="${cls}"><span class="step-dot" aria-current="${i === step ? 'step' : 'false'}">${miniFlower(fill, '#6E0B3E')}<b>${i < step ? '✓' : i + 1}</b></span><span class="step-name">${name}</span>${i < STEPS.length - 1 ? '<span class="step-line"></span>' : ''}</li>`;
    }).join('');
  }

  function viewBox() {
    if (!S.lines.length) {
      return `<div class="empty"><img src="assets/img/strawberry-cheesecake-cupcake.webp" alt=""><h3 class="d-title" style="font-size:26px">Your box is empty</h3><p>Pick a few treats from this week's drop and they'll show up here.</p><button type="button" class="blob-btn" data-go-shop>${blobBg()}<span>Pick some treats</span></button></div>`;
    }
    return `<ul class="lines">${S.lines.map((l, i) => { const it = byId(l.id); return it ? `
      <li class="line"><img src="${it.image}" alt="">
        <div><div class="line-name">${esc(it.name)}</div>${l.option ? `<div class="line-opt">${esc(it.option.label)}: ${esc(l.option)}</div>` : ''}<div class="line-price">${money(it.price * l.qty)}</div></div>
        <div class="line-r"><div class="qty sm"><button type="button" data-line="${i}" data-d="-1" aria-label="One fewer ${esc(it.name)}">–</button><output>${l.qty}</output><button type="button" data-line="${i}" data-d="1" aria-label="One more ${esc(it.name)}" ${qtyOf(l.id) >= capOf(l.id) ? 'disabled' : ''}>+</button></div>
        <button type="button" class="line-x" data-rm="${i}">Remove</button></div></li>` : ''; }).join('')}</ul>
      <p style="margin:18px 2px 0;font-size:14px;color:#7A4655;line-height:1.5">Limited quantities each drop. Your treats are reserved once you pay.</p>`;
  }

  function viewWhen() {
    const d = MENU.drop; const day = d.days.find((x) => x.date === S.date);
    return `
      <fieldset class="fs"><legend>Pickup or delivery?</legend>
        <div class="seg" role="radiogroup" aria-label="Pickup or delivery">
          ${d.pickup ? `<button type="button" class="chip" role="radio" aria-checked="${S.method === 'pickup'}" data-method="pickup"><b>Pickup</b><small>Free · Chula Vista kitchen</small></button>` : ''}
          ${d.delivery?.enabled ? `<button type="button" class="chip" role="radio" aria-checked="${S.method === 'delivery'}" data-method="delivery"><b>Delivery</b><small>+${money(d.delivery.fee)} · around San Diego</small></button>` : ''}
        </div>
      </fieldset>
      <fieldset class="fs"><legend>Pick a day</legend>
        <div class="days" role="radiogroup" aria-label="Day">${d.days.map((x) => `<button type="button" class="day" role="radio" aria-checked="${x.date === S.date}" data-date="${x.date}"><small>${x.weekday}</small><b>${x.day}</b><small>${x.month}</small></button>`).join('')}</div>
      </fieldset>
      ${day ? `<fieldset class="fs"><legend>${S.method === 'delivery' ? 'Delivery window' : 'Pickup window'}</legend>
        <div class="chips" role="radiogroup" aria-label="Time window">${day.windows.map((w) => `<button type="button" class="chip" role="radio" aria-checked="${w === S.window}" data-window="${esc(w)}">${esc(w)}</button>`).join('')}</div>
      </fieldset>` : ''}
      ${S.method === 'delivery' ? `<fieldset class="fs"><legend>Deliver to</legend>
        <div class="field"><label for="f-line1">Street address</label><input id="f-line1" autocomplete="street-address" value="${esc(S.address.line1)}" data-addr="line1" placeholder="123 Sweet St, Apt 4"></div>
        <div class="row2"><div class="field"><label for="f-city">City</label><input id="f-city" autocomplete="address-level2" value="${esc(S.address.city)}" data-addr="city"></div>
        <div class="field"><label for="f-zip">ZIP</label><input id="f-zip" inputmode="numeric" autocomplete="postal-code" maxlength="5" value="${esc(S.address.zip)}" data-addr="zip"></div></div>
        <p style="margin:4px 0 0;font-size:13px;color:#7A4655">${esc(d.delivery.note)}</p>
      </fieldset>` : `<div class="where"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#E33C8C" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg><div><b>${esc(d.location)}</b>${esc(d.address || '')}<br>Bring your order name. We'll text you if anything changes.</div></div>`}`;
  }

  function viewYou() {
    const f = (id, label, key, type = 'text', ac = '', extra = '') =>
      `<div class="field"><label for="f-${id}">${label}</label><input id="f-${id}" type="${type}" autocomplete="${ac}" value="${esc(S[key])}" data-k="${key}" ${extra}></div>`;
    return `<fieldset class="fs"><legend>Who's picking up the goods?</legend>
      ${f('name', 'Full name', 'name', 'text', 'name', 'required')}
      ${f('email', 'Email (for your receipt)', 'email', 'email', 'email', 'required')}
      ${f('phone', 'Phone (we text if anything changes)', 'phone', 'tel', 'tel', 'required')}
      <div class="field"><label for="f-notes">Notes, gift message or allergies</label><textarea id="f-notes" data-k="notes" maxlength="400" placeholder="Optional">${esc(S.notes)}</textarea></div>
    </fieldset>`;
  }

  function whenText() {
    const day = MENU.drop.days.find((x) => x.date === S.date);
    return day ? `${day.weekday}, ${day.month} ${day.day} · ${S.window}` : '';
  }

  function viewPay() {
    const it = S.lines.map((l) => { const x = byId(l.id); return `<li><span>${l.qty} × ${esc(x.name)}${l.option ? ` <span style="color:#7A4655">(${esc(l.option)})</span>` : ''}</span><span>${money(x.price * l.qty)}</span></li>`; }).join('');
    const where = S.method === 'delivery' ? `Delivery to ${esc(S.address.line1)}, ${esc(S.address.city)} ${esc(S.address.zip)}` : `Pickup at ${esc(MENU.drop.location)}, ${esc(MENU.drop.address || '')}`;
    return `
      <div class="card"><h4>Your box <button type="button" data-goto="0">Edit</button></h4><ul>${it}</ul></div>
      <div class="card"><h4>When &amp; where <button type="button" data-goto="1">Edit</button></h4><p><b>${whenText()}</b><br>${where}</p></div>
      <div class="card"><h4>You <button type="button" data-goto="2">Edit</button></h4><p>${esc(S.name)}<br>${esc(S.email)} · ${esc(S.phone)}${S.notes ? `<br><i>“${esc(S.notes)}”</i>` : ''}</p></div>
      <div class="card sum"><div><span>Subtotal</span><span>${money(subtotal())}</span></div>${fee() ? `<div><span>Delivery</span><span>${money(fee())}</span></div>` : ''}<div class="big"><span>Total</span><span>${money(total())}</span></div></div>`;
  }

  function validate() {
    if (step === 0 && !S.lines.length) return 'Add something to your box first.';
    if (step === 1) {
      if (!S.date) return 'Pick a day for your order.';
      if (!S.window) return 'Pick a time window.';
      if (S.method === 'delivery') {
        if (S.address.line1.trim().length < 5) return 'Add the street address for delivery.';
        if (!/^\d{5}$/.test(S.address.zip.trim())) return 'Add a 5-digit ZIP code.';
      }
    }
    if (step === 2) {
      if (S.name.trim().length < 2) return 'Add your name.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(S.email.trim())) return 'Add a valid email for your receipt.';
      if (S.phone.replace(/\D/g, '').length < 10) return 'Add a phone number with area code.';
    }
    return '';
  }

  function render() {
    const d = drawer(); if (!d) return;
    $('.steps', d).innerHTML = stepper();
    $('.d-body', d).innerHTML = [viewBox, viewWhen, viewYou, viewPay][step]();
    $('.d-body', d).scrollTop = 0;
    $('.d-err', d).textContent = '';
    $('.d-back', d).hidden = step === 0;
    const next = $('[data-next]', d);
    const labels = ['Next: when & where', 'Next: your details', 'Review order', `Pay ${money(total())}`];
    $('span', next).innerHTML = `${labels[step]} ${step === 3 ? LOCK : ARROW}`;
    next.disabled = step === 0 && !S.lines.length;
    $('.tot', d).innerHTML = `<span>${step === 3 ? 'Total' : 'Subtotal'} <small>${count()} item${count() === 1 ? '' : 's'}${fee() ? ' + delivery' : ''}</small></span><span>${money(step === 3 ? total() : subtotal() + fee())}</span>`;
    $('.secure', d).hidden = step !== 3;
  }

  function onBodyClick(e) {
    const t = e.target;
    const ln = t.closest('[data-line]');
    if (ln) { const l = S.lines[+ln.dataset.line]; l.qty += +ln.dataset.d; if (l.qty < 1) S.lines.splice(+ln.dataset.line, 1); save(); syncFab(); render(); return; }
    const rm = t.closest('[data-rm]');
    if (rm) { S.lines.splice(+rm.dataset.rm, 1); save(); syncFab(); render(); return; }
    const m = t.closest('[data-method]');
    if (m) { S.method = m.dataset.method; save(); render(); return; }
    const dt = t.closest('[data-date]');
    if (dt) { if (S.date !== dt.dataset.date) { S.date = dt.dataset.date; S.window = ''; } save(); render(); return; }
    const w = t.closest('[data-window]');
    if (w) { S.window = w.dataset.window; save(); render(); return; }
    const g = t.closest('[data-goto]');
    if (g) { step = +g.dataset.goto; render(); return; }
    if (t.closest('[data-go-shop]')) { close(); $('#order')?.scrollIntoView({ behavior: 'smooth' }); }
  }
  function onBodyInput(e) {
    const t = e.target;
    if (t.dataset.k) S[t.dataset.k] = t.value;
    if (t.dataset.addr) S.address[t.dataset.addr] = t.value;
    t.removeAttribute('aria-invalid');
    save();
  }

  async function next() {
    const err = validate();
    if (err) { $('.d-err', drawer()).textContent = err; return; }
    if (step < 3) { step += 1; render(); return; }
    await pay();
  }

  async function pay() {
    const btn = $('[data-next]', drawer());
    btn.disabled = true; $('span', btn).textContent = 'Opening secure checkout…';
    const payload = {
      dropId: MENU.drop.id,
      items: S.lines.map((l) => ({ id: l.id, option: l.option, qty: l.qty })),
      fulfillment: { method: S.method, date: S.date, window: S.window, address: S.method === 'delivery' ? S.address : null },
      customer: { name: S.name.trim(), email: S.email.trim(), phone: S.phone.trim(), notes: S.notes.trim() },
    };
    try {
      const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.url) { window.location.href = j.url; return; }
      if (j.error && j.error !== 'payments_not_configured') { if (j.left) { LEFT = j.left; paintStock(); } render(); $('.d-err', drawer()).textContent = j.message || 'Something went wrong. Please try again.'; return; }
      preview();
    } catch (e) {
      preview();
    }
  }

  // ---------- modals ----------
  function modal(html) {
    let m = $('#boxModal');
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-labelledby="mTitle">${html}</div>`;
    m.classList.add('open'); document.body.classList.add('o-lock');
    const done = () => { m.classList.remove('open'); document.body.classList.remove('o-lock'); };
    $$('[data-close-modal]', m).forEach((b) => b.addEventListener('click', done));
    m.addEventListener('click', (e) => { if (e.target === m) done(); }, { once: true });
    setTimeout(() => $('[data-close-modal]', m)?.focus(), 80);
  }
  function preview() {
    close();
    const summary = viewPay().replace(/<button[^>]*data-goto[^>]*>Edit<\/button>/g, '');
    modal(`<img class="hero-st" src="assets/img/oreo-cheesecake-cupcake.webp" alt="">
      <h3 id="mTitle">Almost there!</h3>
      <p>Card payments aren't switched on yet, so nothing was charged. Here's the order exactly as it will go to Stripe checkout once they are.</p>
      ${summary}
      <p class="note">Owner: add your Stripe secret key to the site's settings to turn on live checkout. See the README.</p>
      <button type="button" class="blob-btn lg" data-close-modal>${blobBg()}<span>Got it</span></button>`);
  }
  function success() {
    const who = S.name ? S.name.split(' ')[0] : 'friend';
    const when = whenText();
    modal(`<img class="hero-st" src="assets/img/strawberry-cheesecake-cupcake.webp" alt="">
      <h3 id="mTitle">Yay! Your box is reserved</h3>
      <p>Thanks, ${esc(who)}! Your payment went through and a receipt is on its way to your email.${when ? ` See you ${esc(when)}.` : ''}</p>
      <button type="button" class="blob-btn lg" data-close-modal>${blobBg()}<span>Can't wait</span></button>`);
    S = blank(); save(); syncFab();
  }

  // ---------- boot ----------
  async function boot() {
    try {
      const r = await fetch('menu.json', { cache: 'no-cache' });
      MENU = await r.json();
    } catch (e) {
      MENU = window.ITF_MENU || null;
    }
    if (!MENU) return;
    load();
    S.lines = S.lines.filter((l) => byId(l.id));
    renderShop(); paintStock(); syncFab(); loadStock();

    const d = drawer();
    $('.d-close', d).addEventListener('click', close);
    $('#boxScrim').addEventListener('click', close);
    $('.d-back', d).addEventListener('click', () => { step = Math.max(0, step - 1); render(); });
    $('[data-next]', d).addEventListener('click', next);
    $('.d-body', d).addEventListener('click', onBodyClick);
    $('.d-body', d).addEventListener('input', onBodyInput);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { if ($('#boxModal').classList.contains('open')) $('[data-close-modal]', $('#boxModal'))?.click(); else if (d.classList.contains('open')) close(); }
      if (e.key === 'Tab' && d.classList.contains('open')) {
        const f = $$('button:not([disabled]):not([hidden]), input, textarea, [href]', d).filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    $$('[data-open-box]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); open(); }));
    $('#boxFab button').addEventListener('click', () => open());

    const q = new URLSearchParams(location.search);
    if (q.get('order') === 'success') { success(); history.replaceState(null, '', location.pathname + location.hash); }
    else if (q.get('order') === 'cancelled') { history.replaceState(null, '', location.pathname + location.hash); open(3); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

// POST /api/checkout — creates a Stripe Checkout Session for a box.
// Prices are always re-read from menu.json on the server, never trusted from the browser.
// Needs the STRIPE_SECRET_KEY environment variable (Vercel → Project → Settings → Environment Variables).
const { menu, stockLeft, packLines, stripe } = require('./_lib');

const clean = (v, max = 200) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

function fail(res, status, error, message) {
  res.status(status).json({ error, message });
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed', 'Use POST.');

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return fail(res, 503, 'payments_not_configured', 'Card payments are not switched on yet.');

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }

  // Customer came back from Stripe without paying: free the treats they were holding right away.
  if (body && body.release) {
    const id = String(body.release);
    if (!/^cs_(test_|live_)?[A-Za-z0-9]{10,}$/.test(id)) return fail(res, 400, 'bad_request', 'Unknown checkout.');
    try { await stripe(key, `checkout/sessions/${id}/expire`, { method: 'POST' }); } catch (e) { /* already paid or expired */ }
    return res.status(200).json({ ok: true });
  }

  if (!body || !Array.isArray(body.items) || !body.items.length) return fail(res, 400, 'empty', 'Your box is empty.');

  const drop = menu.drop;
  if (!drop.open || body.dropId !== drop.id) return fail(res, 409, 'drop_closed', 'This drop is closed. Refresh the page to see what is available.');

  // ---- items ----
  const lines = [];
  const perItem = {};
  if (body.items.length > 10) return fail(res, 400, 'too_many_lines', 'That is a lot of treats! Please split it into two orders.');
  for (const raw of body.items) {
    const item = menu.items.find((i) => i.id === raw.id);
    const qty = Number.parseInt(raw.qty, 10);
    if (!item || !Number.isInteger(qty) || qty < 1 || qty > 20) return fail(res, 400, 'bad_item', 'Something in your box is no longer available.');
    let option = '';
    if (item.option) {
      option = clean(raw.option, 60);
      if (!item.option.choices.includes(option)) return fail(res, 400, 'bad_option', `Pick a ${item.option.label.toLowerCase()} for ${item.name}.`);
    }
    perItem[item.id] = (perItem[item.id] || 0) + qty;
    if (item.maxPerOrder && perItem[item.id] > item.maxPerOrder) return fail(res, 400, 'too_many', `You can order up to ${item.maxPerOrder} of ${item.name}.`);
    lines.push({ item, option, qty });
  }

  // ---- fulfillment ----
  const f = body.fulfillment || {};
  const method = f.method === 'delivery' ? 'delivery' : 'pickup';
  if (method === 'delivery' && !drop.delivery?.enabled) return fail(res, 400, 'no_delivery', 'Delivery is not available for this drop.');
  if (method === 'pickup' && !drop.pickup) return fail(res, 400, 'no_pickup', 'Pickup is not available for this drop.');
  const day = drop.days.find((d) => d.date === f.date);
  if (!day || !day.windows.includes(f.window)) return fail(res, 400, 'bad_slot', 'Pick a day and time window.');
  let address = '';
  if (method === 'delivery') {
    const a = f.address || {};
    const line1 = clean(a.line1, 120), city = clean(a.city, 60), zip = clean(a.zip, 10);
    if (line1.length < 5 || !/^\d{5}$/.test(zip)) return fail(res, 400, 'bad_address', 'Add a delivery address with a 5-digit ZIP.');
    address = `${line1}, ${city} ${zip}`;
  }

  // ---- customer ----
  const c = body.customer || {};
  const name = clean(c.name, 80), email = clean(c.email, 120), phone = clean(c.phone, 30), notes = clean(c.notes, 400);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.replace(/\D/g, '').length < 10) {
    return fail(res, 400, 'bad_contact', 'Add your name, email and phone number.');
  }

  // ---- stock ----
  let left;
  try { left = await stockLeft(key); } catch (e) { console.error(e); return fail(res, 502, 'stripe_unreachable', 'We could not reach the payment service. Please try again.'); }
  for (const id of Object.keys(perItem)) {
    if (perItem[id] > (left[id] ?? 0)) {
      const item = menu.items.find((x) => x.id === id);
      const n = left[id] ?? 0;
      res.status(409).json({ error: 'sold_out', left, message: n ? `Only ${n} ${item.name} left. Lower the quantity and try again.` : `${item.name} just sold out. Remove it to continue.` });
      return;
    }
  }

  // ---- Stripe Checkout Session (REST, no SDK needed) ----
  const origin = req.headers.origin || `https://${req.headers.host}`;
  const p = new URLSearchParams();
  p.set('mode', 'payment');
  p.set('customer_email', email);
  p.set('success_url', `${origin}/?order=success&session_id={CHECKOUT_SESSION_ID}`);
  p.set('cancel_url', `${origin}/?order=cancelled`);
  // Hold the treats for 31 minutes (Stripe's minimum is 30). Unpaid holds free up on their own.
  p.set('expires_at', String(Math.floor(Date.now() / 1000) + 31 * 60));
  let i = 0;
  for (const { item, option, qty } of lines) {
    p.set(`line_items[${i}][quantity]`, String(qty));
    p.set(`line_items[${i}][price_data][currency]`, menu.currency);
    p.set(`line_items[${i}][price_data][unit_amount]`, String(item.price));
    p.set(`line_items[${i}][price_data][product_data][name]`, item.name);
    if (option) p.set(`line_items[${i}][price_data][product_data][description]`, `${item.option.label}: ${option}`);
    i += 1;
  }
  if (method === 'delivery' && drop.delivery.fee) {
    p.set(`line_items[${i}][quantity]`, '1');
    p.set(`line_items[${i}][price_data][currency]`, menu.currency);
    p.set(`line_items[${i}][price_data][unit_amount]`, String(drop.delivery.fee));
    p.set(`line_items[${i}][price_data][product_data][name]`, 'Local delivery');
  }
  const when = `${day.weekday} ${day.month} ${day.day}, ${f.window}`;
  const meta = {
    drop: drop.id, method, when, date: day.date, window: f.window, name, phone,
    fee: method === 'delivery' ? String(drop.delivery.fee || 0) : '0',
    lines: packLines(lines.map((l) => ({ id: l.item.id, option: l.option, qty: l.qty }))),
    address: address || drop.location,
    items: lines.map((l) => `${l.qty}x ${l.item.name}${l.option ? ` (${l.option})` : ''}`).join('; ').slice(0, 500),
    notes: notes.slice(0, 500),
  };
  for (const [k, v] of Object.entries(meta)) if (v) p.set(`metadata[${k}]`, v);
  p.set('payment_intent_data[metadata][drop]', drop.id);
  p.set('payment_intent_data[metadata][fulfillment]', 'new');
  p.set('payment_intent_data[description]', `${drop.name}: ${method} ${when}`.slice(0, 500));

  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: p.toString(),
    });
    const session = await r.json();
    if (!r.ok || !session.url) {
      console.error('Stripe error', session && session.error);
      return fail(res, 502, 'stripe_error', 'We could not open checkout. Please try again in a moment.');
    }
    return res.status(200).json({ url: session.url, id: session.id });
  } catch (e) {
    console.error(e);
    return fail(res, 502, 'stripe_unreachable', 'We could not reach the payment service. Please try again.');
  }
};

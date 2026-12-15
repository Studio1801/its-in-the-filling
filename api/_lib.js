// Shared helpers for the API routes. Files starting with "_" are not routes on Vercel.
const crypto = require('crypto');
const menu = require('../menu.json');

const STATUSES = ['new', 'ready', 'done', 'cancelled'];

async function stripe(key, path, { method = 'GET', params } = {}) {
  const body = params ? new URLSearchParams(params).toString() : undefined;
  const url = `https://api.stripe.com/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`;
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(method !== 'GET' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: method !== 'GET' ? body : undefined,
  });
  const j = await r.json();
  if (!r.ok) { const e = new Error((j.error && j.error.message) || 'Stripe error'); e.status = r.status; throw e; }
  return j;
}

// "id|option|qty;id|option|qty" <-> [{ id, option, qty }]
const packLines = (lines) => lines.map((l) => [l.id, (l.option || '').replace(/[|;]/g, ' '), l.qty].join('|')).join(';');
const unpackLines = (s) => String(s || '').split(';').filter(Boolean).map((x) => {
  const [id, option, qty] = x.split('|');
  const item = menu.items.find((i) => i.id === id);
  return { id, option: option || '', qty: Number(qty) || 0, name: item ? item.name : id, price: item ? item.price : 0 };
});

function toOrder(s) {
  const m = s.metadata || {};
  const pi = s.payment_intent && typeof s.payment_intent === 'object' ? s.payment_intent : null;
  const status = (pi && pi.metadata && STATUSES.includes(pi.metadata.fulfillment)) ? pi.metadata.fulfillment : 'new';
  return {
    id: pi ? pi.id : s.id,
    ref: (pi ? pi.id : s.id).slice(-6).toUpperCase(),
    created: s.created * 1000,
    drop: m.drop || '',
    method: m.method === 'delivery' ? 'delivery' : 'pickup',
    date: m.date || '',
    window: m.window || '',
    name: m.name || (s.customer_details && s.customer_details.name) || '',
    email: s.customer_email || (s.customer_details && s.customer_details.email) || '',
    phone: m.phone || '',
    address: m.method === 'delivery' ? (m.address || '') : '',
    notes: m.notes || '',
    lines: unpackLines(m.lines),
    fee: Number(m.fee) || 0,
    total: s.amount_total || 0,
    status,
  };
}

// Every paid checkout, newest first (up to `max`).
async function listOrders(key, { dropId, max = 1000 } = {}) {
  const out = [];
  let after = null;
  while (out.length < max) {
    const params = { status: 'complete', limit: '100', 'expand[]': 'data.payment_intent' };
    if (after) params.starting_after = after;
    const page = await stripe(key, 'checkout/sessions', { params });
    for (const s of page.data) {
      if (s.payment_status !== 'paid') continue;
      if (dropId && (s.metadata || {}).drop !== dropId) continue;
      out.push(toOrder(s));
    }
    if (!page.has_more || !page.data.length) break;
    after = page.data[page.data.length - 1].id;
  }
  return out;
}

// Treats held by customers who are on Stripe's payment page right now.
// Checkout links expire after 31 minutes, so a hold never lasts longer than that.
async function heldInCheckout(key, dropId) {
  const held = {};
  const params = { status: 'open', limit: '100', 'created[gte]': String(Math.floor(Date.now() / 1000) - 32 * 60) };
  const page = await stripe(key, 'checkout/sessions', { params });
  for (const s of page.data) {
    if ((s.metadata || {}).drop !== dropId) continue;
    for (const l of unpackLines((s.metadata || {}).lines)) held[l.id] = (held[l.id] || 0) + l.qty;
  }
  return held;
}

// Remaining stock per item for the current drop: total minus paid orders minus treats held in checkout.
async function stockLeft(key) {
  const left = {};
  for (const it of menu.items) left[it.id] = it.stock ?? 99;
  if (!key) return left;
  const [orders, held] = await Promise.all([listOrders(key, { dropId: menu.drop.id }), heldInCheckout(key, menu.drop.id).catch(() => ({}))]);
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    for (const l of o.lines) if (l.id in left) left[l.id] -= l.qty;
  }
  for (const id in held) if (id in left) left[id] -= held[id];
  for (const id in left) left[id] = Math.max(0, left[id]);
  return left;
}

function ownerOk(req) {
  const want = process.env.OWNER_PASSWORD || '';
  const got = String(req.headers['x-owner-key'] || '');
  if (!want || !got) return false;
  const a = crypto.createHash('sha256').update(want).digest();
  const b = crypto.createHash('sha256').update(got).digest();
  return crypto.timingSafeEqual(a, b);
}

module.exports = { menu, stripe, toOrder, listOrders, stockLeft, packLines, unpackLines, ownerOk, STATUSES };

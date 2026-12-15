// Owner-only orders API for the dashboard at /owner.
// GET  /api/orders                      -> { orders: [...] }
// POST /api/orders { id, status }       -> marks an order new | ready | done | cancelled
// Auth: header "x-owner-key" must equal the OWNER_PASSWORD environment variable.
// Orders live in Stripe (paid Checkout Sessions); fulfillment status is saved on the payment's metadata.
const { listOrders, stripe, ownerOk, STATUSES } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.OWNER_PASSWORD) return res.status(503).json({ error: 'not_configured', message: 'Set OWNER_PASSWORD to turn on the dashboard.' });
  if (!ownerOk(req)) return res.status(401).json({ error: 'unauthorized', message: 'That password is not right.' });
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(503).json({ error: 'payments_not_configured', message: 'Add STRIPE_SECRET_KEY to see real orders.' });

  try {
    if (req.method === 'GET') {
      const orders = await listOrders(key);
      return res.status(200).json({ orders });
    }
    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
      const id = String((body && body.id) || '');
      const status = String((body && body.status) || '');
      if (!/^pi_[A-Za-z0-9]+$/.test(id) || !STATUSES.includes(status)) return res.status(400).json({ error: 'bad_request' });
      await stripe(key, `payment_intents/${id}`, { method: 'POST', params: { 'metadata[fulfillment]': status, 'metadata[fulfillment_at]': new Date().toISOString() } });
      return res.status(200).json({ ok: true, id, status });
    }
    return res.status(405).json({ error: 'method_not_allowed' });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'stripe_error', message: 'Could not reach Stripe. Try again in a moment.' });
  }
};

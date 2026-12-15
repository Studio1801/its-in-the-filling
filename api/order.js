// GET /api/order?session_id=cs_...  -> the customer's own order, for the "you're all set" screen.
// Only answers for a paid checkout, and only with what the customer already typed in.
const { stripe, toOrder, menu } = require('./_lib');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(503).json({ error: 'payments_not_configured' });
  const id = String((req.query && req.query.session_id) || '');
  if (!/^cs_(test_|live_)?[A-Za-z0-9]{10,}$/.test(id)) return res.status(400).json({ error: 'bad_request' });
  try {
    const s = await stripe(key, `checkout/sessions/${id}`, { params: { 'expand[]': 'payment_intent' } });
    if (s.payment_status !== 'paid') return res.status(404).json({ error: 'not_paid' });
    const o = toOrder(s);
    return res.status(200).json({
      order: {
        ref: o.ref, first: o.name.split(' ')[0], method: o.method, date: o.date, window: o.window, when: (s.metadata || {}).when || '',
        address: o.method === 'delivery' ? o.address : [menu.drop.location, menu.drop.address].filter(Boolean).join(', '),
        lines: o.lines.map((l) => ({ qty: l.qty, name: l.name, option: l.option })), fee: o.fee, total: o.total, status: o.status,
      },
    });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'stripe_error' });
  }
};

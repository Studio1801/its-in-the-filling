// GET /api/stock — how many of each item are still available in the current drop.
const { stockLeft } = require('./_lib');

module.exports = async (req, res) => {
  try {
    const left = await stockLeft(process.env.STRIPE_SECRET_KEY);
    res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=40');
    res.status(200).json({ left });
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: 'stock_unavailable' });
  }
};

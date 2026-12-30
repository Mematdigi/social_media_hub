// Refuses ?status[$ne]=x and {"email":{"$gt":""}}: MongoDB operators must never come from the browser.
const bad = (v, depth = 0) => {
  if (!v || typeof v !== 'object' || depth > 8) return false;
  return Object.entries(v).some(([k, child]) => k.startsWith('$') || bad(child, depth + 1));
};
module.exports = (req, res, next) => (bad(req.query) || bad(req.body) ? res.status(400).json({ detail: 'Invalid request' }) : next());

// Safe search text and page numbers for list endpoints
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const searchRegex = (s) => new RegExp(escapeRegex(String(s).trim().slice(0, 100)), 'i');
const paging = (q, def = 10, max = 100) => ({
  page: Math.max(1, parseInt(q.page, 10) || 1),
  limit: Math.min(max, Math.max(1, parseInt(q.limit, 10) || def)),
});
module.exports = { escapeRegex, searchRegex, paging };

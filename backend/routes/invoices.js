// routes/invoices.js — invoices for website payments
// ─────────────────────────────────────────────────────────────────────────────
// Everyone (signed in):
//   GET  /api/invoices                 → my invoices (paid payments)
//   GET  /api/invoices/billing         → my billing details (name, address, GSTIN)
//   PUT  /api/invoices/billing         → save them
//   GET  /api/invoices/:id/html        → the invoice as a printable page (mine, or any for admins)
//   GET  /api/invoices/:id/pdf         → the invoice as a PDF (501 if the server can't make PDFs)
// Admins only:
//   GET  /api/invoices/admin/all?search=&from=&to=&test=  → every user's invoices + totals
//   GET  /api/invoices/admin/seller    → your company details printed on invoices
//   PUT  /api/invoices/admin/seller    → save them
//   PUT  /api/invoices/admin/:id/bill-to → correct the customer's details on one invoice
// ─────────────────────────────────────────────────────────────────────────────
const express        = require('express');
const authMiddleware = require('../middleware/auth');
const adminOnly      = require('../middleware/adminOnly');
const { isAdmin, loadAdmins } = require('../services/creditService');
const invoices       = require('../services/invoiceService');
const Payment        = require('../models/Payment');
const logger         = require('../utils/logger');

const router = express.Router();
router.use(authMiddleware);

const sendError = (res, error, fallback) => {
  const status = error.status || 500;
  if (status >= 500) logger.error(fallback, error.message);
  res.status(status).json({ detail: error.message || fallback });
};

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Mine ─────────────────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const seller = await invoices.getSeller();
    const paid = await Payment.find({ userId: req.user.id, status: 'paid' }).sort({ paidAt: -1 }).limit(200).lean();
    const list = [];
    for (const p of paid) list.push(invoices.summary(await invoices.ensureInvoice(p), seller));
    res.json(list);
  } catch (error) {
    sendError(res, error, 'Could not load invoices');
  }
});

router.get('/billing', async (req, res) => {
  try { res.json(await invoices.getBilling(req.user.id)); } catch (error) { sendError(res, error, 'Could not load billing details'); }
});

router.put('/billing', async (req, res) => {
  try { res.json(await invoices.saveBilling(req.user.id, req.body || {})); } catch (error) { sendError(res, error, 'Could not save billing details'); }
});

// ── Admin ────────────────────────────────────────────────────────────────────
router.get('/admin/all', adminOnly, async (req, res) => {
  try {
    const seller = await invoices.getSeller();
    const filter = { status: 'paid' };
    const test = String(req.query.test || 'exclude');
    if (test === 'exclude') filter.gateway = { $ne: 'dummy' };
    if (test === 'only') filter.gateway = 'dummy';
    const from = req.query.from ? new Date(req.query.from) : null;
    const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999+05:30`) : null;
    if (from || to) filter.paidAt = { ...(from && !isNaN(from) ? { $gte: from } : {}), ...(to && !isNaN(to) ? { $lte: to } : {}) };
    const search = String(req.query.search || '').trim().slice(0, 80);
    if (search) {
      const re = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ userEmail: re }, { userName: re }, { invoiceNo: re }, { packName: re }, { 'billTo.name': re }, { 'billTo.company': re }, { 'billTo.gstin': re }];
    }
    const paid = await Payment.find(filter).sort({ paidAt: -1 }).limit(500).lean();
    const list = [];
    for (const p of paid) list.push(invoices.summary(await invoices.ensureInvoice(p), seller));
    const totals = list.filter((i) => !i.test).reduce((t, i) => ({ count: t.count + 1, total: t.total + i.total, taxable: t.taxable + i.taxable, tax: t.tax + i.tax }), { count: 0, total: 0, taxable: 0, tax: 0 });
    for (const k of ['total', 'taxable', 'tax']) totals[k] = Math.round(totals[k] * 100) / 100;
    res.json({ invoices: list, totals });
  } catch (error) {
    sendError(res, error, 'Could not load invoices');
  }
});

router.get('/admin/seller', adminOnly, async (req, res) => {
  try { res.json(await invoices.getSeller()); } catch (error) { sendError(res, error, 'Could not load company details'); }
});

router.put('/admin/seller', adminOnly, async (req, res) => {
  try { res.json(await invoices.saveSeller(req.body || {}, req.user.id)); } catch (error) { sendError(res, error, 'Could not save company details'); }
});

router.put('/admin/:id/bill-to', adminOnly, async (req, res) => {
  try {
    const seller = await invoices.getSeller();
    res.json(invoices.summary(await invoices.setBillTo(req.params.id, req.body || {}), seller));
  } catch (error) {
    sendError(res, error, 'Could not update the invoice');
  }
});

// ── One invoice (owner or admin) ─────────────────────────────────────────────
const loadInvoice = async (req) => {
  const p = await Payment.findOne({ id: req.params.id, status: 'paid' }).lean();
  if (!p) throw Object.assign(new Error('Invoice not found'), { status: 404 });
  if (p.userId !== req.user.id) {
    await loadAdmins().catch(() => {});
    if (!isAdmin(req.user)) throw Object.assign(new Error('Invoice not found'), { status: 404 });
  }
  const seller = await invoices.getSeller();
  const payment = await invoices.ensureInvoice(p);
  return { payment, seller, html: invoices.renderHtml(payment, seller) };
};

const fileName = (no) => `Invoice-${String(no || 'SocialJug').replace(/[^A-Za-z0-9-]+/g, '-')}`;

router.get('/:id/html', async (req, res) => {
  try {
    const { html } = await loadInvoice(req);
    res.set('Content-Type', 'text/html; charset=utf-8').send(html);
  } catch (error) {
    sendError(res, error, 'Could not open the invoice');
  }
});

router.get('/:id/pdf', async (req, res) => {
  try {
    const { payment, html } = await loadInvoice(req);
    const pdf = await invoices.renderPdf(html);
    if (!pdf) return res.status(501).json({ detail: 'PDF is not available on this server. Use Print → Save as PDF.' });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileName(payment.invoiceNo)}.pdf"`,
    }).send(Buffer.from(pdf));
  } catch (error) {
    sendError(res, error, 'Could not create the PDF');
  }
});

module.exports = router;

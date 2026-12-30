// services/invoiceService.js — invoices for website payments (Razorpay + test payments)
// ─────────────────────────────────────────────────────────────────────────────
// • Every PAID payment gets one invoice number, in order, per financial year (Apr–Mar):
//     SJ/2026-27/0001, SJ/2026-27/0002 …   (test payments: TEST/2026-27/0001 …)
// • Seller details (your company name, address, GSTIN…) are edited on Admin → Invoices.
// • The customer's billing details (name, address, GSTIN) are edited on the Invoices page
//   and frozen onto the invoice the first time it is shown with an address.
// • GST:
//     – Plans set to "add GST on top" (gstPercent > 0) show that GST as charged.
//     – Plans set to "price includes GST" (gstPercent = 0) show the GST inside the price,
//       using the seller's GST rate (default 18%) — only when the seller has a GSTIN.
//     – Same state as the seller → CGST + SGST (half each). Other state → IGST.
// ─────────────────────────────────────────────────────────────────────────────
const AppSetting = require('../models/AppSetting');
const Payment    = require('../models/Payment');
const User       = require('../models/User');
const logger     = require('../utils/logger');

const SELLER_KEY = 'invoiceSeller';

// Defaults from Memat Digi's GST registration certificate (Form GST REG-06, 20/05/2026).
// Admin → Invoices can change any of these; .env values (INVOICE_*) override them too.
const DEFAULT_SELLER = {
  brand:     'SocialJug',
  legalName: process.env.INVOICE_LEGAL_NAME || 'MEMAT DIGI PRIVATE LIMITED',
  address1:  process.env.INVOICE_ADDRESS1 || 'First Floor, Back Side Portion, GI-34, Tofeie Factory',
  address2:  process.env.INVOICE_ADDRESS2 || 'Lawrence Road, Lawrence Road Industrial Area',
  city:      process.env.INVOICE_CITY || 'New Delhi',
  state:     process.env.INVOICE_STATE || 'Delhi',
  pincode:   process.env.INVOICE_PINCODE || '110035',
  country:   'India',
  gstin:     process.env.INVOICE_GSTIN || '07AAMCM3850H1ZA',
  pan:       process.env.INVOICE_PAN || 'AAMCM3850H',       // characters 3–12 of the GSTIN
  cin:       '',
  email:     process.env.INVOICE_EMAIL || 'support@socialjug.com',
  phone:     '',
  website:   process.env.INVOICE_WEBSITE || 'socialjug.com',
  sac:       '',          // SAC code for your service — ask your CA
  gstRate:   18,          // used when prices INCLUDE GST
  prefix:    'SJ',        // invoice number prefix
  note:      'This is a computer-generated invoice and does not need a signature.',
};

const TEXT_FIELDS = ['brand', 'legalName', 'address1', 'address2', 'city', 'state', 'pincode', 'country', 'gstin', 'pan', 'cin', 'email', 'phone', 'website', 'sac', 'prefix', 'note'];
const BILLING_FIELDS = ['name', 'company', 'gstin', 'address1', 'address2', 'city', 'state', 'pincode', 'country', 'phone'];

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (v, max = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// ── Seller (your company) ────────────────────────────────────────────────────
const getSeller = async () => {
  const row = await AppSetting.findOne({ key: SELLER_KEY }).lean();
  return { ...DEFAULT_SELLER, ...(row?.value || {}) };
};

const saveSeller = async (input = {}, userId = null) => {
  const value = {};
  for (const f of TEXT_FIELDS) value[f] = clean(input[f], f === 'note' ? 400 : 160);
  value.brand = value.brand || DEFAULT_SELLER.brand;
  value.legalName = value.legalName || DEFAULT_SELLER.legalName;
  value.gstin = value.gstin.toUpperCase();
  value.pan = value.pan.toUpperCase();
  value.prefix = (value.prefix || 'SJ').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 10) || 'SJ';
  if (value.gstin && !GSTIN_RE.test(value.gstin)) throw fail('The GSTIN does not look right (15 characters, e.g. 23ABCDE1234F1Z5).');
  const rate = Number(input.gstRate);
  value.gstRate = Number.isFinite(rate) ? Math.min(28, Math.max(0, rate)) : 18;
  await AppSetting.findOneAndUpdate(
    { key: SELLER_KEY },
    { $set: { value, updatedBy: userId, updatedAt: new Date() } },
    { upsert: true }
  );
  return getSeller();
};

// ── Customer billing details ─────────────────────────────────────────────────
const cleanBilling = (input = {}) => {
  const b = {};
  for (const f of BILLING_FIELDS) b[f] = clean(input[f]);
  b.gstin = b.gstin.toUpperCase();
  b.country = b.country || 'India';
  if (b.gstin && !GSTIN_RE.test(b.gstin)) throw fail('The GSTIN does not look right (15 characters, e.g. 23ABCDE1234F1Z5).');
  if (b.pincode && b.country.toLowerCase() === 'india' && !/^[1-9][0-9]{5}$/.test(b.pincode)) throw fail('The PIN code should be 6 digits.');
  if (b.phone && !/^[+0-9 ()-]{7,20}$/.test(b.phone)) throw fail('The phone number does not look right.');
  return b;
};

const hasAddress = (b) => Boolean(b && b.name && b.address1 && b.city && b.state);

const getBilling = async (userId) => {
  const user = await User.findOne({ id: userId }).select('id name email billing').lean();
  if (!user) throw fail('User not found', 404);
  const b = user.billing || {};
  return { name: b.name || user.name || '', email: user.email, ...Object.fromEntries(BILLING_FIELDS.filter(f => f !== 'name').map(f => [f, b[f] || (f === 'country' ? 'India' : '')])), complete: hasAddress({ ...b, name: b.name || user.name }) };
};

const saveBilling = async (userId, input) => {
  const billing = { ...cleanBilling(input), updatedAt: new Date() };
  if (!billing.name) throw fail('Please enter the name for the invoice.');
  await User.updateOne({ id: userId }, { $set: { billing } });
  return getBilling(userId);
};

// ── Numbers ──────────────────────────────────────────────────────────────────
// Indian financial year in IST: 1 Apr 2026 – 31 Mar 2027 → "2026-27"
const financialYear = (date) => {
  const ist = new Date(new Date(date).getTime() + 330 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

const nextNumber = async (prefix, fy) => {
  const key = `invoiceCounter:${prefix}:${fy}`;
  const row = await AppSetting.findOneAndUpdate(
    { key },
    { $inc: { value: 1 }, $set: { updatedAt: new Date() } },
    { upsert: true, new: true }
  );
  return `${prefix}/${fy}/${String(row.value).padStart(4, '0')}`;
};

const billToFrom = (user) => {
  const b = user?.billing || {};
  return {
    name: b.name || user?.name || '', email: user?.email || '',
    ...Object.fromEntries(BILLING_FIELDS.filter(f => f !== 'name').map(f => [f, b[f] || ''])),
  };
};

// Give a paid payment its invoice number (once). Safe to call many times.
const ensureInvoice = async (payment) => {
  if (!payment || payment.status !== 'paid') return payment;
  let p = payment;
  if (!p.invoiceNo) {
    const seller = await getSeller();
    const prefix = p.gateway === 'dummy' ? 'TEST' : seller.prefix || 'SJ';
    const date = p.paidAt || p.createdAt || new Date();
    const invoiceNo = await nextNumber(prefix, financialYear(date));
    const updated = await Payment.findOneAndUpdate(
      { id: p.id, invoiceNo: { $exists: false } },
      { $set: { invoiceNo, invoiceDate: date } },
      { new: true }
    ).lean();
    p = updated || await Payment.findOne({ id: p.id }).lean(); // someone else numbered it first
    if (updated) logger.info('🧾', `Invoice ${invoiceNo} for ${p.userEmail}`);
  }
  // Freeze the customer's details on the invoice once they have an address
  if (!hasAddress(p.billTo)) {
    const user = await User.findOne({ id: p.userId }).select('id name email billing').lean();
    const live = billToFrom(user || { name: p.userName, email: p.userEmail });
    if (hasAddress(live)) {
      await Payment.updateOne({ id: p.id }, { $set: { billTo: live } });
      p = { ...p, billTo: live };
    } else {
      p = { ...p, billTo: live }; // shown, not frozen yet
    }
  }
  return p;
};

// Admin correction of the customer's details on one invoice
const setBillTo = async (paymentId, input) => {
  const p = await Payment.findOne({ id: paymentId, status: 'paid' }).lean();
  if (!p) throw fail('Invoice not found', 404);
  const billTo = { ...cleanBilling(input), email: clean(input.email || p.billTo?.email || p.userEmail) };
  if (!billTo.name) throw fail('Please enter the name for the invoice.');
  await Payment.updateOne({ id: paymentId }, { $set: { billTo } });
  return ensureInvoice({ ...p, billTo });
};

// ── Amounts ──────────────────────────────────────────────────────────────────
const sameState = (a, b) => clean(a).toLowerCase().replace(/[^a-z]/g, '') === clean(b).toLowerCase().replace(/[^a-z]/g, '');

const compute = (p, seller) => {
  const total = Number(p.amount) || 0;               // paise
  let rate = 0;
  let taxable = total;
  let gstShown = false;
  if (Number(p.gstPercent) > 0) {                    // GST added on top at checkout
    rate = Number(p.gstPercent);
    taxable = Math.round(Number(p.price) * 100);
    gstShown = true;
  } else if (seller.gstin && Number(seller.gstRate) > 0) { // price includes GST
    rate = Number(seller.gstRate);
    taxable = Math.round(total / (1 + rate / 100));
    gstShown = true;
  }
  const tax = total - taxable;
  const buyerState = p.billTo?.state || seller.state;   // no state given → treated as the seller's state
  const intra = !seller.state || sameState(buyerState, seller.state);
  const cgst = intra ? Math.floor(tax / 2) : 0;
  const sgst = intra ? tax - cgst : 0;
  const igst = intra ? 0 : tax;
  return { total, taxable, tax, rate, cgst, sgst, igst, intra, gstShown, placeOfSupply: buyerState || '' };
};

// ── Amount in words (Indian numbering) ───────────────────────────────────────
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`);
const three = (n) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : '', two(n % 100)].filter(Boolean).join(' ');
const inWords = (paise) => {
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  const parts = [];
  let n = rupees;
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (n) parts.push(three(n));
  const words = parts.join(' ') || 'Zero';
  return `Rupees ${words}${p ? ` and ${two(p)} Paise` : ''} Only`;
};

// ── HTML (used for viewing, printing and the PDF) ────────────────────────────
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const lines = (...parts) => parts.filter((x) => clean(x)).map(esc).join('<br>');

const creditText = (c = {}) => [c.post ? `${c.post} AI posts` : '', c.image ? `${c.image} AI images` : '', c.video ? `${c.video} AI videos` : ''].filter(Boolean).join(', ');

const renderHtml = (p, seller) => {
  const t = compute(p, seller);
  const b = p.billTo || {};
  const test = p.gateway === 'dummy';
  const title = test ? 'Test invoice' : t.gstShown && seller.gstin ? 'Tax Invoice' : 'Invoice';
  const c = p.credits || {};
  const what = [['post', 'post'], ['image', 'image'], ['video', 'video']].filter(([k]) => Number(c[k]) > 0).map(([k, l]) => `${c[k]} ${l}`).join(', ');
  const desc = `${p.packName || 'SocialJug plan'}${p.packKind === 'topup' ? ' (top-up)' : ' (monthly plan)'}${what ? ` — ${what} AI credits` : ''}`;
  const credits = creditText(p.credits);
  const pct = (r) => `${Number(r).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;
  const taxRows = !t.gstShown ? '' : t.intra
    ? `<tr><td>CGST @ ${pct(t.rate / 2)}</td><td>${money(t.cgst)}</td></tr><tr><td>SGST @ ${pct(t.rate / 2)}</td><td>${money(t.sgst)}</td></tr>`
    : `<tr><td>IGST @ ${pct(t.rate)}</td><td>${money(t.igst)}</td></tr>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} ${esc(p.invoiceNo)}</title>
<style>
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
@page{size:A4;margin:14mm}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,'Segoe UI',Roboto,Arial,sans-serif;color:#1F1B2E;font-size:12.5px;line-height:1.5;background:#fff}
.wrap{max-width:780px;margin:0 auto;padding:28px}
.top{display:flex;justify-content:space-between;gap:24px;align-items:flex-start;border-bottom:3px solid #7C3AED;padding-bottom:18px}
.brand{display:flex;align-items:center;gap:10px}
.mark{width:40px;height:40px;border-radius:11px;background:linear-gradient(135deg,#6366F1,#A855F7,#EC4899);color:#fff;display:grid;place-items:center;font-weight:800;font-size:18px}
.brand b{font-size:22px;letter-spacing:-.02em}
h1{margin:0;font-size:22px;text-align:right;color:#4C1D95}
.meta{text-align:right;color:#5B5670;margin-top:6px}
.meta strong{color:#1F1B2E}
.cols{display:flex;gap:24px;margin-top:22px}
.box{flex:1;border:1px solid #ECE7F5;border-radius:12px;padding:14px 16px}
.label{font-size:10.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#7C3AED;margin-bottom:6px}
.name{font-weight:700;font-size:14px}
table{width:100%;border-collapse:collapse}
.items{margin-top:22px}
.items th{background:#F5F3FF;color:#4C1D95;font-size:11px;text-transform:uppercase;letter-spacing:.06em;text-align:left;padding:10px 12px}
.items td{padding:12px;border-bottom:1px solid #ECE7F5;vertical-align:top}
.r{text-align:right}
.muted{color:#5B5670;font-size:11.5px}
.sum{display:flex;justify-content:space-between;gap:24px;margin-top:16px}
.words{flex:1;color:#5B5670}
.totals{width:300px}
.totals td{padding:6px 12px}
.totals td:last-child{text-align:right}
.totals .grand td{border-top:2px solid #1F1B2E;font-weight:800;font-size:15px;padding-top:10px}
.pay{margin-top:22px;border:1px solid #ECE7F5;border-radius:12px;padding:12px 16px;display:flex;flex-wrap:wrap;gap:6px 28px}
.foot{margin-top:26px;color:#5B5670;font-size:11px;border-top:1px solid #ECE7F5;padding-top:12px}
.test{margin-top:14px;padding:10px 14px;border-radius:10px;background:#FEF3C7;color:#92400E;font-weight:700}
.paid{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:999px;background:#ECFDF5;color:#047857;font-weight:700;font-size:11px}
@media print{.wrap{padding:0}}
</style></head><body><div class="wrap">
<div class="top">
  <div>
    <div class="brand"><span class="mark">S</span><b>${esc(seller.brand)}</b></div>
    <div style="margin-top:10px">${lines(seller.legalName)}<br><span class="muted">${lines(seller.address1, seller.address2, [seller.city, seller.state, seller.pincode].filter(Boolean).join(', '), seller.country)}</span></div>
    <div class="muted" style="margin-top:4px">${seller.gstin ? `GSTIN: <b>${esc(seller.gstin)}</b><br>` : ''}${seller.pan ? `PAN: ${esc(seller.pan)}<br>` : ''}${seller.cin ? `CIN: ${esc(seller.cin)}<br>` : ''}${lines(seller.email, seller.phone, seller.website)}</div>
  </div>
  <div>
    <h1>${esc(title)}</h1>
    <div class="meta">Invoice no. <strong>${esc(p.invoiceNo)}</strong><br>Date <strong>${esc(fmtDate(p.invoiceDate || p.paidAt))}</strong><br>${t.gstShown ? `Place of supply <strong>${esc(t.placeOfSupply || '—')}</strong><br>` : ''}<span class="paid">PAID</span></div>
  </div>
</div>
${test ? '<div class="test">TEST PAYMENT — no money was received. This is not a valid tax invoice.</div>' : ''}
<div class="cols">
  <div class="box"><div class="label">Billed to</div>
    <div class="name">${esc(b.name || p.userName)}</div>
    ${b.company ? `<div>${esc(b.company)}</div>` : ''}
    <div class="muted">${lines(b.address1, b.address2, [b.city, b.state, b.pincode].filter(Boolean).join(', '), b.country)}</div>
    <div class="muted">${b.gstin ? `GSTIN: <b>${esc(b.gstin)}</b><br>` : ''}${lines(b.email || p.userEmail, b.phone)}</div>
  </div>
  <div class="box"><div class="label">Payment</div>
    <div>Amount paid: <b>${money(t.total)}</b></div>
    <div class="muted">Paid on ${esc(fmtDate(p.paidAt || p.createdAt))}${p.method ? ` · ${esc(String(p.method).toUpperCase())}` : ''}</div>
    <div class="muted">${p.razorpayPaymentId ? `Payment ID: ${esc(p.razorpayPaymentId)}<br>` : ''}Order ID: ${esc(p.razorpayOrderId)}</div>
  </div>
</div>
<table class="items"><thead><tr><th style="width:40px">#</th><th>Description</th>${seller.sac ? '<th>SAC</th>' : ''}<th class="r">Qty</th><th class="r">Amount</th></tr></thead>
<tbody><tr><td>1</td><td><b>${esc(desc)}</b><div class="muted">${esc(credits ? `AI credits: ${credits}` : 'SocialJug subscription')}</div></td>${seller.sac ? `<td>${esc(seller.sac)}</td>` : ''}<td class="r">1</td><td class="r">${money(t.taxable)}</td></tr></tbody></table>
<div class="sum">
  <div class="words"><div class="label">Amount in words</div>${esc(inWords(t.total))}${t.gstShown && Number(p.gstPercent) === 0 ? '<div class="muted" style="margin-top:6px">Price includes GST.</div>' : ''}</div>
  <table class="totals"><tr><td>${t.gstShown ? 'Taxable value' : 'Subtotal'}</td><td>${money(t.taxable)}</td></tr>${taxRows}<tr class="grand"><td>Total</td><td>${money(t.total)}</td></tr></table>
</div>
<div class="foot">${esc(seller.note)}${seller.email ? ` Questions about this invoice? Write to ${esc(seller.email)}.` : ''}</div>
</div></body></html>`;
};

// ── PDF (Puppeteer is already in package.json). Returns null if Chrome can't start. ──
let browserPromise = null;
const getBrowser = async () => {
  if (!browserPromise) {
    const puppeteer = require('puppeteer');
    browserPromise = puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] })
      .catch((e) => { browserPromise = null; throw e; });
  }
  return browserPromise;
};

const renderPdf = async (html) => {
  let page = null;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load', timeout: 20000 });
    return await page.pdf({ format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '10mm', right: '10mm' } });
  } catch (e) {
    logger.error('🧾 Invoice PDF failed (the app falls back to print-to-PDF):', e.message);
    browserPromise = null;
    return null;
  } finally {
    if (page) page.close().catch(() => {});
  }
};

// Short row for lists
const summary = (p, seller) => {
  const t = compute(p, seller);
  return {
    id: p.id, invoiceNo: p.invoiceNo, invoiceDate: p.invoiceDate || p.paidAt,
    packName: p.packName, packKind: p.packKind, test: p.gateway === 'dummy',
    total: t.total / 100, taxable: t.taxable / 100, tax: t.tax / 100, gstRate: t.gstShown ? t.rate : 0,
    method: p.method, razorpayPaymentId: p.razorpayPaymentId,
    userId: p.userId, userName: p.userName, userEmail: p.userEmail,
    billTo: p.billTo || null, billingComplete: hasAddress(p.billTo),
  };
};

module.exports = {
  getSeller, saveSeller, getBilling, saveBilling, ensureInvoice, setBillTo,
  renderHtml, renderPdf, summary, compute, inWords, financialYear, hasAddress,
};

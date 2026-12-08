// routes/metaAccess.js — 🆕 Facebook / Instagram beta access (mounted at /api/meta-access)
// ─────────────────────────────────────────────────────────────────────────────
// User:
//   GET  /me                    → { betaMode, canConnect, reason, request } — 🆕 canConnect = may open the Facebook login
//   POST /request               → { facebookUsername, note } create or update the request
// Admin (ADMIN_EMAILS):
//   GET  /admin?status=pending  → requests (pending | invited | active | rejected | all)
//   POST /admin/:id/status      → { status, adminNote }
//   POST /admin/test-permissions → { allowActions } 🆕 one test API call per permission (for App Review)
//
// Turn the banner off once Meta approves the permissions: META_BETA_MODE=false in backend/.env
// ─────────────────────────────────────────────────────────────────────────────
const express        = require('express');
const { v4: uuidv4 } = require('uuid');
const authMiddleware = require('../middleware/auth');
const adminOnly      = require('../middleware/adminOnly');
const MetaTesterRequest = require('../models/MetaTesterRequest');
const logger         = require('../utils/logger');
const { betaMode, checkMetaAccess } = require('../services/metaAccessService'); // 🆕 the shared condition
const { runMetaPermissionTests } = require('../services/metaPermissionTest');     // 🆕 App Review test calls

const router = express.Router();
const STATUSES = ['pending', 'invited', 'active', 'rejected'];


// "https://www.facebook.com/suraj.kumar?ref=bookmarks" → "suraj.kumar"
// "facebook.com/profile.php?id=1000123"                → "1000123"
// "@suraj.kumar" / "suraj.kumar"                       → "suraj.kumar"
const cleanUsername = (value) => {
  let v = String(value || '').trim();
  const idMatch = v.match(/profile\.php\?id=(\d+)/i);
  if (idMatch) return idMatch[1];
  v = v.replace(/^https?:\/\//i, '').replace(/^(www\.|m\.|web\.)?(facebook|fb)\.com\//i, '');
  v = v.split(/[/?#]/)[0].replace(/^@/, '');
  return /^[A-Za-z0-9.]{1,80}$/.test(v) ? v : '';
};

const toJson = (r) => (r ? {
  id: r.id,
  facebookUsername: r.facebookUsername,
  facebookUrl: /^\d+$/.test(r.facebookUsername)
    ? `https://www.facebook.com/profile.php?id=${r.facebookUsername}`
    : `https://www.facebook.com/${r.facebookUsername}`,
  note: r.note,
  status: r.status,
  adminNote: r.adminNote,
  userEmail: r.userEmail,
  userName: r.userName,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
} : null);

// ════════════════════════════════════════════════════════════
// User
// ════════════════════════════════════════════════════════════
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const [request, access] = await Promise.all([
      MetaTesterRequest.findOne({ userId: req.user.id }).lean(),
      checkMetaAccess(req.user),
    ]);
    res.json({ betaMode: betaMode(), canConnect: access.allowed, reason: access.reason, request: toJson(request) });
  } catch (error) {
    logger.error('Meta access: load failed', error.message);
    res.status(500).json({ detail: 'Could not load your Facebook access request' });
  }
});

router.post('/request', authMiddleware, async (req, res) => {
  try {
    const facebookUsername = cleanUsername(req.body?.facebookUsername);
    if (!facebookUsername) {
      return res.status(400).json({ detail: 'Paste your Facebook profile link or username, e.g. facebook.com/your.name' });
    }
    const note = String(req.body?.note || '').trim().slice(0, 500);
    const existing = await MetaTesterRequest.findOne({ userId: req.user.id }).lean();

    if (existing) {
      // A changed username sends an already handled request back to the admin
      const changed = existing.facebookUsername !== facebookUsername;
      const update = { facebookUsername, note, updatedAt: new Date() };
      if (changed && existing.status !== 'pending') Object.assign(update, { status: 'pending', adminNote: '' });
      const saved = await MetaTesterRequest.findOneAndUpdate({ userId: req.user.id }, { $set: update }, { new: true }).lean();
      return res.json({ request: toJson(saved) });
    }

    const created = await MetaTesterRequest.create({
      id: uuidv4(),
      userId: req.user.id,
      userEmail: req.user.email || '',
      userName: req.user.name || '',
      facebookUsername,
      note,
    });
    logger.info('📘', `Facebook beta access requested by ${req.user.email} (${facebookUsername})`);
    res.status(201).json({ request: toJson(created) });
  } catch (error) {
    logger.error('Meta access: request failed', error.message);
    res.status(500).json({ detail: 'Could not save your request' });
  }
});

// ════════════════════════════════════════════════════════════
// Admin
// ════════════════════════════════════════════════════════════
router.get('/admin', authMiddleware, adminOnly, async (req, res) => {
  try {
    const status = String(req.query.status || 'pending');
    const filter = STATUSES.includes(status) ? { status } : {};
    const rows = await MetaTesterRequest.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    const counts = Object.fromEntries(await Promise.all(
      STATUSES.map(async (s) => [s, await MetaTesterRequest.countDocuments({ status: s })])
    ));
    res.json({ requests: rows.map(toJson), counts });
  } catch (error) {
    logger.error('Meta access: admin list failed', error.message);
    res.status(500).json({ detail: 'Could not load requests' });
  }
});

router.post('/admin/:id/status', authMiddleware, adminOnly, async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (!STATUSES.includes(status)) return res.status(400).json({ detail: 'Unknown status' });
    const updated = await MetaTesterRequest.findOneAndUpdate(
      { id: req.params.id },
      { $set: { status, adminNote: String(req.body?.adminNote || '').slice(0, 500), updatedAt: new Date() } },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ detail: 'Request not found' });
    res.json({ request: toJson(updated) });
  } catch (error) {
    logger.error('Meta access: status update failed', error.message);
    res.status(500).json({ detail: 'Could not update the request' });
  }
});

// 🆕 App Review: make one test API call per permission with the admin's own connected accounts
router.post('/admin/test-permissions', authMiddleware, adminOnly, async (req, res) => {
  try {
    const report = await runMetaPermissionTests(req.user.id, { allowActions: req.body?.allowActions === true });
    const passed = report.results.filter((r) => r.ok === true).length;
    logger.info('📘', `Meta permission test by ${req.user.email}: ${passed}/${report.results.length} passed`);
    res.json(report);
  } catch (error) {
    logger.error('Meta access: permission test failed', error.message);
    res.status(500).json({ detail: 'Could not run the permission tests' });
  }
});

module.exports = router;
module.exports._cleanUsername = cleanUsername; // for tests
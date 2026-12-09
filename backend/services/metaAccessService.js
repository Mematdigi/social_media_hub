// services/metaAccessService.js — 🆕 who may connect Facebook / Instagram right now
// ─────────────────────────────────────────────────────────────────────────────
// While Meta is reviewing the app (META_BETA_MODE is not "false"), Facebook only lets
// people with a role on the Meta app (admins, developers, testers) log in. So a normal
// user who clicks Connect would just see "This app isn't available".
//
// The condition:
//   ✅ META_BETA_MODE=false (Meta approved)   → everyone may connect
//   ✅ admin (ADMIN_EMAILS / Admin page)       → may connect
//   ✅ email in META_ALLOWED_EMAILS            → may connect (your team, app developers)
//   ✅ beta request status "invited"/"active"  → may connect (added as Tester on the Meta app)
//   ❌ everyone else                           → sees "Get access" steps instead of the Facebook login
//
// ⚠️ This does NOT change the permissions we ask Facebook for (scope / FACEBOOK_CONFIG_ID in
//    routes/accounts.js stay exactly the same). Admins and testers keep connecting with the full
//    permission list, so the API calls Meta needs to see for App Review keep happening.
// ─────────────────────────────────────────────────────────────────────────────
const MetaTesterRequest = require('../models/MetaTesterRequest');
const { isAdmin, loadAdmins } = require('./creditService');

const META_PLATFORMS = ['facebook', 'instagram'];
const ALLOWED_STATUSES = ['invited', 'active'];

const betaMode = () => String(process.env.META_BETA_MODE ?? 'true').trim().toLowerCase() !== 'false';

const allowedEmails = () => String(process.env.META_ALLOWED_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

/**
 * @param {{ id: string, email?: string }} user
 * @returns {Promise<{ allowed: boolean, reason: string, request: object|null }>}
 */
const checkMetaAccess = async (user) => {
  if (!betaMode()) return { allowed: true, reason: 'approved', request: null };
  if (!user?.id) return { allowed: false, reason: 'no_user', request: null };

  try { await loadAdmins(); } catch (_) { /* fall back to ADMIN_EMAILS */ }
  if (isAdmin(user)) return { allowed: true, reason: 'admin', request: null };

  const email = String(user.email || '').toLowerCase();
  if (email && allowedEmails().includes(email)) return { allowed: true, reason: 'allowed_email', request: null };

  const request = await MetaTesterRequest.findOne({ userId: user.id }).lean();
  if (request && ALLOWED_STATUSES.includes(request.status)) return { allowed: true, reason: 'tester', request };

  return { allowed: false, reason: request ? `request_${request.status}` : 'no_request', request };
};

module.exports = { META_PLATFORMS, betaMode, checkMetaAccess };

// routes/snapchat.js
// ─────────────────────────────────────────────────────────────────────────────
// Snapchat connect flow. Mounted in server.js BEFORE /api/accounts, at
//   /api/accounts/oauth/snapchat
// so the existing frontend link  /api/accounts/oauth/snapchat?user_id=...  and the OAuth
// callback  /api/accounts/oauth/snapchat/callback  are handled here, and routes/accounts.js
// (Facebook, Instagram, X, YouTube ...) is never touched.
//
//   GET  /            start: redirect (inside the popup) to Snapchat login
//   GET  /callback    Snapchat redirects here with ?code&state
//   GET  /status      (auth) the user's Snapchat connections + health
//   POST /disconnect  (auth) { accountId } remove a Snapchat connection
// ─────────────────────────────────────────────────────────────────────────────

const express       = require('express');
const { v4: uuidv4 } = require('uuid');
const SocialAccount = require('../models/SocialAccount');
const User          = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { encrypt }   = require('../utils/encryption');
const logger        = require('../utils/logger');
const snap          = require('../services/snapchatService');

const router = express.Router();

const frontendUrl = () => process.env.FRONTEND_URL || '/';

// Same popup page pattern as routes/accounts.js (sendPopupMessage): tells the opener tab the result.
const sendPopupMessage = (res, success, message = '') => {
  const payload = JSON.stringify({
    source: 'socialhub_oauth',
    platform: 'snapchat',
    success: Boolean(success),
    message: String(message || '').slice(0, 300),
  }).replace(/</g, '\\u003c');
  const fallback = JSON.stringify(`${frontendUrl()}/accounts${success ? '' : '?error=snapchat_failed'}`).replace(/</g, '\\u003c');

  const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shown = success
    ? 'Snapchat connected. You can close this window.'
    : `Snapchat could not be connected.${message ? ' ' + message : ''}`;

  // helmet() (server.js) blocks inline scripts. This page is static + JSON-encoded data only, so allow its own script.
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'");
  res.status(200).type('html').send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><title>Snapchat</title></head>
  <body style="font-family:sans-serif;text-align:center;padding:40px;color:#334155">
    <p id="msg">${escapeHtml(shown)}</p>
    <script>
      (function () {
        var payload = ${payload};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, '*');
          setTimeout(function () { window.close(); }, ${success ? 0 : 4000});
        } else if (payload.success) {
          window.location.href = ${fallback};
        }
      })();
    </script>
  </body>
</html>`);
};

// ─── GET / → start ───────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const userId = await require('../services/oauthTicketService').userFromStart(req, 'snapchat');
    if (!userId) return sendPopupMessage(res, false, 'This link has expired. Close this window and press Connect again.');

    // Sandbox / missing credentials: show a clear message in the popup instead of crashing
    try {
      snap.assertAvailable();
    } catch (e) {
      return sendPopupMessage(res, false, e.message);
    }

    const user = await User.findOne({ id: userId }).select('id').lean();
    if (!user) return sendPopupMessage(res, false, 'User not found');

    return res.redirect(snap.buildAuthUrl(snap.signState(userId)));
  } catch (err) {
    logger.error('Snapchat connect start failed', err);
    return sendPopupMessage(res, false, 'Could not start Snapchat connection');
  }
});

// ─── GET /callback ───────────────────────────────────────────────────────────
router.get('/callback', async (req, res) => {
  try {
    const { code, state, error, error_description } = req.query;

    if (error) {
      return sendPopupMessage(res, false, error === 'access_denied' ? 'Authorization was denied' : (error_description || 'Authorization failed'));
    }
    if (!code) return sendPopupMessage(res, false, 'Snapchat did not return an authorization code');

    try {
      snap.assertAvailable();
    } catch (e) {
      return sendPopupMessage(res, false, e.message);
    }

    const userId = snap.verifyState(state);
    if (!userId) return sendPopupMessage(res, false, 'Invalid or expired state. Please try connecting again.');

    const tokens  = await snap.exchangeCode(String(code));
    const profile = await snap.getMyProfile(tokens.accessToken); // throws "no Public Profile" when missing

    const set = {
      userId,
      platform:       'snapchat',
      accountName:    profile.displayName,
      accountId:      profile.id,
      profilePicture: profile.logo || '',
      accessToken:    encrypt(tokens.accessToken),
      refreshToken:   encrypt(tokens.refreshToken),
      tokenExpiry:    tokens.expiresAt,
      isActive:       true,
      connectedAt:    new Date(),
      // reconnecting clears the "needs reconnect" marker
      'insights.status':   null,
      'insights.message':  '',
      'insights.syncedAt': null,
    };
    if (profile.subscribers !== null) set.followers = profile.subscribers;

    await SocialAccount.findOneAndUpdate(
      { userId, platform: 'snapchat', accountId: profile.id },
      { $set: set, $setOnInsert: { id: uuidv4() } },
      { upsert: true, new: true }
    );

    logger.success(`Snapchat connected: ${profile.displayName} (user ${userId})`);
    return sendPopupMessage(res, true);
  } catch (err) {
    logger.error('Snapchat callback failed', err);
    const e = snap.toSnapError(err);
    return sendPopupMessage(res, false, e.message || 'Snapchat connection failed');
  }
});

// ─── GET /status ─────────────────────────────────────────────────────────────
router.get('/status', authMiddleware, async (req, res) => {
  try {
    const accounts = await SocialAccount.find({ userId: req.user.id, platform: 'snapchat' }).lean();
    res.json({
      sandbox:    snap.isSandbox(),
      configured: snap.isConfigured(),
      message:    snap.isSandbox() ? snap.PENDING_MESSAGE : '',
      accounts: accounts.map((a) => ({
        id:             a.id,
        accountId:      a.accountId,
        accountName:    a.accountName,
        profilePicture: a.profilePicture,
        followers:      a.followers,
        connectedAt:    a.connectedAt,
        tokenExpiry:    a.tokenExpiry || null,
        needsReconnect: snap.isNeedsReconnect(a),
      })),
    });
  } catch (err) {
    logger.error('Snapchat status failed', err);
    res.status(500).json({ detail: 'Failed to load Snapchat status' });
  }
});

// ─── POST /disconnect ────────────────────────────────────────────────────────
router.post('/disconnect', authMiddleware, async (req, res) => {
  try {
    const { accountId } = req.body || {};
    if (!accountId) return res.status(400).json({ detail: 'accountId is required' });

    const result = await SocialAccount.deleteOne({ id: accountId, userId: req.user.id, platform: 'snapchat' });
    if (!result.deletedCount) return res.status(404).json({ detail: 'Snapchat account not found' });

    res.json({ success: true });
  } catch (err) {
    logger.error('Snapchat disconnect failed', err);
    res.status(500).json({ detail: 'Failed to disconnect Snapchat account' });
  }
});

module.exports = router;
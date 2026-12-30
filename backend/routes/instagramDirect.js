// routes/instagramDirect.js — 🆕 connect Instagram WITHOUT Facebook
// ─────────────────────────────────────────────────────────────────────────────
// Mounted in server.js BEFORE /api/accounts, at /api/accounts/oauth/instagram-direct
//   GET /           start (inside the popup) → instagram.com login
//   GET /callback   Instagram redirects here with ?code&state
//   GET /status     (auth) { configured } so the card knows whether to show the button
//
// Saves platform 'instagram' with loginType 'instagram' (no Facebook Page). Posting, Inbox and
// Analytics use graph.instagram.com for these accounts automatically (services/platformClients.js).
// The existing "Instagram via Facebook" connect in routes/accounts.js is unchanged.
// ─────────────────────────────────────────────────────────────────────────────
const express        = require('express');
const { v4: uuidv4 } = require('uuid');
const SocialAccount  = require('../models/SocialAccount');
const User           = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { encrypt }    = require('../utils/encryption');
const logger         = require('../utils/logger');
const ig             = require('../services/instagramLoginService');

const router = express.Router();
const frontendUrl = () => process.env.FRONTEND_URL || '/';

const sendPopupMessage = (res, success, message = '') => {
  const payload = JSON.stringify({
    source: 'socialhub_oauth',
    platform: 'instagram',
    success: Boolean(success),
    message: String(message || '').slice(0, 300),
  }).replace(/</g, '\\u003c');
  const fallback = JSON.stringify(`${frontendUrl()}/accounts${success ? '' : '?error=instagram_failed'}`).replace(/</g, '\\u003c');

  const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shown = success
    ? 'Instagram connected. You can close this window.'
    : `Instagram could not be connected.${message ? ' ' + message : ''}`;

  // helmet() (server.js) blocks inline scripts. This page is static + JSON-encoded data only, so allow its own script.
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'");
  res.status(200).type('html').send(`<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><title>Instagram</title></head>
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
    const userId = await require('../services/oauthTicketService').userFromStart(req, 'instagram-direct');
    if (!userId) return sendPopupMessage(res, false, 'This link has expired. Close this window and press Connect again.');
    if (!ig.isConfigured()) return sendPopupMessage(res, false, 'Instagram login is not set up on the server yet (INSTAGRAM_LOGIN_APP_ID).');
    const user = await User.findOne({ id: userId }).select('id').lean();
    if (!user) return sendPopupMessage(res, false, 'User not found');
    return res.redirect(ig.buildAuthUrl(ig.signState(userId)));
  } catch (err) {
    logger.error('Instagram (direct) connect start failed', err);
    return sendPopupMessage(res, false, 'Could not start Instagram connection');
  }
});

// ─── GET /callback ───────────────────────────────────────────────────────────
router.get('/callback', async (req, res) => {
  try {
    const { code, state, error, error_reason, error_description } = req.query;
    if (error) {
      return sendPopupMessage(res, false, error_reason === 'user_denied' ? 'You cancelled the Instagram login' : (error_description || 'Instagram login failed'));
    }
    if (!code) return sendPopupMessage(res, false, 'Instagram did not return an authorization code');
    const userId = ig.verifyState(state);
    if (!userId) return sendPopupMessage(res, false, 'The login link expired. Please try again.');

    const tokens  = await ig.exchangeCode(code);
    const profile = await ig.getProfile(tokens.accessToken);
    if (profile.account_type && !['BUSINESS', 'MEDIA_CREATOR', 'CREATOR'].includes(String(profile.account_type).toUpperCase())) {
      return sendPopupMessage(res, false, 'This is a personal Instagram account. Switch it to a Professional account (Business or Creator) in the Instagram app, then try again.');
    }
    const igId = String(profile.user_id || profile.id || tokens.igUserId);

    await SocialAccount.findOneAndUpdate(
      { userId, platform: 'instagram', accountId: igId },
      {
        $set: {
          userId,
          platform:       'instagram',
          loginType:      'instagram',
          accountName:    profile.username || profile.name || 'Instagram',
          accountId:      igId,
          profilePicture: profile.profile_picture_url || '',
          accessToken:    encrypt(tokens.accessToken),
          tokenExpiry:    tokens.expiresAt,
          isActive:       true,
          followers:      profile.followers_count || 0,
          pages:          [],            // no Facebook Page with Instagram login
          connectedAt:    new Date(),
          'insights.status': null, 'insights.message': '', 'insights.syncedAt': null,
        },
        $setOnInsert: { id: uuidv4() },
      },
      { upsert: true, new: true },
    );
    logger.success(`Instagram (direct) connected: @${profile.username} (user ${userId})`);
    return sendPopupMessage(res, true);
  } catch (err) {
    logger.error('Instagram (direct) callback failed', err.message);
    return sendPopupMessage(res, false, err.message || 'Instagram connection failed');
  }
});

// ─── GET /status ─────────────────────────────────────────────────────────────
router.get('/status', authMiddleware, (req, res) => {
  res.json({ configured: ig.isConfigured() });
});

module.exports = router;

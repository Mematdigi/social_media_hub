// services/instagramLoginService.js — 🆕 Instagram without Facebook ("Business Login for Instagram")
// ─────────────────────────────────────────────────────────────────────────────
// For people who have an Instagram professional (Business or Creator) account but no Facebook
// Page. They log in with their Instagram username/password, and we get an Instagram User token
// that works on graph.instagram.com (no Page, no Facebook account needed).
//
// The existing "Instagram via Facebook" connect is NOT changed. Both save platform 'instagram';
// this one sets loginType 'instagram' and has no pages[].
//
// backend/.env (Meta app → Instagram → API setup with Instagram login → Business login settings):
//   INSTAGRAM_LOGIN_APP_ID=...        (Instagram App ID, not the Facebook App ID)
//   INSTAGRAM_LOGIN_APP_SECRET=...    (Instagram App Secret)
//   Redirect URI to add there: {BACKEND_URL}/api/accounts/oauth/instagram-direct/callback
// ─────────────────────────────────────────────────────────────────────────────
const axios = require('axios');
const jwt = require('jsonwebtoken');

const VERSION = process.env.META_GRAPH_VERSION || 'v25.0';
const IG_GRAPH = `https://graph.instagram.com/${VERSION}`;

// Permissions for Business Login for Instagram (these are what you request in App Review)
const SCOPES = [
  'instagram_business_basic',
  'instagram_business_content_publish',
  'instagram_business_manage_comments',
  'instagram_business_manage_insights',
];

const appId = () => process.env.INSTAGRAM_LOGIN_APP_ID || '';
const appSecret = () => process.env.INSTAGRAM_LOGIN_APP_SECRET || '';
const isConfigured = () => Boolean(appId() && appSecret());
const backendUrl = () => (process.env.BACKEND_URL || process.env.FRONTEND_URL || '').replace(/\/$/, '');
const redirectUri = () => `${backendUrl()}/api/accounts/oauth/instagram-direct/callback`;

// ─── signed state (CSRF + carries the SocialHub user id) ────────────────────
const stateSecret = () => process.env.JWT_SECRET || 'socialhub_super_secret_jwt_key_2024';
const signState = (userId) => jwt.sign({ uid: userId, purpose: 'ig_direct_connect' }, stateSecret(), { expiresIn: '10m' });
const verifyState = (state) => {
  try {
    const d = jwt.verify(String(state || ''), stateSecret());
    return d.purpose === 'ig_direct_connect' && d.uid ? d.uid : null;
  } catch { return null; }
};

const buildAuthUrl = (state) => {
  const params = new URLSearchParams({
    client_id: appId(),
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(','),
    state,
    enable_fb_login: '0',      // Instagram login only (no "continue with Facebook" button)
    force_reauth: 'true',      // always ask which Instagram account
  });
  return `https://www.instagram.com/oauth/authorize?${params.toString()}`;
};

const igError = (err) => {
  const d = err?.response?.data;
  const msg = d?.error_message || d?.error?.message || d?.error_description || err?.message || 'Instagram request failed';
  const e = new Error(msg);
  e.code = d?.error?.code || d?.code;
  return e;
};

/** code → short-lived token → long-lived token (60 days) */
const exchangeCode = async (code) => {
  let short;
  try {
    const body = new URLSearchParams({
      client_id: appId(),
      client_secret: appSecret(),
      grant_type: 'authorization_code',
      redirect_uri: redirectUri(),
      code: String(code).replace(/#_$/, ''), // Instagram may append "#_" to the code
    });
    const res = await axios.post('https://api.instagram.com/oauth/access_token', body.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 20000,
    });
    short = Array.isArray(res.data?.data) ? res.data.data[0] : res.data; // newer responses wrap it in data[]
  } catch (err) { throw igError(err); }
  if (!short?.access_token) throw new Error('Instagram did not return an access token');

  try {
    const res = await axios.get('https://graph.instagram.com/access_token', {
      params: { grant_type: 'ig_exchange_token', client_secret: appSecret(), access_token: short.access_token },
      timeout: 20000,
    });
    return {
      accessToken: res.data.access_token,
      expiresAt: new Date(Date.now() + (Number(res.data.expires_in) || 60 * 86400) * 1000),
      igUserId: String(short.user_id || ''),
      permissions: short.permissions || '',
    };
  } catch (err) { throw igError(err); }
};

/** long-lived token → new long-lived token (another 60 days). Token must be ≥ 24h old and still valid. */
const refreshToken = async (accessToken) => {
  try {
    const res = await axios.get('https://graph.instagram.com/refresh_access_token', {
      params: { grant_type: 'ig_refresh_token', access_token: accessToken }, timeout: 20000,
    });
    return {
      accessToken: res.data.access_token,
      expiresAt: new Date(Date.now() + (Number(res.data.expires_in) || 60 * 86400) * 1000),
    };
  } catch (err) { throw igError(err); }
};

const getProfile = async (accessToken) => {
  try {
    const res = await axios.get(`${IG_GRAPH}/me`, {
      params: {
        fields: 'user_id,username,name,profile_picture_url,followers_count,media_count,account_type',
        access_token: accessToken,
      },
      timeout: 20000,
    });
    return res.data;
  } catch (err) { throw igError(err); }
};

/**
 * Daily: renew Instagram Login tokens that expire within 15 days (they last 60 days).
 * Facebook-connected Instagram accounts are skipped (their tokens come from Facebook).
 */
const refreshExpiringTokens = async () => {
  const SocialAccount = require('../models/SocialAccount');
  const { encrypt, decrypt } = require('../utils/encryption');
  const logger = require('../utils/logger');
  const soon = new Date(Date.now() + 15 * 86400 * 1000);
  const accounts = await SocialAccount.find({
    platform: 'instagram', loginType: 'instagram', isActive: true, tokenExpiry: { $lte: soon },
  });
  let ok = 0;
  for (const acc of accounts) {
    try {
      const fresh = await refreshToken(decrypt(acc.accessToken));
      await SocialAccount.updateOne({ _id: acc._id }, { $set: { accessToken: encrypt(fresh.accessToken), tokenExpiry: fresh.expiresAt } });
      ok += 1;
    } catch (err) {
      logger.error(`Instagram token refresh failed for @${acc.accountName}`, err.message);
      await SocialAccount.updateOne({ _id: acc._id }, { $set: { 'insights.status': 'needs_permission', 'insights.message': 'Instagram sign-in expired — reconnect Instagram' } });
    }
  }
  if (accounts.length) logger.info('📷', `Instagram token refresh: ${ok}/${accounts.length} renewed`);
};

let refreshTimer = null;
const startTokenRefresh = () => {
  if (refreshTimer) return;
  const run = () => refreshExpiringTokens().catch(() => {});
  setTimeout(run, 60 * 1000);                     // shortly after startup
  refreshTimer = setInterval(run, 24 * 3600 * 1000); // then daily
};

module.exports = {
  refreshExpiringTokens, startTokenRefresh,
  IG_GRAPH, SCOPES, isConfigured, redirectUri, signState, verifyState, buildAuthUrl,
  exchangeCode, refreshToken, getProfile,
};

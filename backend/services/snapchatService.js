// services/snapchatService.js
// ─────────────────────────────────────────────────────────────────────────────
// Snapchat (Snap Public Profile API) — OAuth + token handling + small API helper.
// 100% isolated: nothing here is used by Facebook, Instagram, Threads, X, YouTube or LinkedIn.
//
// Docs used (developers.snap.com → Marketing API → Public Profile API):
//   Authorize : https://accounts.snapchat.com/login/oauth2/authorize   (response_type=code, scope=snapchat-profile-api)
//   Token     : https://accounts.snapchat.com/login/oauth2/access_token (authorization_code + refresh_token grants)
//   API base  : https://businessapi.snapchat.com   (Authorization: Bearer <token>)
//   Profile   : GET /v1/public_profiles/my_profile
// Access tokens last 3600 s. The refresh token is rotated on every refresh, so it is always re-saved.
// ─────────────────────────────────────────────────────────────────────────────

const axios         = require('axios');
const jwt           = require('jsonwebtoken');
const SocialAccount = require('../models/SocialAccount');
const { encrypt, decrypt } = require('../utils/encryption');
const logger        = require('../utils/logger');

const BUSINESS_API  = process.env.SNAPCHAT_API_BASE || 'https://businessapi.snapchat.com'; // override only for tests
const SCOPE         = 'snapchat-profile-api';

// Read lazily so values from .env are always picked up (dotenv may load after this file is required)
const authorizeUrl  = () => process.env.SNAPCHAT_AUTH_URL  || 'https://accounts.snapchat.com/login/oauth2/authorize';
const tokenUrl      = () => process.env.SNAPCHAT_TOKEN_URL || 'https://accounts.snapchat.com/login/oauth2/access_token';
const clientId      = () => process.env.SNAPCHAT_CLIENT_ID || '';
const clientSecret  = () => process.env.SNAPCHAT_CLIENT_SECRET || '';
const redirectUri   = () =>
  process.env.SNAPCHAT_REDIRECT_URI ||
  `${process.env.BACKEND_URL || process.env.FRONTEND_URL || ''}/api/accounts/oauth/snapchat/callback`;

const REFRESH_MARGIN_MS = 2 * 60 * 1000; // refresh when fewer than 2 minutes are left

// ─── Errors ──────────────────────────────────────────────────────────────────
// code: 'pending' | 'not_configured' | 'needs_reconnect' | 'unauthorized' | 'forbidden'
//       | 'no_public_profile' | 'rate_limit' | 'bad_request' | 'other'
class SnapError extends Error {
  constructor(message, code = 'other', status = null) {
    super(message);
    this.name = 'SnapError';
    this.code = code;
    this.status = status;
  }
}

const PENDING_MESSAGE =
  'Snapchat access is pending approval from Snap. Your app must be allowlisted for the ' +
  'Public Profile API before accounts can be connected.';

const isSandbox    = () => String(process.env.SNAPCHAT_SANDBOX || '').toLowerCase() === 'true';
const isConfigured = () => Boolean(clientId() && clientSecret() && redirectUri());

/** Throws a clear SnapError when Snapchat cannot be used yet (sandbox mode or missing credentials). */
const assertAvailable = () => {
  if (isSandbox()) throw new SnapError(PENDING_MESSAGE, 'pending');
  if (!isConfigured()) {
    throw new SnapError(
      'Snapchat is not configured on the server (SNAPCHAT_CLIENT_ID / SNAPCHAT_CLIENT_SECRET / SNAPCHAT_REDIRECT_URI).',
      'not_configured'
    );
  }
};

// ─── Signed "state" (CSRF protection + carries the Social Hub user id) ───────
const stateSecret = () =>
  process.env.SNAPCHAT_STATE_SECRET || process.env.JWT_SECRET || 'socialhub_super_secret_jwt_key_2024';

const signState   = (userId) => jwt.sign({ uid: userId, purpose: 'snapchat_connect' }, stateSecret(), { expiresIn: '10m' });
const verifyState = (state) => {
  try {
    const decoded = jwt.verify(String(state || ''), stateSecret());
    if (decoded.purpose !== 'snapchat_connect' || !decoded.uid) return null;
    return decoded.uid;
  } catch {
    return null;
  }
};

const buildAuthUrl = (state) => {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id:     clientId(),
    redirect_uri:  redirectUri(),
    scope:         SCOPE,
    state,
  });
  return `${authorizeUrl()}?${params.toString()}`;
};

// ─── Error mapping ───────────────────────────────────────────────────────────
const snapMessage = (err) => {
  const d = err?.response?.data;
  if (!d) return err?.message || 'Snapchat request failed';
  if (typeof d === 'string') return d.slice(0, 300);
  return (
    d.display_message || d.debug_message || d.error_description ||
    (typeof d.error === 'string' ? d.error : d.error?.message) ||
    d.message || err.message || 'Snapchat request failed'
  );
};

const toSnapError = (err) => {
  if (err instanceof SnapError) return err;
  const status = err?.response?.status || null;
  const msg = snapMessage(err);
  if (status === 401) return new SnapError(msg, 'unauthorized', status);
  if (status === 403) {
    return new SnapError(
      `Snapchat denied access (${msg}). Your app may not be allowlisted for the Public Profile API yet, ` +
      'or this account has no Public Profile.',
      'forbidden', status
    );
  }
  if (status === 429) return new SnapError('Snapchat rate limit reached. Please try again in a few minutes.', 'rate_limit', status);
  if (status && status >= 400 && status < 500) return new SnapError(msg, 'bad_request', status);
  return new SnapError(msg, 'other', status);
};

// ─── Tokens ──────────────────────────────────────────────────────────────────
const normalizeTokens = (data) => {
  if (!data?.access_token) throw new SnapError('Snapchat did not return an access token.', 'other');
  const seconds = Number(data.expires_in) || 3600;
  return {
    accessToken:  data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt:    new Date(Date.now() + seconds * 1000),
  };
};

const postToken = async (fields) => {
  try {
    const res = await axios.post(tokenUrl(), new URLSearchParams(fields).toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 20000,
    });
    return normalizeTokens(res.data);
  } catch (err) {
    const status = err?.response?.status;
    const e = toSnapError(err);
    // 400/401 from the token endpoint = bad/expired code or refresh token
    if (status === 400 || status === 401) e.code = 'needs_reconnect';
    throw e;
  }
};

const exchangeCode = async (code) => {
  assertAvailable();
  return postToken({
    grant_type:    'authorization_code',
    code,
    redirect_uri:  redirectUri(),
    client_id:     clientId(),
    client_secret: clientSecret(),
  });
};

const refreshTokens = async (refreshToken) => {
  assertAvailable();
  return postToken({
    grant_type:    'refresh_token',
    refresh_token: refreshToken,
    client_id:     clientId(),
    client_secret: clientSecret(),
  });
};

// ─── "Needs reconnect" marker (uses the existing insights fields — no schema change) ─
const NEEDS_RECONNECT_MESSAGE = 'Snapchat connection expired. Please reconnect your Snapchat account.';

const markNeedsReconnect = async (accountId, message = NEEDS_RECONNECT_MESSAGE) => {
  try {
    await SocialAccount.updateOne(
      { id: accountId },
      { $set: { 'insights.status': 'needs_permission', 'insights.message': message, 'insights.syncedAt': new Date() } }
    );
  } catch (e) {
    logger.error('Snapchat: could not mark account as needs-reconnect', e);
  }
};

const isNeedsReconnect = (account) =>
  account?.insights?.status === 'needs_permission' && /snapchat/i.test(account?.insights?.message || '');

// ─── ensureFreshToken ────────────────────────────────────────────────────────
// Returns a valid access token for the account, refreshing (and saving) it when needed.
// A per-account lock prevents two parallel refreshes (Snap rotates refresh tokens).
const inflight = new Map();

const refreshAndSave = async (account) => {
  const refreshToken = decrypt(account.refreshToken);
  if (!refreshToken) {
    await markNeedsReconnect(account.id);
    throw new SnapError(NEEDS_RECONNECT_MESSAGE, 'needs_reconnect');
  }
  let tokens;
  try {
    tokens = await refreshTokens(refreshToken);
  } catch (err) {
    if (err.code === 'needs_reconnect') await markNeedsReconnect(account.id);
    throw err.code === 'needs_reconnect' ? new SnapError(NEEDS_RECONNECT_MESSAGE, 'needs_reconnect', err.status) : err;
  }
  await SocialAccount.updateOne(
    { id: account.id },
    {
      $set: {
        accessToken:  encrypt(tokens.accessToken),
        refreshToken: encrypt(tokens.refreshToken || refreshToken),
        tokenExpiry:  tokens.expiresAt,
      },
    }
  );
  // keep the in-memory object in sync for the rest of this publish
  account.accessToken  = encrypt(tokens.accessToken);
  account.refreshToken = encrypt(tokens.refreshToken || refreshToken);
  account.tokenExpiry  = tokens.expiresAt;
  logger.info('🔄', `Snapchat token refreshed for account ${account.id}`);
  return tokens.accessToken;
};

const ensureFreshToken = async (account, { force = false } = {}) => {
  assertAvailable();
  const expiry = account.tokenExpiry ? new Date(account.tokenExpiry).getTime() : 0;
  const stillValid = !force && account.accessToken && expiry && expiry - Date.now() > REFRESH_MARGIN_MS;
  if (stillValid) return decrypt(account.accessToken);

  if (!inflight.has(account.id)) {
    inflight.set(account.id, refreshAndSave(account).finally(() => inflight.delete(account.id)));
  }
  return inflight.get(account.id);
};

/**
 * Runs fn(accessToken). If Snap answers 401, refreshes the token once and retries.
 * Still 401 → the account is marked "needs reconnect".
 */
const withFreshToken = async (account, fn) => {
  let token = await ensureFreshToken(account);
  try {
    return await fn(token);
  } catch (err) {
    const e = toSnapError(err);
    if (e.code !== 'unauthorized') throw e;
    token = await ensureFreshToken(account, { force: true });
    try {
      return await fn(token);
    } catch (err2) {
      const e2 = toSnapError(err2);
      if (e2.code === 'unauthorized') {
        await markNeedsReconnect(account.id);
        throw new SnapError(NEEDS_RECONNECT_MESSAGE, 'needs_reconnect', 401);
      }
      throw e2;
    }
  }
};

// ─── Business API helper ─────────────────────────────────────────────────────
const absoluteUrl = (p) => (/^https?:\/\//i.test(p) ? p : `${BUSINESS_API}${p.startsWith('/') ? '' : '/'}${p}`);

/** JSON call to businessapi.snapchat.com. Throws SnapError (also when request_status != SUCCESS). */
const snapApi = async (method, path, token, data, extra = {}) => {
  try {
    const res = await axios({
      method,
      url: absoluteUrl(path),
      data,
      headers: { Authorization: `Bearer ${token}`, ...(data !== undefined && !extra.headers ? { 'Content-Type': 'application/json' } : {}), ...(extra.headers || {}) },
      timeout: extra.timeout || 60000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });
    const body = res.data || {};
    if (body.request_status && String(body.request_status).toUpperCase() !== 'SUCCESS') {
      throw new SnapError(
        body.display_message || body.debug_message || body.error_code || 'Snapchat rejected the request',
        'bad_request', res.status
      );
    }
    return body;
  } catch (err) {
    throw toSnapError(err);
  }
};

// ─── Profile ─────────────────────────────────────────────────────────────────
const getMyProfile = async (token) => {
  const body = await snapApi('get', '/v1/public_profiles/my_profile', token);
  const p = body.public_profile;
  if (!p || !p.id) {
    throw new SnapError(
      'This Snapchat account has no Public Profile. Create one in the Snapchat app ' +
      '(Profile → Create Public Profile) and try again.',
      'no_public_profile'
    );
  }
  const logos = p.logo_urls || {};
  return {
    id:          p.id,
    displayName: p.display_name || p.snap_user_name || 'Snapchat Profile',
    username:    p.snap_user_name || '',
    logo:        logos.original_logo_url || logos.manage_profile_logo_url || logos.discover_feed_logo_url || '',
    subscribers: Number.isFinite(Number(p.subscriber_count)) ? Number(p.subscriber_count) : null,
    profileType: p.profile_type || '',
    profileTier: p.profile_tier || '',
  };
};

module.exports = {
  SnapError,
  BUSINESS_API,
  PENDING_MESSAGE,
  NEEDS_RECONNECT_MESSAGE,
  isSandbox,
  isConfigured,
  assertAvailable,
  signState,
  verifyState,
  buildAuthUrl,
  exchangeCode,
  refreshTokens,
  ensureFreshToken,
  withFreshToken,
  markNeedsReconnect,
  isNeedsReconnect,
  snapApi,
  toSnapError,
  absoluteUrl,
  getMyProfile,
};

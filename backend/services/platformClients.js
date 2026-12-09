// services/platformClients.js — 🆕 shared helpers for reading data from Meta & YouTube
// Used by the real Analytics (insightsService) and the real Inbox (inboxService).

const axios = require('axios');
const { google } = require('googleapis');
const { decrypt } = require('../utils/encryption');

// Meta Graph API version. Older versions are retired by Meta, so keep this recent.
const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v25.0';
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
// 🆕 Instagram Login tokens (they start with "IG") only work on graph.instagram.com.
//    Facebook/Page tokens ("EAA...") stay on graph.facebook.com — nothing changes for them.
const IG_GRAPH = `https://graph.instagram.com/${GRAPH_VERSION}`;
const isInstagramToken = (token) => typeof token === 'string' && token.startsWith('IG');
const graphBase = (token) => (isInstagramToken(token) ? IG_GRAPH : GRAPH);

// ── Errors ────────────────────────────────────────────────────
// kind: 'permission' (the user must reconnect / grant a permission), 'token' (expired token),
//       'rate_limit', 'unsupported' (metric/field not available), 'other'
class PlatformError extends Error {
  constructor(message, kind = 'other', details = {}) {
    super(message);
    this.kind = kind;
    this.details = details;
  }
}

const classifyGraphError = (err) => {
  const e = err?.response?.data?.error || {};
  const code = Number(e.code);
  const msg = e.message || err.message || 'Meta API error';
  if (code === 190 || code === 102 || e.type === 'OAuthException' && /session|expired|invalid.*token/i.test(msg)) return new PlatformError(msg, 'token', e);
  if ([10, 200, 210, 230, 270, 283, 294].includes(code) || (code >= 200 && code <= 299)) return new PlatformError(msg, 'permission', e);
  if ([4, 17, 32, 613, 80001, 80002, 80005, 80006].includes(code)) return new PlatformError(msg, 'rate_limit', e);
  if (code === 100 && /metric|field|nonexisting|unsupported|deprecated/i.test(msg)) return new PlatformError(msg, 'unsupported', e);
  return new PlatformError(msg, 'other', e);
};

/** GET on the Graph API; throws PlatformError */
const graphGet = async (path, params = {}, timeout = 15000) => {
  try {
    const res = await axios.get(`${graphBase(params?.access_token)}/${String(path).replace(/^\//, '')}`, { params, timeout });
    return res.data;
  } catch (err) {
    throw classifyGraphError(err);
  }
};

/** POST on the Graph API; throws PlatformError */
const graphPost = async (path, body = {}, timeout = 15000) => {
  try {
    const res = await axios.post(`${graphBase(body?.access_token)}/${String(path).replace(/^\//, '')}`, body, { timeout });
    return res.data;
  } catch (err) {
    throw classifyGraphError(err);
  }
};

/** Same as graphGet but returns null instead of throwing for unsupported metrics/fields */
const graphTry = async (path, params) => {
  try { return await graphGet(path, params); } catch (e) {
    if (e.kind === 'unsupported' || e.kind === 'other') return null;
    throw e;
  }
};

// ── Tokens ────────────────────────────────────────────────────
const safeDecrypt = (v) => { try { return v ? decrypt(v) : null; } catch { return null; } };

/** Facebook: every page of the account with its decrypted page token */
const facebookPages = (account) => (account.pages || [])
  .map((p) => ({ pageId: p.pageId, pageName: p.pageName, token: safeDecrypt(p.pageAccessToken), isSelected: p.isSelected }))
  .filter((p) => p.pageId && p.token);

/** Instagram: the IG business account id + the linked Page token */
const instagramAuth = (account) => {
  const page = (account.pages || [])[0];
  return { igId: account.accountId, token: safeDecrypt(page?.pageAccessToken) || safeDecrypt(account.accessToken) };
};

/** YouTube Data API client for the account (refresh token when available) */
const youtubeClient = async (account) => {
  const oauth2 = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
  const refresh = safeDecrypt(account.refreshToken);
  if (refresh) {
    oauth2.setCredentials({ refresh_token: refresh });
    try { await oauth2.getAccessToken(); } catch (err) {
      throw new PlatformError('YouTube sign-in expired — reconnect YouTube', 'token', { message: err.message });
    }
  } else {
    const access = safeDecrypt(account.accessToken);
    if (!access) throw new PlatformError('YouTube is not connected', 'token');
    oauth2.setCredentials({ access_token: access });
  }
  return google.youtube({ version: 'v3', auth: oauth2 });
};

/** Classify a googleapis error */
const classifyGoogleError = (err) => {
  if (err instanceof PlatformError) return err;
  const status = err?.code || err?.response?.status;
  const reason = err?.errors?.[0]?.reason || err?.response?.data?.error?.errors?.[0]?.reason || '';
  const msg = err?.message || 'YouTube API error';
  if (status === 401) return new PlatformError(msg, 'token');
  if (status === 403 && /quota/i.test(reason + msg)) return new PlatformError(msg, 'rate_limit');
  if (status === 403 && /insufficient|permission|scope|forbidden/i.test(reason + msg)) return new PlatformError(msg, 'permission');
  if (status === 403 && /commentsDisabled/i.test(reason)) return new PlatformError(msg, 'unsupported');
  return new PlatformError(msg, 'other');
};

/** Human message for the UI */
const userMessage = (platform, err) => {
  const name = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube' }[platform] || platform;
  switch (err?.kind) {
    case 'token': return `${name} sign-in expired — reconnect ${name} on the Accounts page.`;
    case 'permission': return `${name} hasn't allowed this yet — reconnect ${name} on the Accounts page and approve all permissions.`;
    case 'rate_limit': return `${name} is rate-limiting requests — try again in a few minutes.`;
    default: return `${name}: ${err?.message || 'could not load data'}`;
  }
};

module.exports = {
  GRAPH_VERSION, IG_GRAPH, isInstagramToken, graphBase, PlatformError, graphGet, graphPost, graphTry, facebookPages, instagramAuth,
  youtubeClient, classifyGoogleError, userMessage, safeDecrypt,
};
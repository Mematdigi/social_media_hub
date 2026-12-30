// services/oauthTicketService.js — safe start and finish for "Connect account"
//   1. website/app (signed in)  POST /api/accounts/oauth/:platform/start  → { url } with a one-time ticket
//   2. popup opens that url     → the ticket is used up, a state is created and tied to this browser (cookie)
//   3. platform sends the user back → the state is used up; the same browser must hold the cookie
const crypto = require('crypto');
const OAuthTicket = require('../models/OAuthTicket');

const COOKIE = 'sj_oauth';
const random = () => crypto.randomBytes(32).toString('base64url');
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const backendUrl = () => String(process.env.BACKEND_URL || process.env.FRONTEND_URL || '').replace(/\/$/, '');

const create = async (doc, minutes) => {
  const value = random();
  await OAuthTicket.create({ ...doc, id: sha(value), expiresAt: new Date(Date.now() + minutes * 60e3) });
  return value;
};
const use = async (kind, value, platform) => {
  if (!value || typeof value !== 'string') return null;
  const t = await OAuthTicket.findOneAndDelete({ id: sha(value), kind, platform }).lean();
  return t && new Date(t.expiresAt) > new Date() ? t : null;
};

/** Link for the popup. `path` differs for Instagram (direct) and Snapchat. */
const startLink = async (userId, platform) => `${backendUrl()}/api/accounts/oauth/${platform}?ticket=${await create({ kind: 'link', userId, platform }, 2)}`;

/**
 * Who opened the popup? Uses up the ticket.
 * OAUTH_ALLOW_USER_ID=true also accepts the old ?user_id= link. It is unsafe (anyone can put another
 * person's id there): switch it on only until the Android app uses the new start address.
 */
const userFromStart = async (req, platform) => {
  const t = await use('link', req.query.ticket, platform);
  if (t) return t.userId;
  if (process.env.OAUTH_ALLOW_USER_ID === 'true' && typeof req.query.user_id === 'string') return req.query.user_id;
  return null;
};

const createState = async (req, res, { userId, platform, pkce = false }) => {
  const browser = random();
  const codeVerifier = pkce ? random() : undefined;
  const state = await create({ kind: 'state', userId, platform, browserHash: sha(browser), codeVerifier }, 15);
  res.cookie(COOKIE, browser, { httpOnly: true, sameSite: 'lax', secure: req.secure || backendUrl().startsWith('https'), maxAge: 15 * 60e3, path: '/api/accounts/oauth' });
  return { state, codeChallenge: pkce ? crypto.createHash('sha256').update(codeVerifier).digest('base64url') : undefined };
};

const checkState = async (req, platform) => {
  const t = await use('state', req.query.state, platform);
  const cookie = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  if (!t || !cookie || sha(decodeURIComponent(cookie.slice(COOKIE.length + 1))) !== t.browserHash) return null;
  return t;
};

module.exports = { startLink, userFromStart, createState, checkState };

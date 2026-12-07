// services/otpService.js — 🆕 email codes for sign-up and login (two-step verification)
//
// Rules
//   • 6-digit code, valid for OTP_EXPIRY_MINUTES (default 10)
//   • max OTP_MAX_ATTEMPTS wrong tries per code (default 5) → then a new code is needed
//   • "Resend code" allowed every OTP_RESEND_SECONDS (default 60), max 5 sends per challenge
//   • max OTP_MAX_PER_HOUR codes per email address per hour (default 10)
//   • codes are stored as an HMAC (never in plain text) and compared in constant time
//   • "Remember this device" → a random token (only its hash is stored on the user), OTP_TRUST_DAYS (default 30)

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const OtpChallenge = require('../models/OtpChallenge');
const User = require('../models/User');
const { sendMail, otpEmail } = require('./mailService');
const logger = require('../utils/logger');

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
const CONFIG = {
  expiryMinutes: () => num(process.env.OTP_EXPIRY_MINUTES, 10),
  maxAttempts:   () => num(process.env.OTP_MAX_ATTEMPTS, 5),
  resendSeconds: () => num(process.env.OTP_RESEND_SECONDS, 60),
  maxSends:      () => 5,
  maxPerHour:    () => num(process.env.OTP_MAX_PER_HOUR, 10),
  trustDays:     () => num(process.env.OTP_TRUST_DAYS, 30),
};

/** Two-step verification is ON unless TWO_FACTOR_ENABLED=false */
const isEnabled = () => String(process.env.TWO_FACTOR_ENABLED ?? 'true').toLowerCase() !== 'false';

const secret = () => process.env.OTP_SECRET || process.env.JWT_SECRET || 'socialhub_super_secret_jwt_key_2024';
const hmac = (value, salt) => crypto.createHmac('sha256', secret()).update(`${salt}:${value}`).digest('hex');
const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

/** "shreyee@mematdigi.com" → "sh•••••@mematdigi.com" */
const maskEmail = (email) => {
  const [user, domain] = String(email).split('@');
  if (!domain) return email;
  const keep = user.length <= 2 ? 1 : 2;
  return `${user.slice(0, keep)}${'•'.repeat(Math.max(2, Math.min(6, user.length - keep)))}@${domain}`;
};

class OtpError extends Error {
  constructor(message, status = 400, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

const describeDevice = (ua = '') => {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return [browser, os].filter(Boolean).join(' on ') || 'Unknown device';
};

const publicChallenge = (ch) => ({
  otpRequired: true,
  challengeId: ch.id,
  purpose: ch.purpose,
  email: maskEmail(ch.email),
  expiresIn: Math.max(0, Math.round((new Date(ch.expiresAt).getTime() - Date.now()) / 1000)),
  resendIn: Math.max(0, Math.round((new Date(ch.lastSentAt).getTime() + CONFIG.resendSeconds() * 1000 - Date.now()) / 1000)),
  codeLength: 6,
});

const deliver = async (ch, code, name) => {
  const mail = otpEmail({
    name, code, purpose: ch.purpose, minutes: CONFIG.expiryMinutes(), ip: ch.ip, userAgent: describeDevice(ch.userAgent),
  });
  try {
    await sendMail({ to: ch.email, ...mail });
  } catch (err) {
    logger.error(`Could not send ${ch.purpose} code to ${ch.email}`, err.message);
    throw new OtpError(
      err.code === 'MAIL_NOT_CONFIGURED'
        ? 'Email verification is not set up on the server yet. Please contact support.'
        : 'We could not send the verification email. Please try again in a minute.',
      503
    );
  }
};

/**
 * Create a challenge and email the code.
 * @param {{ purpose: 'register'|'login', email: string, userId?: string, name?: string, passwordHash?: string, ip?: string, userAgent?: string }} p
 */
const startChallenge = async ({ purpose, email, userId = null, name = '', passwordHash = null, ip = '', userAgent = '' }) => {
  const lower = String(email).trim().toLowerCase();

  // Abuse protection: limit codes per email per hour
  const recent = await OtpChallenge.countDocuments({ email: lower, createdAt: { $gte: new Date(Date.now() - 3600e3) } });
  if (recent >= CONFIG.maxPerHour()) {
    throw new OtpError('Too many verification codes were requested for this email. Please try again in an hour.', 429);
  }

  // Only one open challenge per email + purpose: retire older ones
  await OtpChallenge.updateMany({ email: lower, purpose, consumedAt: null }, { $set: { consumedAt: new Date() } });

  const id = uuidv4();
  const code = newCode();
  const ch = await OtpChallenge.create({
    id,
    purpose,
    email: lower,
    userId,
    pendingUser: purpose === 'register' ? { name, passwordHash } : undefined,
    codeHash: hmac(code, id),
    expiresAt: new Date(Date.now() + CONFIG.expiryMinutes() * 60e3),
    lastSentAt: new Date(),
    ip: String(ip || '').slice(0, 64),
    userAgent: String(userAgent || '').slice(0, 300),
  });

  try {
    await deliver(ch, code, name);
  } catch (err) {
    await OtpChallenge.updateOne({ id }, { $set: { consumedAt: new Date() } });
    throw err;
  }
  logger.info('🔐', `${purpose === 'register' ? 'Sign-up' : 'Login'} code sent to ${maskEmail(lower)}`);
  return publicChallenge(ch);
};

const loadOpen = async (challengeId) => {
  if (!challengeId || typeof challengeId !== 'string') throw new OtpError('Verification session not found. Please start again.', 400, { restart: true });
  const ch = await OtpChallenge.findOne({ id: challengeId });
  if (!ch || ch.consumedAt) throw new OtpError('This verification session has ended. Please start again.', 400, { restart: true });
  return ch;
};

/** Send a fresh code for an existing challenge */
const resend = async (challengeId) => {
  const ch = await loadOpen(challengeId);
  const wait = Math.ceil((new Date(ch.lastSentAt).getTime() + CONFIG.resendSeconds() * 1000 - Date.now()) / 1000);
  if (wait > 0) throw new OtpError(`Please wait ${wait} seconds before requesting a new code.`, 429, { resendIn: wait });
  if (ch.sendCount >= CONFIG.maxSends()) throw new OtpError('Too many codes sent. Please start again.', 429, { restart: true });

  const code = newCode();
  ch.codeHash = hmac(code, ch.id);
  ch.expiresAt = new Date(Date.now() + CONFIG.expiryMinutes() * 60e3);
  ch.attempts = 0;
  ch.sendCount += 1;
  ch.lastSentAt = new Date();
  await ch.save();
  await deliver(ch, code, ch.pendingUser?.name || '');
  return publicChallenge(ch);
};

/**
 * Check a code. Returns the (consumed) challenge on success; throws OtpError otherwise.
 * Wrong codes count as attempts; after the last attempt the challenge is closed.
 */
const verify = async (challengeId, code) => {
  const ch = await loadOpen(challengeId);
  if (new Date(ch.expiresAt).getTime() < Date.now()) {
    throw new OtpError('This code has expired. Tap "Resend code" to get a new one.', 400, { expired: true });
  }
  const clean = String(code || '').replace(/\D/g, '');
  if (clean.length !== 6) throw new OtpError('Enter the 6-digit code from the email.', 400);

  if (!safeEqual(hmac(clean, ch.id), ch.codeHash)) {
    // atomic increment so parallel guesses can't exceed the limit
    const updated = await OtpChallenge.findOneAndUpdate(
      { id: ch.id, consumedAt: null },
      { $inc: { attempts: 1 } },
      { new: true }
    );
    const attempts = updated?.attempts ?? ch.attempts + 1;
    const left = CONFIG.maxAttempts() - attempts;
    if (left <= 0) {
      await OtpChallenge.updateOne({ id: ch.id }, { $set: { consumedAt: new Date() } });
      throw new OtpError('Too many wrong codes. Please start again.', 400, { restart: true, attemptsLeft: 0 });
    }
    throw new OtpError(`That code is not correct. ${left} ${left === 1 ? 'try' : 'tries'} left.`, 400, { attemptsLeft: left });
  }

  // single use: only the first request that flips consumedAt wins
  const claimed = await OtpChallenge.findOneAndUpdate(
    { id: ch.id, consumedAt: null },
    { $set: { consumedAt: new Date() } },
    { new: true }
  );
  if (!claimed) throw new OtpError('This code was already used. Please start again.', 400, { restart: true });
  return claimed;
};

// ── Trusted devices ("Remember this device") ─────────────────
const issueDeviceToken = async (userId, userAgent = '') => {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const user = await User.findOne({ id: userId });
  if (!user) return null;
  const keep = (user.trustedDevices || []).filter((d) => d.expiresAt > now).slice(-9); // max 10 devices
  keep.push({ tokenHash: sha256(token), label: describeDevice(userAgent), createdAt: now, lastUsedAt: now, expiresAt: new Date(now.getTime() + CONFIG.trustDays() * 864e5) });
  user.trustedDevices = keep;
  await user.save();
  return token;
};

const isTrustedDevice = async (user, token) => {
  if (!token || typeof token !== 'string' || token.length < 32) return false;
  const hash = sha256(token);
  const now = new Date();
  const match = (user.trustedDevices || []).find((d) => d.tokenHash === hash && new Date(d.expiresAt) > now);
  if (!match) return false;
  await User.updateOne({ id: user.id, 'trustedDevices.tokenHash': hash }, { $set: { 'trustedDevices.$.lastUsedAt': now } });
  return true;
};

const forgetAllDevices = (userId) => User.updateOne({ id: userId }, { $set: { trustedDevices: [] } });

module.exports = {
  isEnabled, startChallenge, resend, verify, issueDeviceToken, isTrustedDevice, forgetAllDevices, maskEmail, OtpError, CONFIG,
};

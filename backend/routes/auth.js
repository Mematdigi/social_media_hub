const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');

const router = express.Router();
const { jwtSecret } = require('../config/secrets');
const limits = require('../middleware/rateLimit');
const JWT_EXPIRATION = '7d';

// Helper to format user response
const formatUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  avatar: user.avatar || '',
  role: user.role || 'admin',
  createdAt: user.createdAt.toISOString()
});

// ════════════════════════════════════════════════════════════
// 🆕 Two-step verification (email code) — services/otpService.js
//
//   Sign-up:  POST /register  {name,email,password}           → { otpRequired, challengeId, email, … }
//             POST /verify-otp {challengeId, code}             → { token, user }   (account is created here)
//   Login:    POST /login     {email,password,deviceToken?}    → { otpRequired, … }  or { token, user } on a remembered device
//             POST /verify-otp {challengeId, code, rememberDevice} → { token, user, deviceToken? }
//   Both:     POST /resend-otp {challengeId}                   → new code (60 s cooldown)
//
// TWO_FACTOR_ENABLED=false in .env turns codes off (sign-up / login work like before).
// Wrong codes return 400 (not 401) so the app doesn't treat them as an expired session.
// ════════════════════════════════════════════════════════════
const otp = require('../services/otpService');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clientIp = (req) => req.ip || ''; // Express works it out safely (TRUST_PROXY in server.js)

// New accounts always get a lower-case email. The slow "any case" search below reads every user, so it only
// runs while accounts with capital letters still exist (checked once an hour).
let mixedCase = { at: 0, value: null };
const hasMixedCaseEmails = async () => {
  if (Date.now() - mixedCase.at > 3600e3) {
    mixedCase.at = Date.now();
    mixedCase.value = User.exists({ email: { $regex: '[A-Z]' } }).then(Boolean).catch(() => { mixedCase.at = 0; return true; });
  }
  return mixedCase.value;
};

// Emails were saved as typed before — find them regardless of upper/lower case
const findUserByEmail = async (email) => {
  const clean = String(email || '').trim();
  if (!clean) return null;
  return (await User.findOne({ email: clean }))
    || (await User.findOne({ email: clean.toLowerCase() }))
    || ((await hasMixedCaseEmails()) ? User.findOne({ email: { $regex: `^${escapeRegex(clean)}$`, $options: 'i' } }) : null);
};

const DUMMY_HASH = bcrypt.hashSync(uuidv4(), 12);

const issueSession = (user) => jwt.sign({ user_id: user.id }, jwtSecret(), { expiresIn: JWT_EXPIRATION });

const sendOtpError = (res, err, fallback) => {
  if (err instanceof otp.OtpError) return res.status(err.status).json({ detail: err.message, ...err.extra });
  logger.error(fallback, err);
  return res.status(500).json({ detail: fallback });
};

// Emails that never get a code (app reviewers). .env: OTP_SKIP_EMAILS=a@x.com,b@y.com
const isSkipEmail = (email) => String(process.env.OTP_SKIP_EMAILS || '').split(',')
  .map((e) => e.trim().toLowerCase()).filter(Boolean)
  .includes(String(email || '').trim().toLowerCase());

// POST /api/auth/register
router.post('/register', limits.limitByIp('register', 30, 3600), async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 80);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!name) return res.status(400).json({ detail: 'Name is required' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ detail: 'Enter a valid email address' });
    if (password.length < 6) return res.status(400).json({ detail: 'Password must be at least 6 characters' });

    logger.info('🔐', `Registration attempt for ${email}`);
    if (await findUserByEmail(email)) {
      return res.status(400).json({ detail: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    // Codes switched off → create the account straight away (old behaviour)
    if (!otp.isEnabled() || isSkipEmail(email)) {
      const user = await new User({ id: uuidv4(), name, email, password: hashedPassword, avatar: '', role: 'admin', createdAt: new Date() }).save();
      logger.success(`User registered: ${email}`);
      return res.status(201).json({ token: issueSession(user), user: formatUser(user) });
    }

    const challenge = await otp.startChallenge({
      purpose: 'register', email, name, passwordHash: hashedPassword, ip: clientIp(req), userAgent: req.headers['user-agent'],
    });
    res.status(202).json(challenge);
  } catch (error) {
    sendOtpError(res, error, 'Registration failed');
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    const deviceToken = req.body?.deviceToken;

    logger.info('🔐', `Login attempt for ${email}`);
    // Only wrong passwords count: 10 per account and 100 per network (offices share one IP) in 15 minutes
    const accountKey = `login:email:${email.toLowerCase().slice(0, 200)}`;
    const ipKey = `login:ip:${req.ip}`;
    const [byAccount, byIp] = await Promise.all([limits.peek(accountKey), limits.peek(ipKey)]);
    if (byAccount.count >= 10 || byIp.count >= 100) {
      return limits.tooMany(res, Math.max(byAccount.retryAfter, byIp.retryAfter), 'Too many wrong passwords. Please wait 15 minutes and try again.');
    }
    const user = await findUserByEmail(email);
    // Always compare something, so the answer takes the same time whether or not the email exists
    const matches = await bcrypt.compare(password, user?.password || DUMMY_HASH);
    if (!user || !password || !matches) {
      await Promise.all([limits.hit(accountKey, 900), limits.hit(ipKey, 900)]);
      return res.status(401).json({ detail: 'Invalid email or password' });
    }
    await limits.reset(accountKey);

    // 🆕 Accounts that never get a code (e.g. Meta / Google app reviewers, who can't read our emails).
    //    backend/.env:  OTP_SKIP_EMAILS=reviewer@socialjug.com   (comma-separated; remove after review)
    const skipCode = isSkipEmail(user.email);

    // Codes off, a reviewer account, or a device the user chose to remember → sign in now
    if (!otp.isEnabled() || skipCode || await otp.isTrustedDevice(user, deviceToken)) {
      await User.updateOne({ id: user.id }, { $set: { lastLoginAt: new Date() } });
      logger.success(`User logged in: ${email}${otp.isEnabled() ? ' (remembered device)' : ''}`);
      return res.json({ token: issueSession(user), user: formatUser(user) });
    }

    const challenge = await otp.startChallenge({
      purpose: 'login', email: user.email, userId: user.id, name: user.name, ip: clientIp(req), userAgent: req.headers['user-agent'],
    });
    res.status(202).json(challenge);
  } catch (error) {
    sendOtpError(res, error, 'Login failed');
  }
});

// POST /api/auth/verify-otp
router.post('/verify-otp', limits.limitByIp('otp', 60, 900), async (req, res) => {
  try {
    const { challengeId, code, rememberDevice } = req.body || {};
    const ch = await otp.verify(challengeId, code);

    let user;
    if (ch.purpose === 'register') {
      // someone may have registered the same email while this code was open
      if (await findUserByEmail(ch.email)) return res.status(400).json({ detail: 'Email already registered — please sign in.', restart: true });
      user = await new User({
        id: uuidv4(),
        name: ch.pendingUser?.name || ch.email.split('@')[0],
        email: ch.email,
        password: ch.pendingUser?.passwordHash,
        avatar: '',
        role: 'admin',
        createdAt: new Date(),
        emailVerified: true,
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
      }).save();
      logger.success(`User registered (email verified): ${ch.email}`);
    } else {
      user = await User.findOne({ id: ch.userId });
      if (!user) return res.status(400).json({ detail: 'Account not found. Please sign in again.', restart: true });
      await User.updateOne({ id: user.id }, { $set: { emailVerified: true, emailVerifiedAt: user.emailVerifiedAt || new Date(), lastLoginAt: new Date() } });
      logger.success(`User logged in (code verified): ${user.email}`);
    }

    const body = { token: issueSession(user), user: formatUser(user) };
    if (rememberDevice === true || rememberDevice === 'true') {
      body.deviceToken = await otp.issueDeviceToken(user.id, req.headers['user-agent']);
    }
    res.status(ch.purpose === 'register' ? 201 : 200).json(body);
  } catch (error) {
    sendOtpError(res, error, 'Verification failed');
  }
});

// POST /api/auth/resend-otp
router.post('/resend-otp', limits.limitByIp('otp', 60, 900), async (req, res) => {
  try {
    res.json(await otp.resend(req.body?.challengeId));
  } catch (error) {
    sendOtpError(res, error, 'Could not resend the code');
  }
});

// POST /api/auth/forget-devices — sign out "remembered" devices (next login asks for a code again)
router.post('/forget-devices', authMiddleware, async (req, res) => {
  try {
    await otp.forgetAllDevices(req.user.id);
    res.json({ message: 'Remembered devices cleared' });
  } catch (error) {
    logger.error('Failed to clear devices', error);
    res.status(500).json({ detail: 'Failed to clear devices' });
  }
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json(formatUser(req.user));
});

// ── Google Play: account deletion ───────────────────────────────────────────
// POST /api/auth/delete-account  { password }
// Permanently deletes the user and everything stored for them.
router.post('/delete-account', authMiddleware, async (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const Post = require('../models/Post');
    const SocialAccount = require('../models/SocialAccount');
    const Message = require('../models/Message');
    const Analytics = require('../models/Analytics');
    const AgentSession = require('../models/AgentSession');
    const ContentReport = require('../models/ContentReport');
    const { getLocalUploadName } = require('../services/mediaCleanupService');

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ id: req.user.id });
    // 400 (not 401) so the apps don't sign the user out on a typo
    if (!password || !user || !(await bcrypt.compare(password, user.password))) {
      return res.status(400).json({ detail: 'That password is wrong.' });
    }
    const userId = user.id;

    // This user's uploaded files (posts + AI Agent images/attachments)
    const files = new Set();
    const addUrl = (url) => { const name = getLocalUploadName(url); if (name) files.add(name); };
    const posts = await Post.find({ userId }).select('mediaUrls youtubeThumbnail').lean();
    posts.forEach(p => { (p.mediaUrls || []).forEach(addUrl); addUrl(p.youtubeThumbnail); });
    const sessions = await AgentSession.find({ userId }).select('display').lean();
    sessions.forEach(s => (s.display || []).forEach(d => {
      addUrl(d.url); addUrl(d.beforeUrl);
      (d.attachments || []).forEach(a => addUrl(a.url));
      (d.data?.media_urls || []).forEach(addUrl);
    }));

    await Promise.all([
      Post.deleteMany({ userId }),
      SocialAccount.deleteMany({ userId }),
      Message.deleteMany({ userId }),
      Analytics.deleteMany({ userId }),
      AgentSession.deleteMany({ userId }),
      ContentReport.deleteMany({ userId }),
      require('../models/OtpChallenge').deleteMany({ email: String(user.email).toLowerCase() }), // 🆕
    ]);
    await User.deleteOne({ id: userId });

    const uploadsDir = path.resolve(process.env.UPLOADS_DIR || path.join(__dirname, '../uploads'));
    for (const name of files) {
      const full = path.join(uploadsDir, name);
      if (full.startsWith(uploadsDir + path.sep)) await fs.promises.unlink(full).catch(() => {});
    }

    logger.info('🗑️', `Account deleted: ${userId}`);
    res.json({ ok: true });
  } catch (error) {
    logger.error('Delete account failed', error.message);
    res.status(500).json({ detail: 'Could not delete the account. Please try again.' });
  }
});

module.exports = router;
// routes/public.js — endpoints for the public website (no sign-in)
//   GET  /api/public/plans  → prices as set on the Admin page (no user data)
//   POST /api/public/demo   → save a demo request and email the team
//   GET  /api/public/trends → live Google Trends (India) + upcoming festivals for the home page (cached 30 min)
//
// .env (optional): DEMO_NOTIFY_EMAIL=sales@company.com   (falls back to ADMIN_EMAILS)
const express        = require('express');
const { v4: uuidv4 } = require('uuid');
const DemoRequest    = require('../models/DemoRequest');
const credits        = require('../services/creditService');
const mail           = require('../services/mailService');
const logger         = require('../utils/logger');
const trends         = require('../services/trendsService');

const router = express.Router();

// Live trends for the website: titles, search volume, a picture and one news source. Nothing user-specific.
router.get('/trends', async (req, res) => {
  try {
    const [google, holidays] = await Promise.all([
      trends.safely('Google Trends', () => trends.fetchGoogleTrends('IN')),
      trends.safely('Holidays', () => trends.fetchHolidays('IN', 45)),
    ]);
    const safeUrl = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
    res.set('Cache-Control', 'public, max-age=600');
    res.json({
      updatedAt: new Date().toISOString(),
      trends: (google.data || []).slice(0, 8).map((t) => ({
        title: String(t.title || '').slice(0, 80),
        traffic: String(t.traffic || '').slice(0, 12),
        picture: safeUrl(t.picture),
        source: String(t.news?.[0]?.source || '').slice(0, 40),
        headline: String(t.news?.[0]?.title || '').slice(0, 140),
      })),
      festivals: (holidays.data || []).slice(0, 4).map((h) => ({ name: String(h.name).slice(0, 60), date: h.date })),
    });
  } catch (error) {
    logger.error('Public trends failed', error.message);
    res.json({ trends: [], festivals: [] });
  }
});

router.get('/plans', async (req, res) => {
  try {
    const s = await credits.getSettings();
    // List the fields one by one: settings also hold admin emails and AI costs
    const pack = ({ id, name, price, period, features, highlight }) => ({ id, name, price, period, features, highlight });
    res.json({
      plans: s.plans.map(pack),
      topups: s.topups.map(pack),
      signupCredits: s.signupCredits,
      gstPercent: s.gstPercent,
      enterprise: s.enterprise,
    });
  } catch (error) {
    logger.error('Failed to load public plans', error.message);
    res.status(500).json({ detail: 'Failed to load plans' });
  }
});

// Simple in-memory limits: 5 per visitor and 60 in total per hour
const HOUR = 60 * 60 * 1000;
const hits = new Map();
const overLimit = (key, max) => {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < HOUR);
  if (recent.length >= max) { hits.set(key, recent); return true; }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return false;
};

const clean = (v, max = 120) => (typeof v === 'string' ? v.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max) : '');

router.post('/demo', async (req, res) => {
  try {
    const b = req.body || {};
    if (b.website) return res.status(201).json({ ok: true }); // honeypot

    const data = {
      name: clean(b.name), email: clean(b.email).toLowerCase(), phone: clean(b.phone, 30), company: clean(b.company),
      date: clean(b.date, 10), time: clean(b.time, 5), timezone: clean(b.timezone, 60) || 'Asia/Kolkata',
    };
    const digits = data.phone.replace(/\D/g, '');
    const bad = (detail) => res.status(400).json({ detail });
    if (data.name.length < 2) return bad('Enter your name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) return bad('Enter a valid email address');
    if (!/^[+\d\s()-]+$/.test(data.phone) || digits.length < 8 || digits.length > 15) return bad('Enter a valid phone number');
    if (!data.company) return bad('Enter your company name');
    const day = Date.parse(`${data.date}T00:00:00Z`);
    // One day of slack for timezones ahead of or behind the server
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || Number.isNaN(day) || day < Date.now() - 2 * 24 * HOUR || day > Date.now() + 366 * 24 * HOUR) return bad('Pick a date within the next year');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)) return bad('Pick a time');

    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || '';
    if (overLimit(`ip:${ip}`, 5) || overLimit('all', 60)) return res.status(429).json({ detail: 'Too many requests. Please try again later.' });

    await DemoRequest.create({ id: uuidv4(), ...data });
    res.status(201).json({ ok: true });

    // Email after answering: the request is already saved even if SMTP fails
    const to = process.env.DEMO_NOTIFY_EMAIL || process.env.ADMIN_EMAILS;
    if (to) {
      const text = Object.entries(data).map(([k, v]) => `${k}: ${v}`).join('\n');
      mail.sendMail({ to, subject: `Demo request: ${data.company} (${data.date} ${data.time})`, text })
        .catch((e) => logger.error('Demo request email failed', e.message));
    } else {
      logger.info('📅', 'Demo request saved. Set DEMO_NOTIFY_EMAIL in .env to get it by email.');
    }
  } catch (error) {
    logger.error('Demo request failed', error.message);
    res.status(500).json({ detail: 'We could not save your request. Please try again.' });
  }
});

module.exports = router;

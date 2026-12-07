// routes/analytics.js — 🆕 REAL analytics (Facebook Pages, Instagram, YouTube)
//
// Data comes from services/insightsService.js, which stores one Analytics row per
// account per day. These routes only read those rows (fast); /sync refreshes them,
// and /overview starts a background refresh when the data is older than 6 hours.
// A daily refresh for every user also runs from server.js.

const express = require('express');
const Analytics = require('../models/Analytics');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const PLATFORMS = require('../config/platforms');
const authMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');
const insights = require('../services/insightsService');

const router = express.Router();

const range = (req) => {
  const end = req.query.endDate ? new Date(req.query.endDate) : new Date();
  const start = req.query.startDate ? new Date(req.query.startDate) : new Date(end.getTime() - 30 * 864e5);
  return { start, end, from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
};

// Only real rows (old demo rows were random numbers and have no `source`)
const REAL = { source: 'api' };

// GET /api/analytics/overview
router.get('/overview', authMiddleware, async (req, res) => {
  try {
    const { from, to } = range(req);
    const userId = req.user.id;

    // Refresh in the background when stale — this request answers right away
    const syncing = await insights.syncIfStale(userId).catch(() => false);

    const accounts = await SocialAccount.find({ userId, isActive: true })
      .select('id platform accountName profilePicture followers insights').lean();
    const rows = await Analytics.find({ userId, ...REAL, date: { $gte: from, $lte: to } }).sort({ date: 1 }).lean();

    const totalFollowers = accounts.reduce((s, a) => s + (a.followers || 0), 0);
    const totalReach = rows.reduce((s, r) => s + (r.reach || 0), 0);
    const totalEngagement = rows.reduce((s, r) => s + (r.engagement || 0), 0);

    // Growth per account: last known followers - first known followers in the range,
    // or the sum of daily new follows when there is only one snapshot
    let followersGrowth = 0;
    for (const a of accounts) {
      const own = rows.filter((r) => r.accountId === a.id);
      const known = own.filter((r) => typeof r.followers === 'number');
      if (known.length >= 2) followersGrowth += known[known.length - 1].followers - known[0].followers;
      else followersGrowth += own.reduce((s, r) => s + (r.followersGrowth || 0), 0);
    }
    const base = Math.max(totalFollowers - followersGrowth, 1);
    const growthPct = (followersGrowth / base) * 100;

    const totalPosts = await Post.countDocuments({ userId, status: 'published' });

    const platformSummary = accounts.map((a) => {
      const own = rows.filter((r) => r.accountId === a.id);
      const reach = own.reduce((s, r) => s + (r.reach || 0), 0);
      const engagement = own.reduce((s, r) => s + (r.engagement || 0), 0);
      return {
        accountId: a.id,
        platform: a.platform,
        accountName: a.accountName,
        profilePicture: a.profilePicture,
        followers: a.followers || 0,
        reach,
        engagement,
        engagementRate: reach > 0 ? Number(((engagement / reach) * 100).toFixed(2)) : 0,
        status: a.insights?.status || (insights.SUPPORTED.includes(a.platform) ? 'pending' : 'unsupported'),
        message: a.insights?.message || '',
        syncedAt: a.insights?.syncedAt || null,
      };
    });

    const syncedTimes = accounts.map((a) => a.insights?.syncedAt).filter(Boolean).map((d) => new Date(d).getTime());

    res.json({
      totalFollowers,
      followersGrowth,
      followersGrowthPercent: `${growthPct >= 0 ? '+' : ''}${growthPct.toFixed(1)}%`,
      totalReach,
      totalEngagement,
      avgEngagementRate: totalReach > 0 ? Number(((totalEngagement / totalReach) * 100).toFixed(2)) : 0,
      totalPosts,
      topPlatform: platformSummary.length ? platformSummary.reduce((m, p) => (p.followers > m.followers ? p : m)).platform : null,
      platformSummary,
      syncing: Boolean(syncing) || insights.isSyncing(userId),
      lastSyncedAt: syncedTimes.length ? new Date(Math.max(...syncedTimes)).toISOString() : null,
      hasData: rows.length > 0,
    });
  } catch (error) {
    logger.error('Failed to get analytics overview', error);
    res.status(500).json({ detail: 'Failed to get analytics overview' });
  }
});

// GET /api/analytics/followers — followers per platform per day (null where not measured)
router.get('/followers', authMiddleware, async (req, res) => {
  try {
    const { from, to } = range(req);
    const rows = await Analytics.find({ userId: req.user.id, ...REAL, date: { $gte: from, $lte: to } }).sort({ date: 1 }).lean();

    const colors = {};
    PLATFORMS.forEach((p) => { colors[p.platform] = p.color; });

    const dates = [...new Set(rows.map((r) => r.date))].sort();
    const perPlatform = {};
    for (const r of rows) {
      if (typeof r.followers !== 'number') continue;
      perPlatform[r.platform] = perPlatform[r.platform] || {};
      perPlatform[r.platform][r.date] = (perPlatform[r.platform][r.date] || 0) + r.followers;
    }
    const series = Object.entries(perPlatform).map(([platform, data]) => ({
      platform,
      color: colors[platform] || '#6366F1',
      data: dates.map((d) => (d in data ? data[d] : null)),
    }));

    res.json({ dates, series });
  } catch (error) {
    logger.error('Failed to get followers chart', error);
    res.status(500).json({ detail: 'Failed to get followers chart' });
  }
});

// GET /api/analytics/engagement — likes / comments / shares per platform in the range
router.get('/engagement', authMiddleware, async (req, res) => {
  try {
    const { from, to } = range(req);
    const rows = await Analytics.find({ userId: req.user.id, ...REAL, date: { $gte: from, $lte: to } }).lean();

    const m = {};
    for (const r of rows) {
      m[r.platform] = m[r.platform] || { likes: 0, comments: 0, shares: 0, engagement: 0 };
      m[r.platform].likes += r.likes || 0;
      m[r.platform].comments += r.comments || 0;
      m[r.platform].shares += r.shares || 0;
      m[r.platform].engagement += r.engagement || 0;
    }
    // Facebook reports one "engagements" number without a likes/comments split
    for (const v of Object.values(m)) {
      if (!v.likes && !v.comments && !v.shares && v.engagement) v.likes = v.engagement;
    }
    const platforms = Object.keys(m).filter((p) => m[p].likes || m[p].comments || m[p].shares);
    res.json({
      platforms,
      metrics: {
        likes: platforms.map((p) => m[p].likes),
        comments: platforms.map((p) => m[p].comments),
        shares: platforms.map((p) => m[p].shares),
      },
    });
  } catch (error) {
    logger.error('Failed to get engagement chart', error);
    res.status(500).json({ detail: 'Failed to get engagement chart' });
  }
});

// GET /api/analytics/posts — real likes / comments / shares / reach for published posts
router.get('/posts', authMiddleware, async (req, res) => {
  try {
    const { start, end } = range(req);
    const list = await insights.topPosts(req.user.id, start, end);
    res.json(list.slice(0, 20));
  } catch (error) {
    logger.error('Failed to get top posts', error);
    res.status(500).json({ detail: 'Failed to get top posts' });
  }
});

// POST /api/analytics/sync — refresh now (waits up to ~25 s, then keeps going in the background)
router.post('/sync', authMiddleware, async (req, res) => {
  try {
    const job = insights.syncUser(req.user.id);
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 25000));
    const results = await Promise.race([job, timeout]);
    if (!results) return res.json({ synced: 0, running: true, message: 'Sync is still running — refresh in a minute.' });
    res.json({
      synced: results.filter((r) => r.status === 'ok' || r.status === 'partial').length,
      results,
    });
  } catch (error) {
    logger.error('Failed to sync analytics', error);
    res.status(500).json({ detail: 'Failed to sync analytics' });
  }
});

module.exports = router;

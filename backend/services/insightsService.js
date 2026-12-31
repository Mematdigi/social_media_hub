// services/insightsService.js — 🆕 REAL analytics from Facebook Pages, Instagram and YouTube
//````````````````````````````  
// What is stored: one Analytics document per account per day (date = 'YYYY-MM-DD').
//   followers        account followers that day (only known for days we synced; null for backfilled days)
//   reach            unique people who saw content (Meta's "unique media views")
//   impressions      total views
//   engagement       interactions (likes + comments + shares, or Meta's engagement metric)
//   likes / comments / shares, profileViews, followersGrowth (new follows that day when available)
//
// Permissions needed (users must reconnect after you add them in the Meta app):
//   Facebook Page:  pages_read_engagement, read_insights
//   Instagram:      instagram_basic, instagram_manage_insights
//   YouTube:        youtube.readonly (already requested)
//
// Meta keeps changing metric names, so every metric is requested on its own and a
// metric Meta no longer supports is simply skipped instead of failing the sync.

const { v4: uuidv4 } = require('uuid');
const Analytics = require('../models/Analytics');
const SocialAccount = require('../models/SocialAccount');
const Post = require('../models/Post');
const cache = require('./cacheService');
const logger = require('../utils/logger');
const {
  graphGet, graphTry, facebookPages, instagramAuth, youtubeClient, classifyGoogleError, userMessage, PlatformError,
} = require('./platformClients');

const SUPPORTED = ['facebook', 'instagram', 'youtube'];
const BACKFILL_DAYS = 28;

// ── Dates ─────────────────────────────────────────────────────
const ymd = (d) => new Date(d).toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5);
const unix = (d) => Math.floor(new Date(d).getTime() / 1000);
// Meta day values carry end_time = the END of the day → the day itself is end_time - 1 day
const metaDay = (endTime) => ymd(new Date(new Date(endTime).getTime() - 864e5));

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : Number(v) || 0);
const sumValue = (v) => (v && typeof v === 'object' ? Object.values(v).reduce((s, x) => s + num(x), 0) : num(v));

// Merge { date: {metric: value} } maps
const addInto = (target, date, field, value) => {
  if (value === null || value === undefined) return;
  target[date] = target[date] || {};
  target[date][field] = num(target[date][field]) + num(value);
};

// ═════════════════════════════════════════════════════════════
// Facebook Pages
// ═════════════════════════════════════════════════════════════
// metric → our field
const FB_DAY_METRICS = [
  ['page_total_media_view_unique', 'reach'],
  ['page_media_view', 'impressions'],
  ['page_post_engagements', 'engagement'],
  ['page_daily_follows_unique', 'followersGrowth'],
  ['page_views_total', 'profileViews'],
];

const facebookSnapshot = async (account, sinceDays) => {
  const pages = facebookPages(account);
  if (!pages.length) throw new PlatformError('No Facebook Pages connected', 'permission');

  let followers = 0;
  const byDay = {};
  let anyInsight = false;
  let permissionError = null;

  for (const page of pages) {
    const info = await graphGet(page.pageId, { fields: 'followers_count,fan_count', access_token: page.token });
    followers += num(info.followers_count ?? info.fan_count);

    for (const [metric, field] of FB_DAY_METRICS) {
      try {
        const res = await graphGet(`${page.pageId}/insights`, {
          metric, period: 'day', since: unix(daysAgo(sinceDays)), until: unix(new Date()), access_token: page.token,
        });
        for (const series of res.data || []) {
          for (const v of series.values || []) { addInto(byDay, metaDay(v.end_time), field, sumValue(v.value)); anyInsight = true; }
        }
      } catch (e) {
        if (e.kind === 'permission' || e.kind === 'token') { permissionError = e; break; }
        // unsupported / other → skip this metric
      }
    }
  }

  return { followers, byDay, partial: !anyInsight ? (permissionError || new PlatformError('insights unavailable', 'permission')) : null };
};

// ═════════════════════════════════════════════════════════════
// Instagram (professional account linked to a Page)
// ═════════════════════════════════════════════════════════════
const IG_TOTAL_METRICS = [
  ['reach', 'reach'],
  ['views', 'impressions'],
  ['total_interactions', 'engagement'],
  ['likes', 'likes'],
  ['comments', 'comments'],
  ['shares', 'shares'],
  ['profile_views', 'profileViews'],
];

const instagramDay = async (igId, token, day) => {
  const since = unix(new Date(`${day}T00:00:00Z`));
  const until = since + 86400;
  const out = {};
  // One call with all metrics; if Meta rejects one of them, fall back to one call per metric
  const all = await graphTry(`${igId}/insights`, {
    metric: IG_TOTAL_METRICS.map(([m]) => m).join(','), period: 'day', metric_type: 'total_value', since, until, access_token: token,
  });
  const read = (res) => (res?.data || []).forEach((m) => {
    const field = (IG_TOTAL_METRICS.find(([name]) => name === m.name) || [])[1];
    if (field) out[field] = num(m.total_value?.value);
  });
  if (all) read(all);
  else {
    for (const [metric] of IG_TOTAL_METRICS) {
      read(await graphTry(`${igId}/insights`, { metric, period: 'day', metric_type: 'total_value', since, until, access_token: token }));
    }
  }
  return out;
};

const instagramSnapshot = async (account, sinceDays) => {
  const { igId, token } = instagramAuth(account);
  if (!igId || !token) throw new PlatformError('Instagram is not linked to a Facebook Page', 'permission');

  const info = await graphGet(igId, { fields: 'followers_count,media_count', access_token: token });
  const byDay = {};
  let permissionError = null;

  // Daily totals (Meta only answers per day for these metrics)
  const days = Math.min(sinceDays, BACKFILL_DAYS);
  for (let i = days; i >= 0; i -= 1) {
    const day = ymd(daysAgo(i));
    try {
      const values = await instagramDay(igId, token, day);
      if (Object.keys(values).length) byDay[day] = { ...(byDay[day] || {}), ...values };
    } catch (e) {
      if (e.kind === 'permission' || e.kind === 'token') { permissionError = e; break; }
    }
  }

  // Daily new followers (Meta: last 30 days, accounts with 100+ followers)
  try {
    const res = await graphGet(`${igId}/insights`, {
      metric: 'follower_count', period: 'day', since: unix(daysAgo(Math.min(days, 29))), until: unix(new Date()), access_token: token,
    });
    for (const s of res.data || []) for (const v of s.values || []) addInto(byDay, metaDay(v.end_time), 'followersGrowth', num(v.value));
  } catch { /* optional */ }

  return {
    followers: num(info.followers_count),
    postsCount: num(info.media_count),
    byDay,
    partial: !Object.keys(byDay).length ? (permissionError || null) : null,
  };
};

// ═════════════════════════════════════════════════════════════
// YouTube (channel statistics; daily views = change since the previous snapshot)
// ═════════════════════════════════════════════════════════════
const youtubeSnapshot = async (account) => {
  let yt;
  try {
    yt = await youtubeClient(account);
    // by id: one Google login can own several channels (brand accounts)
    const res = account.accountId
      ? await yt.channels.list({ part: ['statistics'], id: [account.accountId] })
      : await yt.channels.list({ part: ['statistics'], mine: true });
    const stats = res.data.items?.[0]?.statistics || {};
    return {
      followers: num(stats.subscriberCount),
      postsCount: num(stats.videoCount),
      totalViews: num(stats.viewCount),
      byDay: {},
    };
  } catch (err) {
    throw classifyGoogleError(err);
  }
};

// ═════════════════════════════════════════════════════════════
// Sync one account → Analytics documents
// ═════════════════════════════════════════════════════════════
const setStatus = (account, status, message = '') => SocialAccount.updateOne(
  { id: account.id },
  { $set: { insights: { status, message, syncedAt: new Date() } } }
);

const syncAccount = async (account) => {
  const platform = String(account.platform || '').toLowerCase();
  if (!SUPPORTED.includes(platform)) {
    await setStatus(account, 'unsupported', 'Analytics for this platform are not available yet.');
    return { accountId: account.id, platform, status: 'unsupported' };
  }

  const today = ymd(new Date());
  const hasHistory = await Analytics.exists({ accountId: account.id, date: { $lt: today } });
  const sinceDays = hasHistory ? 2 : BACKFILL_DAYS; // first sync backfills ~4 weeks

  try {
    let snap;
    if (platform === 'facebook') snap = await facebookSnapshot(account, sinceDays);
    else if (platform === 'instagram') snap = await instagramSnapshot(account, sinceDays);
    else snap = await youtubeSnapshot(account);

    // YouTube: today's views = total views now - total views at the last snapshot
    if (platform === 'youtube') {
      const prev = await Analytics.findOne({ accountId: account.id, date: { $lt: today }, totalViews: { $gt: 0 } }).sort({ date: -1 }).lean();
      if (prev) snap.byDay[today] = { impressions: Math.max(0, snap.totalViews - num(prev.totalViews)) };
    }

    // Upsert daily rows
    const dates = new Set([...Object.keys(snap.byDay), today]);
    for (const date of dates) {
      const v = snap.byDay[date] || {};
      const engagement = v.engagement ?? (num(v.likes) + num(v.comments) + num(v.shares));
      const reach = num(v.reach);
      const set = {
        userId: account.userId,
        platform,
        ...(v.reach !== undefined && { reach }),
        ...(v.impressions !== undefined && { impressions: num(v.impressions) }),
        ...(engagement !== undefined && { engagement: num(engagement) }),
        ...(v.likes !== undefined && { likes: num(v.likes) }),
        ...(v.comments !== undefined && { comments: num(v.comments) }),
        ...(v.shares !== undefined && { shares: num(v.shares) }),
        ...(v.profileViews !== undefined && { profileViews: num(v.profileViews) }),
        ...(v.followersGrowth !== undefined && { followersGrowth: num(v.followersGrowth) }),
        engagementRate: reach > 0 ? Number(((num(engagement) / reach) * 100).toFixed(2)) : 0,
        source: 'api',
      };
      if (date === today) {
        set.followers = snap.followers;
        if (snap.postsCount !== undefined) set.postsCount = snap.postsCount;
        if (snap.totalViews !== undefined) set.totalViews = snap.totalViews;
      }
      await Analytics.updateOne(
        { accountId: account.id, date },
        { $set: set, $setOnInsert: { id: uuidv4(), accountId: account.id, date } },
        { upsert: true }
      );
    }

    await SocialAccount.updateOne({ id: account.id }, { $set: { followers: snap.followers } });
    if (snap.partial) {
      await setStatus(account, 'needs_permission', userMessage(platform, snap.partial));
      return { accountId: account.id, platform, status: 'partial' };
    }
    await setStatus(account, 'ok');
    return { accountId: account.id, platform, status: 'ok' };
  } catch (err) {
    const e = err instanceof PlatformError ? err : new PlatformError(err.message);
    const status = e.kind === 'token' || e.kind === 'permission' ? 'needs_permission' : 'error';
    logger.error(`Analytics sync failed (${platform} ${account.accountName})`, e.message);
    await setStatus(account, status, userMessage(platform, e));
    return { accountId: account.id, platform, status, message: userMessage(platform, e) };
  }
};

// One sync per user at a time
const running = new Map();
const syncUser = (userId) => {
  if (running.has(userId)) return running.get(userId);
  const job = (async () => {
    const accounts = await SocialAccount.find({ userId, isActive: true });
    const results = [];
    for (const account of accounts) results.push(await syncAccount(account));
    return results;
  })().finally(() => running.delete(userId));
  running.set(userId, job);
  return job;
};

/** Start a background sync when the newest sync is older than maxAgeHours */
const syncIfStale = async (userId, maxAgeHours = 6) => {
  const accounts = await SocialAccount.find({ userId, isActive: true, platform: { $in: SUPPORTED } }, 'insights').lean();
  if (!accounts.length) return false;
  const stale = accounts.some((a) => !a.insights?.syncedAt || Date.now() - new Date(a.insights.syncedAt).getTime() > maxAgeHours * 3600e3);
  if (stale && !running.has(userId)) {
    syncUser(userId).catch((e) => logger.error('Background analytics sync failed', e));
    return true;
  }
  return running.has(userId);
};

const isSyncing = (userId) => running.has(userId);

// ═════════════════════════════════════════════════════════════
// Per-post metrics (Top posts)
// ═════════════════════════════════════════════════════════════
const fbPostMetrics = async (postId, token) => {
  const out = { likes: 0, comments: 0, shares: 0, reach: 0 };
  const data = await graphTry(postId, {
    fields: 'shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)', access_token: token,
  });
  if (data) {
    out.likes = num(data.reactions?.summary?.total_count);
    out.comments = num(data.comments?.summary?.total_count);
    out.shares = num(data.shares?.count);
  }
  const ins = await graphTry(`${postId}/insights`, { metric: 'post_total_media_view_unique', access_token: token }).catch(() => null);
  out.reach = num(ins?.data?.[0]?.values?.[0]?.value);
  return out;
};

const igMediaMetrics = async (mediaId, token) => {
  const out = { likes: 0, comments: 0, shares: 0, reach: 0 };
  const data = await graphTry(mediaId, { fields: 'like_count,comments_count', access_token: token });
  if (data) { out.likes = num(data.like_count); out.comments = num(data.comments_count); }
  const ins = await graphTry(`${mediaId}/insights`, { metric: 'reach,shares', access_token: token }).catch(() => null);
  for (const m of ins?.data || []) {
    if (m.name === 'reach') out.reach = num(m.values?.[0]?.value ?? m.total_value?.value);
    if (m.name === 'shares') out.shares = num(m.values?.[0]?.value ?? m.total_value?.value);
  }
  return out;
};

/**
 * Real metrics for the user's published posts in a date range.
 * Cached for 30 minutes per post so opening Analytics repeatedly stays cheap.
 */
const topPosts = async (userId, startDate, endDate, limit = 30) => {
  const posts = await Post.find({
    userId, status: 'published', publishedAt: { $gte: new Date(startDate), $lte: new Date(endDate) },
  }).sort({ publishedAt: -1 }).limit(limit).lean();
  if (!posts.length) return [];

  const accounts = await SocialAccount.find({ userId }).lean();
  const byAccountId = (id) => accounts.find((a) => a.accountId === id || a.id === id);

  // YouTube: batch all video ids per channel
  const ytIds = {};
  for (const p of posts) for (const r of p.platformResults || []) {
    if (r.platform === 'youtube' && r.status === 'published' && r.platformPostId) {
      const acc = byAccountId(r.accountId);
      if (acc) (ytIds[acc.id] = ytIds[acc.id] || new Set()).add(r.platformPostId);
    }
  }
  const ytStats = {};
  for (const [accId, ids] of Object.entries(ytIds)) {
    try {
      const acc = accounts.find((a) => a.id === accId);
      const list = [...ids];
      const key = `ins:yt:${accId}:${cache.hash(list)}`;
      const items = await cache.wrap(key, 1800, async () => {
        const yt = await youtubeClient(acc);
        const all = [];
        for (let i = 0; i < list.length; i += 50) {
          const res = await yt.videos.list({ part: ['statistics'], id: list.slice(i, i + 50) });
          all.push(...(res.data.items || []));
        }
        return all;
      });
      for (const v of items) ytStats[v.id] = v.statistics || {};
    } catch (e) { logger.error('Top posts: YouTube stats failed', e.message); }
  }

  const result = [];
  for (const p of posts) {
    const total = { likes: 0, comments: 0, shares: 0, reach: 0 };
    let measured = false;
    for (const r of p.platformResults || []) {
      if (r.status !== 'published') continue;
      const acc = byAccountId(r.accountId);
      try {
        if (r.platform === 'youtube' && ytStats[r.platformPostId]) {
          const s = ytStats[r.platformPostId];
          total.likes += num(s.likeCount); total.comments += num(s.commentCount); total.reach += num(s.viewCount); measured = true;
        } else if (r.platform === 'facebook' && acc) {
          const pages = facebookPages(acc);
          const targets = (r.pages || []).filter((pg) => pg.postId && pg.status !== 'failed');
          for (const pg of (targets.length ? targets : [{ pageId: String(r.platformPostId || '').split('_')[0], postId: r.platformPostId }])) {
            const token = pages.find((x) => x.pageId === pg.pageId)?.token;
            if (!token || !pg.postId) continue;
            const m = await cache.wrap(`ins:fb:${pg.postId}`, 1800, () => fbPostMetrics(pg.postId, token));
            total.likes += m.likes; total.comments += m.comments; total.shares += m.shares; total.reach += m.reach; measured = true;
          }
        } else if (r.platform === 'instagram' && acc && r.platformPostId) {
          const { token } = instagramAuth(acc);
          if (token) {
            const m = await cache.wrap(`ins:ig:${r.platformPostId}`, 1800, () => igMediaMetrics(r.platformPostId, token));
            total.likes += m.likes; total.comments += m.comments; total.shares += m.shares; total.reach += m.reach; measured = true;
          }
        }
      } catch (e) { /* one platform failing must not hide the others */ }
    }
    const engagement = total.likes + total.comments + total.shares;
    result.push({
      id: p.id,
      content: (p.youtubeTitle || p.content || '').length > 80 ? `${(p.youtubeTitle || p.content).slice(0, 80)}…` : (p.youtubeTitle || p.content || ''),
      platforms: p.platforms,
      publishedAt: p.publishedAt,
      ...total,
      engagement,
      measured,
      engagementRate: total.reach > 0 ? Number(((engagement / total.reach) * 100).toFixed(2)) : null,
    });
  }
  result.sort((a, b) => b.engagement - a.engagement || new Date(b.publishedAt) - new Date(a.publishedAt));
  return result;
};

module.exports = { syncAccount, syncUser, syncIfStale, isSyncing, topPosts, SUPPORTED };

// routes/inbox.js — 🆕 REAL inbox (comments from Facebook Pages, Instagram, YouTube)
// Messages are filled by services/inboxService.js — on "Sync", when the inbox is opened
// and data is older than 10 minutes, and every 10 minutes from server.js.

const express = require('express');
const Message = require('../models/Message');
const SocialAccount = require('../models/SocialAccount');
const authMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');
const inbox = require('../services/inboxService');

const router = express.Router();

// Only real messages (old demo messages were generated and have no `source`)
const REAL = { source: 'api' };

const accountStatuses = async (userId) => {
  const accounts = await SocialAccount.find({ userId, isActive: true })
    .select('id platform accountName profilePicture inboxSync').lean();
  return accounts.map((a) => ({
    id: a.id,
    platform: a.platform,
    accountName: a.accountName,
    status: a.inboxSync?.status || (inbox.SUPPORTED.includes(a.platform) ? 'pending' : 'unsupported'),
    message: a.inboxSync?.message || '',
    syncedAt: a.inboxSync?.syncedAt || null,
  }));
};

// Kick off a background sync when the newest inbox sync is older than 10 minutes
const syncIfStale = async (userId) => {
  if (inbox.isSyncing(userId)) return true;
  const accounts = await SocialAccount.find({ userId, isActive: true, platform: { $in: inbox.SUPPORTED } }, 'inboxSync').lean();
  if (!accounts.length) return false;
  const stale = accounts.some((a) => !a.inboxSync?.syncedAt || Date.now() - new Date(a.inboxSync.syncedAt).getTime() > 10 * 60e3);
  if (stale) inbox.syncUser(userId).catch((e) => logger.error('Background inbox sync failed', e));
  return stale;
};

// GET /api/inbox
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { platform, type, isRead, page = 1 } = req.query;
    const userId = req.user.id;
    const syncing = await syncIfStale(userId).catch(() => false);

    const query = { userId, ...REAL };
    if (platform) query.platform = platform;
    if (type) query.type = type;
    if (isRead !== undefined) query.isRead = isRead === 'true';

    const skip = (Math.max(parseInt(page, 10) || 1, 1) - 1) * 30;
    const [messages, total, unreadCount, accounts] = await Promise.all([
      Message.find(query).sort({ receivedAt: -1 }).skip(skip).limit(30).select('-_id -__v').lean(),
      Message.countDocuments(query),
      Message.countDocuments({ userId, ...REAL, isRead: false }),
      accountStatuses(userId),
    ]);

    const byId = Object.fromEntries(accounts.map((a) => [a.id, a]));
    const allAccounts = await SocialAccount.find({ userId }).select('id accountName platform profilePicture').lean();
    const accInfo = Object.fromEntries(allAccounts.map((a) => [a.id, a]));

    res.json({
      messages: messages.map((m) => ({
        ...m,
        account: accInfo[m.accountId]
          ? { id: m.accountId, accountName: m.pageName || accInfo[m.accountId].accountName, platform: accInfo[m.accountId].platform, profilePicture: accInfo[m.accountId].profilePicture }
          : (byId[m.accountId] ? { id: m.accountId, accountName: byId[m.accountId].accountName, platform: byId[m.accountId].platform } : null),
      })),
      total,
      page: parseInt(page, 10) || 1,
      unreadCount,
      accounts,
      syncing: Boolean(syncing) || inbox.isSyncing(userId),
    });
  } catch (error) {
    logger.error('Failed to get inbox', error);
    res.status(500).json({ detail: 'Failed to get inbox' });
  }
});

// GET /api/inbox/unread-count
router.get('/unread-count', authMiddleware, async (req, res) => {
  try {
    const match = { userId: req.user.id, ...REAL, isRead: false };
    const total = await Message.countDocuments(match);
    const byPlatform = await Message.aggregate([{ $match: match }, { $group: { _id: '$platform', count: { $sum: 1 } } }]);
    const byPlatformObj = {};
    byPlatform.forEach((item) => { byPlatformObj[item._id] = item.count; });
    res.json({ total, byPlatform: byPlatformObj });
  } catch (error) {
    logger.error('Failed to get unread count', error);
    res.status(500).json({ detail: 'Failed to get unread count' });
  }
});

// PUT /api/inbox/read-all  (must stay above /:messageId routes)
router.put('/read-all', authMiddleware, async (req, res) => {
  try {
    const query = { userId: req.user.id, ...REAL, isRead: false };
    if (req.query.platform) query.platform = req.query.platform;
    const result = await Message.updateMany(query, { isRead: true });
    res.json({ message: `Marked ${result.modifiedCount} messages as read` });
  } catch (error) {
    logger.error('Failed to mark all as read', error);
    res.status(500).json({ detail: 'Failed to mark all as read' });
  }
});

// PUT /api/inbox/:messageId/read
router.put('/:messageId/read', authMiddleware, async (req, res) => {
  try {
    const result = await Message.updateOne({ id: req.params.messageId, userId: req.user.id }, { isRead: true });
    if (result.matchedCount === 0) return res.status(404).json({ detail: 'Message not found' });
    res.json({ message: 'Marked as read' });
  } catch (error) {
    logger.error('Failed to mark as read', error);
    res.status(500).json({ detail: 'Failed to mark as read' });
  }
});

// POST /api/inbox/:messageId/reply — posts the reply on Facebook / Instagram / YouTube
router.post('/:messageId/reply', authMiddleware, async (req, res) => {
  try {
    const content = String(req.body?.content || '').trim();
    if (!content) return res.status(400).json({ detail: 'Write a reply first' });
    if (content.length > 2000) return res.status(400).json({ detail: 'Reply is too long (max 2000 characters)' });

    const message = await Message.findOne({ id: req.params.messageId, userId: req.user.id });
    if (!message) return res.status(404).json({ detail: 'Message not found' });
    if (message.source !== 'api') return res.status(400).json({ detail: 'This is an old demo message — it cannot be replied to.' });

    try {
      await inbox.reply(message, content);
    } catch (err) {
      const status = err.kind === 'permission' || err.kind === 'token' ? 403 : err.kind === 'rate_limit' ? 429 : 502;
      logger.error(`Reply failed on ${message.platform}`, err.message);
      return res.status(status).json({ detail: inbox.userMessage(message.platform, err) });
    }

    await Message.updateOne(
      { id: message.id },
      { isReplied: true, isRead: true, repliedAt: new Date(), replyContent: content }
    );
    logger.info('💬', `Reply posted on ${message.platform}`);
    res.json({ message: 'Reply posted' });
  } catch (error) {
    logger.error('Failed to send reply', error);
    res.status(500).json({ detail: 'Failed to send reply' });
  }
});

// POST /api/inbox/sync — fetch new comments now (waits up to ~25 s)
router.post('/sync', authMiddleware, async (req, res) => {
  try {
    const job = inbox.syncUser(req.user.id);
    const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 25000));
    const results = await Promise.race([job, timeout]);
    if (!results) return res.json({ synced: 0, newMessages: 0, running: true, message: 'Still syncing — new comments will appear shortly.' });
    res.json({
      synced: results.filter((r) => r.status === 'ok').length,
      newMessages: results.reduce((s, r) => s + (r.newMessages || 0), 0),
      results,
    });
  } catch (error) {
    logger.error('Failed to sync inbox', error);
    res.status(500).json({ detail: 'Failed to sync inbox' });
  }
});

module.exports = router;

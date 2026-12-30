// services/publishActions.js — rules shared by Create post and the Scheduler
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const { publishPostToPlatforms } = require('./publishService');

/** Any of these account ids that belongs to someone else? (never publish through another user's account) */
const hasForeignAccounts = async (userId, accountIds) => {
  const ids = (Array.isArray(accountIds) ? accountIds : []).map(String);
  if (!ids.length) return false;
  return Boolean(await SocialAccount.exists({ id: { $in: ids }, userId: { $ne: userId } }));
};
const FOREIGN = 'One of the selected accounts does not belong to you. Refresh the page and pick again.';

// A publish result keeps the platform's own account id (or, for synced posts, our id): match both
const sameAccount = (result, account) => Boolean(account)
  && String(account.platform).toLowerCase() === String(result.platform).toLowerCase()
  && (result.accountId === account.id || result.accountId === account.accountId);
const accountForResult = (result, userId) => SocialAccount.findOne({
  userId, platform: result.platform, $or: [{ id: result.accountId }, { accountId: result.accountId }],
});

/** Accounts where this post is not live yet, so publishing again never makes a second copy */
const notLiveYet = (post, accounts) => accounts.filter((a) =>
  !(post.platformResults || []).some((r) => r.status === 'published' && r.platformPostId && sameAccount(r, a)));

const stamp = (results) => { const now = new Date(); return (results || []).map((r) => ({ ...r, attemptedAt: r.attemptedAt || now })); };

/** POST /:postId/retry-failed */
const retryFailed = (getAccountsForPublish) => async (req, res) => {
  try {
    const owned = { id: req.params.postId, userId: req.user.id };
    const before = await Post.findOne(owned);
    if (!before) return res.status(404).json({ detail: 'Post not found' });
    const failed = (before.platformResults || []).filter((r) => r.status === 'failed');
    if (!failed.length) return res.status(400).json({ detail: 'No failed platforms to retry' });

    const post = await Post.findOneAndUpdate({ ...owned, status: { $ne: 'publishing' } }, { $set: { status: 'publishing', updatedAt: new Date() } }, { new: true });
    if (!post) return res.status(409).json({ detail: 'This post is already being published.' });

    const old = (post.toObject().platformResults || []);
    try {
      const accounts = (await getAccountsForPublish(post.accountIds || [], post.selectedPages || {}, req.user.id))
        .filter((a) => failed.some((r) => sameAccount(r, a)));
      if (!accounts.length) {
        await Post.updateOne(owned, { status: 'failed' });
        return res.status(400).json({ detail: 'The account for this post is no longer connected. Reconnect it first.' });
      }
      const result = await publishPostToPlatforms(post, accounts);
      const fresh = stamp(result.platformResults);
      const merged = old.map((r) => fresh.find((f) => f.platform === r.platform && accounts.some((a) => sameAccount(f, a) && sameAccount(r, a))) || r);
      const status = merged.some((r) => r.status === 'failed') ? 'failed' : 'published';
      await Post.updateOne(owned, { status, platformResults: merged, publishedAt: new Date() });
      return res.json({ message: 'Retry complete', status, platformResults: merged });
    } catch (e) {
      await Post.updateOne(owned, { status: 'failed' });
      return res.status(500).json({ detail: 'Retry failed' });
    }
  } catch (error) { return res.status(500).json({ detail: 'Failed to retry post' }); }
};

module.exports = { hasForeignAccounts, FOREIGN, sameAccount, accountForResult, notLiveYet, retryFailed };

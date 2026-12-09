// services/publishGuard.js — 🆕 stops the same post being published 2–3 times
// ─────────────────────────────────────────────────────────────────────────────
// Why posts went out more than once:
//   1. Editing a post that was already live re-ran the publisher. Facebook, Instagram,
//      X and Snapchat have no "edit" here, so every save made a NEW post.
//   2. "Publish" had no lock: a double click, or clicking Publish while the scheduler
//      picked the same post, published it twice.
//   3. Publishing a video can take minutes. The browser/nginx gives up first, the user
//      sees an error, clicks again → a second post is created and published.
//
// The guards:
//   • findRecentDuplicate  → same form submit (clientRequestId) or same content + accounts
//                            in the last 10 minutes = return the existing post, don't publish again
//   • claimForPublish      → atomic "draft/scheduled/failed → publishing"; a second click gets 409
//   • accountsStillToPublish → on edit, only accounts with no live post yet are published;
//                            YouTube (the only platform with edit mode) is updated in place
// ─────────────────────────────────────────────────────────────────────────────
const Post = require('../models/Post');

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
const EDITABLE_PLATFORMS = ['youtube']; // publisher updates the existing video instead of posting again

const sameSet = (a = [], b = []) => {
  const x = [...a].map(String).sort();
  const y = [...b].map(String).sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

/** Returns an existing post if this create request is a repeat, else null. */
const findRecentDuplicate = async ({ userId, clientRequestId, content, accountIds = [], mediaUrls = [], status }) => {
  if (clientRequestId) {
    // a fully failed attempt may be tried again; anything else is the same post
    const sameRequest = await Post.findOne({ userId, clientRequestId, status: { $ne: 'failed' } });
    if (sameRequest) return sameRequest;
  }
  if (status === 'draft') return null; // saving drafts twice is harmless

  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS);
  const recent = await Post.find({
    userId,
    content,
    createdAt: { $gte: since },
    status: { $in: ['publishing', 'published', 'scheduled'] },
  }).limit(5);

  return recent.find((p) => sameSet(p.accountIds, accountIds) && sameSet(p.mediaUrls, mediaUrls)) || null;
};

/**
 * Atomically move a post to "publishing". Returns { post } when this request may publish,
 * or { conflict: 'publishing' | 'published' } when another request already did.
 */
const claimForPublish = async (postId, userId) => {
  const post = await Post.findOneAndUpdate(
    { id: postId, userId, status: { $nin: ['publishing', 'published'] } },
    { $set: { status: 'publishing', updatedAt: new Date() } },
    { new: true },
  );
  if (post) return { post };
  const current = await Post.findOne({ id: postId, userId }).select('status');
  if (!current) return { notFound: true };
  return { conflict: current.status };
};

/**
 * On edit of a live post: keep only accounts that still need a first publish,
 * plus YouTube (edited in place). Accounts already live on Facebook/Instagram/X/Snapchat are skipped.
 */
const accountsStillToPublish = (post, accounts = []) => {
  const live = new Set(
    (post.platformResults || [])
      .filter((r) => r.status === 'published' && r.platformPostId)
      .map((r) => `${String(r.platform).toLowerCase()}:${r.accountId}`),
  );
  return accounts.filter((acc) => {
    const platform = String(acc.platform).toLowerCase();
    if (EDITABLE_PLATFORMS.includes(platform)) return true;
    return !live.has(`${platform}:${acc.accountId}`);
  });
};

/** Merge new results over old ones (same platform + account), keeping untouched live results. */
const mergeResults = (oldResults = [], newResults = []) => {
  const key = (r) => `${String(r.platform).toLowerCase()}:${r.accountId}`;
  const byKey = new Map(oldResults.map((r) => [key(r), r.toObject ? r.toObject() : r]));
  newResults.forEach((r) => byKey.set(key(r), r));
  return [...byKey.values()];
};

module.exports = { findRecentDuplicate, claimForPublish, accountsStillToPublish, mergeResults, EDITABLE_PLATFORMS };

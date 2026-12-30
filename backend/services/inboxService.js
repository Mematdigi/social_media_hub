// services/inboxService.js — 🆕 REAL inbox: comments from Facebook Pages, Instagram and YouTube
//
// Sync: reads comments on the account's recent posts / videos and stores them as Messages
//       (one per comment, keyed by the platform's comment id, so re-syncing never duplicates).
// Reply: posts the reply on the platform itself, then marks the message as replied.
//
// Permissions needed (users must reconnect after you add them):
//   Facebook Page:  pages_read_engagement, pages_read_user_content (read)  +  pages_manage_engagement (reply)
//   Instagram:      instagram_basic, instagram_manage_comments (read + reply)
//   YouTube:        youtube.readonly (read)  +  youtube.force-ssl (reply)
//
// Direct messages (Messenger / Instagram Direct) are not included — they need extra
// Meta permissions and App Review (pages_messaging, instagram_manage_messages).

const { v4: uuidv4 } = require('uuid');
const Message = require('../models/Message');
const SocialAccount = require('../models/SocialAccount');
const logger = require('../utils/logger');
const {
  graphGet, graphPost, facebookPages, instagramAuth, youtubeClient, classifyGoogleError, userMessage, PlatformError,
} = require('./platformClients');

const SUPPORTED = ['facebook', 'instagram', 'youtube'];
const POSTS_PER_SYNC = 15;          // recent posts / videos checked per account
const COMMENTS_PER_POST = 50;
const MAX_AGE_DAYS = 60;            // ignore comments older than this
const MARK_READ_AFTER_DAYS = 3;     // first sync: older comments arrive already "read"

const clip = (s, n) => { const v = String(s || '').replace(/\s+/g, ' ').trim(); return v.length > n ? `${v.slice(0, n - 1)}…` : v; };
const tooOld = (iso) => Date.now() - new Date(iso).getTime() > MAX_AGE_DAYS * 864e5;

// ═════════════════════════════════════════════════════════════
// Fetchers → normalised comments
//   { externalId, platform, senderName, senderHandle, senderAvatar, content, receivedAt,
//     postId, postPreview, permalink, pageId, pageName, isReplied }
// ═════════════════════════════════════════════════════════════
const fetchFacebook = async (account) => {
  const pages = facebookPages(account);
  if (!pages.length) throw new PlatformError('No Facebook Pages connected', 'permission');
  const out = [];
  for (const page of pages) {
    const res = await graphGet(`${page.pageId}/published_posts`, {
      fields: [
        'id', 'message', 'permalink_url', 'created_time',
        `comments.order(reverse_chronological).limit(${COMMENTS_PER_POST}){id,message,created_time,permalink_url,from{id,name,picture},comments.limit(10){from{id}}}`,
      ].join(','),
      limit: POSTS_PER_SYNC,
      access_token: page.token,
    });
    for (const post of res.data || []) {
      for (const c of post.comments?.data || []) {
        if (!c.message || tooOld(c.created_time)) continue;
        if (c.from?.id === page.pageId) continue; // the Page's own comment
        out.push({
          externalId: c.id,
          platform: 'facebook',
          senderName: c.from?.name || 'Facebook user',
          senderHandle: c.from?.id ? `fb:${c.from.id}` : '',
          senderAvatar: c.from?.picture?.data?.url || '',
          content: c.message,
          receivedAt: new Date(c.created_time),
          postId: post.id,
          postPreview: clip(post.message, 140) || 'Your post',
          permalink: c.permalink_url || post.permalink_url || null,
          pageId: page.pageId,
          pageName: page.pageName,
          isReplied: (c.comments?.data || []).some((r) => r.from?.id === page.pageId),
        });
      }
    }
  }
  return out;
};

const fetchInstagram = async (account) => {
  const { igId, token } = instagramAuth(account);
  if (!igId || !token) throw new PlatformError('Instagram is not linked to a Facebook Page', 'permission');
  const res = await graphGet(`${igId}/media`, {
    fields: [
      'id', 'caption', 'permalink', 'timestamp', 'media_type', 'thumbnail_url', 'media_url',
      `comments.limit(${COMMENTS_PER_POST}){id,text,timestamp,username,from{id,username},replies.limit(10){from{id},username}}`,
    ].join(','),
    limit: POSTS_PER_SYNC,
    access_token: token,
  });
  const out = [];
  for (const media of res.data || []) {
    for (const c of media.comments?.data || []) {
      if (!c.text || tooOld(c.timestamp)) continue;
      if (c.from?.id === igId) continue; // our own comment
      const username = c.username || c.from?.username || 'instagram_user';
      out.push({
        externalId: c.id,
        platform: 'instagram',
        senderName: username,
        senderHandle: `@${username}`,
        senderAvatar: '',
        content: c.text,
        receivedAt: new Date(c.timestamp),
        postId: media.id,
        postPreview: clip(media.caption, 140) || 'Your post',
        permalink: media.permalink || null,
        isReplied: (c.replies?.data || []).some((r) => r.from?.id === igId || (r.username && r.username === account.accountName)),
      });
    }
  }
  return out;
};

const fetchYouTube = async (account) => {
  try {
    const yt = await youtubeClient(account);
    const res = await yt.commentThreads.list({
      part: ['snippet', 'replies'],
      allThreadsRelatedToChannelId: account.accountId,
      maxResults: 100,
      order: 'time',
      textFormat: 'plainText',
    });
    const out = [];
    for (const th of res.data.items || []) {
      const top = th.snippet?.topLevelComment;
      const s = top?.snippet || {};
      if (!top?.id || !s.textDisplay || tooOld(s.publishedAt)) continue;
      if (s.authorChannelId?.value === account.accountId) continue; // channel's own comment
      const videoId = th.snippet?.videoId || s.videoId;
      out.push({
        externalId: top.id,
        platform: 'youtube',
        senderName: s.authorDisplayName || 'YouTube user',
        senderHandle: s.authorDisplayName?.startsWith('@') ? s.authorDisplayName : '',
        senderAvatar: s.authorProfileImageUrl || '',
        content: s.textOriginal || s.textDisplay,
        receivedAt: new Date(s.publishedAt),
        postId: videoId || null,
        postPreview: 'Comment on your video',
        permalink: videoId ? `https://www.youtube.com/watch?v=${videoId}&lc=${top.id}` : null,
        threadId: th.id,
        isReplied: (th.replies?.comments || []).some((r) => r.snippet?.authorChannelId?.value === account.accountId),
      });
    }
    return out;
  } catch (err) {
    throw classifyGoogleError(err);
  }
};

const FETCHERS = { facebook: fetchFacebook, instagram: fetchInstagram, youtube: fetchYouTube };

// ═════════════════════════════════════════════════════════════
// Sync
// ═════════════════════════════════════════════════════════════
const setStatus = (account, status, message = '') => SocialAccount.updateOne(
  { id: account.id },
  { $set: { inboxSync: { status, message, syncedAt: new Date() } } }
);

const syncAccount = async (account) => {
  const platform = String(account.platform || '').toLowerCase();
  if (!FETCHERS[platform]) {
    await setStatus(account, 'unsupported', 'Inbox for this platform is not available yet.');
    return { accountId: account.id, platform, status: 'unsupported', newMessages: 0 };
  }
  try {
    const firstSync = !account.inboxSync?.syncedAt;
    const comments = await FETCHERS[platform](account);
    let newMessages = 0;

    for (const c of comments) {
      const isOld = Date.now() - c.receivedAt.getTime() > MARK_READ_AFTER_DAYS * 864e5;
      const res = await Message.updateOne(
        { userId: account.userId, externalId: c.externalId, platform: c.platform },
        {
          $setOnInsert: {
            id: uuidv4(),
            accountId: account.id,
            type: 'comment',
            isRead: firstSync && isOld,
            receivedAt: c.receivedAt,
          },
          $set: {
            source: 'api', // also repairs comments saved before this field existed
            senderName: c.senderName,
            senderHandle: c.senderHandle,
            senderAvatar: c.senderAvatar,
            content: c.content,
            postId: c.postId,
            postPreview: c.postPreview,
            permalink: c.permalink,
            pageId: c.pageId || null,
            pageName: c.pageName || null,
            threadId: c.threadId || null,
            // replied on the platform directly → show it as replied here too
            ...(c.isReplied && { isReplied: true }),
          },
        },
        { upsert: true }
      ).catch((e) => { if (e.code === 11000) return {}; throw e; }); // old index still there: see scripts/migrate-inbox-index.js
      if (res.upsertedCount) newMessages += 1;
    }

    await setStatus(account, 'ok');
    return { accountId: account.id, platform, status: 'ok', newMessages };
  } catch (err) {
    const e = err instanceof PlatformError ? err : new PlatformError(err.message);
    const status = e.kind === 'token' || e.kind === 'permission' ? 'needs_permission' : 'error';
    logger.error(`Inbox sync failed (${platform} ${account.accountName})`, e.message);
    await setStatus(account, status, userMessage(platform, e));
    return { accountId: account.id, platform, status, message: userMessage(platform, e), newMessages: 0 };
  }
};

const running = new Map();
const syncUser = (userId) => {
  if (running.has(userId)) return running.get(userId);
  const job = (async () => {
    const accounts = await SocialAccount.find({ userId, isActive: true, platform: { $in: SUPPORTED } });
    const results = [];
    for (const a of accounts) results.push(await syncAccount(a));
    return results;
  })().finally(() => running.delete(userId));
  running.set(userId, job);
  return job;
};

// ═════════════════════════════════════════════════════════════
// Reply on the platform
// ═════════════════════════════════════════════════════════════
const reply = async (message, text) => {
  const account = await SocialAccount.findOne({ id: message.accountId, userId: message.userId });
  if (!account) throw new PlatformError('The account for this message is no longer connected', 'permission');
  const platform = message.platform;

  if (platform === 'facebook') {
    const page = facebookPages(account).find((p) => p.pageId === message.pageId) || facebookPages(account)[0];
    if (!page) throw new PlatformError('Facebook Page token missing', 'permission');
    const res = await graphPost(`${message.externalId}/comments`, { message: text, access_token: page.token });
    return { replyId: res.id };
  }
  if (platform === 'instagram') {
    const { token } = instagramAuth(account);
    const res = await graphPost(`${message.externalId}/replies`, { message: text, access_token: token });
    return { replyId: res.id };
  }
  if (platform === 'youtube') {
    try {
      const yt = await youtubeClient(account);
      const res = await yt.comments.insert({
        part: ['snippet'],
        requestBody: { snippet: { parentId: message.externalId, textOriginal: text } },
      });
      return { replyId: res.data.id };
    } catch (err) {
      throw classifyGoogleError(err);
    }
  }
  throw new PlatformError(`Replying on ${platform} is not supported yet`, 'unsupported');
};

module.exports = { syncAccount, syncUser, reply, userMessage, SUPPORTED, isSyncing: (u) => running.has(u) };

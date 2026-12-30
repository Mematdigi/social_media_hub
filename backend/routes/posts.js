const express = require('express');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const authMiddleware = require('../middleware/auth');
const logger = require('../utils/logger');
const { publishPostToPlatforms } = require('../services/publishService');
const { findRecentDuplicate, claimForPublish, accountsStillToPublish, mergeResults } = require('../services/publishGuard'); // 🆕 no double posts
const { encrypt, decrypt } = require('../utils/encryption');
const axios = require('axios');
const { hasForeignAccounts, FOREIGN, accountForResult, sameAccount, notLiveYet, retryFailed } = require('../services/publishActions');
const { searchRegex: toRegex, paging } = require('../utils/query');
const cache = require('../services/cacheService'); // 🆕 Redis/memory cache for live platform reads
const aiUsage = require('../services/aiUsageService'); // 🆕 links AI cost (text, images, video) to the post
// 🆕 Cached YouTube list calls (search.list alone costs 100 quota units)
const ytList = (youtube, accountId, resource, args) =>
  cache.wrap(`yt:${accountId}:${resource}:${cache.hash(args)}`, cache.feedTtl(), async () => ({ data: (await youtube[resource].list(args)).data }));
const {
  getMediaDeleteAt,
  hasLocalMedia,
  getDefaultRetentionDays,
  getIntervalMinutes,
  isDryRun,
} = require('../services/mediaCleanupService');

const router = express.Router();
const User = require('../models/User');

// Uploads: see services/uploadService.js
const uploads = require('../services/uploadService');
router.post('/upload', authMiddleware, uploads.single);
router.post('/upload-chunk', authMiddleware, uploads.chunk);
router.delete('/upload-chunk/:fileId', authMiddleware, uploads.cancel);

// ════════════════════════════════════════════════════════════
// Helper Functions
// ════════════════════════════════════════════════════════════

const formatPost = (post, accounts = [], publisherInfo = null) => ({
  id: post.id,
  userId: post.userId,
  content: post.content,
  mediaUrls: post.mediaUrls || [],
  mediaFormats: post.mediaFormats || {},
  selectedPages: post.selectedPages || {}, // <--- ADD THIS LINE HERE
  accountIds: post.accountIds || [],
  platforms: post.platforms || [],
  status: post.status,
  scheduledAt: post.scheduledAt?.toISOString() || null,
  publishedAt: post.publishedAt?.toISOString() || null,
  platformResults: (post.platformResults || []).map(r => ({
    platform:       r.platform,
    accountId:      r.accountId,
    platformPostId: r.platformPostId || null,
    status:         r.status,
    error:          r.error || null,
    publishedAt:    r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
    pages: (r.pages || []).map(p => ({
      pageId:   p.pageId,
      pageName: p.pageName,
      postId:   p.postId || null,
      status:   p.status,
      error:    p.error || null
    }))
  })),
  // Safe date conversion handling if Mongo returns raw ISO strings on lean/aggregate operations
  createdAt: post.createdAt?.toISOString ? post.createdAt.toISOString() : post.createdAt,
  updatedAt: post.updatedAt?.toISOString ? post.updatedAt.toISOString() : post.updatedAt,
  accounts,

  // ─── 🆕 YOUTUBE METADATA PASSTHROUGH ───────────────────────────
  // This guarantees these properties survive formatting filtering!
  youtubeTitle:       post.youtubeTitle || '',
  youtubeTags:        Array.isArray(post.youtubeTags) ? post.youtubeTags : [],
  youtubeCategory:    post.youtubeCategory || '22',
  youtubePrivacy:     post.youtubePrivacy || 'public',
  youtubeMadeForKids: post.youtubeMadeForKids || false,
  youtubeThumbnail:   post.youtubeThumbnail || null,

  // ─── 🆕 PUBLISHER + SERVER MEDIA RETENTION ─────────────────────
  publisherInfo,
  hasLocalMedia:          hasLocalMedia(post),
  mediaRetentionDays:     post.mediaRetentionDays ?? null,
  mediaDeleteOn:          post.mediaDeleteOn ? new Date(post.mediaDeleteOn).toISOString() : null,
  mediaScheduledDeleteAt: getMediaDeleteAt(post)?.toISOString() || null,
  mediaDeleted:           Boolean(post.mediaDeleted),
  mediaDeletedAt:         post.mediaDeletedAt ? new Date(post.mediaDeletedAt).toISOString() : null,
});

// Validates mediaRetentionDays / mediaDeleteOn from a request body.
// Only returns the keys that were sent, so missing keys leave the post unchanged.
const parseMediaRetention = (body = {}, { scheduledAt = null, requireFuture = false } = {}) => {
  const out = {};

  if (body.mediaRetentionDays !== undefined) {
    if (body.mediaRetentionDays === null || body.mediaRetentionDays === '') {
      out.mediaRetentionDays = null;
    } else {
      const days = Number(body.mediaRetentionDays);
      if (!Number.isFinite(days) || days < 0 || days > 3650) {
        throw new Error('Media retention must be between 0 and 3650 days');
      }
      out.mediaRetentionDays = days;
    }
  }

  if (body.mediaDeleteOn !== undefined) {
    if (!body.mediaDeleteOn) {
      out.mediaDeleteOn = null;
    } else {
      const date = new Date(body.mediaDeleteOn);
      if (isNaN(date.getTime())) throw new Error('Invalid media delete date');
      if (requireFuture && date.getTime() <= Date.now()) {
        throw new Error('Media delete date must be in the future');
      }
      if (scheduledAt && date.getTime() <= new Date(scheduledAt).getTime()) {
        throw new Error('Media delete date must be after the scheduled publish time');
      }
      out.mediaDeleteOn = date;
    }
  }

  return out;
};

// userId is required: only this user's own accounts are ever used
const getAccountsForPublish = async (accountIds, selectedPageIds = {}, userId) => {
  const accounts = [];
  
  const safeSelectedPages = selectedPageIds instanceof Map 
    ? Object.fromEntries(selectedPageIds) 
    : (selectedPageIds?.toObject ? selectedPageIds.toObject() : selectedPageIds);

  for (const accId of accountIds) {
    // 🔥 THE FIX: Removed the "db." prefix here. It is now just SocialAccount.findOne
    const acc = await SocialAccount.findOne({ id: accId, userId: String(userId) }).select('-_id -__v');
    if (!acc) continue;
    
    let accObj = acc.toObject ? acc.toObject() : acc;
    
    if (accObj.platform === 'facebook' && accObj.pages?.length) {
      const chosenIds = safeSelectedPages[accId] || [];
      accObj.pages = accObj.pages.map(p => ({ 
        ...p, 
        isSelected: chosenIds.includes(p.pageId) 
      }));
    } else if (accObj.pages?.length) {
      accObj.pages = accObj.pages.map(p => ({ ...p, isSelected: true }));
    }
    
    accounts.push(accObj);
  }
  
  accounts.sort((a, b) => {
    if (a.platform === 'twitter' && b.platform !== 'twitter') return 1;
    if (a.platform !== 'twitter' && b.platform === 'twitter') return -1;
    return 0;
  });

  return accounts;
};

const safeAccount = (acc) => ({
  id: acc.id,
  accountId: acc.accountId,
  accountName: acc.accountName,
  profilePicture: acc.profilePicture,
  platform: acc.platform,
  pages: (acc.pages || []).map(p => ({
    pageId:     p.pageId,
    pageName:   p.pageName,
    category:   p.category,
    isSelected: p.isSelected
  }))
});

const getPageTokenForPost = (account, platformPostId) => {
  const pageId = platformPostId?.split('_')[0];
  if (!pageId) return null;
  const page = (account.pages || []).find(p => p.pageId === pageId);
  if (!page?.pageAccessToken) return null;
  return decrypt(page.pageAccessToken);
};


const withAttemptTimestamp = (platformResults = []) => {
  const now = new Date();
  return platformResults.map(r => ({ ...r, attemptedAt: r.attemptedAt || now }));
};

// GET /api/posts - Get All Posts (Ultra-Fast 2-Pass Paginated)
// ════════════════════════════════════════════════════════════
router.get('/', authMiddleware, async (req, res) => {
  try {
    const skipLive = req.query.skipLive === 'true';
    
    // ── 1. Build Query & Pagination ──
    const query = { userId: req.user.id };
    const conditions = [];

    if (req.query.status && req.query.status !== 'all') query.status = req.query.status;
    if (req.query.platform && req.query.platform !== 'all') query.platforms = req.query.platform;
    if (req.query.channel && req.query.channel !== 'all') {
      conditions.push({ $or: [{ accountIds: req.query.channel }, { 'platformResults.pageId': req.query.channel }, { 'platformResults.accountId': req.query.channel }] });
    }
    if (req.query.search && req.query.search.trim() !== '') {
      const searchRegex = toRegex(req.query.search);
      conditions.push({ $or: [{ content: searchRegex }, { youtubeTitle: searchRegex }, { 'platformResults.pageName': searchRegex }] });
    }
    if (conditions.length > 0) query.$and = conditions;

    const { page, limit } = paging(req.query);
    const skip  = (page - 1) * limit;

    const allAccounts = await SocialAccount.find({ userId: req.user.id, isActive: true });
    const currentUser = await User.findOne({ id: req.user.id }).select('name email');
    const publisherInfo = { name: currentUser?.name || req.user.name, email: currentUser?.email || req.user.email };

    // 🚀 PASS 1: FAST LOCAL FETCH (Skip Live) 
    if (skipLive) {
      const totalPosts = await Post.countDocuments(query);
      const paginatedPosts = await Post.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-_id -__v');
      
      const fastResult = [];
      for (const post of paginatedPosts) {
        const accounts = [];
        for (const accId of post.accountIds || []) {
          const acc = allAccounts.find(a => a.id === accId);
          if (acc) accounts.push(safeAccount(acc));
        }
        fastResult.push({ ...formatPost(post, accounts, publisherInfo), platformResults: post.platformResults || [] });
      }
      
      // Return instantly in the exact shape React wants
      return res.json({ posts: fastResult, pagination: { total: totalPosts, page, limit, totalPages: Math.ceil(totalPosts / limit) } });
    }

    // 🤫 PASS 2: SILENT LIVE FETCH
    const fbAccounts = allAccounts.filter(a => a.platform === 'facebook');
    const igAccounts = allAccounts.filter(a => a.platform === 'instagram');
    const ytAccounts = allAccounts.filter(a => a.platform === 'youtube');

    const fbPostMetaMap = {};
    const igPostMetaMap = {};
    const ytPostMetaMap = {};

    // Only run heavy social media syncing on Page 1
    if (page === 1 && !req.query.search) {
      // -- Facebook Sync --
      for (const account of fbAccounts) {
        for (const page of account.pages || []) {
          if (!page.pageAccessToken) continue;
          try {
            const fbRes = await cache.cachedGet(`https://graph.facebook.com/v19.0/${page.pageId}/feed`, {
              params: { fields: 'id,message,story,created_time,full_picture,permalink_url,likes.summary(true),comments.summary(true)', limit: 10, access_token: decrypt(page.pageAccessToken) }
            });
            for (const fbPost of fbRes.data?.data || []) {
              fbPostMetaMap[fbPost.id] = { accountId: account.id, pageId: page.pageId, pageName: page.pageName, content: fbPost.message || fbPost.story || '', mediaUrls: fbPost.full_picture ? [fbPost.full_picture] : [], createdTime: fbPost.created_time, permalinkUrl: fbPost.permalink_url, likes: fbPost.likes?.summary?.total_count || 0, comments: fbPost.comments?.summary?.total_count || 0 };
            }
          } catch (err) {}
        }
      }

      // -- Instagram Sync --
      for (const account of igAccounts) {
        const page = (account.pages || [])[0] || { pageId: null, pageName: '' }; // 🆕 Instagram Login accounts have no Page
        const igToken = page.pageAccessToken ? decrypt(page.pageAccessToken) : (account.accessToken ? decrypt(account.accessToken) : null);
        if (!igToken) continue;
        const igApi = igToken.startsWith('IG') ? 'https://graph.instagram.com' : 'https://graph.facebook.com/v19.0';
        try {
          const igRes = await cache.cachedGet(`${igApi}/${account.accountId}/media`, {
            params: { fields: 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count', limit: 10, access_token: igToken }
          });
          for (const igPost of igRes.data?.data || []) {
            igPostMetaMap[igPost.id] = { accountId: account.id, pageId: page.pageId, pageName: page.pageName, content: igPost.caption || '', mediaType: igPost.media_type || 'IMAGE', mediaUrls: igPost.media_url ? [igPost.media_url] : [], thumbnailUrl: igPost.thumbnail_url, createdTime: igPost.timestamp, permalinkUrl: igPost.permalink, likes: igPost.like_count || 0, comments: igPost.comments_count || 0 };
          }
        } catch (err) {}
      }

      // -- YouTube Sync (Bypass Quota Limit!) --
      if (ytAccounts.length > 0) {
        const { google } = require('googleapis');
        for (const account of ytAccounts) {
          try {
            const oauth2Client = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
            oauth2Client.setCredentials({ access_token: decrypt(account.accessToken), refresh_token: account.refreshToken ? decrypt(account.refreshToken) : undefined });
            const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
            
            const channelRes = await ytList(youtube, account.id, 'channels', { part: 'contentDetails', mine: true });
            const uploadsPlaylistId = channelRes.data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;

            if (uploadsPlaylistId) {
              const playlistRes = await ytList(youtube, account.id, 'playlistItems', { part: 'snippet', playlistId: uploadsPlaylistId, maxResults: 10 });
              const videoIds = playlistRes.data.items.map(item => item.snippet.resourceId.videoId).filter(Boolean);

              if (videoIds.length > 0) {
                const videoRes = await ytList(youtube, account.id, 'videos', { part: 'snippet,statistics', id: videoIds.join(',') });
                for (const ytPost of videoRes.data.items || []) {
                  ytPostMetaMap[ytPost.id] = { accountId: account.id, youtubeTitle: ytPost.snippet.title, content: ytPost.snippet.description || '', mediaUrls: ytPost.snippet.thumbnails?.high?.url ? [ytPost.snippet.thumbnails.high.url] : [], mediaType: 'VIDEO', createdTime: ytPost.snippet.publishedAt, permalinkUrl: `https://www.youtube.com/watch?v=${ytPost.id}`, likes: Number(ytPost.statistics?.likeCount) || 0, comments: Number(ytPost.statistics?.commentCount) || 0, views: Number(ytPost.statistics?.viewCount) || 0 };
                }
              }
            }
          } catch (err) {}
        }
      }

      // -- Save New Live Posts to DB --
      const distinctDbIds = await Post.distinct('platformResults.platformPostId', { userId: req.user.id });
      const dbPlatformPostIds = new Set(distinctDbIds);

      const createSyncPost = async (meta, platform, postIdStr, type) => {
        if (dbPlatformPostIds.has(postIdStr)) return;
        const postTime = new Date(meta.createdTime);
        const newPost = new Post({
          id: uuidv4(), userId: req.user.id, content: meta.content, mediaUrls: meta.mediaUrls, mediaType: type, youtubeTitle: meta.youtubeTitle || null, accountIds: [meta.accountId], platforms: [platform], status: 'published', publishedAt: postTime, syncedFromPlatform: true,
          platformResults: [{ platform, accountId: meta.accountId, platformPostId: postIdStr, status: 'published', publishedAt: postTime, pages: meta.pageId ? [{ pageId: meta.pageId, pageName: meta.pageName, postId: postIdStr, status: 'published' }] : [] }],
          createdAt: postTime, updatedAt: new Date()
        });
        try { await newPost.save(); dbPlatformPostIds.add(postIdStr); } catch (err) {}
      };

      for (const [id, meta] of Object.entries(fbPostMetaMap)) if (meta.content.trim()) await createSyncPost(meta, 'facebook', id, null);
      for (const [id, meta] of Object.entries(igPostMetaMap)) if (meta.content.trim() || meta.mediaUrls.length) await createSyncPost(meta, 'instagram', id, meta.mediaType);
      for (const [id, meta] of Object.entries(ytPostMetaMap)) await createSyncPost(meta, 'youtube', id, 'VIDEO');
    }

    // ── 5. FETCH STRICTLY PAGINATED POSTS FROM DB ──
    // This is the bug fix that stops the lag! It only pulls 10 posts!
    const finalTotalPosts = await Post.countDocuments(query);
    const paginatedLivePosts = await Post.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-_id -__v');
    
    const result = [];
    for (const post of paginatedLivePosts) {
      const accounts = [];
      for (const accId of post.accountIds || []) {
        const acc = allAccounts.find(a => a.id === accId);
        if (acc) accounts.push(safeAccount(acc));
      }

      const enrichedResults = (post.platformResults || []).map(r => {
        const meta = (r.platformPostId ? fbPostMetaMap[r.platformPostId] : null) || (r.platformPostId ? igPostMetaMap[r.platformPostId] : null) || (r.platformPostId ? ytPostMetaMap[r.platformPostId] : null);
        return {
          platform: r.platform, accountId: r.accountId, platformPostId: r.platformPostId || null, status: r.status, error: r.error || null, publishedAt: r.publishedAt ? new Date(r.publishedAt).toISOString() : null,
          pageName: meta?.pageName || null, permalinkUrl: meta?.permalinkUrl || null, likes: meta?.likes ?? null, comments: meta?.comments ?? null, views: meta?.views ?? null, thumbnailUrl: meta?.thumbnailUrl || null,
          pages: (r.pages || []).map(p => ({ pageId: p.pageId, pageName: p.pageName, postId: p.postId || null, status: p.status, error: p.error || null }))
        };
      });

      result.push({ ...formatPost(post, accounts, publisherInfo), platformResults: enrichedResults });
    }

    // Return the perfectly formatted JSON object so React doesn't blank out!
    res.json({ posts: result, pagination: { total: finalTotalPosts, page, limit, totalPages: Math.ceil(finalTotalPosts / limit) } });
    
  } catch (error) {
    logger.error('Failed to get posts', error);
    res.status(500).json({ detail: 'Failed to get posts' });
  }
});

// ════════════════════════════════════════════════════════════
// GET /api/posts/settings/media - Server media retention settings
// ════════════════════════════════════════════════════════════
router.get('/settings/media', authMiddleware, (req, res) => {
  res.json({
    defaultRetentionDays: getDefaultRetentionDays(),
    cleanupIntervalMinutes: getIntervalMinutes(),
    dryRun: isDryRun(),
  });
});

// ════════════════════════════════════════════════════════════
// GET /api/posts/:postId
// ════════════════════════════════════════════════════════════
// ════════════════════════════════════════════════════════════
// ════════════════════════════════════════════════════════════
router.get('/:postId', authMiddleware, async (req, res) => {
  try {
    const post = await Post.findOne({ id: req.params.postId, userId: req.user.id })
      .select('-_id -__v');
    if (!post) return res.status(404).json({ detail: 'Post not found' });

    const accounts = [];
    for (const accId of post.accountIds || []) {
      const acc = await SocialAccount.findOne({ id: accId, userId: req.user.id })
        .select('-accessToken -refreshToken -_id -__v');
      if (acc) accounts.push(safeAccount(acc));
    }

    // 1. Get the sanitized base post configuration
    const baseFormattedPost = formatPost(post, accounts);

    // 2. Determine the correct thumbnail source
    // ✅ FALLBACK FIX: If a custom uploaded thumbnail does not exist, 
    // but the post belongs to YouTube, extract the synced cover from mediaUrls[0]!
    const isYoutubePost = post.platforms?.includes('youtube');
    const dynamicThumbnail = post.youtubeThumbnail || (isYoutubePost ? post.mediaUrls?.[0] : null);

    // 3. Explicitly blend in parameters to push to the client interface
    const finalEnrichedPost = {
      ...baseFormattedPost,
      youtubeTitle:       post.youtubeTitle || '',
      youtubeTags:        Array.isArray(post.youtubeTags) ? post.youtubeTags : [], 
      youtubeCategory:    post.youtubeCategory || '22',
      youtubePrivacy:     post.youtubePrivacy || 'public',
      youtubeMadeForKids: post.youtubeMadeForKids || false,
      youtubeThumbnail:   dynamicThumbnail // 👈 Hands the valid image path straight to the UI card template
    };

    // 4. Return the complete metadata package to the client
    res.json(finalEnrichedPost);

  } catch (error) {
    logger.error('Failed to get post', error);
    res.status(500).json({ detail: 'Failed to get post' });
  }
});
// ════════════════════════════════════════════════════════════
// POST /api/posts - Create Post
// ════════════════════════════════════════════════════════════
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      content,
      accountIds,
      mediaUrls    = [],
      mediaFormats = {},
      status       = 'draft',
      scheduledAt,
      selectedPages = {},
      // ── YouTube fields ──────────────────────────────────────
      youtubeTitle,
      youtubeTags        = [],
      youtubeCategory    = '22',
      youtubePrivacy     = 'public',
      youtubeMadeForKids = false,
      youtubeThumbnail, // 🆕 Extracted custom thumbnail URL from frontend body
      snapchatOptions,  // 🆕 Snapchat: { type: STORY | SAVED_STORY | SPOTLIGHT }
      clientRequestId,  // 🆕 one id per form submit → a repeated request never publishes twice
    } = req.body;

    // ── Validation ───────────────────────────────────────────
    if (!content || !content.trim()) {
      return res.status(400).json({ detail: 'Content is required' });
    }
    if (!accountIds || accountIds.length === 0) {
      return res.status(400).json({ detail: 'At least one account must be selected' });
    }
    if (await hasForeignAccounts(req.user.id, accountIds)) return res.status(403).json({ detail: FOREIGN });

    // 🆕 Same submit sent again (double click, or a retry after a slow video upload timed out)?
    //    Return the post we already have instead of creating and publishing a second one.
    const duplicate = await findRecentDuplicate({
      userId: req.user.id, clientRequestId, content, accountIds, mediaUrls, status,
    });
    if (duplicate) {
      logger.info('🛑', `Duplicate create blocked for user ${req.user.id} (post ${duplicate.id}, status ${duplicate.status})`);
      return res.status(200).json({ ...formatPost(duplicate, []), duplicate: true });
    }

    // ── Server media retention (optional) ────────────────────
    let mediaRetention = {};
    try {
      mediaRetention = parseMediaRetention(req.body, { scheduledAt, requireFuture: true });
    } catch (validationError) {
      return res.status(400).json({ detail: validationError.message });
    }

    // ── Resolve platforms ────────────────────────────────────
    const platforms = [];
    for (const accId of accountIds) {
      const acc = await SocialAccount.findOne({ id: accId, userId: req.user.id }).select('platform');
      if (acc) platforms.push(acc.platform);
    }

    // ── Validate YouTube-specific fields when YT is selected ─
    const hasYoutube = platforms.includes('youtube');
    if (hasYoutube && (!youtubeTitle || !youtubeTitle.trim())) {
      return res.status(400).json({ detail: 'YouTube video title is required' });
    }
    if (hasYoutube && !['public', 'unlisted', 'private'].includes(youtubePrivacy)) {
      return res.status(400).json({ detail: 'Invalid YouTube privacy value' });
    }

    // ── Determine post status ────────────────────────────────
    const postId        = uuidv4();
    const now           = new Date();
    const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;

    let postStatus = status;
    if (scheduledDate && scheduledDate > now) {
      postStatus = 'scheduled';
    } else if (status === 'published' || (scheduledDate && scheduledDate <= now)) {
      postStatus = 'publishing';
    }

    // ── Create & save post ───────────────────────────────────
    const post = new Post({
      id:           postId,
      userId:       req.user.id,
      content,
      mediaUrls,
      mediaFormats,
      accountIds,
      platforms,
      selectedPages: selectedPages, // ✨ THE FIX: I accidentally removed this earlier! This caused the scheduler to forget pages!
      status:       postStatus,
      scheduledAt:  scheduledDate,
      platformResults: [],
      createdAt:    now,
      updatedAt:    now,
      // YouTube fields — stored regardless of platform so drafts retain them
      youtubeTitle:        youtubeTitle       || null,
      youtubeTags:         Array.isArray(youtubeTags) ? youtubeTags : [],
      youtubeCategory:     youtubeCategory    || '22',
      youtubePrivacy:      youtubePrivacy     || 'public',
      youtubeMadeForKids:  Boolean(youtubeMadeForKids),
      youtubeThumbnail:    youtubeThumbnail   || null, // 🆕 Persisted safely into your Post Schema
      snapchatOptions:     snapchatOptions    || null, // 🆕 Snapchat post type
      clientRequestId:     clientRequestId    || null, // 🆕 duplicate protection
      ...mediaRetention,                               // 🆕 Server media retention settings
    });

    await post.save();
    // 🆕 Admin → AI costs: this post's AI calls (same composer draft, or its AI images/videos/thumbnail)
    aiUsage.linkPost({ userId: req.user.id, postId: post.id, draftId: aiUsage.currentDraftId(), mediaUrls: [...(post.mediaUrls || []), post.youtubeThumbnail].filter(Boolean) });

   // ── Publish immediately if status is 'publishing' ────────
    if (postStatus === 'publishing') {
      try {
        const accountsFull = await getAccountsForPublish(accountIds, selectedPages, req.user.id);
        // ✨ THE FIX: We 'await' the publisher directly so the API blocks until it finishes
        const result = await publishPostToPlatforms(post, accountsFull);
        
        post.status = result.status; // This will now be 'published' or 'failed'
        post.platformResults = withAttemptTimestamp(result.platformResults);
        post.publishedAt = new Date();

        await Post.updateOne({ id: postId }, { 
          status: post.status, 
          platformResults: post.platformResults, 
          publishedAt: post.publishedAt 
        });
      } catch (publishError) {
        logger.error(`Publish failed:`, publishError);
        post.status = 'failed';
        await Post.updateOne({ id: postId }, { status: 'failed' });
      }
    }
    
    const currentUser = await User.findOne({ id: req.user.id });
    const publisherInfo = { name: currentUser?.name || req.user.name, email: currentUser?.email || req.user.email };
    
    // The JSON response will now contain the final status instead of 'publishing'
    return res.status(201).json(formatPost(post, [], publisherInfo));
    
  } catch (error) {
    logger.error('Failed to create post', error);
    res.status(500).json({ detail: 'Failed to create post' });
  }
});

// ════════════════════════════════════════════════════════════
// DELETE /api/posts/:postId
// ════════════════════════════════════════════════════════════
router.delete('/:postId', authMiddleware, async (req, res) => {
  try {
    const post = await Post.findOne({ id: req.params.postId, userId: req.user.id });
    if (!post) return res.status(404).json({ detail: 'Post not found' });

    const deleteFromPlatform = req.query.deleteFromPlatform !== 'false';
    const platformErrors = [];

    if (deleteFromPlatform && post.status === 'published') {
      for (const result of post.platformResults || []) {
        if (result.status !== 'published' || !result.platformPostId) continue;
        
        try {
          const account = await accountForResult(result, req.user.id);
          if (!account) continue;

          // ✅ FACEBOOK: API Deletion is supported
          if (result.platform === 'facebook') {
            const pageToken = getPageTokenForPost(account, result.platformPostId);
            if (!pageToken) continue;
            await axios.delete(`https://graph.facebook.com/v19.0/${result.platformPostId}`, { 
              params: { access_token: pageToken } 
            });
          }

          // ❌ INSTAGRAM: Pass the Meta Business Suite link to the frontend
          if (result.platform === 'instagram') {
            
            // NOTE: Replace these with how you store the business/page IDs in your DB
            const businessId = account.businessId || '2488876801380718'; 
            const assetId = account.pageId || '364011614307982';
            
            const metaBusinessLink = `https://business.facebook.com/latest/posts/published_posts/?business_id=${businessId}&asset_id=${assetId}`;

            platformErrors.push({ 
              platform: 'instagram', 
              error: 'Meta does not allow apps to delete Instagram posts automatically.',
              actionRequired: 'manual_delete',
              actionLink: metaBusinessLink // Passing the link to the frontend!
            });
            continue; 
          }
          
          // ✅ YOUTUBE: API Deletion is supported
          if (result.platform === 'youtube') {
            const { google } = require('googleapis');
            
            // Recreate the OAuth Client
            const oauth2Client = new google.auth.OAuth2(
              process.env.YOUTUBE_CLIENT_ID,
              process.env.YOUTUBE_CLIENT_SECRET
            );

            // Give it the decrypted tokens from the database
            oauth2Client.setCredentials({
              access_token: decrypt(account.accessToken),
              refresh_token: account.refreshToken ? decrypt(account.refreshToken) : undefined
            });

            const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
            
            // Call the YouTube API to delete the specific video ID
            await youtube.videos.delete({
              id: result.platformPostId
            });
            
            continue;
          }

        } catch (err) {
          platformErrors.push({ platform: result.platform, error: err.message });
        }
      }
    }

    // Always delete from your local database
    await Post.deleteOne({ id: req.params.postId, userId: req.user.id });
    
    res.json({
      message: 'Post deleted from your dashboard.',
      platformErrors: platformErrors.length > 0 ? platformErrors : undefined,
    });
  } catch (error) {
    logger.error('Failed to delete post', error);
    res.status(500).json({ detail: 'Failed to delete post' });
  }
});

// ════════════════════════════════════════════════════════════
// PUT /api/posts/:postId - Update Post
// ════════════════════════════════════════════════════════════
// ════════════════════════════════════════════════════════════
// PUT /api/posts/:postId - Update Post
// ════════════════════════════════════════════════════════════
router.put('/:postId', authMiddleware, async (req, res) => {
  try {
    const { 
      content, 
      mediaUrls, 
      mediaFormats, 
      accountIds, 
      selectedPages,
      scheduledAt, // 🆕 FIX: Extracted scheduledAt
      status,      // 🆕 FIX: Extracted status (for retries)
      youtubeTitle,
      youtubeTags,
      youtubeCategory,
      youtubePrivacy,
      youtubeMadeForKids,
      youtubeThumbnail,
      snapchatOptions // 🆕 Snapchat post type
    } = req.body;

    const post = await Post.findOne({ id: req.params.postId, userId: req.user.id });
    if (!post) return res.status(404).json({ detail: 'Post not found' });

    if (accountIds && await hasForeignAccounts(req.user.id, accountIds)) return res.status(403).json({ detail: FOREIGN });
    // 🆕 1. Preserve historical platform results and nested page arrays
    const historicalMap = {};
    if (post.platformResults && post.platformResults.length > 0) {
      post.platformResults.forEach(r => {
        historicalMap[r.platform.toLowerCase()] = {
          platformPostId: r.platformPostId,
          publishedAt: r.publishedAt,
          permalinkUrl: r.permalinkUrl,
          pages: r.pages || [] // Keeps Facebook page arrays safe!
        };
      });
    }

    // 2. Update properties locally
    post.content      = content ?? post.content;
    post.mediaUrls    = mediaUrls ?? post.mediaUrls;
    post.mediaFormats = mediaFormats ?? post.mediaFormats;
    post.accountIds   = accountIds ?? post.accountIds;

    if (selectedPages !== undefined) {
      post.selectedPages = selectedPages;
      post.markModified('selectedPages'); 
    }

    // 🆕 FIX: This now works because scheduledAt is destructured
    if (scheduledAt !== undefined) {
      post.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
    }

    // 🆕 FIX: Allow status updates (e.g., changing 'failed' to 'scheduled')
    if (status !== undefined) {
      post.status = status;
    }

    // 🆕 FIX: Removed the 'Sa' syntax error here

    if (youtubeTitle !== undefined)       post.youtubeTitle = youtubeTitle;
    if (youtubeTags !== undefined)        post.youtubeTags = Array.isArray(youtubeTags) ? youtubeTags : [];
    if (youtubeCategory !== undefined)    post.youtubeCategory = youtubeCategory;
    if (youtubePrivacy !== undefined)     post.youtubePrivacy = youtubePrivacy;
    if (youtubeMadeForKids !== undefined) post.youtubeMadeForKids = youtubeMadeForKids;
    if (youtubeThumbnail !== undefined)   post.youtubeThumbnail = youtubeThumbnail;
    if (snapchatOptions !== undefined)    { post.snapchatOptions = snapchatOptions || null; post.markModified('snapchatOptions'); } // 🆕 Snapchat

    // 🆕 Server media retention (only validated as "future" when the date actually changed)
    try {
      const sentDeleteOn = req.body.mediaDeleteOn ? new Date(req.body.mediaDeleteOn).getTime() : null;
      const storedDeleteOn = post.mediaDeleteOn ? new Date(post.mediaDeleteOn).getTime() : null;
      Object.assign(post, parseMediaRetention(req.body, {
        scheduledAt:   post.status === 'scheduled' ? post.scheduledAt : null,
        requireFuture: req.body.mediaDeleteOn !== undefined && sentDeleteOn !== storedDeleteOn,
      }));
    } catch (validationError) {
      return res.status(400).json({ detail: validationError.message });
    }

    post.updatedAt = new Date();
    await post.save();
    aiUsage.linkPost({ userId: req.user.id, postId: post.id, draftId: aiUsage.currentDraftId(), mediaUrls: [...(post.mediaUrls || []), post.youtubeThumbnail].filter(Boolean) }); // 🆕

    // 3. Re-Sync Live Posts if already published
    if (post.status === 'published') {
      const accounts = [];
      for (const id of post.accountIds || []) {
        const acc = await SocialAccount.findOne({ id, userId: req.user.id, isActive: true });
        if (acc) {
          // If editing custom checkmarked pages, map selections
          if (selectedPages && selectedPages[id] && acc.pages) {
            acc.pages = acc.pages.map(p => ({
              ...p,
              isSelected: selectedPages[id].includes(p.pageId)
            }));
          }
          accounts.push(acc);
        }
      }

      // Re-inject historical arrays back into document state before running the sync engine
      post.platformResults = (post.platformResults || []).map(r => {
        const history = historicalMap[r.platform.toLowerCase()];
        if (history) {
          r.platformPostId = history.platformPostId;
          r.pages = history.pages;
          r.status = 'published';
        }
        return r;
      });

      // 🆕 Only publish where the post isn't live yet. Facebook/Instagram/X/Snapchat have no edit here,
      //    so re-running them made a NEW post on every save. YouTube is updated in place.
      const toPublish = accountsStillToPublish(post, accounts);
      const syncResult = toPublish.length
        ? await publishPostToPlatforms(post, toPublish)
        : { platformResults: [] };

      // 🆕 4. Safely reconstruct the database schema response
      const rebuilt = syncResult.platformResults.map(newRes => {
        const history = historicalMap[newRes.platform.toLowerCase()];
        return {
          platform:       newRes.platform,
          accountId:      newRes.accountId,
          platformPostId: newRes.platformPostId || history?.platformPostId || null,
          status:         newRes.status,
          error:          newRes.error || null,
          publishedAt:    newRes.publishedAt || history?.publishedAt || new Date(),
          permalinkUrl:   newRes.permalinkUrl || history?.permalinkUrl || null,
          pages:          newRes.pages && newRes.pages.length > 0 ? newRes.pages : (history?.pages || [])
        };
      });
      post.platformResults = mergeResults(post.platformResults || [], rebuilt); // keep the untouched live results

      await post.save();
    }

    res.json(post);
  } catch (error) {
    logger.error('Failed to update post', error);
    res.status(500).json({ detail: 'Failed to update post' });
  }
});
// ════════════════════════════════════════════════════════════
// POST /api/posts/:postId/publish
// ════════════════════════════════════════════════════════════
router.post('/:postId/publish', authMiddleware, async (req, res) => {
  try {
    // 🆕 Atomic lock: only one request (click, or the scheduler) can move a post to "publishing"
    const claim = await claimForPublish(req.params.postId, req.user.id);
    if (claim.notFound) return res.status(404).json({ detail: 'Post not found' });
    if (claim.conflict) {
      return res.status(409).json({
        detail: claim.conflict === 'published'
          ? 'This post is already published. Use "Retry failed" for platforms that failed.'
          : 'This post is already being published. Please wait a moment.',
      });
    }
    const post = claim.post;
    const { selectedPages = {} } = req.body;
    const hasPages = selectedPages && Object.keys(selectedPages).length > 0;

    const accountsFull = notLiveYet(post, await getAccountsForPublish(post.accountIds || [], hasPages ? selectedPages : (post.selectedPages || {}), req.user.id));

    try {
      // ✨ THE FIX: Block the API until the platforms finish
      const result = await publishPostToPlatforms(post, accountsFull);
      const timestampedResults = mergeResults(post.platformResults || [], withAttemptTimestamp(result.platformResults));
      
      await Post.updateOne({ id: req.params.postId }, {
        status: result.status, platformResults: timestampedResults, publishedAt: new Date()
      });
      
      // Respond strictly with the final result
      return res.json({ message: 'Post published', status: result.status, platformResults: timestampedResults });
    } catch (publishError) {
      await Post.updateOne({ id: req.params.postId }, { status: 'failed' });
      return res.status(500).json({ detail: 'Failed to publish post' });
    }
  } catch (error) {
    res.status(500).json({ detail: 'Failed to trigger publish' });
  }
});

// ════════════════════════════════════════════════════════════
// PATCH /api/posts/:postId/media-retention
// Change when the uploaded files are removed from the server.
// Does NOT re-publish or touch the live post on any platform.
// ════════════════════════════════════════════════════════════
router.patch('/:postId/media-retention', authMiddleware, async (req, res) => {
  try {
    const post = await Post.findOne({ id: req.params.postId, userId: req.user.id });
    if (!post) return res.status(404).json({ detail: 'Post not found' });
    if (post.mediaDeleted) {
      return res.status(400).json({ detail: 'Media for this post has already been removed from the server' });
    }

    let changes;
    try {
      changes = parseMediaRetention(req.body, {
        scheduledAt:   post.status === 'scheduled' ? post.scheduledAt : null,
        requireFuture: Boolean(req.body.mediaDeleteOn),
      });
    } catch (validationError) {
      return res.status(400).json({ detail: validationError.message });
    }

    await Post.updateOne({ id: post.id }, { $set: { ...changes, updatedAt: new Date() } });

    const updated = { ...post.toObject(), ...changes };
    const deleteAt = getMediaDeleteAt(updated);

    res.json({
      id: post.id,
      mediaRetentionDays:     updated.mediaRetentionDays ?? null,
      mediaDeleteOn:          updated.mediaDeleteOn ? new Date(updated.mediaDeleteOn).toISOString() : null,
      mediaScheduledDeleteAt: deleteAt ? deleteAt.toISOString() : null,
      mediaDeleted:           false,
    });
  } catch (error) {
    logger.error('Failed to update media retention', error);
    res.status(500).json({ detail: 'Failed to update media retention' });
  }
});

// Try again only on the accounts that failed
router.post('/:postId/retry-failed', authMiddleware, retryFailed(getAccountsForPublish));

module.exports = router;

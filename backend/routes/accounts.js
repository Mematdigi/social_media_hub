const express       = require('express');
const { v4: uuidv4 }= require('uuid');
const axios         = require('axios');
const SocialAccount = require('../models/SocialAccount');
const MetaTesterRequest = require('../models/MetaTesterRequest'); // 🆕 beta access
const User          = require('../models/User');
const { META_PLATFORMS, checkMetaAccess } = require('../services/metaAccessService'); // 🆕 who may connect Facebook/Instagram
const PLATFORMS     = require('../config/platforms');
const authMiddleware= require('../middleware/auth');
const { encrypt, decrypt } = require('../utils/encryption');
const logger        = require('../utils/logger');
const { buildAuthUrl } = require('../config/oauth');
const oauth         = require('../services/oauthTicketService');

// Platforms whose login is finished in this file. Snapchat and Instagram (direct) have their own files.
const CONNECTABLE = ['facebook', 'instagram', 'youtube', 'twitter', 'x'];
const START_PLATFORMS = [...CONNECTABLE, 'snapchat', 'instagram-direct'];
// Demo accounts are for local development only
const demoAllowed = () => process.env.NODE_ENV === 'development' && process.env.ALLOW_DEMO_ACCOUNTS === 'true';

const router = express.Router();

// ─────────────────────────────────────────────────────────────
// OAuth credentials from .env for outh 
// ─────────────────────── ──────────────────────────────────────
const OAUTH_CREDENTIALS = {
  facebook:  { clientId: process.env.FB_CLIENT_ID,      clientSecret: process.env.FB_CLIENT_SECRET },
  instagram: { clientId: process.env.IG_CLIENT_ID || process.env.FB_CLIENT_ID, clientSecret: process.env.IG_CLIENT_SECRET || process.env.FB_CLIENT_SECRET },
  twitter:   { clientId: process.env.TW_CLIENT_ID,      clientSecret: process.env.TW_CLIENT_SECRET },
  linkedin:  { clientId: process.env.LI_CLIENT_ID,      clientSecret: process.env.LI_CLIENT_SECRET },
  tiktok:    { clientId: process.env.TT_CLIENT_ID,      clientSecret: process.env.TT_CLIENT_SECRET },
  youtube:   { clientId: process.env.YOUTUBE_CLIENT_ID,  clientSecret: process.env.YOUTUBE_CLIENT_SECRET },
  pinterest: { clientId: process.env.PIN_CLIENT_ID,     clientSecret: process.env.PIN_CLIENT_SECRET },
  discord:   { clientId: process.env.DISCORD_CLIENT_ID, clientSecret: process.env.DISCORD_CLIENT_SECRET },
  twitch:    { clientId: process.env.TWITCH_CLIENT_ID,  clientSecret: process.env.TWITCH_CLIENT_SECRET },
  medium:    { clientId: process.env.MEDIUM_CLIENT_ID,  clientSecret: process.env.MEDIUM_CLIENT_SECRET },
  reddit:    { clientId: process.env.REDDIT_CLIENT_ID,  clientSecret: process.env.REDDIT_CLIENT_SECRET },
  github:    { clientId: process.env.GITHUB_CLIENT_ID,  clientSecret: process.env.GITHUB_CLIENT_SECRET },
};

const getBaseUrl    = () => process.env.FRONTEND_URL;
const getBackendUrl = () => process.env.BACKEND_URL || process.env.FRONTEND_URL; 

// ─────────────────────────────────────────────────────────────
// formatAccount — includes pages[]
// ─────────────────────────────────────────────────────────────
const formatAccount = (acc) => ({
  id:             acc.id,
  userId:         acc.userId,
  platform:       acc.platform,
  accountName:    acc.accountName,
  accountId:      acc.accountId,
  profilePicture: acc.profilePicture,
  isActive:       acc.isActive,
  followers:      acc.followers,
  connectedAt:    acc.connectedAt ? acc.connectedAt.toISOString() : new Date().toISOString(),
  // 🆕 true when the platform signed this account out after it was connected (reconnecting clears it)
  needsReconnect: acc.insights?.status === 'needs_permission'
    && (!acc.connectedAt || !acc.insights?.syncedAt || new Date(acc.insights.syncedAt) >= new Date(acc.connectedAt)),
  reconnectMessage: acc.insights?.status === 'needs_permission' ? (acc.insights?.message || '') : '',
  pages: (acc.pages || []).map(p => ({
    pageId:     p.pageId,
    pageName:   p.pageName,
    category:   p.category,
    isSelected: p.isSelected
  }))
});

// ─────────────────────────────────────────────────────────────
// Facebook helpers
// ─────────────────────────────────────────────────────────────
const exchangeForLongLivedToken = async (shortLivedToken) => {
  const res = await axios.get('https://graph.facebook.com/oauth/access_token', {
    params: {
      grant_type:        'fb_exchange_token',
      client_id:         process.env.FB_CLIENT_ID,
      client_secret:     process.env.FB_CLIENT_SECRET,
      fb_exchange_token: shortLivedToken
    }
  });
  return res.data.access_token;
};

// 🆕 Read ALL Pages the token can see (Graph returns 25 per page by default)
const fetchAllPages = async (token, fields = 'id,name,access_token,category') => {
  const all = [];
  let url = 'https://graph.facebook.com/me/accounts';
  let params = { fields, limit: 100, access_token: token };
  for (let i = 0; i < 20 && url; i++) {
    const res = await axios.get(url, { params });
    all.push(...(res.data.data || []));
    url = res.data.paging?.next || null;
    params = undefined; // "next" already carries every query parameter
  }
  return all;
};

// 🆕 Several Facebook logins per SocialHub user:
//    each Facebook profile is its own SocialAccount (matched by accountId = Facebook user id).
//    Connecting a second Facebook ID ADDS it; it never replaces the first one.
//    Reconnecting the same Facebook ID updates it in place and keeps its SocialHub id,
//    so posts, schedules and page choices that point to it keep working.
const saveFacebookAccount = async (userId, accessToken) => {
  const longLivedToken = await exchangeForLongLivedToken(accessToken);

  const profileRes = await axios.get('https://graph.facebook.com/me', {
    params: { fields: 'id,name,picture.width(200)', access_token: longLivedToken }
  });
  const profile = profileRes.data;

  const pages = await fetchAllPages(longLivedToken);

  let followers = 0;
  if (pages.length > 0) {
    try {
      const pageDetails = await axios.get(
        `https://graph.facebook.com/${pages[0].id}`,
        { params: { fields: 'fan_count', access_token: pages[0].access_token } }
      );
      followers = pageDetails.data.fan_count || 0;
    } catch (_) {}
  }

  // keep the user's earlier page ticks (pages that are new start ticked)
  const existing = await SocialAccount.findOne({ userId, platform: 'facebook', accountId: profile.id }).lean();
  const wasSelected = new Map((existing?.pages || []).map(p => [p.pageId, p.isSelected !== false]));

  const saved = await SocialAccount.findOneAndUpdate(
    { userId, platform: 'facebook', accountId: profile.id },
    {
      $set: {
        userId,
        platform:       'facebook',
        accountName:    profile.name,
        accountId:      profile.id,
        profilePicture: profile.picture?.data?.url,
        accessToken:    encrypt(longLivedToken),
        tokenExpiry:    new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days
        isActive:       true,
        followers,
        pages: pages.map(p => ({
          pageId:          p.id,
          pageName:        p.name,
          pageAccessToken: encrypt(p.access_token),
          category:        p.category || '',
          isSelected:      wasSelected.has(p.id) ? wasSelected.get(p.id) : true,
        })),
        connectedAt: new Date(),
      },
      $setOnInsert: { id: uuidv4() },
    },
    { upsert: true, new: true }
  );

  logger.info('🔗', `Facebook ${existing ? 'updated' : 'added'} for user ${userId}: ${profile.name} (${pages.length} pages)`);
  return saved;
};

// ─────────────────────────────────────────────────────────────
// Instagram helper
// 🆕 Each Instagram account is its own SocialAccount (matched by its Instagram id).
//    Connecting through another Facebook ID ADDS its Instagram accounts; earlier ones stay.
//    Reconnecting keeps the same SocialHub id (posts and schedules keep working).
// ─────────────────────────────────────────────────────────────
const saveInstagramAccount = async (userId, accessToken) => {
  const longLivedToken = await exchangeForLongLivedToken(accessToken);

  const pages = await fetchAllPages(longLivedToken, 'id,name,access_token,instagram_business_account,category');
  const pagesWithIG = pages.filter(p => p.instagram_business_account?.id);

  if (pagesWithIG.length === 0) {
    throw new Error('No Instagram Business account found.');
  }

  let added = 0, updated = 0;
  for (const page of pagesWithIG) {
    const igId = page.instagram_business_account.id;
    const pageAccessToken = page.access_token;

    const igRes = await axios.get(`https://graph.facebook.com/${igId}`, {
      params: { fields: 'id,username,name,profile_picture_url,followers_count', access_token: pageAccessToken }
    });
    const ig = igRes.data;

    const before = await SocialAccount.exists({ userId, platform: 'instagram', accountId: ig.id });
    await SocialAccount.findOneAndUpdate(
      { userId, platform: 'instagram', accountId: ig.id },
      {
        $set: {
          userId,
          platform: 'instagram',
          loginType: null,               // connected through Facebook (Page token)
          accountName: ig.name || ig.username,
          accountId: ig.id,
          profilePicture: ig.profile_picture_url || '',
          accessToken: encrypt(longLivedToken),
          isActive: true,
          followers: ig.followers_count || 0,
          pages: [{
            pageId: page.id,
            pageName: page.name,
            pageAccessToken: encrypt(pageAccessToken),
            category: page.category || '',
            isSelected: true
          }],
          connectedAt: new Date(),
        },
        $setOnInsert: { id: uuidv4() },
      },
      { upsert: true, new: true }
    );
    if (before) updated++; else added++;
  }

  logger.info('🔗', `Instagram for user ${userId}: ${added} added, ${updated} updated`);
};

// ─────────────────────────────────────────────────────────────
// POPUP HTML Handler
// ─────────────────────────────────────────────────────────────
const sendPopupMessage = (res, platform, success, message = '') => {
  const FRONTEND_URL = getBaseUrl();
  const safeMsg = String(message).replace(/[^a-zA-Z0-9 _-]/g, ''); 
  const redirectUrl = `${FRONTEND_URL}/accounts?error=${encodeURIComponent(String(platform))}_failed`.replace(/'/g, '%27');

  // Helmet's default policy blocks inline scripts, so this page could never close itself
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'");
  const websiteOrigin = (() => { try { return new URL(FRONTEND_URL).origin; } catch { return ''; } })();
  const safePlatform = String(platform).replace(/[^a-z_-]/gi, '');

  return res.send(`
    <!DOCTYPE html>
    <html>
      <head><title>Authentication Complete</title></head>
      <body>
        <script>
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage(
              {
                source: 'socialhub_oauth',
                platform: '${safePlatform}',
                success: ${success},
                message: '${safeMsg}'
              },
              '${websiteOrigin}'
            );
            window.close();
          } else {
            window.location.href = '${redirectUrl}';
          }
        </script>
      </body>
    </html>
  `);
};

const { google } = require('googleapis');

const saveYouTubeAccount = async (userId, tokens) => {
  const oauth2Client = new google.auth.OAuth2(
    process.env.YOUTUBE_CLIENT_ID,
    process.env.YOUTUBE_CLIENT_SECRET
  );
  oauth2Client.setCredentials(tokens);

  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

  // 1. Fetch all channels including Brand Accounts
  let channelRes = await youtube.channels.list({ 
    part: 'snippet,contentDetails', 
    mine: true
  });

  // Fallback if managedByMe returns empty structural blocks
  if (!channelRes.data.items || channelRes.data.items.length === 0) {
    channelRes = await youtube.channels.list({ 
      part: 'snippet,contentDetails', 
      mine: true
    });
  }


  if (!channelRes.data.items || channelRes.data.items.length === 0) {
    throw new Error('No YouTube channel found for this Google account.');
  }

  // 2. Iterate through every channel returned in the array safely
  const savedResults = [];
  for (const channel of channelRes.data.items) {
    try {
      const channelId = channel.id;
      const channelName = channel.snippet.title;
      const channelPic = channel.snippet.thumbnails.default.url;

      const existingAccount = await SocialAccount.findOne({ 
        userId, 
        platform: 'youtube', 
        accountId: channelId 
      });

      let finalRefreshToken = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
      if (!finalRefreshToken && existingAccount && existingAccount.refreshToken) {
        finalRefreshToken = existingAccount.refreshToken; 
      }

      const customId = existingAccount && existingAccount.id ? existingAccount.id : uuidv4();

      // 3. Save/Update each channel as a separate document
      const saved = await SocialAccount.findOneAndUpdate(
        { userId, platform: 'youtube', accountId: channelId },
        {
          $set: {
            id: customId,
            userId,
            platform: 'youtube',
            accountId: channelId,
            accountName: channelName, 
            profilePicture: channelPic, 
            accessToken: encrypt(tokens.access_token),
            refreshToken: finalRefreshToken,
            tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : new Date(Date.now() + 3500000), 
            isActive: true,
            updatedAt: new Date()
          },
          $setOnInsert: {
            connectedAt: new Date()
          }
        },
        { upsert: true, new: true }
      );
      savedResults.push(saved);
    } catch (loopError) {
      logger.error(`Error saving individual YouTube channel: ${channel.snippet?.title}`, loopError);
    }
  }

  logger.info('🔗', `YouTube: Successfully synced ${savedResults.length} channel(s) for user ${userId}`);
  return savedResults;
};

// ═════════════════════════════════════════════════════════════
// ROUTES
// ═════════════════════════════════════════════════════════════

router.get('/', authMiddleware, async (req, res) => {
  try {
    const accounts = await SocialAccount.find({ userId: req.user.id });
    res.json(accounts.map(formatAccount));
  } catch (error) {
    logger.error('Failed to get accounts', error);
    res.status(500).json({ detail: 'Failed to get accounts' });
  }
});

router.get('/platforms', authMiddleware, async (req, res) => {
  try {
    const userAccounts = await SocialAccount.find({ userId: req.user.id });

    // 🆕 Show only the platforms that are actually integrated.
    //    Change the list in backend/.env (no code change): ENABLED_PLATFORMS=facebook,instagram,youtube,twitter,snapchat
    const enabled = String(process.env.ENABLED_PLATFORMS || 'facebook,instagram,youtube,twitter,snapchat')
      .split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);

    const result = PLATFORMS.filter(platform => enabled.includes(platform.platform)).map(platform => {
      const matchingAccounts = userAccounts
        .filter(acc => acc.platform === platform.platform)
        .map(formatAccount);

      return {
        platform:       platform.platform,
        name:           platform.name,
        color:          platform.color,
        oauthSupported: platform.oauthSupported,
        connected:      matchingAccounts.length > 0,
        account:        matchingAccounts[0] || null, 
        accounts:       matchingAccounts 
      };
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ detail: 'Failed to get platforms' });
  }
});

router.post('/connect/facebook/token', authMiddleware, async (req, res) => {
  try {
    const { accessToken } = req.body;
    const userId = req.user.id;
    const saved = await saveFacebookAccount(userId, accessToken);
    res.json({
      success:     true,
      message:     'Facebook connected successfully',
      accountName: saved.accountName,
      pages: (saved.pages || []).map(p => ({ pageId: p.pageId, pageName: p.pageName, category: p.category }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to connect account' });
  }
});

// Signed-in start: returns a one-time link for the login popup (see services/oauthTicketService.js)
router.post('/oauth/:platform/start', authMiddleware, async (req, res) => {
  try {
    const { platform } = req.params;
    if (!START_PLATFORMS.includes(platform) && !demoAllowed()) return res.status(400).json({ detail: 'This platform is not available yet.' });
    res.json({ url: await oauth.startLink(req.user.id, platform) });
  } catch (error) {
    logger.error('Could not create the connect link', error.message);
    res.status(500).json({ detail: 'Could not start the connection. Please try again.' });
  }
});

// ═════════════════════════════════════════════════════════════
// OAUTH INITIATOR
// ═════════════════════════════════════════════════════════════
router.get('/oauth/:platform', async (req, res) => {
  try {
    const { platform } = req.params;
    const user_id = await oauth.userFromStart(req, platform);
    if (!user_id) return sendPopupMessage(res, platform, false, 'This link has expired. Close this window and press Connect again.');

    const platformConfig = PLATFORMS.find(p => p.platform === platform);
    if (!platformConfig) {
      return res.redirect(`${getBaseUrl()}/accounts?error=invalid_platform`);
    }

    // 🆕 Facebook / Instagram condition (services/metaAccessService.js):
    //    OFF by default (everyone goes to the Facebook login, as before). With META_CONNECT_GATE=true,
    //    only admins, META_ALLOWED_EMAILS and approved beta testers are sent to the Facebook login. Everyone else gets a clear message instead of
    //    Facebook's "This app isn't available". The permissions asked for below are NOT changed.
    if (META_PLATFORMS.includes(platform)) {
      const user = await User.findOne({ id: user_id }).lean();
      const access = await checkMetaAccess(user);
      if (!access.allowed) {
        logger.info(`📘 ${platform} connect blocked for ${user?.email || user_id}: ${access.reason}`);
        return sendPopupMessage(res, platform, false, 'Beta access needed - click Get access on the card');
      }
    }

    const credentials = OAUTH_CREDENTIALS[platform];

    if (!credentials?.clientId || !CONNECTABLE.includes(platform)) {
      if (!demoAllowed()) return sendPopupMessage(res, platform, false, `${platformConfig.name} is not available yet`);
      const demo = await oauth.createState(req, res, { userId: user_id, platform });
      return res.redirect(`${getBackendUrl()}/api/accounts/oauth/${platform}/callback?demo=true&state=${demo.state}`);
    }

    const redirectUri = `${getBackendUrl()}/api/accounts/oauth/${platform}/callback`;
    const { state, codeChallenge } = await oauth.createState(req, res, { userId: user_id, platform, pkce: platform === 'twitter' || platform === 'x' });

    if (platform === 'facebook' || platform === 'instagram') {
      // 🆕 + read_insights / instagram_manage_insights (real Analytics)
      //    + pages_read_user_content / pages_manage_engagement / instagram_manage_comments (real Inbox: read + reply to comments)
      //    When FACEBOOK_CONFIG_ID / INSTAGRAM_CONFIG_ID is set, add the same permissions to that configuration in the Meta app.
      const scope = platform === 'facebook'
        ? 'public_profile,pages_show_list,pages_read_engagement,pages_manage_posts,read_insights,pages_read_user_content,pages_manage_engagement'
        : 'public_profile,pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish,business_management,instagram_manage_insights,instagram_manage_comments';

      // 🆕 Facebook Login for Business: send config_id instead of scope when one is set in .env
      //    (FACEBOOK_CONFIG_ID / INSTAGRAM_CONFIG_ID). Not set → the scope list is sent, exactly as before.
      const configId = platform === 'facebook' ? process.env.FACEBOOK_CONFIG_ID : process.env.INSTAGRAM_CONFIG_ID;
      const permissionParam = configId
        ? `&config_id=${encodeURIComponent(configId)}`
        : `&scope=${encodeURIComponent(scope)}`;

      const authUrl =
        `https://www.facebook.com/v19.0/dialog/oauth?` +
        `client_id=${credentials.clientId}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        permissionParam +                                   // 🆕 was: `&scope=${encodeURIComponent(scope)}` +
        `&state=${encodeURIComponent(state)}` +            // 🆕 base64 can contain + / = → must be encoded
        `&response_type=code` +
        `&auth_type=rerequest`;

      return res.redirect(authUrl);
    }

    if (platform === 'youtube') {
      const scope = [
        'https://www.googleapis.com/auth/youtube.upload',
        'https://www.googleapis.com/auth/youtube.readonly',
        'https://www.googleapis.com/auth/youtube.force-ssl', // 🆕 reply to comments from the Inbox
        'https://www.googleapis.com/auth/userinfo.profile',
      ].join(' ');

      // ✨ THE FIX: strictly `prompt=consent` without raw spaces
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${credentials.clientId}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&scope=${encodeURIComponent(scope)}` +
        `&state=${state}` +
        `&response_type=code` +
        `&access_type=offline` +  
        `&prompt=consent`; 

      return res.redirect(authUrl);
    }

    if (platform === 'twitter' || platform === 'x') {
      const scope = ['tweet.read', 'tweet.write', 'users.read', 'offline.access','media.write'].join(' ');

      const authUrl =
        `https://x.com/i/oauth2/authorize?` + 
        `client_id=${credentials.clientId}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&scope=${encodeURIComponent(scope)}` +
        `&state=${state}` +
        `&response_type=code` +
        `&code_challenge=${codeChallenge}` +
        `&code_challenge_method=S256`;

      logger.info('🔗', `Redirecting popup to clean X.com OAuth gateway for user ${user_id}`);
      return res.redirect(authUrl);
    }

    const authUrl = buildAuthUrl(platform, credentials.clientId, redirectUri, state);
    if (!authUrl) return res.redirect(`${getBaseUrl()}/accounts?error=oauth_config_error`);
    return res.redirect(authUrl);
  } catch (error) {
    logger.error('Could not start account connection', error.message);
    return res.redirect(`${getBaseUrl()}/accounts?error=oauth_init_failed`);
  }
});

// ═════════════════════════════════════════════════════════════
// OAUTH CALLBACK ROUTE
// ═════════════════════════════════════════════════════════════
router.get('/oauth/:platform/callback', async (req, res) => {
  try {
    const { platform } = req.params;
    const { code, demo, error } = req.query;

    if (error) {
      return sendPopupMessage(res, platform, false, 'Authorization was denied');
    }

    // The state is single-use, expires, and must come back in the browser that started the login
    const ticket = await oauth.checkState(req, platform);
    if (!ticket) return sendPopupMessage(res, platform, false, 'This login link has expired. Please press Connect again');
    const { userId } = ticket;

    if (!code && !(demo === 'true' && demoAllowed())) return sendPopupMessage(res, platform, false, 'The platform did not confirm the login');

    if (demo === 'true' && demoAllowed()) {
      const account = new SocialAccount({
        id:             uuidv4(),
        userId,
        platform,
        accountName:    `Demo Account`,
        accountId:      `demo_${platform}_${userId.substring(0, 8)}`,
        profilePicture: `https://api.dicebear.com/7.x/initials/svg?seed=${platform}`,
        accessToken:    encrypt(`demo_token`),
        isActive:       true,
        followers:      5000,
        connectedAt:    new Date()
      });
      await account.save();
      return sendPopupMessage(res, platform, true);
    }

    if (platform === 'facebook' || platform === 'instagram') {
      const credentials = OAUTH_CREDENTIALS[platform];
      const redirectUri = `${getBackendUrl()}/api/accounts/oauth/${platform}/callback`;

      const tokenRes = await axios.get('https://graph.facebook.com/v19.0/oauth/access_token', {
        params: { client_id: credentials.clientId, client_secret: credentials.clientSecret, redirect_uri: redirectUri, code }
      });

      if (platform === 'facebook') {
        await saveFacebookAccount(userId, tokenRes.data.access_token);
      } else {
        await saveInstagramAccount(userId, tokenRes.data.access_token);
      }
      // 🆕 Beta access: a user who could connect has clearly accepted the Meta tester invite
      MetaTesterRequest.updateOne(
        { userId, status: { $in: ['pending', 'invited'] } },
        { $set: { status: 'active', updatedAt: new Date() } }
      ).catch(() => {});
      return sendPopupMessage(res, platform, true);
    }

    if (platform === 'youtube') {
      const credentials = OAUTH_CREDENTIALS[platform];
      const redirectUri = `${getBackendUrl()}/api/accounts/oauth/${platform}/callback`;

      const oauth2Client = new google.auth.OAuth2(
        credentials.clientId,
        credentials.clientSecret,
        redirectUri
      );

      const { tokens } = await oauth2Client.getToken(code);
      
      await saveYouTubeAccount(userId, tokens);
      
      return sendPopupMessage(res, platform, true);
    }

    if (platform === 'twitter' || platform === 'x') {
      const credentials = OAUTH_CREDENTIALS.twitter; 
      const redirectUri = `${getBackendUrl()}/api/accounts/oauth/${platform}/callback`;

      const basicAuthHeader = Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64');

      const tokenRes = await axios.post(
        'https://api.twitter.com/2/oauth2/token',
        new URLSearchParams({
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code_verifier: ticket.codeVerifier
        }),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'Authorization': `Basic ${basicAuthHeader}`
          }
        }
      );

      const { access_token, refresh_token } = tokenRes.data;

      const userRes = await axios.get('https://api.twitter.com/2/users/me', {
        headers: { Authorization: `Bearer ${access_token}` },
        params: { 'user.fields': 'profile_image_url,public_metrics' }
      });

      const twitterUser = userRes.data?.data;
      if (!twitterUser) throw new Error('Could not pull user identity stats from Twitter.');

      await SocialAccount.findOneAndUpdate(
        { userId, platform: 'twitter', accountId: twitterUser.id },
        {
          $setOnInsert:   { id: uuidv4() }, // reconnecting keeps the id, so scheduled posts still find it
          userId,
          platform:       'twitter',
          accountName:    twitterUser.name || twitterUser.username,
          accountId:      twitterUser.id,
          profilePicture: twitterUser.profile_image_url || '',
          followers:      twitterUser.public_metrics?.followers_count || 0,
          accessToken:    encrypt(access_token),
          refreshToken:   refresh_token ? encrypt(refresh_token) : undefined,
          isActive:       true,
          connectedAt:    new Date()
        },
        { upsert: true, new: true }
      );

      return sendPopupMessage(res, platform, true);
    }

    return sendPopupMessage(res, platform, false, 'This platform is not available yet');

  } catch (err) {
    const errMsg = err.response?.data?.error_description || err.response?.data?.error?.message || err.message || 'OAuth failed';
    logger.error(`OAuth callback wrapper failure:`, errMsg);
    return sendPopupMessage(res, req.params.platform, false, errMsg);
  }
});

router.delete('/:accountId', authMiddleware, async (req, res) => {
  try {
    const result = await SocialAccount.deleteOne({ id: req.params.accountId, userId: req.user.id });
    if (result.deletedCount === 0) return res.status(404).json({ detail: 'Account not found' });
    res.json({ message: 'Account disconnected successfully' });
  } catch (error) {
    res.status(500).json({ detail: 'Failed to disconnect account' });
  }
});

router.get('/:accountId/pages', authMiddleware, async (req, res) => {
  try {
    const account = await SocialAccount.findOne({ id: req.params.accountId, userId: req.user.id });
    if (!account) return res.status(404).json({ message: 'Account not found' });
    const pages = (account.pages || []).map(p => ({ pageId: p.pageId, pageName: p.pageName, category: p.category, isSelected: p.isSelected }));
    res.json({ pages });
  } catch (error) { res.status(500).json({ message: 'Failed to get pages' }); }
});

module.exports = router;

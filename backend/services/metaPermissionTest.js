// services/metaPermissionTest.js — 🆕 "test API calls" for Meta App Review
// ─────────────────────────────────────────────────────────────────────────────
// Meta only lets you request a permission in App Review after the app has made at least
// one successful API call with it (in the last 30 days). This makes one small call per
// permission with the admin's OWN connected Facebook / Instagram account.
//
// Read tests are always run. Write tests (pages_manage_posts, pages_manage_engagement)
// only run when allowActions = true, and they undo themselves:
//   • pages_manage_posts       → create a HIDDEN (unpublished) Page post, then delete it
//   • pages_manage_engagement  → like a comment on your Page, then unlike it
//
// Nothing here changes the permissions the app asks for at login.
// ─────────────────────────────────────────────────────────────────────────────
const axios = require('axios');
const SocialAccount = require('../models/SocialAccount');
const { decrypt } = require('../utils/encryption');

const GRAPH = 'https://graph.facebook.com/v19.0';

const graph = async (method, path, token, params = {}) => {
  const res = await axios({
    method,
    url: `${GRAPH}/${path.replace(/^\//, '')}`,
    params: { ...params, access_token: token },
    timeout: 20000,
  });
  return res.data;
};

const errorText = (err) => {
  const e = err?.response?.data?.error;
  if (!e) return err?.message || 'Request failed';
  if ([10, 200, 190].includes(e.code) || /permission/i.test(e.message || '')) {
    return `${e.message} → this permission is not granted to your login. Add it to your Facebook Login configuration, then disconnect and connect Facebook/Instagram again.`;
  }
  return e.message || 'Request failed';
};

// Run one test and record the result
const runTest = async (results, permission, endpoint, fn) => {
  try {
    const detail = await fn();
    results.push({ permission, ok: true, endpoint, detail: detail || 'OK' });
  } catch (err) {
    results.push({ permission, ok: false, endpoint, detail: errorText(err) });
  }
};

const skip = (results, permission, detail) => results.push({ permission, ok: null, endpoint: '-', detail });

/**
 * @param {string} userId           the admin's SocialHub user id
 * @param {{ allowActions?: boolean }} options
 * @returns {Promise<{ facebookAccount, instagramAccount, page, results }>}
 */
const runMetaPermissionTests = async (userId, { allowActions = false } = {}) => {
  const results = [];
  const [fb, ig] = await Promise.all([
    SocialAccount.findOne({ userId, platform: 'facebook', isActive: true }).lean(),
    SocialAccount.findOne({ userId, platform: 'instagram', isActive: true }).lean(),
  ]);

  // ── Facebook ──────────────────────────────────────────────────────────────
  const fbPage = fb?.pages?.find((p) => p.isSelected) || fb?.pages?.[0];
  if (!fb) {
    ['public_profile', 'pages_show_list', 'business_management', 'pages_read_engagement', 'pages_read_user_content',
      'read_insights', 'pages_manage_posts', 'pages_manage_engagement']
      .forEach((p) => skip(results, p, 'Connect your Facebook account on the Accounts page first.'));
  } else {
    const userToken = decrypt(fb.accessToken);
    const pageToken = fbPage?.pageAccessToken ? decrypt(fbPage.pageAccessToken) : null;
    const pageId = fbPage?.pageId;

    await runTest(results, 'public_profile', 'GET /me', async () => {
      const me = await graph('get', 'me', userToken, { fields: 'id,name' });
      return `Logged in as ${me.name}`;
    });
    await runTest(results, 'pages_show_list', 'GET /me/accounts', async () => {
      const r = await graph('get', 'me/accounts', userToken, { fields: 'id,name', limit: 25 });
      return `${(r.data || []).length} Page(s) found`;
    });
    await runTest(results, 'business_management', 'GET /me/businesses', async () => {
      const r = await graph('get', 'me/businesses', userToken, { fields: 'id,name', limit: 10 });
      return `${(r.data || []).length} business portfolio(s) found`;
    });

    if (!pageToken) {
      ['pages_read_engagement', 'pages_read_user_content', 'read_insights', 'pages_manage_posts', 'pages_manage_engagement']
        .forEach((p) => skip(results, p, 'No Facebook Page is saved on your account. Reconnect Facebook and pick a Page.'));
    } else {
      await runTest(results, 'pages_read_engagement', `GET /${pageId}`, async () => {
        const p = await graph('get', pageId, pageToken, { fields: 'id,name,fan_count,followers_count' });
        return `${p.name}: ${p.followers_count ?? p.fan_count ?? 0} followers`;
      });

      let commentId = null;
      await runTest(results, 'pages_read_user_content', `GET /${pageId}/feed`, async () => {
        const r = await graph('get', `${pageId}/feed`, pageToken, { fields: 'id,message,comments.limit(5){id}', limit: 10 });
        const posts = r.data || [];
        commentId = posts.flatMap((p) => p.comments?.data || [])[0]?.id || null;
        return `${posts.length} post(s) read${commentId ? ', a comment was found' : ''}`;
      });

      await runTest(results, 'read_insights', `GET /${pageId}/insights`, async () => {
        // Meta retires some Page metrics over time → try a few until one works
        const metrics = ['page_post_engagements', 'page_impressions_unique', 'page_views_total', 'page_follows'];
        let lastErr;
        for (const metric of metrics) {
          try {
            await graph('get', `${pageId}/insights`, pageToken, { metric, period: 'day' });
            return `Read metric ${metric}`;
          } catch (err) { lastErr = err; }
        }
        throw lastErr;
      });

      if (!allowActions) {
        skip(results, 'pages_manage_posts', 'Write test is off. Tick "Also run write tests" to create and delete a hidden test post.');
        skip(results, 'pages_manage_engagement', 'Write test is off. Tick "Also run write tests" to like and unlike a comment.');
      } else {
        await runTest(results, 'pages_manage_posts', `POST /${pageId}/feed (hidden) + DELETE`, async () => {
          const post = await graph('post', `${pageId}/feed`, pageToken, {
            message: `SocialHub API test ${new Date().toISOString()} (hidden, deleted automatically)`,
            published: false,
          });
          await graph('delete', post.id, pageToken);
          return 'Created a hidden test post and deleted it';
        });

        if (!commentId) {
          skip(results, 'pages_manage_engagement', 'No comment found on your Page. Add a comment to any Page post, then run again.');
        } else {
          await runTest(results, 'pages_manage_engagement', `POST + DELETE /${commentId}/likes`, async () => {
            await graph('post', `${commentId}/likes`, pageToken);
            await graph('delete', `${commentId}/likes`, pageToken);
            return 'Liked and unliked a comment';
          });
        }
      }
    }
  }

  // ── Instagram ─────────────────────────────────────────────────────────────
  const igPerms = ['instagram_basic', 'instagram_content_publish', 'instagram_manage_insights', 'instagram_manage_comments'];
  const igPageToken = ig?.pages?.[0]?.pageAccessToken ? decrypt(ig.pages[0].pageAccessToken) : null;
  if (!ig || !igPageToken) {
    igPerms.forEach((p) => skip(results, p, 'Connect your Instagram professional account on the Accounts page first.'));
  } else {
    const igId = ig.accountId;
    let mediaId = null;

    await runTest(results, 'instagram_basic', `GET /${igId}/media`, async () => {
      const prof = await graph('get', igId, igPageToken, { fields: 'id,username,media_count' });
      const media = await graph('get', `${igId}/media`, igPageToken, { fields: 'id,caption,comments_count', limit: 10 });
      const list = media.data || [];
      mediaId = (list.find((m) => m.comments_count > 0) || list[0])?.id || null;
      return `@${prof.username}: ${prof.media_count ?? list.length} post(s)`;
    });

    await runTest(results, 'instagram_content_publish', `GET /${igId}/content_publishing_limit`, async () => {
      const r = await graph('get', `${igId}/content_publishing_limit`, igPageToken, { fields: 'quota_usage,config' });
      return `Publishing quota used: ${r.data?.[0]?.quota_usage ?? 0}`;
    });

    await runTest(results, 'instagram_manage_insights', `GET /${igId}/insights`, async () => {
      try {
        await graph('get', `${igId}/insights`, igPageToken, { metric: 'reach', period: 'day', metric_type: 'total_value' });
      } catch (_) {
        await graph('get', `${igId}/insights`, igPageToken, { metric: 'follower_count', period: 'day' });
      }
      return 'Read account insights';
    });

    if (!mediaId) {
      skip(results, 'instagram_manage_comments', 'Your Instagram account has no posts yet. Post once, then run again.');
    } else {
      await runTest(results, 'instagram_manage_comments', `GET /${mediaId}/comments`, async () => {
        const r = await graph('get', `${mediaId}/comments`, igPageToken, { fields: 'id,text', limit: 5 });
        return `${(r.data || []).length} comment(s) read`;
      });
    }
  }

  return {
    facebookAccount: fb ? fb.accountName : null,
    instagramAccount: ig ? ig.accountName : null,
    page: fbPage ? fbPage.pageName : null,
    ranAt: new Date().toISOString(),
    results,
  };
};

module.exports = { runMetaPermissionTests };

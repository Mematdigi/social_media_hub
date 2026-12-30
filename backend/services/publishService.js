// services/publishService.js
const { decrypt } = require('../utils/encryption');
const logger      = require('../utils/logger');
const { google }  = require('googleapis');
const fs          = require('fs');
const path        = require('path');
const axios       = require('axios');
const Post        = require('../models/Post');
const { mergeResults } = require('./publishGuard');

// ═══════════════════════════════════════════════════════════════
// PLATFORM PUBLISHERS
// ═══════════════════════════════════════════════════════════════

const publishers = {

  // ─── Facebook ────────────────────────────────────────────────
facebook: async ({ pageToken, pageId, content, mediaUrls, mediaType }) => {
    try {
      // 1. TEXT-ONLY POST
      if (!mediaUrls || mediaUrls.length === 0) {
        logger.info('📝', `Facebook: Publishing text-only post to page ${pageId}`);
        const res = await axios.post(`https://graph.facebook.com/v19.0/${pageId}/feed`, {
          message: content || '',
          access_token: pageToken
        });
        return { postId: res.data.id };
      } 

      const mediaUrl = mediaUrls[0];
      const isVideo = mediaType === 'video' || /\.(mp4|mov|webm|avi|mkv)/i.test(mediaUrl);

      // 2. BULLETPROOF NATIVE VIDEO UPLOAD (Resumable Chunked API)
      if (isVideo) {
        logger.info('▶️', `Facebook: Starting bulletproof video upload for page ${pageId}`);
        
        let filePathToUpload = null;
        let isTempFile = false;

        const filename = mediaUrl.split('/').pop();
        const decodedFilename = path.basename(decodeURIComponent(filename)); // basename: "..%2F.env" must not leave /uploads
        const localFilePath = path.join(__dirname, '../uploads', decodedFilename);

        if (fs.existsSync(localFilePath)) {
          logger.info('🎬', `Using existing local file for upload: ${decodedFilename}`);
          filePathToUpload = localFilePath;
        } else {
          // Download to local disk buffer first
          const tempFilename = `temp_fb_${Date.now()}.mp4`;
          filePathToUpload = path.join(__dirname, '../uploads', tempFilename);
          isTempFile = true;

          logger.info('🎬', `Downloading remote video to local disk buffer...`);
          const response = await withRetry(() => axios({
            url: mediaUrl,
            method: 'GET',
            responseType: 'stream'
          }));

          const writer = fs.createWriteStream(filePathToUpload);
          response.data.pipe(writer);

          await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
          });
        }

        try {
          const fileSize = fs.statSync(filePathToUpload).size;
          logger.info('🎬', `Ready for Resumable Upload. Exact size: ${fileSize} bytes.`);

          // PHASE 1: START
          const startRes = await withRetry(() => axios.post(`https://graph-video.facebook.com/v19.0/${pageId}/videos`, null, {
            params: {
              access_token: pageToken,
              upload_phase: 'start',
              file_size: fileSize
            }
          }));

          const sessionId = startRes.data.upload_session_id;
          const videoId = startRes.data.video_id;
          let startOffset = parseInt(startRes.data.start_offset, 10);

          logger.info('🎬', `Session initialized. Video ID: ${videoId}`);

          // PHASE 2: TRANSFER
          const FormData = require('form-data');
          
          // 🛡️ THE FIX: Hardcode a safe max chunk size (10MB) to prevent 413 Payload Too Large
          const MAX_CHUNK_SIZE = 10 * 1024 * 1024; 

          while (startOffset < fileSize) {
            // Calculate a safe end offset for this specific chunk
            let currentEndOffset = startOffset + MAX_CHUNK_SIZE;
            if (currentEndOffset > fileSize) {
              currentEndOffset = fileSize; // Ensure we don't overshoot the file size
            }

            logger.info('🎬', `Uploading chunk: bytes ${startOffset} to ${currentEndOffset}...`);
            
            const transferRes = await withRetry(async () => {
              const chunkStream = fs.createReadStream(filePathToUpload, {
                start: startOffset,
                end: currentEndOffset - 1 // createReadStream end is inclusive
              });

              const chunkForm = new FormData();
              chunkForm.append('access_token', pageToken);
              chunkForm.append('upload_phase', 'transfer');
              chunkForm.append('upload_session_id', sessionId);
              chunkForm.append('start_offset', startOffset.toString());
              chunkForm.append('video_file_chunk', chunkStream, { filename: 'chunk.mp4' });

              return await axios.post(
                `https://graph-video.facebook.com/v19.0/${pageId}/videos`, 
                chunkForm,
                {
                  headers: chunkForm.getHeaders(),
                  maxBodyLength: Infinity,
                  maxContentLength: Infinity
                }
              );
            });

            // Facebook tells us where to start the next chunk. 
            // Fallback to our manual calculation just in case FB returns undefined
            const nextStart = parseInt(transferRes.data.start_offset, 10);
            startOffset = isNaN(nextStart) ? currentEndOffset : nextStart;
          }

          // PHASE 3: FINISH
          logger.info('🎬', `All chunks uploaded. Finalizing and publishing...`);
          
          await withRetry(() => axios.post(`https://graph-video.facebook.com/v19.0/${pageId}/videos`, null, {
            params: {
              access_token: pageToken,
              upload_phase: 'finish',
              upload_session_id: sessionId,
              description: content || '' 
            }
          }));

          logger.info('✅', `Massive Facebook video published successfully! ID: ${videoId}`);
          return { postId: videoId };

        } finally {
          // Clean up ONLY if we generated a temporary file for download
          if (isTempFile && filePathToUpload && fs.existsSync(filePathToUpload)) {
            fs.unlinkSync(filePathToUpload);
            logger.info('🎬', `Cleaned up temporary disk buffer file.`);
          }
        }
      } 
      
      // 3. MULTI-PHOTO POST (Facebook "carousel")
      // Facebook has no carousel type like Instagram. A multi-photo Page post is made by:
      //   a) uploading every photo with published=false (gives a photo ID, nothing appears yet)
      //   b) creating ONE /feed post that attaches all those photo IDs
      else if (mediaUrls.filter(u => u?.trim() && !/\.(mp4|mov|webm|avi|mkv)/i.test(u)).length > 1) {
        const imageUrls = mediaUrls
          .filter(u => u?.trim() && !/\.(mp4|mov|webm|avi|mkv)/i.test(u))
          .slice(0, 10);

        logger.info('🖼️', `Facebook: Uploading ${imageUrls.length} photos for a multi-photo post on page ${pageId}`);

        // a) Upload each photo unpublished, in order, so the post keeps the user's order
        const photoIds = [];
        for (const url of imageUrls) {
          const photoRes = await withRetry(() => axios.post(`https://graph.facebook.com/v19.0/${pageId}/photos`, {
            url: encodeURI(url),
            published: false,
            access_token: pageToken
          }));
          photoIds.push(photoRes.data.id);
        }

        // b) One feed post with all photos attached
        const attached_media = photoIds.map(id => ({ media_fbid: id }));
        const res = await axios.post(`https://graph.facebook.com/v19.0/${pageId}/feed`, {
          message: content || '',
          attached_media,
          access_token: pageToken
        });

        logger.info('✅', `Facebook multi-photo post published! ID: ${res.data.id} (${photoIds.length} photos)`);
        return { postId: res.data.id };
      }

      // 4. NATIVE PHOTO UPLOAD (single image)
      else {
        logger.info('🖼️', `Facebook: Uploading native photo to page ${pageId}`);
        const res = await axios.post(`https://graph.facebook.com/v19.0/${pageId}/photos`, {
          caption: content || '',
          url: encodeURI(mediaUrl),
          access_token: pageToken
        });
        
        logger.info('✅', `Facebook photo published successfully! ID: ${res.data.id || res.data.post_id}`);
        return { postId: res.data.id || res.data.post_id };
      }
      
    } catch (error) {
      const errorMsg = error.response?.data?.error?.message || error.message;
      logger.error('❌', `Facebook Error Details: ${JSON.stringify(error.response?.data || error.message)}`);
      throw new Error(`Facebook API Error: ${errorMsg}`);
    }
  },

  // ─── Instagram ───────────────────────────────────────────────
  instagram: async ({ pageToken, igAccountId, content, mediaUrls, mediaType }) => {
    const urls     = (mediaUrls || []).filter(u => u?.trim());
    const postType = mediaType || detectIGMediaType(urls);

    logger.info('📷', `Instagram publish — type: ${postType}, igId: ${igAccountId}`);

    if (postType === 'CAROUSEL') {
      const itemIds = [];
      for (const url of urls) {
        const itemRes  = await fetch(`${igHost(pageToken)}/${igAccountId}/media`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ image_url: url, is_carousel_item: true, access_token: pageToken }),
        });
        const itemData = await itemRes.json();
        if (itemData.error) throw new Error(`Instagram carousel item: ${itemData.error.message}`);
        itemIds.push(itemData.id);
      }

      const carouselRes  = await fetch(`${igHost(pageToken)}/${igAccountId}/media`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ media_type: 'CAROUSEL', children: itemIds.join(','), caption: content, access_token: pageToken }),
      });
      const carouselData = await carouselRes.json();
      if (carouselData.error) throw new Error(`Instagram carousel container: ${carouselData.error.message}`);
      return await publishIGContainer(igAccountId, carouselData.id, pageToken);
    }

    if (postType === 'REELS') {
      const safeUrl      = encodeURI(urls[0]);
      const containerRes = await fetch(`${igHost(pageToken)}/${igAccountId}/media`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ media_type: 'REELS', video_url: safeUrl, caption: content, access_token: pageToken }),
      });
      const containerData = await containerRes.json();
      if (containerData.error) throw new Error(`Instagram reel container: ${containerData.error.message}`);
      if (!containerData.id)   throw new Error(`Instagram reel: No container ID. Response: ${JSON.stringify(containerData)}`);

      await waitForMediaProcessing(containerData.id, pageToken);
      return await publishIGContainer(igAccountId, containerData.id, pageToken);
    }

    if (postType === 'IMAGE') {
      const containerRes = await fetch(`${igHost(pageToken)}/${igAccountId}/media`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ image_url: urls[0], caption: content, access_token: pageToken }),
      });
      const containerData = await containerRes.json();
      if (containerData.error) throw new Error(`Instagram image container: ${containerData.error.message}`);
      return await publishIGContainer(igAccountId, containerData.id, pageToken);
    }

    throw new Error(
      'Instagram requires at least one image or video URL. ' +
      'Text-only posts are not supported by the Instagram API.'
    );
  },

  // ─── Stubs ────────────────────────────────────────────────────
  twitter:   async () => { throw new Error('Twitter publisher not implemented yet'); },
  linkedin:  async () => { throw new Error('LinkedIn publisher not implemented yet'); },
  tiktok:    async () => { throw new Error('TikTok publisher not implemented yet'); },
  pinterest: async () => { throw new Error('Pinterest publisher not implemented yet'); },
  reddit:    async () => { throw new Error('Reddit publisher not implemented yet'); },
  discord:   async () => { throw new Error('Discord publisher not implemented yet'); },
  telegram:  async () => { throw new Error('Telegram publisher not implemented yet'); },

  // ─── YouTube ──────────────────────────────────────────────────
  youtube: async ({
    account,
    content,
    mediaUrls,
    platformPostId, 
    youtubeTitle,
    youtubeTags        = [],
    youtubeCategory    = '22',   
    youtubePrivacy     = 'public',
    youtubeMadeForKids = false,
    youtubeThumbnailUrl 
  }) => {
    // 1. Initialize OAuth client
    const oauth2Client = new google.auth.OAuth2(
      process.env.YOUTUBE_CLIENT_ID,
      process.env.YOUTUBE_CLIENT_SECRET
    );

    const decryptedRefresh = account.refreshToken ? decrypt(account.refreshToken) : null;

    if (decryptedRefresh) {
      logger.info('▶️', 'YouTube: Refresh token found! Fetching a brand new access token from Google...');
      oauth2Client.setCredentials({ refresh_token: decryptedRefresh });

      try {
        await oauth2Client.getAccessToken();
        logger.info('▶️', '✅ YouTube token successfully auto-refreshed in the background!');
      } catch (tokenErr) {
        throw new Error(`Google rejected the refresh token. You must reconnect YouTube on the dashboard. Details: ${tokenErr.message}`);
      }
    } else {
      logger.info('▶️', 'YouTube: No refresh token found, using standard access token.');
      oauth2Client.setCredentials({
        access_token: decrypt(account.accessToken),
      });
    }

    const youtubeApi = google.youtube({ version: 'v3', auth: oauth2Client });
    // 🆕 YouTube rejects the whole upload ("invalid video keywords") if tags contain < > or #,
    // are empty/duplicated, or add up to more than 500 characters — clean them first
    const tagsArray = [];
    let tagChars = 0;
    for (const raw of (Array.isArray(youtubeTags) ? youtubeTags : String(youtubeTags || '').split(','))) {
      const tag = String(raw || '').replace(/[<>#,"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!tag || tagsArray.some(t => t.toLowerCase() === tag.toLowerCase())) continue;
      const cost = tag.length + (tag.includes(' ') ? 2 : 0) + (tagsArray.length ? 1 : 0);
      if (tagChars + cost > 480) break;
      tagsArray.push(tag);
      tagChars += cost;
    }

    // ✨ THE FIX: Safely truncate titles to YouTube's strict 100-character limit
    // 🆕 YouTube rejects "<" and ">" in titles and descriptions
    let safeTitle = (youtubeTitle || 'New Video').replace(/[<>]/g, '').trim() || 'New Video';
    if (safeTitle.length > 100) {
      safeTitle = safeTitle.substring(0, 97) + '...';
      logger.info('▶️', 'YouTube title exceeded 100 characters. Automatically truncated to fit API limits.');
    }

    // ─────────────────────────────────────────────────────────────
    // MODE A: UPDATE EXISTING METADATA (PREVENTS DUPLICATE VIDEO)
    // ─────────────────────────────────────────────────────────────
    if (platformPostId) {
      logger.info('▶️', `YouTube running in EDIT mode for Video ID: ${platformPostId}`);
      try {
        await youtubeApi.videos.update({
          part: 'snippet,status',
          requestBody: {
            id: platformPostId,
            snippet: {
              title:       safeTitle, // <-- Applied safe title
              description: String(content || '').replace(/[<>]/g, '').slice(0, 5000), // 🆕 YouTube rejects < >
              tags:        tagsArray,
              categoryId:  youtubeCategory,
            },
            status: {
              privacyStatus:           youtubePrivacy,
              selfDeclaredMadeForKids: Boolean(youtubeMadeForKids),
            },
          },
        });

        logger.info('▶️', `✅ YouTube Video metadata updated successfully!`);
        return { postId: platformPostId };
      } catch (error) {
        logger.error('▶️', `YouTube video update error: ${error.message}`);
        throw new Error(`YouTube Update Error: ${error.message}`);
      }
    }
    // ─────────────────────────────────────────────────────────────
    // MODE B: FRESH UPLOAD (ONLY RUNS ON FIRST PUBLISH)
    // ─────────────────────────────────────────────────────────────
    if (!mediaUrls || mediaUrls.length === 0) {
      throw new Error('YouTube requires a video file.');
    }

    const videoUrl = mediaUrls[0].trim(); 
    const hasValidExtension = /\.(mp4|mov|webm|avi|mkv)/i.test(videoUrl);

    if (!hasValidExtension) {
      throw new Error('YouTube requires a valid video format (mp4, mov, webm, avi, mkv).');
    }

    // 🆕 Find the file even if its name has "!", "?", "#", spaces or %-encoding in it
    const rawFilename = videoUrl.split('/uploads/').pop().split('/').pop();
    const safeDecode = (v) => { try { return decodeURIComponent(v); } catch (_) { return v; } };
    const candidates = [...new Set([
      safeDecode(rawFilename),
      rawFilename,
      safeDecode(rawFilename.split(/[?#]/)[0]),
      safeDecode(rawFilename.replace(/\+/g, ' ')),
    ])].map(name => path.basename(name)).filter(Boolean);
    const filename = candidates.find(name => fs.existsSync(path.join(__dirname, '../uploads', name))) || candidates[0];
    const localFilePath = path.join(__dirname, '../uploads', filename);

    if (!fs.existsSync(localFilePath)) {
      throw new Error(`Video file not found on server: ${filename}`);
    }

    const fileSize = fs.statSync(localFilePath).size;
    logger.info('▶️', `Starting fresh YouTube upload — file: ${filename} (${fileSize} bytes)`);

    try {
      const uploadRes = await youtubeApi.videos.insert({
        part: 'snippet,status',
        requestBody: {
          snippet: {
            title:       safeTitle, // <-- Applied safe title
            description: String(content || '').replace(/[<>]/g, '').slice(0, 5000), // 🆕 YouTube rejects < >
            tags:        tagsArray,
            categoryId:  youtubeCategory,
          },
          status: {
            privacyStatus:           youtubePrivacy,
            selfDeclaredMadeForKids: Boolean(youtubeMadeForKids),
          },
        },
        media: {
          body: fs.createReadStream(localFilePath),
        },
      });

      const videoId = uploadRes.data.id;
      logger.info('▶️', `✅ YouTube upload complete — Video ID: ${videoId}`);

      // ─── 🆕 CUSTOM THUMBNAIL ────────────────────────────────────────
      // YouTube only accepts a thumbnail once the video has FINISHED PROCESSING (always true for Shorts),
      // so this runs in the background: wait for processing, then set it (with retries).
      // The publish result is not delayed by this.
      if (youtubeThumbnailUrl) {
        setYouTubeThumbnailWhenReady(youtubeApi, videoId, youtubeThumbnailUrl)
          .catch(err => logger.error('YouTube thumbnail', err.message));
      }

      // We always return success here because the video uploaded perfectly
      return { postId: videoId };

    } catch (error) {
      logger.error('▶️', `YouTube upload error: ${error.message}`);
      throw new Error(`YouTube API Error: ${error.message}`);
    }
  },
};

// Add this near the top of your file, outside your exports
const withRetry = async (fn, maxRetries = 3, delayMs = 2000) => {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await fn();
    } catch (error) {
      attempt++;
      if (attempt >= maxRetries) throw error; // Give up after max retries
      console.warn(`⚠️ Network request failed. Retrying... (${attempt}/${maxRetries})`);
      await new Promise(resolve => setTimeout(resolve, delayMs)); // Wait before retrying
    }
  }
};

// 🆕 Instagram Login tokens ("IG...") must use graph.instagram.com; Page tokens keep graph.facebook.com
const igHost = (token) => (String(token || '').startsWith('IG')
  ? 'https://graph.instagram.com'
  : 'https://graph.facebook.com/v19.0');

// ═══════════════════════════════════════════════════════════════
// INSTAGRAM HELPERS
// ═══════════════════════════════════════════════════════════════

const detectIGMediaType = (urls) => {
  if (!urls?.length) return 'TEXT';
  if (urls.length > 1) return 'CAROUSEL';
  const url = urls[0].toLowerCase();
  if (url.includes('.mp4') || url.includes('.mov') || url.includes('video')) return 'REELS';
  return 'IMAGE';
};
const publishIGContainer = async (igAccountId, creationId, pageToken) => {
  logger.info('📷', `Publishing container ${creationId}...`);

  let attempt = 1;
  const maxAttempts = 3;

  while (attempt <= maxAttempts) {
    const publishRes  = await fetch(`${igHost(pageToken)}/${igAccountId}/media_publish`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ creation_id: creationId, access_token: pageToken }),
    });
    const publishData = await publishRes.json();

    // ✨ 1. SUCCESS: The post went through!
    if (publishData.id && !publishData.error) {
      logger.info('📷', `✅ Instagram published — postId: ${publishData.id}`);
      return { postId: publishData.id };
    }

    // ✨ 2. THE FIX: If Meta is lagging, wait 5 seconds and loop again
    if (publishData.error && publishData.error.message.includes('Media ID is not available')) {
      if (attempt < maxAttempts) {
        console.log('📷', `Meta servers lagging. Pausing for 5 seconds... (Attempt ${attempt}/${maxAttempts})`);
        await new Promise(resolve => setTimeout(resolve, 5000));
        attempt++;
        continue; // Starts the loop over to try again
      }
    }

    // ✨ 3. FATAL ERROR: Any other error, or if we run out of tries, throw it
    if (publishData.error) throw new Error(`Instagram publish: ${publishData.error.message}`);
    throw new Error(`Instagram publish failed: ${JSON.stringify(publishData)}`);
  }
};
async function waitForMediaProcessing(containerId, accessToken, maxAttempts = 30) {
  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  for (let i = 0; i < maxAttempts; i++) {
    await delay(10000);

    const response = await fetch(
      `${igHost(accessToken)}/${containerId}?fields=status_code&access_token=${accessToken}`
    );
    const data = await response.json();

    if (data.error) {
      if (data.error.message.includes('Authorization')) {
        throw new Error('Meta API Outage: Instagram is currently unable to process Reels. Please try again later.');
      }
      throw new Error(`Instagram API Error: ${data.error.message}`);
    }

    if (data.status_code === 'FINISHED') return true;
    if (data.status_code === 'ERROR')    throw new Error('Instagram failed to process the video.');

    logger.info('📷', `Reel processing: ${JSON.stringify(data)} — attempt ${i + 1}/${maxAttempts}`);
  }

  throw new Error('Timeout: Instagram took too long to process the video container.');
}

// ═══════════════════════════════════════════════════════════════
// CORE: publish one account
// ═══════════════════════════════════════════════════════════════

const publishToAccount = async (account, post) => {
  const platform  = account.platform.toLowerCase();
  const publisher = publishers[platform];

  if (!publisher) throw new Error(`No publisher for platform: ${platform}`);

  const accessToken = decrypt(account.accessToken);
  const content     = post.content;
  const mediaUrls   = post.mediaUrls;
  const mediaType   = post.mediaType;

  // 🆕 Look for any existing post ID saved in your platformResults schema array
  const existingResult = post.platformResults?.find(
    r => r.platform.toLowerCase() === platform
  );
  const platformPostId = existingResult?.platformPostId || null;

  // ── Facebook Routine ───────────────────────────────────────
  if (platform === 'facebook') {
    const selectedPages = (account.pages || []).filter(p => p.isSelected);
    
    // 🕵️ DEBUG TRAP: See exactly what the publisher receives
    logger.info('🕵️', `Publisher received ${selectedPages.length} selected pages for account ${account.accountId}`);
    
    if (!selectedPages.length) {
      // Print the available pages so we can see why it didn't match
      const availablePages = (account.pages || []).map(p => p.pageId).join(', ');
      throw new Error(`Facebook: no pages selected for posting! Available pages in memory: [${availablePages}]`);
    }

    const results = [];
    for (const page of selectedPages) {
      try {
        const pageToken = decrypt(page.pageAccessToken);
        const result    = await publisher({ accessToken, pageToken, accountId: account.accountId, pageId: page.pageId, content, mediaUrls });
        results.push({ pageId: page.pageId, pageName: page.pageName, postId: result.postId, status: 'published' });
      } catch (err) {
        results.push({ pageId: page.pageId, pageName: page.pageName, status: 'failed', error: err.message });
      }
    }
    const firstSuccess = results.find(r => r.status === 'published');
    if (!firstSuccess) throw new Error(results.map(r => r.error).join(', '));
    return { postId: firstSuccess.postId, status: 'published', pages: results };
  }

  // ── Instagram Routine ──────────────────────────────────────
  if (platform === 'instagram') {
    const page = (account.pages || [])[0];
    // 🆕 Connected via Facebook → Page token. Connected with Instagram Login (no Page) → the Instagram token.
    const igToken = page?.pageAccessToken ? decrypt(page.pageAccessToken) : accessToken;
    if (!igToken) throw new Error('Instagram: access token not found. Please reconnect Instagram.');

    const result = await publisher({
      accessToken,
      pageToken: igToken,
      igAccountId: account.accountId,
      content,
      mediaUrls,
      mediaType
    });

    return {
      postId: result.postId,
      status: 'published',
      pages:  page ? [{ pageId: page.pageId, pageName: page.pageName, postId: result.postId, status: 'published' }] : []
    };
  }

  // ── YouTube & Other Generic Platforms ──────────────────────
  // 🆕 Forwards the video ID alongside all the extended fields from your Post schema
  return await publisher({ 
    account, 
    accessToken, 
    accountId: account.accountId, 
    content,
    mediaUrls,
    platformPostId, // 👈 CRUCIAL: Enables metadata updating!
    youtubeTitle:       post.youtubeTitle,
    youtubeTags:        post.youtubeTags,
    youtubeCategory:    post.youtubeCategory,
    youtubePrivacy:     post.youtubePrivacy,
    youtubeMadeForKids: post.youtubeMadeForKids,
    youtubeThumbnailUrl: post.youtubeThumbnail, // ✨ THE FIX: Hand the image to the publisher!
    snapchatOptions:    post.snapchatOptions    // 🆕 Snapchat: Story / Saved Story / Spotlight (ignored by other platforms)
  });
};

// ═══════════════════════════════════════════════════════════════
// MAIN EXPORT
// ═════════════════════════════════════════════════════ ══════════


// ── 🆕 YouTube custom thumbnail ─────────────────────────────────────────────
// Reads the image (our /uploads file or any URL), makes it a JPEG under YouTube's 2 MB limit,
// waits until YouTube has processed the video, then sets it. Retries a few times.
const sleepMs = (ms) => new Promise(r => setTimeout(r, ms));

const loadThumbnailBuffer = async (thumbUrl) => {
  const filename = String(thumbUrl).split('?')[0].split('/').pop();
  const localPath = path.join(__dirname, '../uploads', filename);
  let buffer;
  if (filename && fs.existsSync(localPath)) {
    buffer = await fs.promises.readFile(localPath);            // our own upload → no HTTP round-trip
  } else if (/^https?:\/\//i.test(thumbUrl)) {
    buffer = Buffer.from((await axios.get(thumbUrl, { responseType: 'arraybuffer', timeout: 60000 })).data);
  } else {
    throw new Error(`Thumbnail file not found: ${thumbUrl}`);
  }
  let sharp = null;
  try { sharp = require('sharp'); } catch (_) { /* optional */ }
  if (!sharp) return { buffer, mimeType: /\.png$/i.test(filename) ? 'image/png' : 'image/jpeg' };
  // JPEG, max 1920px, under 2 MB (YouTube's limit)
  try {
    await sharp(buffer).metadata();
  } catch (_) {
    return { buffer, mimeType: /\.png$/i.test(filename) ? 'image/png' : 'image/jpeg' }; // unknown format → send as is
  }
  let quality = 90;
  let out = await sharp(buffer).rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).jpeg({ quality }).toBuffer();
  while (out.length > 1.9 * 1024 * 1024 && quality > 40) {
    quality -= 15;
    out = await sharp(buffer).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).jpeg({ quality }).toBuffer();
  }
  return { buffer: out, mimeType: 'image/jpeg' };
};

const setYouTubeThumbnailWhenReady = async (youtubeApi, videoId, thumbUrl) => {
  const { Readable } = require('stream');
  const { buffer, mimeType } = await loadThumbnailBuffer(thumbUrl);

  // 1. Wait for YouTube to finish processing (up to ~10 minutes)
  const started = Date.now();
  for (;;) {
    let status = null;
    try {
      const { data } = await youtubeApi.videos.list({ part: ['processingDetails', 'status'], id: [videoId] });
      status = data.items?.[0]?.processingDetails?.processingStatus || null;
      if (data.items?.[0]?.status?.uploadStatus === 'processed') status = 'succeeded';
    } catch (e) {
      logger.info('▶️', `Thumbnail: could not read processing status yet (${e.message})`);
    }
    if (status === 'succeeded') break;
    if (status === 'failed' || status === 'terminated') throw new Error(`video processing ${status}, thumbnail not set`);
    if (Date.now() - started > 10 * 60 * 1000) { logger.info('▶️', 'Thumbnail: video still processing after 10 min — trying anyway'); break; }
    await sleepMs(15000);
  }

  // 2. Set it (retry: YouTube sometimes needs a little longer after "succeeded")
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await youtubeApi.thumbnails.set({ videoId, media: { mimeType, body: Readable.from(buffer) } });
      logger.success(`YouTube thumbnail set for ${videoId}`);
      return true;
    } catch (err) {
      const message = err.response?.data?.error?.message || err.message;
      const reason = err.response?.data?.error?.errors?.[0]?.reason || '';
      if (/permission|forbidden/i.test(`${message} ${reason}`) && attempt >= 2) {
        logger.error('YouTube thumbnail', `not allowed for this channel: ${message}. Verify the channel's phone number in YouTube Studio → Settings → Channel → Feature eligibility.`);
        return false;
      }
      if (attempt === 4) throw new Error(message);
      logger.info('▶️', `Thumbnail attempt ${attempt} failed (${message}) — retrying in 30s`);
      await sleepMs(30000);
    }
  }
  return false;
};

// 🆕 Best-effort link to the live post, saved with the result ("View on YouTube" etc. in the UI).
//    Never throws — a missing link must not turn a successful publish into a failure.
const graphPermalink = async (id, token, field) => {
  try {
    const res = await axios.get(`${igHost(token)}/${id}`, { params: { fields: field, access_token: token }, timeout: 8000 });
    return res.data?.[field] || null;
  } catch { return null; }
};
const resolvePermalinks = async (account, result) => {
  const platform = String(account.platform || '').toLowerCase();
  const id = result.postId;
  try {
    if (platform === 'youtube' && id) return { url: `https://www.youtube.com/watch?v=${id}`, pages: result.pages || [] };
    if ((platform === 'twitter' || platform === 'x') && id) return { url: `https://x.com/i/web/status/${id}`, pages: result.pages || [] };
    if (platform === 'snapchat' && result.permalinkUrl) return { url: result.permalinkUrl, pages: [] }; // 🆕 Snapchat profile link
    if (platform === 'instagram' && id && !(account.pages || []).length) { // 🆕 Instagram Login account (no Page)
      return { url: await graphPermalink(id, decrypt(account.accessToken), 'permalink'), pages: [] };
    }
    if (platform === 'facebook' || platform === 'instagram') {
      const field = platform === 'facebook' ? 'permalink_url' : 'permalink';
      const pages = await Promise.all((result.pages || []).map(async (pg) => {
        if (pg.status !== 'published' || !pg.postId) return pg;
        const acctPage = (account.pages || []).find((p) => p.pageId === pg.pageId);
        const token = acctPage?.pageAccessToken ? decrypt(acctPage.pageAccessToken) : null;
        const url = token ? await graphPermalink(pg.postId, token, field) : null;
        return { ...pg, permalinkUrl: url };
      }));
      return { url: pages.find((p) => p.permalinkUrl)?.permalinkUrl || null, pages };
    }
  } catch { /* ignore */ }
  return { url: null, pages: result.pages || [] };
};

// 🆕 Facebook/Instagram/YouTube said the saved sign-in no longer works (error 190 / "session has been
// invalidated" / "refresh token" rejected). No refresh can fix that: the user must reconnect.
// We mark the account so the Accounts page shows "Reconnect needed" (cleared by reconnecting).
const SIGNED_OUT_RE = /error validating access token|session has been invalidated|session has expired|has not authorized application|user has logged out|code"?:\s*190|invalid_grant|rejected the refresh token|sign-in expired/i;
const markSignedOut = async (account, message = '') => {
  if (!account?.id || !SIGNED_OUT_RE.test(String(message))) return;
  try {
    const SocialAccount = require('../models/SocialAccount');
    const name = String(account.platform || '').replace(/^./, (c) => c.toUpperCase());
    await SocialAccount.updateOne({ id: account.id }, { $set: {
      'insights.status': 'needs_permission',
      'insights.message': `${name} signed this account out (password change, security check or removed access). Reconnect it on the Accounts page.`,
      'insights.syncedAt': new Date(),
    } });
  } catch (e) { logger.error('Could not mark account as signed out', e.message); }
};

// Keeps a post that is being sent marked as alive, and saves each finished account at once.
// If the server stops, we then know exactly which accounts are already live.
const saveProgress = (post, results) => Post.updateOne(
  { id: post.id, status: 'publishing' },
  { $set: { updatedAt: new Date(), ...(results ? { platformResults: mergeResults(post.platformResults || [], results) } : {}) } },
).catch((e) => logger.error('Could not save publish progress', e.message));

const publishPostToPlatforms = async (post, accounts) => {
  const alive = setInterval(() => saveProgress(post), 60 * 1000);
  try { return await publishAll(post, accounts); } finally { clearInterval(alive); }
};

const publishAll = async (post, accounts) => {
  const platformResults = [];

  for (const account of accounts) {
    try {
      const result = await publishToAccount(account, post);
      const links  = await resolvePermalinks(account, result);
      platformResults.push({
        platform:       account.platform,
        accountId:      account.accountId,
        platformPostId: result.postId,
        status:         'published',
        publishedAt:    new Date(),
        permalinkUrl:   links.url,
        pages:          links.pages,
      });
    } catch (error) {
      logger.error(`❌ Failed to publish to ${account.platform}`, error.message);
      await markSignedOut(account, error.message); // 🆕 flag "Reconnect needed" on the Accounts page
      platformResults.push({
        platform:  account.platform,
        accountId: account.accountId,
        status:    'failed',
        error:     error.message,
      });
    }
    if (accounts.length > 1) await saveProgress(post, platformResults);
  }

  const allFailed   = platformResults.every(r => r.status === 'failed');
  const finalStatus = allFailed ? 'failed' : 'published';
  return { status: finalStatus, platformResults };
};

const registerPublisher = (platform, handler) => {
  publishers[platform.toLowerCase()] = handler;
  logger.info(`📌 Publisher registered for: ${platform}`);
};

module.exports = { publishPostToPlatforms, registerPublisher };

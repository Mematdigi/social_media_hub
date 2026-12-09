// services/snapchatPublisher.js
// ─────────────────────────────────────────────────────────────────────────────
// Publishes to Snapchat Public Profiles: Story, Saved Story, Spotlight.
// Registers itself with registerPublisher('snapchat', ...) — publishService.js is not rewritten.
//
// Flow (Snap Public Profile API → Profile Asset Management):
//   1. Create media container   POST /v1/public_profiles/{profile_id}/media   { type, name, key, iv }
//   2. Encrypt the file         AES-256-CBC, 32-byte key + 16-byte IV (both sent base64)
//   3. Upload encrypted parts   POST {add_path}      multipart: action=ADD, file, part_number   (≤ 32 MB per part)
//   4. Finalize                 POST {finalize_path} multipart: action=FINALIZE
//   5. Create the post          Story:        POST /v1/public_profiles/{id}/stories       { media_id }
//                               Saved Story:  POST /v1/public_profiles/{id}/saved_stories { saved_stories:[{title, snap_sources:[{media_id}]}] }
//                               Spotlight:    POST /v1/public_profiles/{id}/spotlights    { media_id, description, locale, skip_save_to_profile }
//
// Media rules (docs): video must be .mp4, 5–60 s, at least 540x960 px. A media object is valid for 24 h.
// Snap does not document a media-status endpoint, so step 5 is retried while Snap is still processing the upload.
// ─────────────────────────────────────────────────────────────────────────────

const fs      = require('fs');
const os      = require('os');
const path    = require('path');
const crypto  = require('crypto');
const { spawn }    = require('child_process');
const { pipeline } = require('stream/promises');
const axios    = require('axios');
const FormData = require('form-data');

const logger = require('../utils/logger');
const snap   = require('./snapchatService');
const { registerPublisher } = require('./publishService');

const { SnapError } = snap;

const UPLOADS_DIR   = path.join(__dirname, '../uploads');
const CHUNK_SIZE    = 32 * 1024 * 1024;           // Snap: parts of up to 32 MB
const MAX_PARTS     = 35;                          // Snap: part_number 1..35
const MAX_FILE_SIZE = 1024 * 1024 * 1024;          // Snap: up to 1 GB

const MIN_WIDTH = 540, MIN_HEIGHT = 960;           // Snap minimum resolution
const MIN_SECONDS = 5, MAX_SECONDS = 60;           // Snap story/spotlight length
const TARGET_RATIO = 9 / 16;

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.avi', '.mkv', '.mpeg', '.mpg', '.3gp']);
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.heic']);
const MIME_EXT  = {
  'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'video/x-matroska': '.mkv', 'video/x-msvideo': '.avi',
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif',
};

const FFMPEG  = process.env.FFMPEG_PATH  || 'ffmpeg';
const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';
const AUTO_FIT = String(process.env.SNAPCHAT_AUTO_FIT || 'true').toLowerCase() !== 'false';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── small helpers ───────────────────────────────────────────────────────────
const run = (bin, args, timeoutMs = 10 * 60 * 1000) => new Promise((resolve, reject) => {
  let out = '', err = '';
  let child;
  try { child = spawn(bin, args); } catch (e) { return reject(e); }
  const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`${bin} timed out`)); }, timeoutMs);
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
  child.on('error', (e) => { clearTimeout(timer); reject(e); });
  child.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }); });
});

const binaryCache = new Map();
const hasBinary = async (bin) => {
  if (binaryCache.has(bin)) return binaryCache.get(bin);
  let ok = false;
  try { ok = (await run(bin, ['-version'], 10000)).code === 0; } catch { ok = false; }
  binaryCache.set(bin, ok);
  return ok;
};

/** Depth-first search for the first value stored under `key` (Snap nests ids differently per endpoint). */
const findKey = (obj, key) => {
  if (!obj || typeof obj !== 'object') return undefined;
  if (obj[key] !== undefined && obj[key] !== null && typeof obj[key] !== 'object') return obj[key];
  for (const v of Object.values(obj)) {
    const found = findKey(v, key);
    if (found !== undefined) return found;
  }
  return undefined;
};

// ─── options ─────────────────────────────────────────────────────────────────
const TYPES = ['STORY', 'SAVED_STORY', 'SPOTLIGHT'];

const normalizeOptions = (raw, content) => {
  const o = raw && typeof raw === 'object' ? raw : {};
  const type = String(o.type || 'STORY').toUpperCase().replace(/[\s-]+/g, '_');
  if (!TYPES.includes(type)) throw new SnapError(`Unknown Snapchat post type "${o.type}". Use Story, Saved Story or Spotlight.`, 'bad_request');

  const text = String(content || '').replace(/\s+/g, ' ').trim();
  return {
    type,
    // Saved Story title: max 45 chars
    title: String(o.title || text || 'Saved story').slice(0, 45),
    // Spotlight description: max 160 chars (hashtags allowed)
    description: String(o.description || String(content || '').trim()).slice(0, 160),
    locale: String(o.locale || process.env.SNAPCHAT_LOCALE || 'en_US'),
    skipSaveToProfile: Boolean(o.skipSaveToProfile),
  };
};

// ─── media: find / download ──────────────────────────────────────────────────
const extOf = (p) => path.extname(String(p || '').split('?')[0]).toLowerCase();

const kindFromExt = (ext) => (VIDEO_EXT.has(ext) ? 'VIDEO' : IMAGE_EXT.has(ext) ? 'IMAGE' : null);

/** Returns { file, kind, temp } — uses our own /uploads file when possible, otherwise downloads the URL. */
const materializeMedia = async (url, tmpDir) => {
  const clean = String(url || '').split('?')[0];
  const base = path.basename(decodeURIComponent(clean));       // basename → no path traversal
  const localPath = path.join(UPLOADS_DIR, base);
  if (base && /\/uploads\//.test(clean) && fs.existsSync(localPath)) {
    const kind = kindFromExt(extOf(base));
    if (!kind) throw new SnapError(`Unsupported media type "${extOf(base) || 'unknown'}" for Snapchat.`, 'bad_request');
    return { file: localPath, kind, temp: false };
  }

  if (!/^https?:\/\//i.test(url)) throw new SnapError(`Snapchat: media file not found (${url}).`, 'bad_request');

  const res = await axios.get(url, { responseType: 'stream', timeout: 5 * 60 * 1000, maxContentLength: MAX_FILE_SIZE });
  let ext = extOf(clean);
  const mime = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!kindFromExt(ext) && MIME_EXT[mime]) ext = MIME_EXT[mime];
  const kind = kindFromExt(ext);
  if (!kind) { res.data.destroy(); throw new SnapError('Snapchat: could not tell if the media is an image or a video.', 'bad_request'); }

  const dest = path.join(tmpDir, `source${ext}`);
  await pipeline(res.data, fs.createWriteStream(dest));
  return { file: dest, kind, temp: true };
};

// ─── media: validate / convert ───────────────────────────────────────────────
const probeVideo = async (file) => {
  if (!(await hasBinary(FFPROBE))) return null;
  try {
    const r = await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', file], 60000);
    if (r.code !== 0) return null;
    const j = JSON.parse(r.out);
    const s = (j.streams || [])[0] || {};
    return { width: Number(s.width) || 0, height: Number(s.height) || 0, duration: Number(j.format?.duration) || 0 };
  } catch { return null; }
};

const ratioOk = (w, h) => w > 0 && h > 0 && Math.abs(w / h - TARGET_RATIO) <= 0.02;

const prepareVideo = async (file, tmpDir) => {
  const info = await probeVideo(file);
  if (!info) {
    logger.info('⚠️', 'Snapchat: ffprobe not found — video length/size checks skipped');
    if (extOf(file) !== '.mp4') throw new SnapError('Snapchat needs an .mp4 video, and ffmpeg is not installed on the server to convert it.', 'bad_request');
    return file;
  }

  if (info.duration && (info.duration < MIN_SECONDS - 0.2 || info.duration > MAX_SECONDS + 0.2)) {
    throw new SnapError(
      `Snapchat videos must be ${MIN_SECONDS}–${MAX_SECONDS} seconds long (this one is ${Math.round(info.duration)} s).`,
      'bad_request'
    );
  }

  const tooSmall = info.width < MIN_WIDTH || info.height < MIN_HEIGHT;
  const wrongRatio = !ratioOk(info.width, info.height);
  const notMp4 = extOf(file) !== '.mp4';
  const needsConvert = notMp4 || tooSmall || (wrongRatio && AUTO_FIT);
  if (!needsConvert) return file;

  if (!(await hasBinary(FFMPEG))) {
    if (notMp4) throw new SnapError('Snapchat needs an .mp4 video, and ffmpeg is not installed on the server to convert it.', 'bad_request');
    if (tooSmall) throw new SnapError(`Snapchat videos must be at least ${MIN_WIDTH}x${MIN_HEIGHT} px (this one is ${info.width}x${info.height}).`, 'bad_request');
    logger.info('⚠️', 'Snapchat: video is not 9:16 and ffmpeg is not installed — uploading as is');
    return file;
  }

  const out = path.join(tmpDir, 'snapchat-ready.mp4');
  logger.info('🎞️', `Snapchat: converting video (${info.width}x${info.height}) to 1080x1920 mp4`);
  const r = await run(FFMPEG, [
    '-y', '-i', file,
    '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black,setsar=1',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart',
    out,
  ]);
  if (r.code !== 0 || !fs.existsSync(out)) throw new SnapError('Could not convert the video for Snapchat.', 'other');
  return out;
};

const prepareImage = async (file, tmpDir) => {
  let sharp;
  try { sharp = require('sharp'); } catch { return file; }

  let meta;
  try { meta = await sharp(file).metadata(); } catch { throw new SnapError('Snapchat: this image could not be read.', 'bad_request'); }
  const w = meta.width || 0, h = meta.height || 0;
  const ext = extOf(file);
  const formatOk = ext === '.jpg' || ext === '.jpeg' || ext === '.png';
  const sizeOk = w >= MIN_WIDTH && h >= MIN_HEIGHT;
  if (formatOk && sizeOk && (ratioOk(w, h) || !AUTO_FIT)) return file;

  // Fit onto a 1080x1920 canvas (blurred copy as background, original centered) → clean 9:16 JPEG
  const out = path.join(tmpDir, 'snapchat-ready.jpg');
  const W = 1080, H = 1920;
  const background = await sharp(file).rotate().resize(W, H, { fit: 'cover' }).blur(30).modulate({ brightness: 0.7 }).toBuffer();
  const foreground = await sharp(file).rotate().resize(W, H, { fit: 'inside', withoutEnlargement: false }).toBuffer();
  await sharp(background).composite([{ input: foreground, gravity: 'center' }]).jpeg({ quality: 90 }).toFile(out);
  return out;
};

// ─── encrypted upload ────────────────────────────────────────────────────────
const readRange = (file, start, endExclusive) => new Promise((resolve, reject) => {
  const chunks = [];
  fs.createReadStream(file, { start, end: endExclusive - 1 })
    .on('data', (c) => chunks.push(c))
    .on('end', () => resolve(Buffer.concat(chunks)))
    .on('error', reject);
});

const uploadMedia = async (account, filePath, kind) => {
  const size = fs.statSync(filePath).size;
  if (size > MAX_FILE_SIZE) throw new SnapError('Snapchat media can be at most 1 GB.', 'bad_request');

  const tmpEnc = `${filePath}.enc`;
  try {
    const key = crypto.randomBytes(32);
    const iv  = crypto.randomBytes(16);

    // 1. media container
    const container = await snap.withFreshToken(account, (token) =>
      snap.snapApi('post', `/v1/public_profiles/${account.accountId}/media`, token, {
        type: kind,
        name: `socialhub-${Date.now()}`,
        key:  key.toString('base64'),
        iv:   iv.toString('base64'),
      })
    );
    const mediaId      = findKey(container, 'media_id');
    const addPath      = findKey(container, 'add_path');
    const finalizePath = findKey(container, 'finalize_path');
    if (!mediaId || !addPath || !finalizePath) throw new SnapError('Snapchat did not return an upload location for the media.', 'other');

    // 2. encrypt (AES-256-CBC)
    await pipeline(fs.createReadStream(filePath), crypto.createCipheriv('aes-256-cbc', key, iv), fs.createWriteStream(tmpEnc));
    const encSize = fs.statSync(tmpEnc).size;
    const parts = Math.max(1, Math.ceil(encSize / CHUNK_SIZE));
    if (parts > MAX_PARTS) throw new SnapError('Media is too large for Snapchat.', 'bad_request');

    // 3. upload parts
    for (let i = 0; i < parts; i++) {
      const start = i * CHUNK_SIZE;
      const buf = await readRange(tmpEnc, start, Math.min(start + CHUNK_SIZE, encSize));
      await snap.withFreshToken(account, async (token) => {
        const form = new FormData();
        form.append('action', 'ADD');
        form.append('file', buf, { filename: `part-${i + 1}`, contentType: 'application/octet-stream' });
        form.append('part_number', String(i + 1));
        await snap.snapApi('post', addPath, token, form, { headers: form.getHeaders(), timeout: 10 * 60 * 1000 });
      });
      logger.info('⬆️', `Snapchat: uploaded part ${i + 1}/${parts}`);
    }

    // 4. finalize
    await snap.withFreshToken(account, async (token) => {
      const form = new FormData();
      form.append('action', 'FINALIZE');
      await snap.snapApi('post', finalizePath, token, form, { headers: form.getHeaders(), timeout: 5 * 60 * 1000 });
    });

    return mediaId;
  } finally {
    fs.promises.unlink(tmpEnc).catch(() => {});
  }
};

// ─── create the post (retry while Snap is still processing the media) ────────
const NOT_READY = /not\s*ready|processing|pending|in\s*progress|still|uploading|not\s*found|not\s*available|incomplete/i;

const createWithRetry = async (account, makeRequest) => {
  const timeoutMs = Number(process.env.SNAPCHAT_READY_TIMEOUT_MS) || 3 * 60 * 1000;
  const deadline = Date.now() + timeoutMs;
  let attempt = 0;
  for (;;) {
    attempt += 1;
    try {
      return await snap.withFreshToken(account, makeRequest);
    } catch (err) {
      const e = snap.toSnapError(err);
      if (/MEDIA_EXPIRED/i.test(e.message)) throw new SnapError('The Snapchat media upload expired. Please publish again.', 'bad_request');
      const retryable = (e.code === 'bad_request' || e.code === 'other') && NOT_READY.test(e.message);
      if (!retryable || Date.now() > deadline) throw e;
      logger.info('⏳', `Snapchat: media still processing (attempt ${attempt}) — waiting 5 s`);
      await sleep(5000);
    }
  }
};

const createPost = async (account, mediaId, opts) => {
  const base = `/v1/public_profiles/${account.accountId}`;

  if (opts.type === 'SPOTLIGHT') {
    const body = await createWithRetry(account, (token) =>
      snap.snapApi('post', `${base}/spotlights`, token, {
        media_id: mediaId,
        description: opts.description,
        locale: opts.locale,
        skip_save_to_profile: opts.skipSaveToProfile,
      })
    );
    return findKey(body, 'spotlight_id') || findKey(body.spotlights?.[0] || {}, 'id') || mediaId;
  }

  if (opts.type === 'SAVED_STORY') {
    const body = await createWithRetry(account, (token) =>
      snap.snapApi('post', `${base}/saved_stories`, token, {
        saved_stories: [{ title: opts.title, snap_sources: [{ media_id: mediaId }] }],
      })
    );
    return findKey(body.saved_stories?.[0] || body, 'id') || mediaId;
  }

  const body = await createWithRetry(account, (token) =>
    snap.snapApi('post', `${base}/stories`, token, { media_id: mediaId })
  );
  return findKey(body.stories?.[0] || body, 'id') || mediaId;
};

// ─── main publisher ──────────────────────────────────────────────────────────
const publishSnapchat = async ({ account, content, mediaUrls, snapchatOptions }) => {
  snap.assertAvailable(); // sandbox / not configured → clear "access pending" message

  if (!account || !account.accountId) throw new SnapError('Snapchat account is not connected correctly. Please reconnect.', 'needs_reconnect');
  if (snap.isNeedsReconnect(account) && !account.refreshToken) throw new SnapError(snap.NEEDS_RECONNECT_MESSAGE, 'needs_reconnect');

  const urls = (mediaUrls || []).filter(Boolean);
  if (urls.length !== 1) {
    throw new SnapError('Snapchat needs exactly one image or one video per post.', 'bad_request');
  }

  const opts = normalizeOptions(snapchatOptions, content);
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'snapchat-'));

  try {
    // confirm the connection still works + get the username for the link
    const profile = await snap.withFreshToken(account, (token) => snap.getMyProfile(token));

    const media = await materializeMedia(urls[0], tmpDir);
    if (opts.type === 'SPOTLIGHT' && media.kind !== 'VIDEO') {
      throw new SnapError('Snapchat Spotlight needs a video. Choose Story or Saved Story for images.', 'bad_request');
    }
    const ready = media.kind === 'VIDEO' ? await prepareVideo(media.file, tmpDir) : await prepareImage(media.file, tmpDir);

    logger.info('📤', `Snapchat: publishing ${opts.type} (${media.kind}) to profile ${account.accountId}`);
    const mediaId = await uploadMedia(account, ready, media.kind);
    const postId  = await createPost(account, mediaId, opts);

    logger.success(`Snapchat ${opts.type} published (${postId})`);
    return {
      postId:       String(postId),
      status:       'published',
      permalinkUrl: profile.username ? `https://www.snapchat.com/add/${encodeURIComponent(profile.username)}` : null,
      snapchatType: opts.type,
    };
  } finally {
    fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
};

registerPublisher('snapchat', publishSnapchat);

module.exports = { publishSnapchat, normalizeOptions };

// services/uploadService.js — uploads for Create post and the Scheduler (one shared, safe version).
//   • chunk folders are named by a hash of user + upload id, so an id can never point to another folder
//     and nobody can touch another user's upload
//   • files are streamed to disk, never held in memory
//   • the file type comes from the file's own first bytes, not from its name or what the browser says
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { pipeline } = require('stream/promises');
const logger = require('../utils/logger');

const UPLOAD_DIR = path.join(__dirname, '../uploads');
const CHUNKS_DIR = path.join(UPLOAD_DIR, 'chunks');
const TMP_DIR = path.join(UPLOAD_DIR, 'chunks', '_incoming');
fs.mkdirSync(TMP_DIR, { recursive: true });

const MB = 1024 * 1024;
const MAX_FILE = 1024 * MB;
const maxChunk = () => (Number(process.env.MAX_CHUNK_MB) || 25) * MB;
const MAX_CHUNKS = 2000;
const ID_RE = /^[A-Za-z0-9._-]{1,120}$/;

class UploadError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

// ── File type from the first bytes ───────────────────────────────────────────
const detect = (b) => {
  const ascii = (from, to) => b.subarray(from, to).toString('latin1');
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: '.jpg', mime: 'image/jpeg' };
  if (ascii(1, 4) === 'PNG' && b[0] === 0x89) return { ext: '.png', mime: 'image/png' };
  if (/^GIF8[79]a/.test(ascii(0, 6))) return { ext: '.gif', mime: 'image/gif' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { ext: '.webp', mime: 'image/webp' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'AVI ') return { ext: '.avi', mime: 'video/x-msvideo' };
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (/^(heic|heix|hevc|mif1|msf1|avif|avis)/.test(brand)) return { ext: '.heic', mime: 'image/heic' };
    return brand.startsWith('qt') ? { ext: '.mov', mime: 'video/quicktime' } : { ext: '.mp4', mime: 'video/mp4' };
  }
  if (/^(moov|mdat|wide|free|skip|pnot)$/.test(ascii(4, 8))) return { ext: '.mov', mime: 'video/quicktime' }; // older QuickTime
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return b.includes('webm') ? { ext: '.webm', mime: 'video/webm' } : { ext: '.mkv', mime: 'video/x-matroska' };
  if (ascii(0, 4) === 'OggS') return { ext: '.ogg', mime: 'video/ogg' };
  return null;
};
const detectFile = async (file) => {
  const fh = await fs.promises.open(file, 'r');
  try { const { buffer, bytesRead } = await fh.read(Buffer.alloc(64), 0, 64, 0); return detect(buffer.subarray(0, bytesRead)); } finally { await fh.close(); }
};

const cleanName = (name, max = 60) => path.parse(String(name || 'file').replace(/\\/g, '/').split('/').pop()).name
  .normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '').slice(0, max) || 'file';
const newName = (original, ext) => `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${cleanName(original)}${ext}`;
const remove = (p) => fs.promises.rm(p, { recursive: true, force: true }).catch(() => {});

const publicUrl = (req, filename) => {
  const base = String(process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  const host = req.get('host');
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${base || `${local ? 'http' : 'https'}://${host}`}/uploads/${filename}`;
};

const receive = (limit) => {
  const m = multer({ storage: multer.diskStorage({ destination: TMP_DIR, filename: (req, file, cb) => cb(null, crypto.randomUUID()) }), limits: { fileSize: limit, files: 1 } }).single('file');
  return (req, res) => new Promise((resolve, reject) => m(req, res, (err) => {
    if (!err) return resolve();
    return reject(err.code === 'LIMIT_FILE_SIZE' ? new UploadError(`File part is too large (max ${Math.round(limit / MB)} MB)`, 413) : new UploadError(`Upload Error: ${err.message}`));
  }));
};

const sendError = (res, error, chunked) => {
  const status = error instanceof UploadError ? error.status : 500;
  if (status === 500) logger.error('Upload failed', error.message);
  const detail = status === 500 ? 'Failed to upload file' : error.message;
  res.status(status).json(chunked ? { success: false, detail } : { detail });
};

// ── POST /upload — one request ───────────────────────────────────────────────
const single = async (req, res) => {
  try {
    await receive(MAX_FILE)(req, res);
    if (!req.file) throw new UploadError('No file uploaded');
    const type = await detectFile(req.file.path);
    if (!type || type.mime === 'image/heic') throw new UploadError('Invalid file type');
    const filename = newName(req.file.originalname, type.ext);
    await fs.promises.rename(req.file.path, path.join(UPLOAD_DIR, filename));
    res.json({ url: publicUrl(req, filename), filename, mediaType: type.mime.startsWith('video') ? 'VIDEO' : 'IMAGE', mimetype: type.mime, size: req.file.size });
  } catch (error) {
    if (req.file) await remove(req.file.path);
    sendError(res, error, false);
  }
};

// ── POST /upload-chunk ───────────────────────────────────────────────────────
const sessionDir = (userId, id) => {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new UploadError('Invalid upload id');
  return path.join(CHUNKS_DIR, crypto.createHash('sha256').update(`${userId}\n${id}`).digest('hex'));
};
const whole = (v) => (/^\d{1,6}$/.test(String(v ?? '')) ? Number(v) : NaN);

const chunk = async (req, res) => {
  let assembling = null;
  try {
    await receive(maxChunk())(req, res);
    if (!req.file) throw new UploadError('No chunk uploaded');
    const { uploadId, fileId, originalName } = req.body;
    const index = whole(req.body.chunkIndex);
    const total = whole(req.body.totalChunks);
    const dir = sessionDir(req.user.id, fileId || uploadId);
    if (!(total >= 1 && total <= MAX_CHUNKS && index >= 0 && index < total)) throw new UploadError('Invalid chunkIndex or totalChunks');

    await fs.promises.mkdir(dir, { recursive: true });
    await fs.promises.rename(req.file.path, path.join(dir, `chunk_${index}`));

    const parts = (await fs.promises.readdir(dir)).filter((f) => f.startsWith('chunk_'));
    const sizes = await Promise.all(parts.map(async (f) => (await fs.promises.stat(path.join(dir, f))).size));
    const size = sizes.reduce((s, n) => s + n, 0);
    if (size > MAX_FILE) { await remove(dir); throw new UploadError('File is too large (max 1 GB)', 413); }
    if (parts.length < total) {
      return res.status(200).json({ success: true, message: `Chunk ${index} uploaded`, progress: Math.round((parts.length / total) * 100) });
    }

    // Two last chunks can arrive together: only one request can rename the folder and assemble the file
    const work = `${dir}-${crypto.randomBytes(4).toString('hex')}`;
    try { await fs.promises.rename(dir, work); } catch (e) {
      if (e.code === 'ENOENT') return res.status(200).json({ success: true, message: `Chunk ${index} uploaded`, progress: 100 });
      throw e;
    }
    assembling = work;
    const joined = path.join(work, 'joined');
    for (let i = 0; i < total; i += 1) {
      const part = path.join(work, `chunk_${i}`);
      if (!fs.existsSync(part)) throw new UploadError('A part of the file is missing. Please upload it again.');
      await pipeline(fs.createReadStream(part), fs.createWriteStream(joined, { flags: 'a' }));
      await remove(part);
    }

    const type = await detectFile(joined);
    if (!type) throw new UploadError('Invalid file type');
    if (type.mime.startsWith('video')) {
      const filename = newName(originalName, '.mp4'); // the publishers look for .mp4
      await fs.promises.rename(joined, path.join(UPLOAD_DIR, filename));
      return res.status(200).json({ success: true, url: publicUrl(req, filename), filename, mediaType: 'VIDEO', mimetype: 'video/mp4', size });
    }
    const filename = newName(originalName, '.jpg');
    const out = path.join(UPLOAD_DIR, filename);
    try {
      await require('sharp')(joined).rotate().resize(1080, 1080, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85, progressive: false, mozjpeg: true }).withMetadata({ density: 72 }).toFile(out);
    } catch (e) { await remove(out); throw new UploadError(`Image processing failed: ${e.message}`); }
    return res.status(200).json({ success: true, url: publicUrl(req, filename), filename, mediaType: 'IMAGE', mimetype: 'image/jpeg', size: (await fs.promises.stat(out)).size });
  } catch (error) {
    if (req.file) await remove(req.file.path);
    return sendError(res, error, true);
  } finally {
    if (assembling) await remove(assembling);
  }
};

// ── DELETE /upload-chunk/:fileId ─────────────────────────────────────────────
const cancel = async (req, res) => {
  try {
    await remove(sessionDir(req.user.id, req.params.fileId));
    res.status(200).json({ success: true, message: 'Upload cancelled' });
  } catch (error) { sendError(res, error, true); }
};

/** Unfinished uploads older than a day (called by the media cleanup job) */
const removeStaleChunks = async (maxAgeMs = 24 * 3600e3) => {
  for (const root of [CHUNKS_DIR, TMP_DIR]) {
    for (const f of await fs.promises.readdir(root).catch(() => [])) {
      if (f === '_incoming') continue;
      const p = path.join(root, f);
      const st = await fs.promises.stat(p).catch(() => null);
      if (st && Date.now() - st.mtimeMs > maxAgeMs) await remove(p);
    }
  }
};

module.exports = { single, chunk, cancel, removeStaleChunks, detect };

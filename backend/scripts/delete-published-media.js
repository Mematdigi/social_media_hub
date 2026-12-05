// Deletes the server copy of media from PUBLISHED posts now.
// node scripts/delete-published-media.js        → only lists what would be deleted
// node scripts/delete-published-media.js --yes  → deletes
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const YES = process.argv.includes('--yes');
const UPLOADS = path.resolve(process.env.UPLOADS_DIR || path.join(__dirname, '../uploads'));
const nameOf = (url) => {
  if (!url || typeof url !== 'string') return null;
  let p = url; try { p = new URL(url).pathname; } catch (_) {}
  const i = p.indexOf('/uploads/');
  return i === -1 ? null : decodeURIComponent(p.slice(i + 9)).split('?')[0];
};
const filesOf = (post) => [...(post.mediaUrls || []), post.youtubeThumbnail].map(nameOf).filter(Boolean);

(async () => {
  await mongoose.connect(`${process.env.MONGO_URI || 'mongodb://localhost:27017'}/${process.env.DB_NAME || 'SM_Tool'}`);
  const posts = mongoose.connection.db.collection('posts');

  // Files still needed by drafts / scheduled / failed / publishing posts → keep them
  const keep = new Set();
  for await (const p of posts.find({ status: { $ne: 'published' } }, { projection: { mediaUrls: 1, youtubeThumbnail: 1 } })) filesOf(p).forEach(f => keep.add(f));

  let files = 0, bytes = 0, kept = 0, postCount = 0;
  for await (const p of posts.find({ status: 'published', mediaDeleted: { $ne: true } }, { projection: { id: 1, mediaUrls: 1, youtubeThumbnail: 1 } })) {
    const names = filesOf(p);
    if (!names.length) continue;
    postCount++;
    for (const name of names) {
      if (keep.has(name)) { kept++; continue; }
      const full = path.join(UPLOADS, name);
      if (!full.startsWith(UPLOADS + path.sep) || !fs.existsSync(full)) continue;
      const size = fs.statSync(full).size;
      if (YES) fs.unlinkSync(full); else console.log('would delete', name, `${(size / 1048576).toFixed(1)} MB`);
      files++; bytes += size;
    }
    if (YES) await posts.updateOne({ _id: p._id }, { $set: { mediaDeleted: true, mediaDeletedAt: new Date() } });
  }
  console.log(`${YES ? 'Deleted' : 'Would delete'} ${files} files (${(bytes / 1073741824).toFixed(2)} GB) from ${postCount} published posts. Kept ${kept} files still used by drafts/scheduled posts.`);
  if (!YES) console.log('Run again with --yes to delete.');
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });

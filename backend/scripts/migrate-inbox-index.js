// Lets several users receive comments from the same connected page.
// BACK UP THE DATABASE FIRST. Only indexes change; no messages are edited or deleted.
//   node scripts/migrate-inbox-index.js            (shows what it would do)
//   node scripts/migrate-inbox-index.js --apply    (does it)
// Undo: db.messages.createIndex({ externalId: 1, platform: 1 }, { unique: true, sparse: true })
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');

(async () => {
  await mongoose.connect(`${process.env.MONGO_URI || 'mongodb://localhost:27017'}/${process.env.DB_NAME || 'SM_Tool'}`, { autoIndex: false });
  const col = mongoose.connection.collection('messages');
  const names = (await col.indexes().catch(() => [])).map((i) => i.name);
  const old = 'externalId_1_platform_1';
  console.log('Indexes now:', names.join(', ') || '(none)');
  if (!process.argv.includes('--apply')) {
    console.log(`Dry run. Would create the new per-user index${names.includes(old) ? ` and remove ${old}` : ''}. Add --apply to do it.`);
  } else {
    await require('../models/Message').createIndexes();
    if (names.includes(old)) await col.dropIndex(old);
    console.log('Done. Indexes now:', (await col.indexes()).map((i) => i.name).join(', '));
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });

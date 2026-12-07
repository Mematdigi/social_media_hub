// scripts/cleanup-demo-data.js — 🆕 removes the old DEMO inbox messages and DEMO analytics rows
//
// Before the real Inbox / Analytics, the backend generated random messages ("Alex Johnson",
// "Love your content! 🔥") and random analytics numbers. Real data is saved with source: 'api';
// everything else is demo data. The app already hides demo data — this script deletes it.
//
//   node scripts/cleanup-demo-data.js           → shows what would be deleted (nothing is changed)
//   node scripts/cleanup-demo-data.js --apply   → deletes it

require('dotenv').config();
const mongoose = require('mongoose');
const Message = require('../models/Message');
const Analytics = require('../models/Analytics');

const MONGO_URL = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'SM_Tool';
const apply = process.argv.includes('--apply');

(async () => {
  await mongoose.connect(`${MONGO_URL}/${DB_NAME}`);
  const demo = { $or: [{ source: { $exists: false } }, { source: null }, { source: { $ne: 'api' } }] };

  const messages = await Message.countDocuments(demo);
  const analytics = await Analytics.countDocuments(demo);
  console.log(`Demo inbox messages: ${messages}`);
  console.log(`Demo analytics rows: ${analytics}`);

  if (!apply) {
    console.log('\nNothing deleted. Run again with --apply to delete them.');
  } else {
    const m = await Message.deleteMany(demo);
    const a = await Analytics.deleteMany(demo);
    console.log(`\nDeleted ${m.deletedCount} messages and ${a.deletedCount} analytics rows.`);
  }
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

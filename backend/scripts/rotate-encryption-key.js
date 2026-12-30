// Re-encrypts saved social tokens with a new key. BACK UP THE DATABASE FIRST, and stop the backend.
//   OLD_ENCRYPTION_KEY=... NEW_ENCRYPTION_KEY=... node scripts/rotate-encryption-key.js           (only shows what it would do)
//   OLD_ENCRYPTION_KEY=... NEW_ENCRYPTION_KEY=... node scripts/rotate-encryption-key.js --apply   (saves)
// Without OLD_ENCRYPTION_KEY, the old built-in default is used. Safe to run twice.
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const CryptoJS = require('crypto-js');
const { DEV_ENC } = require('../config/secrets');

const OLD = process.env.OLD_ENCRYPTION_KEY || DEV_ENC;
const NEW = process.env.NEW_ENCRYPTION_KEY || '';
const apply = process.argv.includes('--apply');
const open = (v, k) => { try { return CryptoJS.AES.decrypt(v, k).toString(CryptoJS.enc.Utf8); } catch { return ''; } };

(async () => {
  if (NEW.length < 32) throw new Error('Set NEW_ENCRYPTION_KEY to at least 32 characters');
  await mongoose.connect(`${process.env.MONGO_URI || 'mongodb://localhost:27017'}/${process.env.DB_NAME || 'SM_Tool'}`);
  const col = mongoose.connection.collection('socialaccounts');
  const n = { accounts: 0, changed: 0, alreadyNew: 0, unreadable: 0 };
  const move = (v) => {
    if (!v) return v;
    if (open(v, NEW)) { n.alreadyNew += 1; return v; }
    const plain = open(v, OLD);
    if (!plain) { n.unreadable += 1; return v; }
    n.changed += 1;
    return CryptoJS.AES.encrypt(plain, NEW).toString();
  };
  for await (const a of col.find({})) {
    n.accounts += 1;
    const set = { accessToken: move(a.accessToken), refreshToken: move(a.refreshToken), pages: (a.pages || []).map((p) => ({ ...p, pageAccessToken: move(p.pageAccessToken) })) };
    for (const k of Object.keys(set)) if (set[k] === undefined) delete set[k];
    if (apply) await col.updateOne({ _id: a._id }, { $set: set });
  }
  console.log(apply ? 'Saved.' : 'Dry run, nothing saved. Add --apply to save.', n);
  if (apply) console.log('Now set ENCRYPTION_KEY to the new key in backend/.env and start the backend.');
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });

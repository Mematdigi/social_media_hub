// Read-only. Tells you which key your saved social tokens were encrypted with.
//   cd backend && node scripts/check-encryption.js
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const mongoose = require('mongoose');
const CryptoJS = require('crypto-js');
const SocialAccount = require('../models/SocialAccount');
const { DEV_ENC } = require('../config/secrets');

const opens = (v, key) => { try { return Boolean(key && CryptoJS.AES.decrypt(v, key).toString(CryptoJS.enc.Utf8)); } catch { return false; } };

(async () => {
  await mongoose.connect(`${process.env.MONGO_URI || 'mongodb://localhost:27017'}/${process.env.DB_NAME || 'SM_Tool'}`);
  const count = { yourKey: 0, oldDefaultKey: 0, unreadable: 0 };
  for await (const a of SocialAccount.find({ accessToken: { $nin: [null, ''] } }).select('accessToken').lean().cursor()) {
    if (opens(a.accessToken, process.env.ENCRYPTION_KEY)) count.yourKey += 1;
    else if (opens(a.accessToken, DEV_ENC)) count.oldDefaultKey += 1;
    else count.unreadable += 1;
  }
  console.log(count);
  if (count.oldDefaultKey) console.log('Some tokens use the old default key. Run scripts/rotate-encryption-key.js to move them to your own key.');
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });

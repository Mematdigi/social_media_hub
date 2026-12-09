// models/MetaTesterRequest.js
// ─────────────────────────────────────────────────────────────────────────────
// 🆕 "Facebook / Instagram beta access" requests.
//
// While Meta App Review is pending, only people with a role on the Meta app
// (Admin / Developer / Tester) can connect Facebook or Instagram. A user asks
// for access here, an admin adds them as a Tester in the Meta App Dashboard,
// then marks the request as "invited". The user accepts the invite on
// developers.facebook.com/requests and can connect.
//
//   pending  → user asked, admin hasn't added them yet
//   invited  → admin added them as Tester in Meta; user must accept the invite
//   active   → user accepted and connected (set by the admin or automatically on connect)
//   rejected → not added (admin note explains why)
// ─────────────────────────────────────────────────────────────────────────────
const mongoose = require('mongoose');

const metaTesterRequestSchema = new mongoose.Schema({
  id:               { type: String, required: true, unique: true },
  userId:           { type: String, required: true, unique: true }, // one request per SocialHub user
  userEmail:        { type: String, default: '' },
  userName:         { type: String, default: '' },
  facebookUsername: { type: String, required: true },              // e.g. "suraj.kumar" or a numeric profile ID
  note:             { type: String, default: '' },                 // from the user
  status:           { type: String, enum: ['pending', 'invited', 'active', 'rejected'], default: 'pending' },
  adminNote:        { type: String, default: '' },
  createdAt:        { type: Date, default: Date.now },
  updatedAt:        { type: Date, default: Date.now },
}, { collection: 'meta_tester_requests' });

metaTesterRequestSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.MetaTesterRequest || mongoose.model('MetaTesterRequest', metaTesterRequestSchema);

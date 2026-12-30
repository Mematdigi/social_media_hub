// models/OAuthTicket.js — short-lived, single-use proof of who is connecting a social account.
//   kind "link":  created for a signed-in user, opens the connect popup once (2 minutes)
//   kind "state": sent to the platform and checked when it sends the user back (15 minutes)
const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  id:           { type: String, required: true, unique: true }, // sha256 of the secret value
  kind:         { type: String, enum: ['link', 'state'], required: true },
  userId:       { type: String, required: true },
  platform:     { type: String, required: true },
  browserHash:  { type: String },
  codeVerifier: { type: String },
  expiresAt:    { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
module.exports = mongoose.model('OAuthTicket', schema);

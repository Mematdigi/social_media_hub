// models/OtpChallenge.js — 🆕 one pending email verification (sign-up or login)
// The code itself is never stored — only an HMAC of it. Documents delete themselves
// a day after they expire (TTL index), so the collection stays small.

const mongoose = require('mongoose');

const otpChallengeSchema = new mongoose.Schema({
  id:        { type: String, required: true, unique: true },   // challengeId sent to the browser
  purpose:   { type: String, enum: ['register', 'login'], required: true },
  email:     { type: String, required: true, index: true },    // lower-case
  userId:    { type: String, default: null },                  // login only

  // sign-up only: the account is created after the code is confirmed
  pendingUser: {
    name:         { type: String },
    passwordHash: { type: String },
  },

  codeHash:    { type: String, required: true },
  expiresAt:   { type: Date, required: true },
  attempts:    { type: Number, default: 0 },
  sendCount:   { type: Number, default: 1 },
  lastSentAt:  { type: Date, default: Date.now },
  consumedAt:  { type: Date, default: null },
  ip:          { type: String, default: '' },
  userAgent:   { type: String, default: '' },
  createdAt:   { type: Date, default: Date.now },
});

otpChallengeSchema.index({ email: 1, createdAt: -1 });
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 24 * 3600 });

module.exports = mongoose.model('OtpChallenge', otpChallengeSchema);

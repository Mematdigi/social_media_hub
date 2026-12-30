// models/SocialAccount.js
// ONLY CHANGE: added `pages` array field to store Facebook pages
// Everything else is exactly the same as before

const mongoose = require('mongoose');

const socialAccountSchema = new mongoose.Schema({
  id:             { type: String, required: true, unique: true },
  userId:         { type: String, required: true, index: true },
  platform: { 
    type: String, 
    required: true,
    enum: ['facebook', 'instagram', 'twitter', 'linkedin', 'tiktok', 'youtube',
           'pinterest', 'snapchat', 'reddit', 'tumblr', 'telegram', 'whatsapp_business',
           'discord', 'twitch', 'medium', 'quora', 'vk', 'weibo', 'threads', 'mastodon',
           'bluesky', 'behance', 'dribbble', 'github', 'producthunt']
  },
  accountName:    { type: String, default: '' },
  accountId:      { type: String, default: '' },
  profilePicture: { type: String, default: '' },
  accessToken:    { type: String, default: '' },
  loginType:      { type: String, default: null }, // 🆕 'instagram' = Instagram Login (no Facebook Page)
  refreshToken:   { type: String, default: '' },
  tokenExpiry:    { type: Date, default:'' },
  isActive:       { type: Boolean, default: true },
  followers:      { type: Number, default: 0 },
  connectedAt:    { type: Date, default: Date.now },

  // 🆕 Last analytics sync for this account (shown on the Analytics page)
  //   status: 'ok' | 'needs_permission' | 'error' | 'unsupported'
  insights: {
    status:   { type: String, default: null },
    message:  { type: String, default: '' },
    syncedAt: { type: Date,   default: null },
  },
  
  // Last inbox sync (shown on the Inbox page)
  inboxSync: {
    status:   { type: String },
    message:  { type: String },
    syncedAt: { type: Date },
  },

  // ── NEW: Facebook Pages this account manages ──────────────
  pages: [{
    pageId:          { type: String, required: true },  // e.g. "364011614307982"
    pageName:        { type: String, default: '' },     // e.g. "MEMAT GO"
    pageAccessToken: { type: String, default: '' },     // encrypted page token
    category:        { type: String, default: '' },     // e.g. "E-commerce website"
    isSelected:      { type: Boolean, default: true }   // which page to post to by default
  }]
  // ─────────────────────────────────────────────────────────
});

socialAccountSchema.index({ userId: 1, platform: 1, accountId: 1 });
socialAccountSchema.index({ isActive: 1, platform: 1 });

module.exports = mongoose.model('SocialAccount', socialAccountSchema);
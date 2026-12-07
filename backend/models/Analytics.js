const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  id: { type: String, required: true },
  userId: { type: String, required: true },
  accountId: { type: String, required: true },
  platform: { type: String, required: true },
  date: { type: String, required: true },
<<<<<<< HEAD
  followers: { type: Number, default: null }, // null = not measured that day (backfilled days)
=======
  followers: { type: Number, default: 0 },
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
  followersGrowth: { type: Number, default: 0 },
  reach: { type: Number, default: 0 },
  impressions: { type: Number, default: 0 },
  engagement: { type: Number, default: 0 },
  engagementRate: { type: Number, default: 0 },
  likes: { type: Number, default: 0 },
  comments: { type: Number, default: 0 },
  shares: { type: Number, default: 0 },
  clicks: { type: Number, default: 0 },
  profileViews: { type: Number, default: 0 },
<<<<<<< HEAD
  postsCount: { type: Number, default: 0 },
  totalViews: { type: Number, default: 0 },      // 🆕 YouTube lifetime channel views at that day's sync
  source: { type: String, default: 'api' }       // 🆕 'api' = real platform data (old random rows have no source)
=======
  postsCount: { type: Number, default: 0 }
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
});

analyticsSchema.index({ accountId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Analytics', analyticsSchema);

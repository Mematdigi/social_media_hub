const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  accountId: { type: String, required: true },
  platform: { type: String, required: true },
  type: { type: String, enum: ['dm', 'comment', 'mention', 'reply'], required: true },
  externalId: { type: String },
  senderName: { type: String, required: true },
  senderHandle: { type: String },
  senderAvatar: { type: String },
  content: { type: String, required: true },
  postId: { type: String },
  postPreview: { type: String },
  threadId: { type: String },
  isRead: { type: Boolean, default: false },
  isReplied: { type: Boolean, default: false },
  receivedAt: { type: Date, default: Date.now },
  repliedAt: { type: Date },
<<<<<<< HEAD
  replyContent: { type: String },
  // 🆕 real inbox
  permalink: { type: String, default: null },   // open the comment / post on the platform
  pageId:    { type: String, default: null },   // Facebook Page that received the comment
  pageName:  { type: String, default: null },
  source:    { type: String, default: null }    // 'api' = real platform data (old demo messages have none)
=======
  replyContent: { type: String }
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
});

messageSchema.index({ userId: 1, isRead: 1, receivedAt: -1 });
messageSchema.index({ externalId: 1, platform: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Message', messageSchema);

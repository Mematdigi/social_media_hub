require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const cron = require('node-cron');
const logger = require('./utils/logger');

// Import routes
const authRoutes = require('./routes/auth');
const accountRoutes = require('./routes/accounts');
const postRoutes = require('./routes/posts');
const schedulerRoutes = require('./routes/scheduler');
const inboxRoutes = require('./routes/inbox');
const analyticsRoutes = require('./routes/analytics');
const aiRoutes = require('./routes/ai');
const agentRoutes = require('./routes/agent'); // 🆕 AI Agent
const creditRoutes = require('./routes/credits'); // 🆕 AI credits & plans
const adminRoutes = require('./routes/admin');     // 🆕 Admin page
const metaAccessRoutes = require('./routes/metaAccess'); // 🆕 Facebook/Instagram beta access (Meta testers)
const paymentRoutes = require('./routes/payments'); // 🆕 Razorpay (website)
const snapchatRoutes = require('./routes/snapchat'); // 🆕 Snapchat connect (isolated module)
const instagramDirectRoutes = require('./routes/instagramDirect'); // 🆕 Instagram without Facebook
require('./services/snapchatPublisher');              // 🆕 registers the Snapchat publisher
const aiUsage = require('./services/aiUsageService'); // 🆕 exact cost of every AI call
const razorpay = require('./services/razorpayService');
const { startMediaCleanup } = require('./services/mediaCleanupService');
const { getStatus: getAIStatus } = require('./services/aiService');
const { getStatus: getAgentStatus } = require('./services/agentService');

// Import models and services for cron jobs
const Post = require('./models/Post');
const SocialAccount = require('./models/SocialAccount');
const Message = require('./models/Message');
const Analytics = require('./models/Analytics');
const User = require('./models/User');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 5000;
const { startScheduler } = require('./routes/scheduler'); // Add this import

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : '*',
  credentials: true
}));
// 🆕 Razorpay webhook needs the raw body to check its signature, so it comes before express.json()
app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), razorpay.handleWebhook);
app.use(express.json());

// Routes
app.use('/api', aiUsage.middleware); // 🆕 every AI call knows its user, feature and draft (Admin → AI costs)
app.use('/api/auth', authRoutes);
app.use('/api/accounts/oauth/snapchat', snapchatRoutes); // 🆕 Snapchat — must stay BEFORE /api/accounts
app.use('/api/accounts/oauth/instagram-direct', instagramDirectRoutes); // 🆕 Instagram login — BEFORE /api/accounts
app.use('/api/accounts', accountRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/scheduler', schedulerRoutes);
app.use('/api/inbox', inboxRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/agent', agentRoutes); // 🆕 AI Agent
app.use('/api/credits', creditRoutes); // 🆕 AI credits & plans
app.use('/api/admin', adminRoutes);     // 🆕 Admin page
app.use('/api/meta-access', metaAccessRoutes); // 🆕 Facebook/Instagram beta access requests
app.use('/api/payments', paymentRoutes); // 🆕 Razorpay (website)
app.use('/api/invoices', require('./routes/invoices')); // 🆕 Invoices (users + admin)
app.use('/api/public', require('./routes/public')); // Website: plans + Book a Demo (no sign-in)

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error('Unhandled error', err);
  res.status(500).json({ detail: 'Internal server error' });
});

// Platform publish service (mock)
const publishToPlatform = async (platform, content) => {
  return {
    postId: `${platform.substring(0, 2)}_${uuidv4().substring(0, 12)}`,
    status: 'published'
  };
};



// // Auto-publish scheduled posts (every minute)
// cron.schedule('* * * * *', async () => {
//   logger.info('⏰', 'Scheduler: checking due posts...');
  
//   try {
//     const now = new Date();
//     const posts = await Post.find({
//       status: 'scheduled',
//       scheduledAt: { $lte: now }
//     });
    
//     for (const post of posts) {
//       try {
//         const accounts = await SocialAccount.find({ id: { $in: post.accountIds } });
        
//         await Post.updateOne({ id: post.id }, { status: 'publishing' });
        
//         const platformResults = [];
//         for (const account of accounts) {
//           try {
//             const result = await publishToPlatform(account.platform, post.content);
//             platformResults.push({
//               platform: account.platform,
//               accountId: account.id,
//               platformPostId: result.postId,
//               status: result.status,
//               publishedAt: new Date()
//             });
//           } catch (error) {
//             platformResults.push({
//               platform: account.platform,
//               accountId: account.id,
//               status: 'failed',
//               error: error.message
//             });
//           }
//         }
        
//         const failedCount = platformResults.filter(r => r.status === 'failed').length;
//         const finalStatus = failedCount === platformResults.length ? 'failed' : 'published';
        
//         await Post.updateOne({ id: post.id }, {
//           status: finalStatus,
//           platformResults,
//           publishedAt: new Date()
//         });
        
//         logger.success(`Auto-published post ${post.id}`);
//       } catch (error) {
//         logger.error(`Failed to auto-publish post ${post.id}`, error);
//         await Post.updateOne({ id: post.id }, { status: 'failed' });
//       }
//     }
//   } catch (error) {
//     logger.error('Auto-publish cron failed', error);
//   }
// });

// // Auto-sync inbox (every 15 minutes)
// cron.schedule('*/15 * * * *', async () => {
//   logger.info('📨', 'Auto inbox sync running...');
  
//   try {
//     const users = await User.find({}, 'id');
    
//     for (const user of users) {
//       const accounts = await SocialAccount.find({ userId: user.id, isActive: true });
      
//       for (const account of accounts) {
//         // Generate 0-2 mock messages
//         const count = Math.floor(Math.random() * 3);
//         const types = ['dm', 'comment', 'mention', 'reply'];
//         const names = ['Alex Johnson', 'Sarah Smith', 'Mike Chen'];
//         const contents = ['Love your content!', 'Great post!', 'Thanks for sharing!'];
        
//         for (let i = 0; i < count; i++) {
//           const externalId = `${account.platform}_${uuidv4().substring(0, 12)}`;
//           const existing = await Message.findOne({ externalId, platform: account.platform });
          
//           if (!existing) {
//             const name = names[Math.floor(Math.random() * names.length)];
//             await new Message({
//               id: uuidv4(),
//               userId: user.id,
//               accountId: account.id,
//               platform: account.platform,
//               type: types[Math.floor(Math.random() * types.length)],
//               externalId,
//               senderName: name,
//               senderHandle: `@${name.toLowerCase().replace(' ', '_')}`,
//               senderAvatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`,
//               content: contents[Math.floor(Math.random() * contents.length)],
//               isRead: false,
//               isReplied: false,
//               receivedAt: new Date()
//             }).save();
//           }
//         }
//       }
//     }
    
//     logger.success('Auto inbox sync completed');
//   } catch (error) {
//     logger.error('Auto inbox sync failed', error);
//   }
// });

// // Daily analytics sync (at 2 AM)
// cron.schedule('0 2 * * *', async () => {
//   logger.info('📊', 'Daily analytics sync running...');
  
//   try {
//     const users = await User.find({}, 'id');
//     const today = new Date().toISOString().substring(0, 10);
    
//     for (const user of users) {
//       const accounts = await SocialAccount.find({ userId: user.id, isActive: true });
      
//       for (const account of accounts) {
//         const baseFollowers = Math.floor(Math.random() * 49000) + 1000;
//         const data = {
//           followers: baseFollowers,
//           followersGrowth: Math.floor(Math.random() * 250) - 50,
//           reach: Math.floor(Math.random() * baseFollowers * 9) + baseFollowers,
//           impressions: Math.floor(Math.random() * baseFollowers * 13) + baseFollowers * 2,
//           engagement: Math.floor(Math.random() * 4900) + 100,
//           engagementRate: parseFloat((Math.random() * 7 + 1).toFixed(2)),
//           likes: Math.floor(Math.random() * 2950) + 50,
//           comments: Math.floor(Math.random() * 490) + 10,
//           shares: Math.floor(Math.random() * 295) + 5,
//           clicks: Math.floor(Math.random() * 980) + 20,
//           profileViews: Math.floor(Math.random() * 1900) + 100,
//           postsCount: Math.floor(Math.random() * 19) + 1
//         };
        
//         await Analytics.findOneAndUpdate(
//           { accountId: account.id, date: today },
//           {
//             id: uuidv4(),
//             userId: user.id,
//             accountId: account.id,
//             platform: account.platform,
//             date: today,
//             ...data
//           },
//           { upsert: true }
//         );
        
//         await SocialAccount.updateOne({ id: account.id }, { followers: data.followers });
//       }
//     }
    
//     logger.success('Daily analytics sync completed');
//   } catch (error) {
//     logger.error('Daily analytics sync failed', error);
//   }
// });

// ════════════════════════════════════════════════════════════
// 🆕 Background refresh of real platform data
//   Inbox:     every 10 minutes (INBOX_SYNC_CRON)       — new comments
//   Analytics: daily at 02:30 IST (ANALYTICS_SYNC_CRON) — followers, reach, engagement
// Set INBOX_SYNC_CRON=off / ANALYTICS_SYNC_CRON=off in .env to disable one.
// ════════════════════════════════════════════════════════════
const inboxService = require('./services/inboxService');
const insightsService = require('./services/insightsService');

const syncAllUsers = async (label, platforms, syncUser) => {
  const userIds = await SocialAccount.distinct('userId', { isActive: true, platform: { $in: platforms } });
  let ok = 0;
  for (const userId of userIds) {
    try { await syncUser(userId); ok += 1; } catch (e) { logger.error(`${label} sync failed for user ${userId}`, e.message); }
  }
  logger.info('🔄', `${label} sync finished for ${ok}/${userIds.length} users`);
};

const startPlatformSyncJobs = () => {
  const inboxCron = process.env.INBOX_SYNC_CRON || '*/10 * * * *';
  const analyticsCron = process.env.ANALYTICS_SYNC_CRON || '30 2 * * *';
  let inboxBusy = false;
  let analyticsBusy = false;
  if (inboxCron !== 'off' && cron.validate(inboxCron)) {
    cron.schedule(inboxCron, async () => {
      if (inboxBusy) return;
      inboxBusy = true;
      try { await syncAllUsers('Inbox', inboxService.SUPPORTED, inboxService.syncUser); } finally { inboxBusy = false; }
    }, { timezone: 'Asia/Kolkata' });
    logger.info('⏰', `Inbox sync scheduled (${inboxCron})`);
  }
  if (analyticsCron !== 'off' && cron.validate(analyticsCron)) {
    cron.schedule(analyticsCron, async () => {
      if (analyticsBusy) return;
      analyticsBusy = true;
      try { await syncAllUsers('Analytics', insightsService.SUPPORTED, insightsService.syncUser); } finally { analyticsBusy = false; }
    }, { timezone: 'Asia/Kolkata' });
    logger.info('⏰', `Analytics sync scheduled (${analyticsCron}, IST)`);
  }
};

// Connect to MongoDB and start server
const MONGO_URL = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'SM_Tool';

mongoose.connect(`${MONGO_URL}/${DB_NAME}`)
  .then(() => {
    logger.info('🚀', 'Connected to MongoDB');
    
    app.listen(PORT, '0.0.0.0', () => {
      logger.info('🚀', `SocialJug API started on port ${PORT}`);
      logger.info('⏰', 'Scheduler started with 3 cron jobs:');
      logger.info('  ', '- Auto-publish: every minute');
      logger.info('  ', '- Inbox sync: every 15 minutes');
      logger.info('  ', '- Analytics sync: daily at 2 AM');

      // 🆕 Configurable server media cleanup (see services/mediaCleanupService.js)
      startMediaCleanup();

      // 🆕 Real Inbox + Analytics background refresh (see services/inboxService.js, insightsService.js)
      startPlatformSyncJobs();

      // 🆕 Instagram Login (no Facebook) tokens last 60 days → renew them daily before they expire
      require('./services/instagramLoginService').startTokenRefresh();

      // 🆕 Two-step verification: check the email (SMTP) login once at startup
      logger.info('🔐', `Two-step verification (email codes): ${String(process.env.TWO_FACTOR_ENABLED ?? 'true').toLowerCase() === 'false' ? 'OFF (TWO_FACTOR_ENABLED=false)' : 'ON'}`);
      require('./services/mailService').verifyConnection();

      // 🆕 AI Assistant status — check this line in `pm2 logs` after changing .env
      const aiStatus = getAIStatus();
      if (aiStatus.configured) {
        logger.info('🤖', `AI Assistant ready — provider: ${aiStatus.provider}, model: ${aiStatus.model}`);
      } else {
        logger.info('⚠️', `AI Assistant not configured — ${aiStatus.reason}`);
      }

      // 🆕 AI Agent status
      const agentStatus = getAgentStatus();
      if (agentStatus.configured) {
        logger.info('🤖', `AI Agent ready — ${agentStatus.provider} (${agentStatus.model}), images: ${agentStatus.images.configured ? `${agentStatus.images.provider} (${agentStatus.images.model})` : agentStatus.images.reason}`);
      } else {
        logger.info('⚠️', `AI Agent not configured — ${agentStatus.reason}`);
      }
    });
  })
  .catch(err => {
    logger.error('Failed to connect to MongoDB', err);
    process.exit(1);
  });

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('🚀', 'Shutting down...');
  mongoose.connection.close();
  process.exit(0);
});

// Server media cleanup now lives in services/mediaCleanupService.js
// and is started after MongoDB connects (see startMediaCleanup() above).
// Configure it with MEDIA_RETENTION_DAYS, MEDIA_CLEANUP_INTERVAL_MINUTES,
// MEDIA_CLEANUP_DRY_RUN and UPLOADS_DIR in .env, or per post from the UI.

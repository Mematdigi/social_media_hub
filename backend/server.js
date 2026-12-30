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

const app = express();
const PORT = process.env.PORT || 5000;
const { startScheduler } = require('./routes/scheduler');
const JobLock = require('./models/JobLock');

// Who is really calling? Trust X-Forwarded-For only from a proxy on this machine or private network (nginx).
// Behind Cloudflare or another public proxy, set TRUST_PROXY to its addresses.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal');

// Middleware
// Opener policy off: with it, browsers cut the "Connect account" window off from our website,
// so the website never hears that the login finished.
app.use(helmet({ crossOriginOpenerPolicy: false }));
app.use(cors({
  origin: process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : '*',
  credentials: true
}));
// 🆕 Razorpay webhook needs the raw body to check its signature, so it comes before express.json()
app.post('/api/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), razorpay.handleWebhook);
app.use(express.json());
app.use(require('./middleware/rejectOperators'));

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
  // Broken JSON or a too-large body is the caller's mistake, not a server error
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ detail: err.status === 413 ? 'Request is too large' : 'Invalid request' });
  logger.error('Unhandled error', err);
  res.status(500).json({ detail: 'Internal server error' });
});

// ════════════════════════════════════════════════════════════
// 🆕 Background refresh of real platform data
//   Inbox:     every 10 minutes (INBOX_SYNC_CRON)       — new comments
//   Analytics: daily at 02:30 IST (ANALYTICS_SYNC_CRON) — followers, reach, engagement
// Set INBOX_SYNC_CRON=off / ANALYTICS_SYNC_CRON=off in .env to disable one.
// ════════════════════════════════════════════════════════════
const inboxService = require('./services/inboxService');
const insightsService = require('./services/insightsService');

// Runs a job only if no other server is running it. The lock expires by itself if a server dies.
const onOneServer = async (id, minutes, job) => {
  const now = new Date();
  try {
    const lock = await JobLock.findOneAndUpdate({ id, until: { $lte: now } }, { $set: { until: new Date(now.getTime() + minutes * 60e3) } }, { new: true });
    if (!lock) await JobLock.create({ id, until: new Date(now.getTime() + minutes * 60e3) }); // first run ever, or fails: already locked
  } catch (e) { if (e.code === 11000) return; throw e; }
  try { await job(); } finally { await JobLock.updateOne({ id }, { $set: { until: new Date(Date.now() + 30e3) } }); }
};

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
      try { await onOneServer('inbox-sync', 60, () => syncAllUsers('Inbox', inboxService.SUPPORTED, inboxService.syncUser)); } catch (e) { logger.error('Inbox sync failed', e.message); } finally { inboxBusy = false; }
    }, { timezone: 'Asia/Kolkata' });
    logger.info('⏰', `Inbox sync scheduled (${inboxCron})`);
  }
  if (analyticsCron !== 'off' && cron.validate(analyticsCron)) {
    cron.schedule(analyticsCron, async () => {
      if (analyticsBusy) return;
      analyticsBusy = true;
      try { await onOneServer('analytics-sync', 360, () => syncAllUsers('Analytics', insightsService.SUPPORTED, insightsService.syncUser)); } catch (e) { logger.error('Analytics sync failed', e.message); } finally { analyticsBusy = false; }
    }, { timezone: 'Asia/Kolkata' });
    logger.info('⏰', `Analytics sync scheduled (${analyticsCron}, IST)`);
  }
};

// Never run with missing secrets (see config/secrets.js)
try {
  require('./config/secrets').assertSecrets().forEach((w) => logger.info('⚠️', w));
} catch (e) {
  console.error(`Cannot start:\n${e.message}`);
  process.exit(1);
}

// Connect to MongoDB and start server
let server = null;
const MONGO_URL = process.env.MONGO_URI || 'mongodb://localhost:27017';
const DB_NAME = process.env.DB_NAME || 'SM_Tool';

mongoose.connect(`${MONGO_URL}/${DB_NAME}`, { maxPoolSize: Number(process.env.MONGO_POOL_SIZE) || 50 })
  .then(() => {
    logger.info('🚀', 'Connected to MongoDB');
    
    server = app.listen(PORT, '0.0.0.0', () => {
      logger.info('🚀', `SocialJug API started on port ${PORT}`);
      // Background jobs. With several servers, set RUN_JOBS=false on the ones that only answer requests.
      if (String(process.env.RUN_JOBS ?? 'true').toLowerCase() !== 'false') {
        startScheduler();
        startMediaCleanup();      // services/mediaCleanupService.js
        startPlatformSyncJobs();  // inbox and analytics
        require('./services/instagramLoginService').startTokenRefresh(); // renews 60-day Instagram tokens
      }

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

// Graceful shutdown: stop taking new requests, finish the open ones (max 25 s), then close the database
let stopping = false;
const shutdown = async () => {
  if (stopping) return;
  stopping = true;
  logger.info('🚀', 'Shutting down...');
  setTimeout(() => process.exit(0), 25000).unref();
  if (server) await new Promise((resolve) => { server.close(resolve); server.closeIdleConnections(); });
  await mongoose.connection.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Server media cleanup now lives in services/mediaCleanupService.js
// and is started after MongoDB connects (see startMediaCleanup() above).
// Configure it with MEDIA_RETENTION_DAYS, MEDIA_CLEANUP_INTERVAL_MINUTES,
// MEDIA_CLEANUP_DRY_RUN and UPLOADS_DIR in .env, or per post from the UI.

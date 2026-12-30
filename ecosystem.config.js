// PM2: pm2 start ecosystem.config.js
//   web  → answers requests on every CPU core (port 5000), runs no background jobs
//   jobs → one process that sends scheduled posts, syncs inbox/analytics and cleans up old files
// Set REDIS_URL in backend/.env so login limits and caches are shared by all processes.
module.exports = {
  apps: [
    { name: 'socialjug-web', cwd: './backend', script: 'server.js', instances: 'max', exec_mode: 'cluster', kill_timeout: 30000, max_memory_restart: '1G', env: { NODE_ENV: 'production', RUN_JOBS: 'false' } },
    { name: 'socialjug-jobs', cwd: './backend', script: 'server.js', instances: 1, exec_mode: 'fork', kill_timeout: 30000, max_memory_restart: '1G', env: { NODE_ENV: 'production', RUN_JOBS: 'true', PORT: '5001' } },
  ],
};

// Starts the real server.js as a separate process on a throw-away database.
// BACKEND_DIR lets the same tests run against another copy of the code (used for the "before" run).
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const CryptoJS = require('crypto-js');
const supertest = require('supertest');

const BACKEND_DIR = path.resolve(process.env.BACKEND_DIR || path.join(__dirname, '..'));
const MONGO = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017';
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)/.test(MONGO)) throw new Error('Tests only run against a local MongoDB');

const SECRET = 'test-jwt-secret-test-jwt-secret-1234';
const ENC = 'test-encryption-key-test-encryption';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let nextPort = 5600 + (process.pid % 900);

const start = async (env = {}) => {
  nextPort += 1;
  const port = nextPort;
  const dbName = env.DB_NAME || `sj_test_${crypto.randomBytes(5).toString('hex')}`;
  const callsFile = path.join(os.tmpdir(), `${dbName}.calls`);
  fs.writeFileSync(callsFile, '');
  const s = { port, dbName, logs: '', url: `http://127.0.0.1:${port}` };
  const childEnv = {
    PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', PORT: String(port), MONGO_URI: MONGO, DB_NAME: dbName,
    JWT_SECRET: SECRET, ENCRYPTION_KEY: ENC, TWO_FACTOR_ENABLED: 'false', FRONTEND_URL: 'http://localhost:3000',
    BACKEND_URL: s.url, ADMIN_EMAILS: 'admin@test.local', CALLS_FILE: callsFile, INBOX_SYNC_CRON: 'off', ANALYTICS_SYNC_CRON: 'off', ...env,
  };
  Object.keys(childEnv).forEach((k) => childEnv[k] === undefined && delete childEnv[k]);
  s.child = spawn(process.execPath, ['-r', path.join(__dirname, 'mock-external.js'), path.join(BACKEND_DIR, 'server.js')], { cwd: BACKEND_DIR, env: childEnv });
  s.exit = new Promise((r) => s.child.on('exit', (code) => { s.exitCode = code; r(code); }));
  s.child.stdout.on('data', (d) => { s.logs += d; });
  s.child.stderr.on('data', (d) => { s.logs += d; });
  s.api = supertest(s.url);
  s.up = false;
  for (let i = 0; i < 80 && s.exitCode === undefined && !s.up; i += 1) {
    await sleep(100);
    s.up = await fetch(`${s.url}/api/health`).then((r) => r.ok).catch(() => false);
  }
  s.conn = await mongoose.createConnection(`${MONGO}/${dbName}`).asPromise();
  s.col = (name) => s.conn.collection(name);
  s.calls = () => fs.readFileSync(callsFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  s.failFile = `${callsFile}.fail`;
  s.stop = async ({ keepDb = false } = {}) => {
    if (s.exitCode === undefined) { s.child.kill('SIGKILL'); await s.exit; }
    if (!keepDb) await s.conn.dropDatabase().catch(() => {});
    await s.conn.close();
  };
  s.user = async (email = `u${crypto.randomBytes(4).toString('hex')}@test.local`, password = 'Passw0rd!') => {
    const id = crypto.randomUUID();
    await s.col('users').insertOne({ id, name: 'Test User', email, password: await bcrypt.hash(password, 4), avatar: '', role: 'admin', trustedDevices: [], createdAt: new Date() });
    const token = jwt.sign({ user_id: id }, SECRET, { expiresIn: '1h' });
    const h = { Authorization: `Bearer ${token}` };
    return {
      id, email, password, token,
      get: (u) => s.api.get(u).set(h), post: (u, b) => s.api.post(u).set(h).send(b), put: (u, b) => s.api.put(u).set(h).send(b),
      patch: (u, b) => s.api.patch(u).set(h).send(b), del: (u) => s.api.delete(u).set(h), h,
    };
  };
  s.fbAccount = async (userId, pageId = 'page1') => {
    const id = crypto.randomUUID();
    const enc = (t) => CryptoJS.AES.encrypt(t, ENC).toString();
    await s.col('socialaccounts').insertOne({
      id, userId, platform: 'facebook', accountName: 'FB', accountId: `fbuser_${pageId}`, accessToken: enc('user-token'), isActive: true, connectedAt: new Date(),
      pages: [{ pageId, pageName: 'Page', pageAccessToken: enc('page-token'), isSelected: true }],
    });
    return id;
  };
  return s;
};

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(2000, 1)]);

module.exports = { start, sleep, BACKEND_DIR, SECRET, ENC, PNG, MP4 };

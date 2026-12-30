const { execFileSync } = require('child_process');
const path = require('path');
const { start, sleep, BACKEND_DIR, ENC } = require('./helpers');

const script = (name, s, env = {}, ...args) => execFileSync(process.execPath, [path.join(BACKEND_DIR, 'scripts', name), ...args], {
  env: { PATH: process.env.PATH, MONGO_URI: process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017', DB_NAME: s.dbName, ...env },
}).toString();

test('encryption key rotation: dry run changes nothing, --apply moves tokens, twice is safe', async () => {
  const s = await start(); const u = await s.user(); await s.fbAccount(u.id);
  const NEW = 'n'.repeat(40); const keys = { OLD_ENCRYPTION_KEY: ENC, NEW_ENCRYPTION_KEY: NEW };
  const before = await s.col('socialaccounts').findOne({ userId: u.id });
  script('rotate-encryption-key.js', s, keys);
  expect((await s.col('socialaccounts').findOne({ userId: u.id })).accessToken).toBe(before.accessToken);
  script('rotate-encryption-key.js', s, keys, '--apply');
  expect(script('rotate-encryption-key.js', s, keys, '--apply')).toMatch(/changed: 0/);
  expect(script('check-encryption.js', s, { ENCRYPTION_KEY: NEW })).toMatch(/yourKey: 1/);
  await s.stop();
}, 30000);

test('inbox index migration: before it nothing breaks, after it both users get the comment', async () => {
  const s = await start();
  await s.col('messages').dropIndexes().catch(() => {});
  await s.col('messages').createIndex({ externalId: 1, platform: 1 }, { unique: true });
  const a = await s.user(); const b = await s.user(); await s.fbAccount(a.id, 'mig'); await s.fbAccount(b.id, 'mig');
  expect((await a.post('/api/inbox/sync')).body.newMessages).toBe(1);
  expect((await b.post('/api/inbox/sync')).body.results[0].status).toBe('ok');
  script('migrate-inbox-index.js', s);
  expect((await s.col('messages').indexes()).map((i) => i.name)).toContain('externalId_1_platform_1');
  script('migrate-inbox-index.js', s, {}, '--apply');
  expect((await b.post('/api/inbox/sync')).body.newMessages).toBe(1);
  await s.stop();
}, 30000);

test('shutdown finishes the open request first', async () => {
  const s = await start({ FB_DELAY_MS: '1500' }); const u = await s.user(); const acc = await s.fbAccount(u.id, 'slow');
  const open = u.post('/api/posts', { content: 'slow', accountIds: [acc], status: 'published', selectedPages: { [acc]: ['slow'] } }).then((r) => r);
  await sleep(500); s.child.kill('SIGTERM');
  expect((await open).body.status).toBe('published');
  expect(await s.exit).toBe(0);
  await s.stop();
}, 30000);

const REDIS = process.env.TEST_REDIS_URL;
(REDIS ? test : test.skip)('login limit is shared by two servers through Redis', async () => {
  const s1 = await start({ REDIS_URL: REDIS }); const s2 = await start({ DB_NAME: s1.dbName, REDIS_URL: REDIS });
  await sleep(300); const u = await s1.user();
  for (let i = 0; i < 10; i += 1) await (i % 2 ? s1 : s2).api.post('/api/auth/login').send({ email: u.email, password: 'no' });
  expect((await s1.api.post('/api/auth/login').send({ email: u.email, password: 'no' })).status).toBe(429);
  expect((await s2.api.post('/api/auth/login').send({ email: u.email, password: 'no' })).status).toBe(429);
  await s2.stop({ keepDb: true }); await s1.stop();
}, 30000);

const fs = require('fs');
const path = require('path');
const { start, BACKEND_DIR, PNG, MP4, sleep } = require('./helpers');

let s; let a; let b;
beforeAll(async () => { s = await start({ FB_CLIENT_ID: 'fbid', FB_CLIENT_SECRET: 'x', TW_CLIENT_ID: 'tw', TW_CLIENT_SECRET: 'x', LI_CLIENT_ID: 'li', LI_CLIENT_SECRET: 'x' }); a = await s.user(); b = await s.user(); });
afterAll(() => s.stop());

const chunk = (u, route, fields, buf, name = 'v.mp4', type = 'video/mp4') => {
  let r = s.api.post(`/api/${route}/upload-chunk`).set(u.h);
  Object.entries(fields).forEach(([k, v]) => { r = r.field(k, String(v)); });
  return r.attach('file', buf, { filename: name, contentType: type });
};

describe.each(['posts', 'scheduler'])('uploads through /api/%s', (route) => {
  test('cancel upload cannot delete a folder outside uploads/chunks', async () => {
    const victim = path.join(BACKEND_DIR, `zz_victim_${route}`);
    fs.mkdirSync(victim, { recursive: true }); fs.writeFileSync(path.join(victim, 'keep.txt'), 'x');
    await a.del(`/api/${route}/upload-chunk/..%2F..%2Fzz_victim_${route}`);
    const survived = fs.existsSync(path.join(victim, 'keep.txt'));
    fs.rmSync(victim, { recursive: true, force: true });
    expect(survived).toBe(true);
  });

  test('a chunk cannot be written outside uploads/chunks', async () => {
    const name = `zz_written_${route}`;
    const r = await chunk(a, route, { fileId: `../../${name}`, chunkIndex: 0, totalChunks: 2, originalName: 'v.mp4', mimeType: 'video/mp4' }, MP4);
    const escaped = fs.existsSync(path.join(BACKEND_DIR, name));
    fs.rmSync(path.join(BACKEND_DIR, name), { recursive: true, force: true });
    expect(escaped).toBe(false);
    expect(r.status).toBe(400);
  });

  test('chunkIndex and totalChunks must be sensible numbers', async () => {
    for (const bad of [{ chunkIndex: '../x', totalChunks: 2 }, { chunkIndex: 5, totalChunks: 2 }, { chunkIndex: 0, totalChunks: 999999 }, { chunkIndex: -1, totalChunks: 2 }]) {
      const r = await chunk(a, route, { uploadId: 'badindex1', originalName: 'v.mp4', mimeType: 'video/mp4', ...bad }, MP4);
      expect(r.status).toBe(400);
    }
  });

  test("another user cannot cancel or add to someone's upload", async () => {
    const id = `shared-${route}-1`;
    await chunk(a, route, { uploadId: id, chunkIndex: 0, totalChunks: 2, originalName: 'v.mp4', mimeType: 'video/mp4' }, MP4);
    await b.del(`/api/${route}/upload-chunk/${id}`);
    const done = await chunk(a, route, { uploadId: id, chunkIndex: 1, totalChunks: 2, originalName: 'v.mp4', mimeType: 'video/mp4' }, Buffer.alloc(100, 2));
    expect(done.status).toBe(200);
    expect(done.body.url).toMatch(/\/uploads\/.+\.mp4$/);
    expect(done.body.size).toBe(MP4.length + 100);
    fs.rmSync(path.join(BACKEND_DIR, 'uploads', done.body.filename), { force: true });
  });

  test('an HTML page named as a picture is rejected', async () => {
    const r = await s.api.post(`/api/${route}/upload`).set(a.h).attach('file', Buffer.from('<script>alert(1)</script>'), { filename: 'evil.html', contentType: 'image/png' });
    if (r.body.filename) fs.rmSync(path.join(BACKEND_DIR, 'uploads', r.body.filename), { force: true });
    expect(r.status).toBe(400);
  });

  test('a real picture uploads and keeps the same response fields', async () => {
    const r = await s.api.post(`/api/${route}/upload`).set(a.h).attach('file', PNG, { filename: 'ok.png', contentType: 'image/png' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual(expect.objectContaining({ mediaType: 'IMAGE', mimetype: 'image/png', size: PNG.length, url: expect.stringMatching(/\/uploads\/.+\.png$/), filename: expect.any(String) }));
    fs.rmSync(path.join(BACKEND_DIR, 'uploads', r.body.filename), { force: true });
  });
});

describe('connecting social accounts', () => {
  test("nobody can start a connection with another person's user_id", async () => {
    const r = await s.api.get(`/api/accounts/oauth/twitter?user_id=${b.id}`).redirects(0);
    expect(r.headers.location || '').not.toMatch(/x\.com/);
  });
  test('demo accounts cannot be created without signing in', async () => {
    await s.api.get(`/api/accounts/oauth/pinterest/callback?user_id=${b.id}&demo=true`);
    await s.api.get(`/api/accounts/oauth/facebook/callback?user_id=${b.id}`);
    expect(await s.col('socialaccounts').countDocuments({ userId: b.id })).toBe(0);
  });
  test('an unsigned state is refused', async () => {
    const state = Buffer.from(JSON.stringify({ user_id: b.id, platform: 'linkedin' })).toString('base64');
    const r = await s.api.get(`/api/accounts/oauth/linkedin/callback?code=x&state=${encodeURIComponent(state)}`);
    expect(r.text).toMatch(/success: false/);
  });
  test('signed-in start gives a one-time link, and X uses a hidden S256 verifier', async () => {
    const r = await a.post('/api/accounts/oauth/twitter/start');
    expect(r.status).toBe(200);
    const local = new URL(r.body.url);
    const first = await s.api.get(local.pathname + local.search).redirects(0);
    const auth = new URL(first.headers.location);
    expect(auth.hostname).toBe('x.com');
    expect(auth.searchParams.get('code_challenge_method')).toBe('S256');
    expect(auth.searchParams.get('code_challenge')).not.toBe(auth.searchParams.get('state'));
    const second = await s.api.get(local.pathname + local.search).redirects(0);
    expect(second.headers.location || '').not.toMatch(/x\.com/);
    // the same state in a different browser (no cookie) is refused
    const cb = await s.api.get(`/api/accounts/oauth/twitter/callback?code=x&state=${auth.searchParams.get('state')}`);
    expect(cb.text).toMatch(/success: false/);
  });
  test('start needs a login', async () => { expect((await s.api.post('/api/accounts/oauth/facebook/start')).status).toBe(401); });
  test('the popup can run its closing script and only talks to our website', async () => {
    const r = await s.api.get('/api/accounts/oauth/facebook/callback?error=denied');
    expect(r.headers['content-security-policy']).toMatch(/script-src 'unsafe-inline'/);
    expect(r.headers['cross-origin-opener-policy']).toBeUndefined();
    expect(r.text).toContain("'http://localhost:3000'");
    expect(r.text).not.toMatch(/'\*'/);
  });
});

describe('users cannot touch each other', () => {
  test("user A cannot publish through user B's Facebook page", async () => {
    const acc = await s.fbAccount(b.id, 'bpage');
    const r = await a.post('/api/posts', { content: 'hijack', accountIds: [acc], status: 'published', selectedPages: { [acc]: ['bpage'] } });
    const r2 = await a.post('/api/scheduler', { content: 'hijack two', accountIds: [acc], status: 'published', selectedPages: { [acc]: ['bpage'] } });
    expect(s.calls().filter((c) => c.pageId === 'bpage')).toHaveLength(0);
    expect([r.status, r2.status]).toEqual([403, 403]);
  });
  test('posts, messages, sessions, invoices and accounts of B are invisible to A', async () => {
    const acc = await s.fbAccount(b.id, 'b2');
    const post = (await b.post('/api/posts', { content: 'private', accountIds: [acc], status: 'draft' })).body;
    await s.col('messages').insertOne({ id: 'm1', userId: b.id, accountId: acc, platform: 'facebook', type: 'comment', senderName: 'x', content: 'x', source: 'api', externalId: 'e1' });
    await s.col('agentsessions').insertOne({ id: 'ses1', userId: b.id });
    await s.col('payments').insertOne({ id: 'pay1', userId: b.id, status: 'paid', amount: 100, razorpayOrderId: 'o1', packId: 'x' });
    const checks = await Promise.all([
      a.get(`/api/posts/${post.id}`), a.put(`/api/posts/${post.id}`, { content: 'x' }), a.del(`/api/posts/${post.id}`), a.post(`/api/posts/${post.id}/publish`, {}),
      a.patch(`/api/posts/${post.id}/media-retention`, { mediaRetentionDays: 1 }),
      a.get(`/api/scheduler/${post.id}`), a.put(`/api/scheduler/${post.id}`, { content: 'x' }), a.del(`/api/scheduler/${post.id}`), a.post(`/api/scheduler/${post.id}/publish`, {}), a.post(`/api/scheduler/${post.id}/retry-failed`, {}),
      a.put('/api/inbox/m1/read'), a.post('/api/inbox/m1/reply', { content: 'x' }), a.get('/api/agent/sessions/ses1'),
      a.get('/api/invoices/pay1/html'), a.get(`/api/accounts/${acc}/pages`), a.del(`/api/accounts/${acc}`),
    ]);
    expect(checks.map((c) => c.status)).toEqual(checks.map(() => 404));
    await a.del('/api/agent/sessions/ses1');
    expect(await s.col('agentsessions').countDocuments({ id: 'ses1' })).toBe(1);
    expect((await b.get(`/api/posts/${post.id}`)).body.content).toBe('private');
  });
  test('every admin endpoint answers 403 to a normal user and 401 without login', async () => {
    const gets = ['overview', 'usage', 'users', 'creators', 'admins', 'requests', 'payments', 'settings', 'ai-costs', 'ai-costs/calls', 'ai-costs/export.csv', 'ai-costs/pricing', 'users/x/history', 'ai-costs/posts/x'].map((p) => `/api/admin/${p}`)
      .concat(['/api/invoices/admin/all', '/api/invoices/admin/seller', '/api/meta-access/admin']);
    for (const u of gets) { expect([u, (await a.get(u)).status]).toEqual([u, 403]); expect([u, (await s.api.get(u)).status]).toEqual([u, 401]); }
    for (const [m, u] of [['put', 'admins'], ['put', 'settings'], ['post', 'creators'], ['post', 'users/x/credits'], ['post', 'users/x/company'], ['post', 'requests/x/approve'], ['post', 'requests/x/reject'], ['put', 'ai-costs/pricing'], ['post', 'ai-costs/recalculate']]) {
      expect([u, (await a[m](`/api/admin/${u}`, {})).status]).toEqual([u, 403]);
    }
    const admin = await s.user('admin@test.local');
    expect((await admin.get('/api/admin/settings')).status).toBe(200);
  });
});

describe('sign-in', () => {
  test('password guessing is stopped, and a fake X-Forwarded-For does not get around it', async () => {
    const v = await s.user('victim@test.local');
    const codes = [];
    for (let i = 0; i < 14; i += 1) codes.push((await s.api.post('/api/auth/login').set('X-Forwarded-For', `9.9.9.${i}, 8.8.8.${i}`).send({ email: v.email, password: `wrong${i}` })).status);
    expect(codes[0]).toBe(401);
    expect(codes[13]).toBe(429);
    expect((await s.api.post('/api/auth/login').send({ email: a.email, password: a.password })).status).toBe(200);
  });
  test('NoSQL operators in login, search and filters are harmless', async () => {
    const r = await s.api.post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect([400, 401, 429]).toContain(r.status);
    expect((await a.get('/api/posts?skipLive=true&status[$ne]=draft')).status).toBe(400);
  });
  test('bad search text does not crash and page size is capped', async () => {
    const r = await a.get('/api/posts?skipLive=true&search=((((&limit=1000000&page=-5');
    expect(r.status).toBe(200);
    expect(r.body.pagination.limit).toBeLessThanOrEqual(100);
    expect((await a.get('/api/scheduler?search=((((')).status).toBe(200);
  });
  test('forged and unsigned tokens are refused', async () => {
    const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(JSON.stringify({ user_id: a.id })).toString('base64url')}.`;
    expect((await s.api.get('/api/auth/me').set('Authorization', `Bearer ${none}`)).status).toBe(401);
  });
});

describe('secrets', () => {
  test('production refuses to start without its secrets', async () => {
    const p = await start({ NODE_ENV: 'production', JWT_SECRET: undefined, ENCRYPTION_KEY: undefined });
    await sleep(200);
    const { up } = p; await p.stop();
    expect(up).toBe(false);
    expect(p.logs).toMatch(/JWT_SECRET/);
  });
  test('account tokens are never written to the log', async () => {
    const acc = await s.fbAccount(a.id, 'logpage');
    await a.post('/api/scheduler', { content: 'log check', accountIds: [acc], status: 'published', selectedPages: { [acc]: ['logpage'] } });
    expect(s.logs).not.toMatch(/accessToken/);
  });
});

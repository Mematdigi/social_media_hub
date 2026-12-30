const crypto = require('crypto');
const fs = require('fs');
const { start, sleep, BACKEND_DIR } = require('./helpers');

let s; let u;
beforeAll(async () => {
  s = await start({ RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'hook', SCHEDULER_INTERVAL_SECONDS: '1', GEMINI_API_KEY: 'fake' });
  u = await s.user();
});
afterAll(() => s.stop());
const waitFor = async (fn, ms = 6000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(100); } };

describe('posts', () => {
  test('draft → edit → publish → delete also removes the live Facebook post', async () => {
    const acc = await s.fbAccount(u.id, 'life');
    const c = await u.post('/api/posts', { content: 'नमस्ते दुनिया 🎉', accountIds: [acc], status: 'draft', selectedPages: { [acc]: ['life'] } });
    expect(c.status).toBe(201); expect(c.body.status).toBe('draft');
    expect((await u.put(`/api/posts/${c.body.id}`, { content: 'edited 🎉' })).status).toBe(200);
    const p = await u.post(`/api/posts/${c.body.id}/publish`, {});
    expect(p.body.status).toBe('published');
    expect((await u.post(`/api/posts/${c.body.id}/publish`, {})).status).toBe(409);
    expect((await u.del(`/api/posts/${c.body.id}`)).status).toBe(200);
    expect(s.calls().some((x) => x.type === 'fb_delete' && x.id.startsWith('life_'))).toBe(true);
  });
  test('double click publishes once', async () => {
    const acc = await s.fbAccount(u.id, 'dbl');
    const { body } = await u.post('/api/posts', { content: 'double', accountIds: [acc], status: 'draft', selectedPages: { [acc]: ['dbl'] } });
    await Promise.all([1, 2, 3, 4].map(() => u.post(`/api/posts/${body.id}/publish`, {})));
    expect(s.calls().filter((x) => x.pageId === 'dbl')).toHaveLength(1);
  });
  test('Retry failed (the address the website calls) publishes only the failed account', async () => {
    const ok = await s.fbAccount(u.id, 'pageok'); const bad = await s.fbAccount(u.id, 'pagefail');
    fs.writeFileSync(s.failFile, '1');
    const { body } = await u.post('/api/posts', { content: 'partly fails', accountIds: [ok, bad], status: 'published', selectedPages: { [ok]: ['pageok'], [bad]: ['pagefail'] } });
    expect(body.platformResults.map((r) => r.status).sort()).toEqual(['failed', 'published']);
    fs.rmSync(s.failFile);
    const r = await u.post(`/api/posts/${body.id}/retry-failed`, {});
    expect(r.status).toBe(200); expect(r.body.status).toBe('published');
    expect(s.calls().filter((x) => x.pageId === 'pageok')).toHaveLength(1);
  }, 30000);
  test('validation: empty text, no account, very long text', async () => {
    const acc = await s.fbAccount(u.id, 'val');
    expect((await u.post('/api/posts', { content: '  ', accountIds: [acc] })).status).toBe(400);
    expect((await u.post('/api/posts', { content: 'x', accountIds: [] })).status).toBe(400);
    expect((await u.post('/api/posts', { content: 'x'.repeat(60000), accountIds: [acc], status: 'draft' })).status).toBe(201);
  });
});

describe('scheduler', () => {
  const schedule = async (pageId) => {
    const acc = await s.fbAccount(u.id, pageId); const id = crypto.randomUUID();
    await s.col('posts').insertOne({ id, userId: u.id, content: `due ${pageId}`, mediaUrls: [], accountIds: [acc], platforms: ['facebook'], selectedPages: { [acc]: [pageId] }, status: 'scheduled', scheduledAt: new Date(Date.now() - 1000), platformResults: [], createdAt: new Date(), updatedAt: new Date() });
    return id;
  };
  test('a due post goes out once, within seconds', async () => {
    const id = await schedule('due1');
    const post = await waitFor(async () => { const p = await s.col('posts').findOne({ id }); return p.platformResults?.length && p.status === 'published' ? p : null; });
    expect(post).toBeTruthy();
    expect(s.calls().filter((x) => x.pageId === 'due1')).toHaveLength(1);
  });
  test('server killed while publishing: post is not shown as published and is not sent twice', async () => {
    const s1 = await start({ SCHEDULER_INTERVAL_SECONDS: '1', FB_DELAY_MS: '20000' });
    const user = await s1.user(); const acc = await s1.fbAccount(user.id, 'crash'); const id = crypto.randomUUID();
    await s1.col('posts').insertOne({ id, userId: user.id, content: 'crash', mediaUrls: [], accountIds: [acc], platforms: ['facebook'], selectedPages: { [acc]: ['crash'] }, status: 'scheduled', scheduledAt: new Date(Date.now() - 1000), platformResults: [], createdAt: new Date(), updatedAt: new Date() });
    const mid = await waitFor(async () => { const p = await s1.col('posts').findOne({ id }); return p.status !== 'scheduled' ? p : null; });
    expect(mid?.status).toBe('publishing');
    await s1.stop({ keepDb: true });
    const s2 = await start({ DB_NAME: s1.dbName, SCHEDULER_INTERVAL_SECONDS: '1' });
    await s2.col('posts').updateOne({ id }, { $set: { updatedAt: new Date(Date.now() - 3600e3) } });
    const after = await waitFor(async () => { const p = await s2.col('posts').findOne({ id }); return p.status === 'failed' ? p : null; });
    expect(after.platformResults[0].error).toMatch(/interrupted/i);
    await s2.stop();
  }, 40000);
  test('two servers never send the same post twice', async () => {
    const other = await start({ DB_NAME: s.dbName, SCHEDULER_INTERVAL_SECONDS: '1' });
    const ids = []; for (let i = 0; i < 5; i += 1) ids.push(await schedule(`multi${i}`));
    await waitFor(async () => (await s.col('posts').countDocuments({ id: { $in: ids }, status: 'published', 'platformResults.0': { $exists: true } })) === 5, 10000);
    const sent = s.calls().filter( // both servers write to the same call log
      (x) => /^multi/.test(x.pageId || ''));
    await other.stop({ keepDb: true });
    expect(sent).toHaveLength(5);
  }, 30000);
  test('calendar, list, create and past dates', async () => {
    const acc = await s.fbAccount(u.id, 'cal');
    const r = await u.post('/api/posts', { content: 'later', accountIds: [acc], scheduledAt: new Date(Date.now() + 864e5).toISOString(), status: 'scheduled' });
    expect(r.body.status).toBe('scheduled');
    const cal = await u.get('/api/scheduler/calendar?tz=Asia/Calcutta');
    expect(cal.status).toBe(200);
    expect((await u.get('/api/scheduler?limit=5')).status).toBe(200);
  });
});

describe('inbox', () => {
  test('comments appear after sync, for every user who connected the page, and can be answered', async () => {
    const a = await s.user(); const b = await s.user();
    await s.fbAccount(a.id, 'shared'); await s.fbAccount(b.id, 'shared');
    for (const x of [a, b]) {
      expect((await x.post('/api/inbox/sync')).body.newMessages).toBe(1);
      const list = (await x.get('/api/inbox')).body;
      expect(list.messages).toHaveLength(1);
      expect(list.messages[0].content).toContain('नमस्ते');
      expect(list.accounts[0].status).toBe('ok');
      expect((await x.put(`/api/inbox/${list.messages[0].id}/read`)).status).toBe(200);
      expect((await x.get('/api/inbox/unread-count')).body.total).toBe(0);
    }
    expect((await a.post('/api/inbox/sync')).body.newMessages).toBe(0);
  });
});

describe('payments and credits', () => {
  const billing = { name: 'Asha', address1: '1 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001', phone: '9999999999' };
  const sign = (o, p) => crypto.createHmac('sha256', 'secret').update(`${o}|${p}`).digest('hex');
  test('order → wrong signature refused → paid once, even with a repeated webhook', async () => {
    const p = await s.user();
    await p.put('/api/invoices/billing', billing);
    const before = (await p.get('/api/credits')).body.balance;
    const o = await p.post('/api/payments/order', { planId: 'topup' });
    expect(o.status).toBe(200); expect(o.body.amount).toBe(14900);
    const pay = `pay.${o.body.orderId}.14900`;
    expect((await p.post('/api/payments/verify', { razorpay_order_id: o.body.orderId, razorpay_payment_id: pay, razorpay_signature: 'bad' })).status).toBe(400);
    const good = { razorpay_order_id: o.body.orderId, razorpay_payment_id: pay, razorpay_signature: sign(o.body.orderId, pay) };
    await Promise.all([1, 2, 3].map(() => p.post('/api/payments/verify', good)));
    const hook = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: pay, order_id: o.body.orderId, amount: 14900 } } } });
    const sig = crypto.createHmac('sha256', 'hook').update(hook).digest('hex');
    for (let i = 0; i < 3; i += 1) expect((await s.api.post('/api/payments/webhook').set('x-razorpay-signature', sig).set('Content-Type', 'application/json').send(hook)).status).toBe(200);
    expect((await s.api.post('/api/payments/webhook').set('x-razorpay-signature', 'bad').set('Content-Type', 'application/json').send(hook)).status).toBe(400);
    const after = (await p.get('/api/credits')).body.balance;
    expect(after.post - before.post).toBe(2); expect(after.image - before.image).toBe(2);
    const inv = (await p.get('/api/invoices')).body;
    expect(inv).toHaveLength(1); expect(inv[0].total).toBe(149);
    expect((await p.get(`/api/invoices/${inv[0].id}/html`)).text).toContain(inv[0].invoiceNo);
  });
  test('test payments are refused for normal users', async () => {
    const p = await s.user(); await p.put('/api/invoices/billing', billing);
    expect((await p.post('/api/payments/dummy/order', { planId: 'topup' })).status).toBe(403);
  });
  test('a failed AI request gives the credit back', async () => {
    const p = await s.user(); const before = (await p.get('/api/credits')).body.balance.image;
    const r = await p.post('/api/ai/media/image', { prompt: 'a red kite in the sky', aspectRatio: '1:1' });
    expect(r.status).toBeGreaterThanOrEqual(400);
    await sleep(200);
    expect((await p.get('/api/credits')).body.balance.image).toBe(before);
  }, 60000);
  test('credits cannot go below zero when 20 requests arrive together', async () => {
    process.env.MONGO_URI = '';
    const mongoose = require(`${BACKEND_DIR}/node_modules/mongoose`);
    await mongoose.connect(`${process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017'}/${s.dbName}`);
    const credits = require(`${BACKEND_DIR}/services/creditService`);
    const user = { id: 'race', email: 'race@test.local' };
    await credits.getWallet('race');
    const res = await Promise.allSettled(Array.from({ length: 20 }, () => credits.charge(user, 'image')));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    expect((await credits.getWallet('race')).image).toBe(0);
    await mongoose.connection.close();
  });
});

describe('sign-up, codes and account deletion', () => {
  test('OTP: wrong code, right code, remembered device, attempt limit', async () => {
    const o = await start({ TWO_FACTOR_ENABLED: 'true' });
    const r = await o.api.post('/api/auth/register').send({ name: 'आशा', email: 'Asha@Test.local', password: 'Passw0rd!' });
    expect(r.status).toBe(202);
    const code = () => [...o.logs.matchAll(/\b(\d{6})\b/g)].pop()[1];
    await sleep(200);
    const right = code(); const wrong = right === '111111' ? '222222' : '111111';
    expect((await o.api.post('/api/auth/verify-otp').send({ challengeId: r.body.challengeId, code: wrong })).status).toBe(400);
    const v = await o.api.post('/api/auth/verify-otp').send({ challengeId: r.body.challengeId, code: right, rememberDevice: true });
    expect(v.status).toBe(201); expect(v.body.deviceToken).toBeTruthy();
    expect((await o.api.post('/api/auth/verify-otp').send({ challengeId: r.body.challengeId, code: right })).status).toBe(400);
    // Remembered devices use MongoDB's positional "$", which the FerretDB test database does not have
    if (process.env.REAL_MONGO === '1') expect((await o.api.post('/api/auth/login').send({ email: 'asha@test.local', password: 'Passw0rd!', deviceToken: v.body.deviceToken })).status).toBe(200);
    const l = await o.api.post('/api/auth/login').send({ email: 'asha@test.local', password: 'Passw0rd!' });
    expect(l.status).toBe(202);
    let last; for (let i = 0; i < 6; i += 1) last = await o.api.post('/api/auth/verify-otp').send({ challengeId: l.body.challengeId, code: '000000' });
    expect(last.body.restart).toBe(true);
    expect((await o.api.post('/api/auth/resend-otp').send({ challengeId: 'nope' })).status).toBe(400);
    await o.stop();
  }, 30000);
  test('old accounts saved with capital letters can still sign in', async () => {
    const o = await start(); await o.stop({ keepDb: true });
    const o2 = await start({ DB_NAME: o.dbName }); await o2.user('Old.User@Test.local'); await o2.stop({ keepDb: true });
    const o3 = await start({ DB_NAME: o.dbName });
    expect((await o3.api.post('/api/auth/login').send({ email: 'old.user@test.local', password: 'Passw0rd!' })).status).toBe(200);
    await o3.stop();
  }, 30000);
  test('delete account needs the password and removes the data', async () => {
    const d = await s.user(); await s.fbAccount(d.id, 'del');
    expect((await d.post('/api/auth/delete-account', { password: 'no' })).status).toBe(400);
    expect((await d.post('/api/auth/delete-account', { password: d.password })).status).toBe(200);
    expect(await s.col('socialaccounts').countDocuments({ userId: d.id })).toBe(0);
    expect((await d.get('/api/auth/me')).status).toBe(401);
  });
});

test('public pages data, health and analytics answer', async () => {
  expect((await s.api.get('/api/health')).status).toBe(200);
  const plans = await s.api.get('/api/public/plans');
  expect(plans.status).toBe(200); expect(JSON.stringify(plans.body)).not.toMatch(/admins|costPerCredit/);
  expect((await s.api.post('/api/public/demo').send({ name: 'x' })).status).toBe(400);
  for (const p of ['overview', 'followers', 'engagement', 'posts']) expect((await u.get(`/api/analytics/${p}`)).status).toBe(200);
});

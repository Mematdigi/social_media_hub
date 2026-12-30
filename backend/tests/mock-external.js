// Loaded before server.js in tests (node -r). Blocks the internet and fakes the outside services,
// so a test can never post to a real page, take a payment or use AI credits.
const fs = require('fs');
const nock = require('nock');

const record = (entry) => {
  if (process.env.CALLS_FILE) fs.appendFileSync(process.env.CALLS_FILE, `${JSON.stringify(entry)}\n`);
};

nock.disableNetConnect();
nock.enableNetConnect(/^(127\.0\.0\.1|localhost|\[?::1\]?)(:\d+)?$/);

let n = 0;
const fb = nock(/https:\/\/graph\.facebook\.com/).persist();
fb.post(/\/v[\d.]+\/[^/]+\/feed/).delay(Number(process.env.FB_DELAY_MS) || 0).reply((uri) => {
  const pageId = uri.split('/')[2];
  record({ type: 'fb_post', pageId });
  if (pageId === 'pagefail' && fs.existsSync(`${process.env.CALLS_FILE}.fail`)) return [500, { error: { message: 'Temporary Facebook error', code: 2 } }];
  n += 1;
  return [200, { id: `${pageId}_${Date.now()}${n}` }];
});
fb.delete(/.*/).query(true).reply((uri) => { record({ type: 'fb_delete', id: uri.split('/')[2].split('?')[0] }); return [200, { success: true }]; });
fb.get(/published_posts/).query(true).reply(200, {
  data: [{
    id: 'p_1', message: 'Hello', permalink_url: 'https://facebook.com/p_1', created_time: new Date().toISOString(),
    comments: { data: [{ id: 'shared_comment_1', message: 'नमस्ते 😀 nice post', created_time: new Date().toISOString(), from: { id: 'u9', name: 'Asha' } }] },
  }],
});
fb.get(/.*/).query(true).reply(200, { data: [] });

nock('https://api.razorpay.com').persist()
  .post('/v1/orders').reply(200, (uri, body) => ({ id: `order_${Date.now()}${(n += 1)}`, amount: body.amount, currency: 'INR' }))
  .get(/\/v1\/payments\/.*/).reply((uri) => {
    const [, orderId, amount] = decodeURIComponent(uri.split('/').pop()).split('.');
    return [200, { order_id: orderId, amount: Number(amount), status: 'captured', method: 'upi' }];
  });
nock(/generativelanguage\.googleapis\.com/).persist().post(/.*/).query(true).reply(500, { error: { message: 'mock AI failure' } });

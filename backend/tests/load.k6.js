// Load test. Use only on a local or staging server, never on the live site.
//   k6 run -e BASE=http://localhost:5000 -e TOKENS=tokens.json -e RATE=300 -e TIME=15m tests/load.k6.js
// Mix: 50% public, 35% signed-in reads, 10% writes, 5% logins. No AI, payment or publish calls.
import http from 'k6/http';
import { check } from 'k6';
import { SharedArray } from 'k6/data';

const BASE = __ENV.BASE || 'http://localhost:5000';
if (/mematdigi\.com/.test(BASE)) throw new Error('Do not load test the live site');
const users = new SharedArray('users', () => JSON.parse(open(__ENV.TOKENS || './tokens.json')));
const LOGIN = Number(__ENV.LOGIN_PCT || 5);

export const options = {
  scenarios: { mix: { executor: 'constant-arrival-rate', rate: Number(__ENV.RATE || 50), timeUnit: '1s', duration: __ENV.TIME || '30s', preAllocatedVUs: 100, maxVUs: 600 } },
  thresholds: { 'http_req_failed': ['rate<0.01'], 'http_req_duration{kind:read}': ['p(95)<500'], 'http_req_duration{kind:write}': ['p(95)<1000'], 'http_req_duration{kind:public}': ['p(95)<500'], 'http_req_duration{kind:login}': ['p(95)<1000'] },
  summaryTrendStats: ['p(50)', 'p(95)', 'p(99)', 'max'],
};
const reads = ['/api/posts?skipLive=true&page=1&limit=10', '/api/auth/me', '/api/inbox', '/api/inbox/unread-count', '/api/accounts', '/api/analytics/overview', '/api/scheduler/calendar?tz=Asia/Calcutta', '/api/credits'];

export default function () {
  const u = users[Math.floor(Math.random() * users.length)];
  const h = { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json', 'X-Forwarded-For': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` };
  const p = Math.random() * 100;
  let r;
  if (p < LOGIN) r = http.post(`${BASE}/api/auth/login`, JSON.stringify({ email: u.email, password: 'Passw0rd!' }), { headers: h, tags: { kind: 'login' } });
  else if (p < LOGIN + 10) r = http.post(`${BASE}/api/posts`, JSON.stringify({ content: `load ${Math.random()}`, accountIds: [u.account], status: 'draft' }), { headers: h, tags: { kind: 'write' } });
  else if (p < LOGIN + 45) r = http.get(`${BASE}${reads[Math.floor(Math.random() * reads.length)]}`, { headers: h, tags: { kind: 'read', name: 'read' } });
  else r = http.get(`${BASE}/api/public/plans`, { tags: { kind: 'public' } });
  check(r, { 'status is 2xx': (x) => x.status >= 200 && x.status < 300 });
}

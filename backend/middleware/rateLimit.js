// middleware/rateLimit.js — counts attempts in Redis (shared by all servers) or in memory without Redis.
const cache = require('../services/cacheService');

const memory = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of memory) if (v.until <= now) memory.delete(k); }, 60 * 1000).unref();

const mem = (key) => { const v = memory.get(key); return v && v.until > Date.now() ? v : null; };

/** Add one and return { count, retryAfter } (seconds) */
const hit = async (key, windowSeconds) => {
  const redis = cache.client();
  if (redis) {
    try {
      const k = `sh:rl:${key}`;
      const count = await redis.incr(k);
      if (count === 1) await redis.expire(k, windowSeconds);
      let ttl = await redis.ttl(k);
      if (ttl < 0) { await redis.expire(k, windowSeconds); ttl = windowSeconds; }
      return { count, retryAfter: ttl };
    } catch (_) { /* Redis is down: use memory */ }
  }
  const v = mem(key) || { count: 0, until: Date.now() + windowSeconds * 1000 };
  v.count += 1;
  memory.set(key, v);
  return { count: v.count, retryAfter: Math.ceil((v.until - Date.now()) / 1000) };
};

const peek = async (key) => {
  const redis = cache.client();
  if (redis) {
    try {
      const k = `sh:rl:${key}`;
      const [count, ttl] = await Promise.all([redis.get(k), redis.ttl(k)]);
      return { count: Number(count) || 0, retryAfter: Math.max(1, ttl) };
    } catch (_) { /* use memory */ }
  }
  const v = mem(key);
  return v ? { count: v.count, retryAfter: Math.ceil((v.until - Date.now()) / 1000) } : { count: 0, retryAfter: 0 };
};

const reset = async (key) => {
  memory.delete(key);
  const redis = cache.client();
  if (redis) await redis.del(`sh:rl:${key}`).catch(() => {});
};

const tooMany = (res, retryAfter, detail = 'Too many attempts. Please try again later.') =>
  res.set('Retry-After', String(retryAfter)).status(429).json({ detail });

/** Express middleware: at most `max` requests per IP in the window */
const limitByIp = (name, max, windowSeconds) => async (req, res, next) => {
  const { count, retryAfter } = await hit(`${name}:ip:${req.ip}`, windowSeconds);
  return count > max ? tooMany(res, retryAfter) : next();
};

module.exports = { hit, peek, reset, tooMany, limitByIp };

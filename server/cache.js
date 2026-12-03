import Redis from 'ioredis';

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const memoryCache = new Map();

let redisClient = null;
let redisConnected = false;

export async function initCache() {
  try {
    redisClient = new Redis(REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 1500,
      retryStrategy: () => null,
    });

    redisClient.on('error', () => {
      redisConnected = false;
    });

    await redisClient.connect();
    await redisClient.ping();
    redisConnected = true;
    console.log('✅ Redis connected:', REDIS_URL);
  } catch {
    redisConnected = false;
    if (redisClient) {
      redisClient.disconnect();
      redisClient = null;
    }
    console.log('ℹ️ Redis not running — using in-memory cache fallback');
  }
}

export function isRedisConnected() {
  return redisConnected;
}

export async function getCache(key) {
  if (redisConnected && redisClient) {
    try {
      return await redisClient.get(key);
    } catch {
      redisConnected = false;
    }
  }
  const item = memoryCache.get(key);
  if (!item) return null;
  if (item.expiresAt && Date.now() > item.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return item.value;
}

export async function setCache(key, value, ttlSeconds = 300) {
  if (redisConnected && redisClient) {
    try {
      await redisClient.set(key, value, 'EX', ttlSeconds);
      return;
    } catch {
      redisConnected = false;
    }
  }
  if (memoryCache.size > 500) {
    const firstKey = memoryCache.keys().next().value;
    memoryCache.delete(firstKey);
  }
  memoryCache.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function getBufferCache(key) {
  if (redisConnected && redisClient) {
    try {
      return await redisClient.getBuffer(key);
    } catch {
      redisConnected = false;
    }
  }
  return getCache(key);
}

export async function setBufferCache(key, buffer, ttlSeconds = 3600) {
  if (redisConnected && redisClient) {
    try {
      await redisClient.set(key, buffer, 'EX', ttlSeconds);
      return;
    } catch {
      redisConnected = false;
    }
  }
  await setCache(key, buffer, ttlSeconds);
}

export async function clearSearchCache() {
  if (redisConnected && redisClient) {
    try {
      const keys = await redisClient.keys('search:*');
      if (keys.length > 0) await redisClient.del(...keys);
    } catch {
      // ignore
    }
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith('search:')) memoryCache.delete(key);
  }
}

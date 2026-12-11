/** Cache abstraction: in-memory by default, Redis when REDIS_URL is set. */
export interface Cache { get<T>(key: string): Promise<T | null>; set(key: string, value: unknown, ttlSeconds: number): Promise<void>; }
export class MemoryCache implements Cache {
  private store = new Map<string, { value: unknown; expires: number }>();
  async get<T>(key: string): Promise<T | null> {
    const hit = this.store.get(key);
    if (!hit || hit.expires < Date.now()) { this.store.delete(key); return null; }
    return hit.value as T;
  }
  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    this.store.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  }
}
export async function createCache(redisUrl?: string): Promise<Cache> {
  if (!redisUrl) return new MemoryCache();
  const { Redis } = await import("ioredis");
  const redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
  return {
    async get<T>(key: string) { const v = await redis.get(key); return v ? (JSON.parse(v) as T) : null; },
    async set(key, value, ttl) { await redis.set(key, JSON.stringify(value), "EX", ttl); },
  };
}

/**
 * In-Memory Caching Layer
 *
 * Provides simple LRU cache for frequently accessed data
 * Critical for 500+ concurrent users to reduce database load
 *
 * Use cases:
 * - User profile data (authentication)
 * - Post feed (short TTL)
 * - Category filters
 * - Statistics/aggregations
 */

interface CacheEntry<T> {
    value: T;
    expiresAt: number;
}

class SimpleCache {
    private cache: Map<string, CacheEntry<any>>;
    private maxSize: number;
    private hits: number = 0;
    private misses: number = 0;

    constructor(maxSize: number = 1000) {
        this.cache = new Map();
        this.maxSize = maxSize;
    }

    /**
     * Get value from cache
     */
    get<T>(key: string): T | null {
        const entry = this.cache.get(key);

        if (!entry) {
            this.misses++;
            return null;
        }

        // Check expiration
        if (Date.now() > entry.expiresAt) {
            this.cache.delete(key);
            this.misses++;
            return null;
        }

        this.hits++;
        // Move to end for LRU — recently accessed entries survive eviction
        this.cache.delete(key);
        this.cache.set(key, entry);
        return entry.value as T;
    }

    /**
     * Set value in cache with TTL
     * @param key Cache key
     * @param value Value to cache
     * @param ttlSeconds Time to live in seconds
     */
    set<T>(key: string, value: T, ttlSeconds: number = 60): void {
        if (this.cache.has(key)) {
            this.cache.delete(key);
        } else if (this.cache.size >= this.maxSize) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey !== undefined) {
                this.cache.delete(firstKey);
            }
        }

        this.cache.set(key, {
            value,
            expiresAt: Date.now() + ttlSeconds * 1000,
        });
    }

    /**
     * Delete specific key
     */
    delete(key: string): void {
        this.cache.delete(key);
    }

    /**
     * Clear all cache entries
     */
    clear(): void {
        this.cache.clear();
        this.hits = 0;
        this.misses = 0;
    }

    /**
     * Delete all keys matching a pattern
     * @param pattern Regex pattern or string prefix
     */
    invalidatePattern(pattern: string | RegExp): number {
        let deleted = 0;
        const regex = typeof pattern === 'string' ? new RegExp(`^${pattern}`) : pattern;

        for (const key of this.cache.keys()) {
            if (regex.test(key)) {
                this.cache.delete(key);
                deleted++;
            }
        }

        return deleted;
    }

    /**
     * Get cache statistics
     */
    getStats() {
        const total = this.hits + this.misses;
        return {
            size: this.cache.size,
            maxSize: this.maxSize,
            hits: this.hits,
            misses: this.misses,
            hitRate: total > 0 ? (this.hits / total) * 100 : 0,
        };
    }

    /**
     * Clean up expired entries
     */
    cleanup(): number {
        let removed = 0;
        const now = Date.now();

        for (const [key, entry] of this.cache.entries()) {
            if (now > entry.expiresAt) {
                this.cache.delete(key);
                removed++;
            }
        }

        return removed;
    }
}

/**
 * Global cache instance
 * Configure size based on available memory
 * Default: 1000 entries (~5-10MB depending on data)
 */
export const appCache = new SimpleCache(
    parseInt(process.env.CACHE_MAX_SIZE || '1000')
);

/**
 * Periodic removal of expired entries. Started by the server, stopped on shutdown.
 */
export function startCacheCleanup(intervalMs: number = 5 * 60 * 1000): () => void {
    const timer = setInterval(() => {
        const removed = appCache.cleanup();
        if (removed > 0) {
            console.log(`[Cache] Cleaned up ${removed} expired entries`);
        }
    }, intervalMs);
    timer.unref();
    return () => clearInterval(timer);
}

/**
 * Helper function to wrap database queries with caching
 */
export async function withCache<T>(
    key: string,
    fetcher: () => Promise<T>,
    ttlSeconds: number = 60
): Promise<T> {
    // Try to get from cache
    const cached = appCache.get<T>(key);
    if (cached !== null) {
        return cached;
    }

    // Fetch from database
    const result = await fetcher();

    // Store in cache
    appCache.set(key, result, ttlSeconds);

    return result;
}

export default appCache;

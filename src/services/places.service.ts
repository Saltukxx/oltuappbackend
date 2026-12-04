/**
 * Shared touristic place helpers.
 */
import { appCache } from '../lib/cache.js';

export function serializeJsonField(value: unknown, fallback: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    if (value === undefined || value === null) {
        return JSON.stringify(fallback);
    }
    return JSON.stringify(value);
}

export function invalidatePlaceCaches(placeId?: number): void {
    appCache.invalidatePattern(/^places:/);
    if (placeId !== undefined) {
        appCache.delete(`places:detail:${placeId}`);
    }
}

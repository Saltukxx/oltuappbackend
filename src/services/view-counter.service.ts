/**
 * View counting.
 *
 * Only counts views of posts that exist (the caller checks), and at most once per
 * (client IP + User-Agent, post) per window, so reloading or scripting the detail
 * endpoint from one client does not inflate the number. Not a security boundary:
 * the count is a rough popularity signal.
 */
import crypto from 'crypto';
import prisma from '../lib/prisma.js';

const WINDOW_MS = 6 * 60 * 60 * 1000;
const MAX_ENTRIES = 50_000;

const seen = new Map<string, number>();

function viewerKey(postId: number, ip: string | undefined, userAgent: string | undefined): string {
    const hash = crypto
        .createHash('sha256')
        .update(`${ip || '-'}|${userAgent || '-'}`)
        .digest('base64url')
        .slice(0, 16);
    return `${postId}:${hash}`;
}

function prune(now: number): void {
    for (const [key, expiresAt] of seen) {
        if (expiresAt <= now) seen.delete(key);
        else break; // insertion order ≈ expiry order
    }
    while (seen.size >= MAX_ENTRIES) {
        const oldest = seen.keys().next().value;
        if (oldest === undefined) break;
        seen.delete(oldest);
    }
}

/** Returns true when the view was counted. */
export function recordView(postId: number, ip: string | undefined, userAgent: string | undefined): boolean {
    const now = Date.now();
    const key = viewerKey(postId, ip, userAgent);
    const expiresAt = seen.get(key);
    if (expiresAt && expiresAt > now) return false;

    prune(now);
    seen.delete(key);
    seen.set(key, now + WINDOW_MS);

    prisma.post
        .updateMany({ where: { id: postId }, data: { viewCount: { increment: 1 } } })
        .catch((err: Error) => console.warn('[Posts] View count update failed:', err.message));
    return true;
}

export function resetViewCounter(): void {
    seen.clear();
}

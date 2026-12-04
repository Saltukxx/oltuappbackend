/**
 * Centralized configuration — boot validation and parsed settings.
 */
import { validateJwtSecrets } from '../utils/crypto.js';

export function getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET is not configured');
    }
    return secret;
}

/**
 * Express `trust proxy` value.
 *
 * Only the reverse proxy's address may be trusted, never a hop count: with a hop
 * count, a client that reaches the API directly can put any address in
 * X-Forwarded-For and get a fresh rate-limit key on every request.
 *
 * TRUST_PROXY accepts what Express accepts: comma-separated IPs/CIDRs or the names
 * loopback, linklocal, uniquelocal. Default "loopback, uniquelocal" = the nginx
 * container reaching us over a Docker bridge (172.16.0.0/12) or the host's
 * docker-proxy. Set the exact nginx address/subnet in production when known.
 * "false"/"none" disables it (direct exposure, no proxy).
 */
export function getTrustProxySetting(): string | false {
    const raw = (process.env.TRUST_PROXY ?? '').trim();
    if (!raw) return 'loopback, uniquelocal';
    if (/^(false|none|0)$/i.test(raw)) return false;
    if (/^(true|\d+)$/i.test(raw)) {
        throw new Error('TRUST_PROXY must list proxy addresses (e.g. "172.18.0.0/16"), not true or a hop count');
    }
    return raw;
}

export function loadConfig(): void {
    validateJwtSecrets();
    getTrustProxySetting();

    if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) {
        throw new Error('ADMIN_PASSWORD or ADMIN_PASSWORD_HASH must be set in production');
    }

    if (process.env.NODE_ENV === 'production' && !process.env.PUBLIC_ASSET_BASE_URL) {
        console.warn(
            '⚠️  PUBLIC_ASSET_BASE_URL is not set: uploaded images are returned as relative "/uploads/..." paths, ' +
            'which the iOS app cannot load. Set it to the public API base, e.g. https://gbsoftt.com/oltu-ios-api'
        );
    }
}

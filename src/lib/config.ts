/**
 * Centralized configuration — single source for secrets and boot validation.
 */
import { validateJwtSecrets } from '../utils/crypto.js';

export function getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('JWT_SECRET is not configured');
    }
    return secret;
}

export function loadConfig(): void {
    validateJwtSecrets();

    if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) {
        throw new Error('ADMIN_PASSWORD or ADMIN_PASSWORD_HASH must be set in production');
    }
}

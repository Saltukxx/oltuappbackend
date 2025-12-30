/**
 * Cryptographic Utilities
 */
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const SALT_ROUNDS = 10;

/**
 * Hash a verification code
 * Prevents rainbow table attacks if database is compromised
 */
export async function hashVerificationCode(code: string): Promise<string> {
    return bcrypt.hash(code, SALT_ROUNDS);
}

/**
 * Verify a verification code against its hash
 */
export async function verifyVerificationCode(
    code: string,
    hashedCode: string
): Promise<boolean> {
    return bcrypt.compare(code, hashedCode);
}

/**
 * Generate a cryptographically secure random token
 */
export function generateSecureToken(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate a 6-digit verification code
 */
export function generateVerificationCode(): string {
    // Use crypto for better randomness
    const randomNum = crypto.randomInt(100000, 999999);
    return randomNum.toString();
}

/**
 * Validate JWT secret is properly configured
 */
export function validateJwtSecrets(): void {
    const jwtSecret = process.env.JWT_SECRET;
    const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;

    if (!jwtSecret || jwtSecret.length < 32) {
        throw new Error(
            'JWT_SECRET must be set and at least 32 characters long for security'
        );
    }

    if (!jwtRefreshSecret || jwtRefreshSecret.length < 32) {
        throw new Error(
            'JWT_REFRESH_SECRET must be set and at least 32 characters long for security'
        );
    }

    if (jwtSecret === jwtRefreshSecret) {
        throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
    }

    // Warn in production if using default/weak secrets
    if (
        process.env.NODE_ENV === 'production' &&
        (jwtSecret.includes('dev') || jwtSecret.includes('test'))
    ) {
        console.warn(
            '⚠️  WARNING: Using development JWT secrets in production!'
        );
    }
}

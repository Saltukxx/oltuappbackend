/**
 * Secret checks done at boot.
 */
export function validateJwtSecrets(): void {
    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret || jwtSecret.length < 32) {
        throw new Error('JWT_SECRET must be set and at least 32 characters long for security');
    }

    if (process.env.NODE_ENV === 'production' && /dev|test|change_me/i.test(jwtSecret)) {
        console.warn('⚠️  WARNING: JWT_SECRET looks like a development placeholder');
    }
}

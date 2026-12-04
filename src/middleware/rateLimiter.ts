/**
 * Rate limiting.
 *
 * Many citizens share one public IP behind mobile carrier NAT (CGNAT), so public
 * read endpoints get a generous per-IP budget; nginx `limit_req` is the first line.
 * Admin login is strict, per IP and also globally (one shared password).
 *
 * The key is `req.ip`, which is only correct when `trust proxy` trusts exactly the
 * nginx hop (see TRUST_PROXY in src/app.ts). Limits can be tuned with env vars.
 * Limiters are created per app instance (in-memory store, single process).
 */
import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';

const FIFTEEN_MIN = 15 * 60 * 1000;

function envInt(name: string, fallback: number): number {
    const value = parseInt(process.env[name] || '', 10);
    return Number.isFinite(value) && value > 0 ? value : fallback;
}

const tooMany = {
    error: true,
    message: 'Çok fazla istek gönderdiniz. Lütfen daha sonra tekrar deneyin.',
    code: 'TOO_MANY_REQUESTS',
};

export interface RateLimiters {
    publicRead: RateLimitRequestHandler;
    publicWrite: RateLimitRequestHandler;
    admin: RateLimitRequestHandler;
    loginPerIp: RateLimitRequestHandler;
    loginGlobal: RateLimitRequestHandler;
}

export function createRateLimiters(): RateLimiters {
    const common = { windowMs: FIFTEEN_MIN, standardHeaders: true, legacyHeaders: false } as const;
    return {
        // GET /v1/... (cached reads). ~2000 per 15 min per IP ≈ hundreds of app launches.
        publicRead: rateLimit({ ...common, limit: envInt('RATE_LIMIT_PUBLIC_READ', 2000), message: tooMany }),
        // POST /v1/devices/* (token registration on launch).
        publicWrite: rateLimit({ ...common, limit: envInt('RATE_LIMIT_PUBLIC_WRITE', 300), message: tooMany }),
        // /v1/admin/* after login.
        admin: rateLimit({ ...common, limit: envInt('RATE_LIMIT_ADMIN', 600), message: tooMany }),
        // Failed admin logins per IP.
        loginPerIp: rateLimit({
            ...common,
            limit: envInt('RATE_LIMIT_LOGIN_PER_IP', 5),
            skipSuccessfulRequests: true,
            message: {
                error: true,
                message: 'Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.',
                code: 'TOO_MANY_AUTH_ATTEMPTS',
            },
        }),
        // Failed admin logins from all IPs together (distributed guessing of the shared password).
        loginGlobal: rateLimit({
            ...common,
            limit: envInt('RATE_LIMIT_LOGIN_GLOBAL', 50),
            skipSuccessfulRequests: true,
            keyGenerator: () => 'global',
            message: {
                error: true,
                message: 'Çok fazla giriş denemesi. Lütfen daha sonra tekrar deneyin.',
                code: 'TOO_MANY_AUTH_ATTEMPTS',
            },
        }),
    };
}

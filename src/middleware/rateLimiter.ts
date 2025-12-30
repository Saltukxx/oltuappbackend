/**
 * Rate Limiting Middleware
 * Protects against brute force and DoS attacks
 */
import rateLimit from 'express-rate-limit';

/**
 * General API rate limiter
 * 100 requests per 15 minutes per IP
 */
export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    message: {
        error: true,
        message: 'Çok fazla istek gönderdiniz. Lütfen daha sonra tekrar deneyin.',
        code: 'TOO_MANY_REQUESTS',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * Strict rate limiter for authentication endpoints
 * 5 requests per 15 minutes per IP
 */
export const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5,
    message: {
        error: true,
        message: 'Çok fazla giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.',
        code: 'TOO_MANY_AUTH_ATTEMPTS',
    },
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true, // Don't count successful requests
});

/**
 * SMS verification code limiter
 * 3 SMS per hour per IP
 */
export const smsLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 3,
    message: {
        error: true,
        message: 'Çok fazla SMS kodu talep ettiniz. Lütfen 1 saat sonra tekrar deneyin.',
        code: 'TOO_MANY_SMS_REQUESTS',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * Comment creation limiter
 * 20 comments per hour per user
 */
export const commentLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 20,
    message: {
        error: true,
        message: 'Çok fazla yorum gönderdiniz. Lütfen daha sonra tekrar deneyin.',
        code: 'TOO_MANY_COMMENTS',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * Like action limiter
 * 100 likes per hour per user
 */
export const likeLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 100,
    message: {
        error: true,
        message: 'Çok fazla beğeni işlemi yaptınız. Lütfen daha sonra tekrar deneyin.',
        code: 'TOO_MANY_LIKES',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * File upload limiter
 * 10 uploads per hour per user
 */
export const uploadLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10,
    message: {
        error: true,
        message: 'Çok fazla dosya yükleme işlemi yaptınız. Lütfen daha sonra tekrar deneyin.',
        code: 'TOO_MANY_UPLOADS',
    },
    standardHeaders: true,
    legacyHeaders: false,
});

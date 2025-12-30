/**
 * Optimized Authentication Middleware
 *
 * Performance improvements:
 * 1. Added user data caching to reduce database queries
 * 2. Removed database lookup on every request for valid tokens
 * 3. Added token blacklist for invalidated tokens
 * 4. Improved error handling
 */
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { createError } from './errorHandler.js';
import { appCache } from '../lib/cache.js';

export interface AuthRequest extends Request {
    user?: {
        id: number;
        phone: string;
        name: string | null;
        surname: string | null;
        role?: string;
    };
}

/**
 * Token blacklist for logout/invalidation
 * In production, use Redis for distributed systems
 */
const tokenBlacklist = new Set<string>();

/**
 * Add token to blacklist
 */
export function blacklistToken(token: string): void {
    tokenBlacklist.add(token);
}

/**
 * Check if token is blacklisted
 */
export function isTokenBlacklisted(token: string): boolean {
    return tokenBlacklist.has(token);
}

/**
 * Optimized authentication middleware with caching
 */
export async function authenticate(
    req: AuthRequest,
    res: Response,
    next: NextFunction
) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            throw createError('Token gerekli', 401, 'AUTH_REQUIRED');
        }

        const token = authHeader.split(' ')[1];

        // Check token blacklist
        if (isTokenBlacklisted(token)) {
            throw createError('Token geçersiz kılındı', 401, 'TOKEN_INVALIDATED');
        }

        // Verify JWT
        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
            userId: number;
            iat?: number;
            exp?: number;
        };

        // PERFORMANCE OPTIMIZATION: Try to get user from cache first
        const cacheKey = `user:${decoded.userId}`;
        let user = appCache.get<AuthRequest['user']>(cacheKey);

        if (!user) {
            // Cache miss - fetch from database
            const dbUser = await prisma.user.findUnique({
                where: { id: decoded.userId },
                select: {
                    id: true,
                    phone: true,
                    name: true,
                    surname: true,
                    role: true,
                    isActive: true,
                },
            });

            if (!dbUser || !dbUser.isActive) {
                throw createError('Kullanıcı bulunamadı veya aktif değil', 401, 'USER_NOT_FOUND');
            }

            user = {
                id: dbUser.id,
                phone: dbUser.phone,
                name: dbUser.name,
                surname: dbUser.surname,
                role: dbUser.role,
            };

            // Cache user data for 5 minutes
            appCache.set(cacheKey, user, 300);
        }

        req.user = user;
        next();
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({
                error: true,
                message: 'Geçersiz token',
                code: 'INVALID_TOKEN',
            });
        }
        if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({
                error: true,
                message: 'Token süresi doldu',
                code: 'TOKEN_EXPIRED',
            });
        }
        next(error);
    }
}

/**
 * Optional authentication - doesn't fail if no token
 */
export function optionalAuth(
    req: AuthRequest,
    res: Response,
    next: NextFunction
) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return next();
    }

    // If token exists, validate it
    authenticate(req, res, (error) => {
        // If authentication fails, continue without user
        // but still propagate other errors
        if (error) {
            const err = error as any;
            if (err.code === 'INVALID_TOKEN' || err.code === 'TOKEN_EXPIRED') {
                return next();
            }
        }
        next(error);
    });
}

/**
 * Invalidate user cache (call after profile updates, role changes, etc.)
 */
export function invalidateUserCache(userId: number): void {
    appCache.delete(`user:${userId}`);
}

/**
 * Admin Authentication Routes
 * Secure password-based admin login with bcrypt
 */
import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { createError } from '../middleware/errorHandler.js';
import { getJwtSecret } from '../lib/config.js';
import { authLimiter } from '../middleware/rateLimiter.js';

export const adminAuthRouter = Router();

// Environment-based admin credentials (set in .env)
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || '';
const ADMIN_PASSWORD_PLAIN = process.env.ADMIN_PASSWORD || '';

// Cache hashed password for performance
let cachedPasswordHash: string | null = null;

/**
 * Get or create password hash
 * Supports both pre-hashed passwords (production) and plain text (development)
 */
async function getPasswordHash(): Promise<string> {
    if (cachedPasswordHash) return cachedPasswordHash;

    // If ADMIN_PASSWORD_HASH is set, use it directly
    if (ADMIN_PASSWORD_HASH && ADMIN_PASSWORD_HASH.startsWith('$2')) {
        cachedPasswordHash = ADMIN_PASSWORD_HASH;
        return cachedPasswordHash;
    }

    // Otherwise, hash the plain password (development mode)
    if (ADMIN_PASSWORD_PLAIN) {
        console.log('[Auth] Hashing admin password for development mode');
        cachedPasswordHash = await bcrypt.hash(ADMIN_PASSWORD_PLAIN, 12);
        return cachedPasswordHash;
    }

    throw new Error('No admin password configured. Set ADMIN_PASSWORD_HASH or ADMIN_PASSWORD');
}

/**
 * POST /admin-auth/login
 * Admin login with bcrypt password verification
 */
adminAuthRouter.post(
    '/login',
    authLimiter,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { password } = req.body;

            if (!password || typeof password !== 'string') {
                throw createError('Şifre gerekli', 400, 'PASSWORD_REQUIRED');
            }

            // Rate limit check (simple in-memory, should use Redis in production)
            // Already handled by express-rate-limit in index.ts

            // Get password hash and verify
            const passwordHash = await getPasswordHash();
            const isValid = await bcrypt.compare(password, passwordHash);

            if (!isValid) {
                // Add small delay to prevent timing attacks
                await new Promise(resolve => setTimeout(resolve, 100));
                throw createError('Geçersiz şifre', 401, 'INVALID_PASSWORD');
            }

            // Find or create admin user
            let adminUser = await prisma.user.findFirst({
                where: { role: 'admin' },
            });

            if (!adminUser) {
                // Create default admin user if none exists
                adminUser = await prisma.user.create({
                    data: {
                        phone: '0000000000',
                        name: 'Admin',
                        surname: 'User',
                        role: 'admin',
                        isActive: true,
                    },
                });
            }

            // Generate JWT token with secure settings
            const token = jwt.sign(
                {
                    userId: adminUser.id,
                    role: adminUser.role,
                    iat: Math.floor(Date.now() / 1000)
                },
                getJwtSecret(),
                {
                    expiresIn: '24h',
                    algorithm: 'HS256'
                }
            );

            res.json({
                success: true,
                token,
                user: {
                    id: adminUser.id,
                    name: adminUser.name,
                    role: adminUser.role,
                },
            });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /admin-auth/verify
 * Verify admin token
 */
adminAuthRouter.get(
    '/verify',
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const authHeader = req.headers.authorization;

            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                throw createError('Token gerekli', 401, 'TOKEN_REQUIRED');
            }

            const token = authHeader.split(' ')[1];

            if (!token || token.length < 10) {
                throw createError('Geçersiz token formatı', 401, 'INVALID_TOKEN_FORMAT');
            }

            const decoded = jwt.verify(token, getJwtSecret()) as { userId: number; role?: string };

            const user = await prisma.user.findUnique({
                where: { id: decoded.userId },
                select: { id: true, name: true, role: true, isActive: true },
            });

            if (!user || !user.isActive) {
                throw createError('Kullanıcı bulunamadı', 401, 'USER_NOT_FOUND');
            }

            if (user.role !== 'admin' && user.role !== 'moderator') {
                throw createError('Yetkisiz erişim', 403, 'NOT_ADMIN');
            }

            res.json({
                valid: true,
                user: {
                    id: user.id,
                    name: user.name,
                    role: user.role,
                },
            });
        } catch (error) {
            if (error instanceof jwt.TokenExpiredError) {
                return res.status(401).json({ valid: false, message: 'Token süresi dolmuş' });
            }
            if (error instanceof jwt.JsonWebTokenError) {
                return res.status(401).json({ valid: false, message: 'Geçersiz token' });
            }
            next(error);
        }
    }
);

/**
 * Utility: Generate password hash (for setup)
 * Call with: curl -X POST http://localhost:3001/admin-auth/hash-password -H "Content-Type: application/json" -d '{"password":"your-password"}'
 */
adminAuthRouter.post(
    '/hash-password',
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            // Only allow in development mode
            if (process.env.NODE_ENV === 'production') {
                throw createError('Bu endpoint sadece geliştirme ortamında kullanılabilir', 403, 'PRODUCTION_BLOCKED');
            }

            const { password } = req.body;

            if (!password || typeof password !== 'string' || password.length < 8) {
                throw createError('Şifre en az 8 karakter olmalıdır', 400, 'PASSWORD_TOO_SHORT');
            }

            const hash = await bcrypt.hash(password, 12);

            res.json({
                message: 'Bu hash\'i .env dosyasına ADMIN_PASSWORD_HASH olarak ekleyin',
                hash,
                example: `ADMIN_PASSWORD_HASH="${hash}"`,
            });
        } catch (error) {
            next(error);
        }
    }
);

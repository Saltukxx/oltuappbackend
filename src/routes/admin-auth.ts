/**
 * Admin Authentication Routes
 * Password-based admin login (bcrypt). The hash helper endpoint was removed:
 * use `npm run hash-password` locally instead.
 */
import { Router, Request, Response, NextFunction, type RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma.js';
import { createError } from '../middleware/errorHandler.js';
import { getJwtSecret } from '../lib/config.js';

let cachedPasswordHash: { source: string; hash: string } | null = null;

/** ADMIN_PASSWORD_HASH (bcrypt) wins; otherwise ADMIN_PASSWORD is hashed once in memory. */
async function getPasswordHash(): Promise<string> {
    const presetHash = process.env.ADMIN_PASSWORD_HASH || '';
    const plain = process.env.ADMIN_PASSWORD || '';
    const source = presetHash.startsWith('$2') ? `hash:${presetHash}` : `plain:${plain}`;
    if (cachedPasswordHash && cachedPasswordHash.source === source) return cachedPasswordHash.hash;

    if (presetHash.startsWith('$2')) {
        cachedPasswordHash = { source, hash: presetHash };
    } else if (plain) {
        cachedPasswordHash = { source, hash: await bcrypt.hash(plain, 12) };
    } else {
        throw new Error('No admin password configured. Set ADMIN_PASSWORD_HASH or ADMIN_PASSWORD');
    }
    return cachedPasswordHash.hash;
}

export function createAdminAuthRouter(loginLimiters: RequestHandler[]): Router {
    const router = Router();

    /**
     * POST /admin-auth/login
     */
    router.post('/login', ...loginLimiters, async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { password } = req.body ?? {};

            if (!password || typeof password !== 'string' || password.length > 200) {
                throw createError('Şifre gerekli', 400, 'PASSWORD_REQUIRED');
            }

            const passwordHash = await getPasswordHash();
            const isValid = await bcrypt.compare(password, passwordHash);

            if (!isValid) {
                await new Promise((resolve) => setTimeout(resolve, 100));
                throw createError('Geçersiz şifre', 401, 'INVALID_PASSWORD');
            }

            let adminUser = await prisma.user.findFirst({
                where: { role: 'admin' },
                orderBy: { id: 'asc' },
            });

            if (!adminUser) {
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

            const token = jwt.sign(
                { userId: adminUser.id, role: adminUser.role },
                getJwtSecret(),
                { expiresIn: '24h', algorithm: 'HS256' }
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
    });

    /**
     * GET /admin-auth/verify
     */
    router.get('/verify', async (req: Request, res: Response, next: NextFunction) => {
        try {
            const authHeader = req.headers.authorization;

            if (!authHeader || !authHeader.startsWith('Bearer ')) {
                throw createError('Token gerekli', 401, 'TOKEN_REQUIRED');
            }

            const token = authHeader.split(' ')[1];
            if (!token || token.length < 10) {
                throw createError('Geçersiz token formatı', 401, 'INVALID_TOKEN_FORMAT');
            }

            const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as { userId: number };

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
                user: { id: user.id, name: user.name, role: user.role },
            });
        } catch (error) {
            if (error instanceof jwt.TokenExpiredError) {
                return res.status(401).json({ valid: false, message: 'Token süresi dolmuş', code: 'TOKEN_EXPIRED' });
            }
            if (error instanceof jwt.JsonWebTokenError) {
                return res.status(401).json({ valid: false, message: 'Geçersiz token', code: 'INVALID_TOKEN' });
            }
            next(error);
        }
    });

    return router;
}

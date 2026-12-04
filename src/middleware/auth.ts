/**
 * Authentication Middleware
 */
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma.js';
import { createError } from './errorHandler.js';
import { appCache } from '../lib/cache.js';
import { getJwtSecret } from '../lib/config.js';

export interface AuthRequest extends Request {
    user?: {
        id: number;
        phone: string;
        name: string | null;
        surname: string | null;
        role?: string;
    };
}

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

        const decoded = jwt.verify(token, getJwtSecret()) as {
            userId: number;
            iat?: number;
            exp?: number;
        };

        const cacheKey = `user:${decoded.userId}`;
        let user = appCache.get<AuthRequest['user']>(cacheKey);

        if (!user) {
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

            appCache.set(cacheKey, user, 300);
        }

        req.user = user;
        next();
    } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({
                error: true,
                message: 'Token süresi doldu',
                code: 'TOKEN_EXPIRED',
            });
        }
        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({
                error: true,
                message: 'Geçersiz token',
                code: 'INVALID_TOKEN',
            });
        }
        next(error);
    }
}

export function invalidateUserCache(userId: number): void {
    appCache.delete(`user:${userId}`);
}

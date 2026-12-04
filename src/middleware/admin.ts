/**
 * Admin Authorization Middleware
 */
import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.js';
import { createError } from './errorHandler.js';
import prisma from '../lib/prisma.js';

/**
 * Admin-only — destructive or sensitive operations
 */
export async function requireAdmin(
    req: AuthRequest,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.user) {
            throw createError('Kimlik doğrulama gerekli', 401, 'AUTH_REQUIRED');
        }

        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { role: true, isActive: true },
        });

        if (!user || !user.isActive) {
            throw createError('Kullanıcı bulunamadı veya aktif değil', 401, 'USER_INACTIVE');
        }

        if (user.role !== 'admin') {
            throw createError(
                'Bu işlem için yönetici yetkisi gerekli',
                403,
                'INSUFFICIENT_PERMISSIONS'
            );
        }

        next();
    } catch (error) {
        next(error);
    }
}

/**
 * Moderator or admin — content create/update
 */
export async function requireModerator(
    req: AuthRequest,
    res: Response,
    next: NextFunction
) {
    try {
        if (!req.user) {
            throw createError('Kimlik doğrulama gerekli', 401, 'AUTH_REQUIRED');
        }

        const user = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { role: true, isActive: true },
        });

        if (!user || !user.isActive) {
            throw createError('Kullanıcı bulunamadı veya aktif değil', 401, 'USER_INACTIVE');
        }

        if (user.role !== 'admin' && user.role !== 'moderator') {
            throw createError(
                'Bu işlem için moderatör yetkisi gerekli',
                403,
                'INSUFFICIENT_PERMISSIONS'
            );
        }

        next();
    } catch (error) {
        next(error);
    }
}

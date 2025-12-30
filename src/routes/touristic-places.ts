/**
 * Touristic Places Admin Routes
 * CRUD operations for managing touristic places
 */
import { Router, Response, NextFunction } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireModerator } from '../middleware/admin.js';
import { createError } from '../middleware/errorHandler.js';
import prisma from '../lib/prisma.js';

export const touristicPlacesRouter = Router();

// All routes require admin/moderator authentication
touristicPlacesRouter.use(authenticate);

/**
 * GET /touristic-places
 * Get all touristic places
 */
touristicPlacesRouter.get(
    '/',
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const places = await prisma.touristicPlace.findMany({
                orderBy: { createdAt: 'desc' },
            });

            res.json(places);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /touristic-places/:id
 * Get a single touristic place
 */
touristicPlacesRouter.get(
    '/:id',
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id)) {
                throw createError('Geçersiz ID', 400, 'INVALID_ID');
            }

            const place = await prisma.touristicPlace.findUnique({
                where: { id },
            });

            if (!place) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }

            res.json(place);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /touristic-places
 * Create a new touristic place
 */
touristicPlacesRouter.post(
    '/',
    requireModerator,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const {
                name,
                shortDescription,
                description,
                category,
                imageUrl,
                gallery,
                location,
                visitingHours,
                entranceFee,
                tips,
            } = req.body;

            if (!name || !description || !category) {
                throw createError('İsim, açıklama ve kategori zorunludur', 400, 'MISSING_FIELDS');
            }

            const place = await prisma.touristicPlace.create({
                data: {
                    name,
                    shortDescription: shortDescription || '',
                    description,
                    category,
                    imageUrl: imageUrl || '',
                    gallery: gallery || [],
                    location: location || {},
                    visitingHours: visitingHours || null,
                    entranceFee: entranceFee || null,
                    tips: tips || [],
                },
            });

            res.status(201).json(place);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PATCH /touristic-places/:id
 * Update a touristic place
 */
touristicPlacesRouter.patch(
    '/:id',
    requireModerator,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id)) {
                throw createError('Geçersiz ID', 400, 'INVALID_ID');
            }

            const existing = await prisma.touristicPlace.findUnique({
                where: { id },
            });

            if (!existing) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }

            const {
                name,
                shortDescription,
                description,
                category,
                imageUrl,
                gallery,
                location,
                visitingHours,
                entranceFee,
                tips,
            } = req.body;

            const updated = await prisma.touristicPlace.update({
                where: { id },
                data: {
                    ...(name && { name }),
                    ...(shortDescription !== undefined && { shortDescription }),
                    ...(description && { description }),
                    ...(category && { category }),
                    ...(imageUrl && { imageUrl }),
                    ...(gallery && { gallery }),
                    ...(location && { location }),
                    ...(visitingHours !== undefined && { visitingHours }),
                    ...(entranceFee !== undefined && { entranceFee }),
                    ...(tips && { tips }),
                },
            });

            res.json(updated);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /touristic-places/:id
 * Delete a touristic place
 */
touristicPlacesRouter.delete(
    '/:id',
    requireModerator,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id)) {
                throw createError('Geçersiz ID', 400, 'INVALID_ID');
            }

            const existing = await prisma.touristicPlace.findUnique({
                where: { id },
            });

            if (!existing) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }

            await prisma.touristicPlace.delete({
                where: { id },
            });

            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
);

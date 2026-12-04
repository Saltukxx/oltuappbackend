/**
 * Touristic Places Admin Routes. Every route requires a valid admin token.
 */
import { Router, Response, NextFunction } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireAdmin, requireModerator } from '../middleware/admin.js';
import { validate } from '../middleware/validate.js';
import { createPlaceSchema, updatePlaceSchema, placeIdSchema } from '../validators/place.validator.js';
import {
    buildPlaceCreateData,
    buildPlaceUpdateData,
    formatPlace,
    invalidatePlaceCaches,
} from '../services/places.service.js';
import { createError } from '../middleware/errorHandler.js';
import prisma from '../lib/prisma.js';

export const touristicPlacesRouter = Router();

touristicPlacesRouter.use(authenticate, requireModerator);

touristicPlacesRouter.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const places = await prisma.touristicPlace.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });
        res.json(places.map(formatPlace));
    } catch (error) {
        next(error);
    }
});

touristicPlacesRouter.get('/:id', validate(placeIdSchema), async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
        const place = await prisma.touristicPlace.findUnique({ where: { id: parseInt(req.params.id, 10) } });
        if (!place) {
            throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
        }
        res.json(formatPlace(place));
    } catch (error) {
        next(error);
    }
});

touristicPlacesRouter.post(
    '/',
    requireModerator,
    validate(createPlaceSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const place = await prisma.touristicPlace.create({ data: buildPlaceCreateData(req.body) });
            invalidatePlaceCaches();
            res.status(201).json(formatPlace(place));
        } catch (error) {
            next(error);
        }
    }
);

touristicPlacesRouter.patch(
    '/:id',
    requireModerator,
    validate(updatePlaceSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id, 10);
            const existing = await prisma.touristicPlace.findUnique({ where: { id } });
            if (!existing) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }

            const updated = await prisma.touristicPlace.update({
                where: { id },
                data: buildPlaceUpdateData(req.body),
            });

            invalidatePlaceCaches(id);
            res.json(formatPlace(updated));
        } catch (error) {
            next(error);
        }
    }
);

touristicPlacesRouter.delete(
    '/:id',
    requireAdmin,
    validate(placeIdSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id, 10);
            const result = await prisma.touristicPlace.deleteMany({ where: { id } });
            if (result.count === 0) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }
            invalidatePlaceCaches(id);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
);

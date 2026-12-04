/**
 * Touristic Places Admin Routes
 */
import { Router, Response, NextFunction } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireAdmin, requireModerator } from '../middleware/admin.js';
import { validate } from '../middleware/validate.js';
import { createPlaceSchema, updatePlaceSchema, placeIdSchema } from '../validators/place.validator.js';
import { serializeJsonField, invalidatePlaceCaches } from '../services/places.service.js';
import { createError } from '../middleware/errorHandler.js';
import prisma from '../lib/prisma.js';

export const touristicPlacesRouter = Router();

touristicPlacesRouter.use(authenticate);

function buildPlaceCreateData(body: Record<string, unknown>) {
    return {
        name: body.name as string,
        shortDescription: (body.shortDescription as string) || '',
        description: body.description as string,
        category: body.category as string,
        imageUrl: (body.imageUrl as string) || '',
        gallery: serializeJsonField(body.gallery, []),
        location: serializeJsonField(body.location, {}),
        visitingHours: (body.visitingHours as string | null) ?? null,
        entranceFee: (body.entranceFee as string | null) ?? null,
        tips: serializeJsonField(body.tips, []),
    };
}

function buildPlaceUpdateData(body: Record<string, unknown>) {
    const data: Record<string, unknown> = {};

    if (body.name !== undefined) data.name = body.name;
    if (body.shortDescription !== undefined) data.shortDescription = body.shortDescription;
    if (body.description !== undefined) data.description = body.description;
    if (body.category !== undefined) data.category = body.category;
    if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl;
    if (body.gallery !== undefined) data.gallery = serializeJsonField(body.gallery, []);
    if (body.location !== undefined) data.location = serializeJsonField(body.location, {});
    if (body.visitingHours !== undefined) data.visitingHours = body.visitingHours;
    if (body.entranceFee !== undefined) data.entranceFee = body.entranceFee;
    if (body.tips !== undefined) data.tips = serializeJsonField(body.tips, []);

    return data;
}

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

touristicPlacesRouter.get(
    '/:id',
    validate(placeIdSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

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

touristicPlacesRouter.post(
    '/',
    requireModerator,
    validate(createPlaceSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const place = await prisma.touristicPlace.create({
                data: buildPlaceCreateData(req.body),
            });

            invalidatePlaceCaches();
            res.status(201).json(place);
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
            const id = parseInt(req.params.id);

            const existing = await prisma.touristicPlace.findUnique({
                where: { id },
            });

            if (!existing) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }

            const updated = await prisma.touristicPlace.update({
                where: { id },
                data: buildPlaceUpdateData(req.body),
            });

            invalidatePlaceCaches(id);
            res.json(updated);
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
            const id = parseInt(req.params.id);

            const existing = await prisma.touristicPlace.findUnique({
                where: { id },
            });

            if (!existing) {
                throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
            }

            await prisma.touristicPlace.delete({
                where: { id },
            });

            invalidatePlaceCaches(id);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
);

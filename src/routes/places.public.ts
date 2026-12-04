/**
 * Public Touristic Places Routes (no authentication)
 */
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { appCache } from '../lib/cache.js';
import { createError } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { listPlacesSchema, placeIdSchema } from '../validators/place.validator.js';
import { formatPlace } from '../services/places.service.js';

export const placesPublicRouter = Router();

const PLACES_LIST_CACHE_TTL = 300; // 5 minutes
const PLACE_DETAIL_CACHE_TTL = 600; // 10 minutes

/**
 * GET /places?category=
 */
placesPublicRouter.get('/', validate(listPlacesSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const category = req.query.category as string | undefined;
        const cacheKey = `places:list:${category || 'all'}`;

        const cached = appCache.get<ReturnType<typeof formatPlace>[]>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const places = await prisma.touristicPlace.findMany({
            where: category && category !== 'all' ? { category } : {},
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        });

        const formatted = places.map(formatPlace);
        appCache.set(cacheKey, formatted, PLACES_LIST_CACHE_TTL);

        res.json(formatted);
    } catch (error) {
        next(error);
    }
});

/**
 * GET /places/:id
 */
placesPublicRouter.get('/:id', validate(placeIdSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = parseInt(req.params.id, 10);

        const cacheKey = `places:detail:${id}`;
        const cached = appCache.get<ReturnType<typeof formatPlace>>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const place = await prisma.touristicPlace.findUnique({ where: { id } });
        if (!place) {
            throw createError('Mekan bulunamadı', 404, 'NOT_FOUND');
        }

        const formatted = formatPlace(place);
        appCache.set(cacheKey, formatted, PLACE_DETAIL_CACHE_TTL);

        res.json(formatted);
    } catch (error) {
        next(error);
    }
});

/**
 * Public Touristic Places Routes
 *
 * NO AUTHENTICATION REQUIRED
 * Read-only access to touristic places for citizens
 */
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { appCache } from '../lib/cache.js';
import { createError } from '../middleware/errorHandler.js';

export const placesPublicRouter = Router();

const PLACES_LIST_CACHE_TTL = 300; // 5 minutes
const PLACE_DETAIL_CACHE_TTL = 600; // 10 minutes

function parseJsonField<T>(value: string, fallback: T): T {
    try {
        return JSON.parse(value) as T;
    } catch {
        return fallback;
    }
}

function formatPlace(place: {
    id: number;
    name: string;
    shortDescription: string;
    description: string;
    category: string;
    imageUrl: string;
    gallery: string;
    location: string;
    visitingHours: string | null;
    entranceFee: string | null;
    tips: string;
    createdAt: Date;
    updatedAt: Date;
}) {
    return {
        id: place.id,
        name: place.name,
        shortDescription: place.shortDescription,
        description: place.description,
        category: place.category,
        imageUrl: place.imageUrl,
        gallery: parseJsonField<string[]>(place.gallery, []),
        location: parseJsonField<Record<string, unknown>>(place.location, {}),
        visitingHours: place.visitingHours,
        entranceFee: place.entranceFee,
        tips: parseJsonField<string[]>(place.tips, []),
        createdAt: place.createdAt,
        updatedAt: place.updatedAt,
    };
}

/**
 * GET /places
 * Get all touristic places (public)
 */
placesPublicRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const category = req.query.category as string | undefined;
        const cacheKey = `places:list:${category || 'all'}`;

        const cached = appCache.get<ReturnType<typeof formatPlace>[]>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const where: { category?: string } = {};
        if (category && category !== 'all') {
            where.category = category;
        }

        const places = await prisma.touristicPlace.findMany({
            where,
            orderBy: { createdAt: 'desc' },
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
 * Get a single touristic place (public)
 */
placesPublicRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const id = parseInt(req.params.id);

        if (isNaN(id)) {
            throw createError('Geçersiz ID', 400, 'INVALID_ID');
        }

        const cacheKey = `places:detail:${id}`;
        const cached = appCache.get<ReturnType<typeof formatPlace>>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const place = await prisma.touristicPlace.findUnique({
            where: { id },
        });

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

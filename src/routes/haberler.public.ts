/**
 * Public Haberler (News) Routes
 */
import { Router, Request, Response, NextFunction } from 'express';
import { appCache } from '../lib/cache.js';
import { validate } from '../middleware/validate.js';
import { getHaberlerSchema, postIdSchema } from '../validators/post.validator.js';
import { parsePagination } from '../lib/pagination.js';
import {
    FEED_CACHE_TTL,
    POST_CACHE_TTL,
    fetchPostsList,
    fetchPostById,
    mapPostDetail,
    incrementViewCount,
} from '../services/posts.service.js';

export const haberlerRouter = Router();

haberlerRouter.get('/', validate(getHaberlerSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { page, limit } = parsePagination(req.query as Record<string, unknown>);
        const search = req.query.search as string | undefined;

        const cacheKey = `haberler:list:${page}:${limit}:${search || ''}`;
        const cached = appCache.get<unknown>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const response = await fetchPostsList({
            page,
            limit,
            category: 'haber',
            search,
        });

        appCache.set(cacheKey, response, FEED_CACHE_TTL);
        res.json(response);
    } catch (error) {
        next(error);
    }
});

haberlerRouter.get('/:id', validate(postIdSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const postId = parseInt(req.params.id);

        incrementViewCount(postId);

        const cacheKey = `haberler:detail:${postId}`;
        const cached = appCache.get<unknown>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const post = await fetchPostById(postId);

        if (!post || post.category !== 'haber') {
            return res.status(404).json({
                error: true,
                message: 'Haber bulunamadı',
                code: 'NEWS_NOT_FOUND',
            });
        }

        const response = mapPostDetail(post);
        appCache.set(cacheKey, response, POST_CACHE_TTL);
        res.json(response);
    } catch (error) {
        next(error);
    }
});

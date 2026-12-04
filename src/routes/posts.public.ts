/**
 * Public Posts Routes
 */
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { appCache, withCache } from '../lib/cache.js';
import { validate } from '../middleware/validate.js';
import { getPostsSchema, postIdSchema, postCommentsSchema } from '../validators/post.validator.js';
import { parsePagination } from '../lib/pagination.js';
import {
    FEED_CACHE_TTL,
    POST_CACHE_TTL,
    fetchPostsList,
    fetchPostById,
    getCategoryName,
    mapPostDetail,
} from '../services/posts.service.js';
import { recordView } from '../services/view-counter.service.js';

export const postsRouter = Router();

postsRouter.get('/', validate(getPostsSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { page, limit } = parsePagination(req.query as Record<string, unknown>);
        const category = req.query.category as string | undefined;
        const search = (req.query.search as string | undefined)?.trim() || undefined;

        // Search results are not cached: arbitrary strings would churn the LRU.
        if (search) {
            return res.json(await fetchPostsList({ page, limit, category, search }));
        }

        const cacheKey = `posts:list:${page}:${limit}:${category || 'all'}`;
        const cached = appCache.get<unknown>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const response = await fetchPostsList({ page, limit, category });
        appCache.set(cacheKey, response, FEED_CACHE_TTL);
        res.json(response);
    } catch (error) {
        next(error);
    }
});

postsRouter.get('/categories', async (_req: Request, res: Response, next: NextFunction) => {
    try {
        const categories = await withCache(
            'posts:categories',
            async () => {
                const result = await prisma.post.groupBy({
                    by: ['category'],
                    _count: true,
                    orderBy: { _count: { category: 'desc' } },
                });
                return result.map((r) => ({
                    id: r.category,
                    name: getCategoryName(r.category),
                    count: r._count,
                }));
            },
            300
        );

        res.json(categories);
    } catch (error) {
        next(error);
    }
});

postsRouter.get('/:id', validate(postIdSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const postId = parseInt(req.params.id, 10);
        const cacheKey = `posts:detail:${postId}`;

        let response = appCache.get<ReturnType<typeof mapPostDetail>>(cacheKey);
        if (!response) {
            const post = await fetchPostById(postId);
            if (!post) {
                return res.status(404).json({
                    error: true,
                    message: 'Gönderi bulunamadı',
                    code: 'POST_NOT_FOUND',
                });
            }
            response = mapPostDetail(post);
            appCache.set(cacheKey, response, POST_CACHE_TTL);
        }

        recordView(postId, req.ip, req.get('user-agent'));
        res.json(response);
    } catch (error) {
        next(error);
    }
});

postsRouter.get('/:id/comments', validate(postCommentsSchema), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const postId = parseInt(req.params.id, 10);
        const { page, limit } = parsePagination(req.query as Record<string, unknown>);

        const [comments, total] = await Promise.all([
            prisma.comment.findMany({
                where: { postId },
                include: {
                    user: {
                        select: { name: true, surname: true },
                    },
                },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.comment.count({ where: { postId } }),
        ]);

        res.json({
            data: comments.map((c) => ({
                id: c.id,
                content: c.content,
                userName: c.user ? `${c.user.name || ''} ${c.user.surname || ''}`.trim() : 'Anonim',
                createdAt: c.createdAt.toISOString(),
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        next(error);
    }
});

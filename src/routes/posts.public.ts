/**
 * Public Posts Routes
 * 
 * NO AUTHENTICATION REQUIRED
 * Read-only access to municipality posts and announcements
 */
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { appCache, withCache } from '../lib/cache.js';

export const postsRouter = Router();

// Cache TTL in seconds
const FEED_CACHE_TTL = 60; // 1 minute
const POST_CACHE_TTL = 300; // 5 minutes

/**
 * GET /posts
 * Get list of posts with pagination and filtering
 */
postsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
        const category = req.query.category as string | undefined;
        const search = req.query.search as string | undefined;

        // Build cache key
        const cacheKey = `posts:list:${page}:${limit}:${category || 'all'}:${search || ''}`;

        // Try cache first
        const cached = appCache.get<any>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        // Build where clause
        const where: any = {};
        if (category && category !== 'all') {
            where.category = category;
        }
        if (search) {
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { content: { contains: search, mode: 'insensitive' } },
            ];
        }

        const [posts, total] = await Promise.all([
            prisma.post.findMany({
                where,
                include: {
                    media: true,
                    author: {
                        select: { name: true, surname: true },
                    },
                    _count: {
                        select: { comments: true },
                    },
                },
                orderBy: [
                    { isPinned: 'desc' },
                    { publishedAt: 'desc' },
                ],
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.post.count({ where }),
        ]);

        const response = {
            data: posts.map((post: any) => ({
                id: post.id,
                title: post.title,
                content: post.content,
                category: post.category,
                isPinned: post.isPinned,
                isImportant: post.isImportant,
                viewCount: post.viewCount,
                commentCount: post._count.comments,
                media: post.media.map((m: any) => ({
                    id: m.id,
                    type: m.type,
                    url: m.url,
                    thumbnailUrl: m.thumbnailUrl,
                })),
                author: post.author ? `${post.author.name || ''} ${post.author.surname || ''}`.trim() : 'Oltu Belediyesi',
                publishedAt: post.publishedAt.toISOString(),
            })),
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        };

        // Cache the response
        appCache.set(cacheKey, response, FEED_CACHE_TTL);

        res.json(response);
    } catch (error) {
        next(error);
    }
});

/**
 * GET /posts/categories
 * Get list of available categories
 */
postsRouter.get('/categories', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const categories = await withCache(
            'posts:categories',
            async () => {
                const result = await prisma.post.groupBy({
                    by: ['category'],
                    _count: true,
                    orderBy: { _count: { category: 'desc' } },
                });
                return result.map((r: any) => ({
                    id: r.category,
                    name: getCategoryName(r.category),
                    count: r._count,
                }));
            },
            300 // 5 minute cache
        );

        res.json(categories);
    } catch (error) {
        next(error);
    }
});

/**
 * GET /posts/:id
 * Get single post by ID
 */
postsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const postId = parseInt(req.params.id);

        if (isNaN(postId)) {
            return res.status(400).json({
                error: true,
                message: 'Geçersiz gönderi ID',
                code: 'INVALID_POST_ID',
            });
        }

        // Check cache
        const cacheKey = `posts:detail:${postId}`;
        const cached = appCache.get<any>(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        const post = await prisma.post.findUnique({
            where: { id: postId },
            include: {
                media: true,
                author: {
                    select: { name: true, surname: true },
                },
                _count: {
                    select: { comments: true },
                },
            },
        });

        if (!post) {
            return res.status(404).json({
                error: true,
                message: 'Gönderi bulunamadı',
                code: 'POST_NOT_FOUND',
            });
        }

        // Increment view count asynchronously (fire and forget)
        prisma.post.update({
            where: { id: postId },
            data: { viewCount: { increment: 1 } },
        }).catch((err) => console.warn('[Posts] View count update failed:', err.message));

        const response = {
            id: post.id,
            title: post.title,
            content: post.content,
            category: post.category,
            categoryName: getCategoryName(post.category),
            isPinned: post.isPinned,
            isImportant: post.isImportant,
            viewCount: post.viewCount,
            commentCount: post._count.comments,
            media: post.media.map((m: any) => ({
                id: m.id,
                type: m.type,
                url: m.url,
                thumbnailUrl: m.thumbnailUrl,
                width: m.width,
                height: m.height,
            })),
            author: post.author ? `${post.author.name || ''} ${post.author.surname || ''}`.trim() : 'Oltu Belediyesi',
            publishedAt: post.publishedAt.toISOString(),
            createdAt: post.createdAt.toISOString(),
        };

        // Cache for 5 minutes
        appCache.set(cacheKey, response, POST_CACHE_TTL);

        res.json(response);
    } catch (error) {
        next(error);
    }
});

/**
 * GET /posts/:id/comments
 * Get comments for a post (read-only)
 */
postsRouter.get('/:id/comments', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const postId = parseInt(req.params.id);
        const page = parseInt(req.query.page as string) || 1;
        const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);

        if (isNaN(postId)) {
            return res.status(400).json({
                error: true,
                message: 'Geçersiz gönderi ID',
                code: 'INVALID_POST_ID',
            });
        }

        const [comments, total] = await Promise.all([
            prisma.comment.findMany({
                where: { postId },
                include: {
                    user: {
                        select: { name: true, surname: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.comment.count({ where: { postId } }),
        ]);

        res.json({
            data: comments.map((c: any) => ({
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

/**
 * Helper function to get category display name
 */
function getCategoryName(category: string): string {
    const names: Record<string, string> = {
        duyuru: 'Duyuru',
        etkinlik: 'Etkinlik',
        kesinti: 'Kesinti',
        acil: 'Acil',
        haber: 'Haber',
        proje: 'Proje',
        cevre: 'Çevre',
    };
    return names[category] || category;
}

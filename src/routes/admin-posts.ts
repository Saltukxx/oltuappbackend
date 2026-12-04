/**
 * Admin Posts Routes
 * CRUD operations for managing posts (admin panel)
 */
import { Router, Response, NextFunction } from 'express';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireAdmin, requireModerator } from '../middleware/admin.js';
import { createError } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { createPostSchema, updatePostSchema, getPaginationSchema } from '../validators/post.validator.js';
import { parsePagination } from '../lib/pagination.js';
import { invalidatePostCaches } from '../services/posts.service.js';
import { sendNewPostPush } from '../services/push.service.js';
import prisma from '../lib/prisma.js';

export const adminPostsRouter = Router();

adminPostsRouter.use(authenticate);

/**
 * GET /admin/posts
 * Get all posts for admin panel
 */
adminPostsRouter.get(
    '/',
    validate(getPaginationSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const { page, limit } = parsePagination(req.query as Record<string, unknown>);
            const category = req.query.category as string | undefined;

            const where: Record<string, unknown> = {};
            if (category && category !== 'all') {
                where.category = category;
            }

            const [posts, total] = await Promise.all([
                prisma.post.findMany({
                    where,
                    include: {
                        media: true,
                        author: {
                            select: { id: true, name: true, surname: true },
                        },
                        _count: {
                            select: { comments: true, likes: true },
                        },
                    },
                    orderBy: [
                        { isPinned: 'desc' },
                        { createdAt: 'desc' },
                    ],
                    skip: (page - 1) * limit,
                    take: limit,
                }),
                prisma.post.count({ where }),
            ]);

            res.json({
                data: posts.map((post) => ({
                    id: post.id,
                    title: post.title,
                    content: post.content,
                    category: post.category,
                    isPinned: post.isPinned,
                    isImportant: post.isImportant,
                    viewCount: post.viewCount,
                    commentCount: post._count.comments,
                    likeCount: post._count.likes,
                    author: post.author
                        ? `${post.author.name || ''} ${post.author.surname || ''}`.trim()
                        : 'Sistem',
                    publishedAt: post.publishedAt.toISOString(),
                    createdAt: post.createdAt.toISOString(),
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
    }
);

/**
 * GET /admin/posts/:id
 * Get a single post for editing
 */
adminPostsRouter.get(
    '/:id',
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id)) {
                throw createError('Geçersiz ID', 400, 'INVALID_ID');
            }

            const post = await prisma.post.findUnique({
                where: { id },
                include: {
                    media: true,
                    author: {
                        select: { id: true, name: true, surname: true },
                    },
                },
            });

            if (!post) {
                throw createError('Gönderi bulunamadı', 404, 'NOT_FOUND');
            }

            res.json(post);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /admin/posts
 * Create a new post
 */
adminPostsRouter.post(
    '/',
    requireModerator,
    validate(createPostSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const {
                title,
                content,
                category,
                isPinned,
                isImportant,
                media,
            } = req.body;

            const post = await prisma.post.create({
                data: {
                    title,
                    content,
                    category,
                    isPinned: isPinned || false,
                    isImportant: isImportant || false,
                    source: 'admin',
                    authorId: req.user!.id,
                    publishedAt: new Date(),
                    media: media && media.length > 0 ? {
                        create: media.map((m: {
                            type?: string;
                            url: string;
                            thumbnailUrl?: string | null;
                            width?: number | null;
                            height?: number | null;
                        }) => ({
                            type: m.type || 'image',
                            url: m.url,
                            thumbnailUrl: m.thumbnailUrl || null,
                            width: m.width || null,
                            height: m.height || null,
                        })),
                    } : undefined,
                },
                include: {
                    media: true,
                },
            });

            invalidatePostCaches();
            void sendNewPostPush({
                postId: post.id,
                title: post.title,
                body: post.content,
                category: post.category,
            }).catch((err) => console.error('[Push]', err));
            res.status(201).json(post);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PATCH /admin/posts/:id
 * Update a post
 */
adminPostsRouter.patch(
    '/:id',
    requireModerator,
    validate(updatePostSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id)) {
                throw createError('Geçersiz ID', 400, 'INVALID_ID');
            }

            const existing = await prisma.post.findUnique({
                where: { id },
            });

            if (!existing) {
                throw createError('Gönderi bulunamadı', 404, 'NOT_FOUND');
            }

            const {
                title,
                content,
                category,
                isPinned,
                isImportant,
                media,
            } = req.body;

            if (media !== undefined && media !== null) {
                await prisma.postMedia.deleteMany({ where: { postId: id } });
            }

            const updated = await prisma.post.update({
                where: { id },
                data: {
                    ...(title && { title }),
                    ...(content && { content }),
                    ...(category && { category }),
                    ...(isPinned !== undefined && { isPinned }),
                    ...(isImportant !== undefined && { isImportant }),
                    ...(media !== undefined && media !== null && {
                        media: {
                            create: (media as Array<{
                                type?: string;
                                url: string;
                                thumbnailUrl?: string | null;
                                width?: number | null;
                                height?: number | null;
                            }>).map((m) => ({
                                type: m.type || 'image',
                                url: m.url,
                                thumbnailUrl: m.thumbnailUrl || null,
                                width: m.width || null,
                                height: m.height || null,
                            })),
                        },
                    }),
                },
                include: {
                    media: true,
                },
            });

            invalidatePostCaches(id);
            res.json(updated);
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /admin/posts/:id
 * Delete a post
 */
adminPostsRouter.delete(
    '/:id',
    requireAdmin,
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id);

            if (isNaN(id)) {
                throw createError('Geçersiz ID', 400, 'INVALID_ID');
            }

            const existing = await prisma.post.findUnique({
                where: { id },
            });

            if (!existing) {
                throw createError('Gönderi bulunamadı', 404, 'NOT_FOUND');
            }

            await prisma.post.delete({
                where: { id },
            });

            invalidatePostCaches(id);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
);

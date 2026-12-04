/**
 * Admin Posts Routes
 * CRUD operations for managing posts (admin panel). Every route requires a valid admin token.
 */
import { Router, Response, NextFunction } from 'express';
import type { Post, PostMedia, Prisma } from '@prisma/client';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireAdmin, requireModerator } from '../middleware/admin.js';
import { createError } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import {
    createPostSchema,
    updatePostSchema,
    adminListPostsSchema,
    postIdSchema,
    checkPostConsistency,
    type CreatePostInput,
    type UpdatePostInput,
    type MediaItemInput,
} from '../validators/post.validator.js';
import { parsePagination } from '../lib/pagination.js';
import { invalidatePostCaches, mapMedia, postOrderBy } from '../services/posts.service.js';
import { sendNewPostPush } from '../services/push.service.js';
import { buildSearchText } from '../lib/turkish.js';
import { toStoredAssetUrl } from '../lib/assets.js';
import prisma from '../lib/prisma.js';

export const adminPostsRouter = Router();

adminPostsRouter.use(authenticate, requireModerator);

function toDate(value: string | null | undefined): Date | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    return new Date(value);
}

function mediaCreateData(media: MediaItemInput[]) {
    return media.map((m) => ({
        type: m.type || 'image',
        url: toStoredAssetUrl(m.url),
        thumbnailUrl: toStoredAssetUrl(m.thumbnailUrl ?? null),
        width: m.width ?? null,
        height: m.height ?? null,
        duration: m.duration ?? null,
        caption: m.caption || null,
        altText: m.altText || null,
    }));
}

type ExtraKeys =
    | 'eventStartsAt' | 'eventEndsAt' | 'allDay' | 'locationName' | 'locationAddress'
    | 'latitude' | 'longitude' | 'validFrom' | 'validUntil' | 'affectedAreas'
    | 'sourceName' | 'sourceUrl';
type ExtraData = Partial<Pick<Prisma.PostUncheckedCreateInput, ExtraKeys>>;

/** Only keys present in the body are written; null clears a value. */
function extraFieldsData(body: Partial<Pick<CreatePostInput, ExtraKeys>>): ExtraData {
    const data: ExtraData = {};
    const set = <K extends keyof ExtraData>(key: K, value: unknown) => {
        if (value !== undefined) data[key] = value as never;
    };
    set('eventStartsAt', toDate(body.eventStartsAt));
    set('eventEndsAt', toDate(body.eventEndsAt));
    set('allDay', body.allDay);
    set('locationName', body.locationName);
    set('locationAddress', body.locationAddress);
    set('latitude', body.latitude);
    set('longitude', body.longitude);
    set('validFrom', toDate(body.validFrom));
    set('validUntil', toDate(body.validUntil));
    if (body.affectedAreas !== undefined) data.affectedAreas = body.affectedAreas ?? [];
    set('sourceName', body.sourceName);
    set('sourceUrl', body.sourceUrl);
    return data;
}

/** Admin responses: the row without internal columns, media URLs made absolute. */
function mapAdminPost(post: Post & { media?: PostMedia[] }) {
    const { searchText: _searchText, ...rest } = post;
    return {
        ...rest,
        ...(post.media && { media: post.media.map(mapMedia) }),
    };
}

/**
 * GET /admin/posts
 */
adminPostsRouter.get(
    '/',
    validate(adminListPostsSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const { page, limit } = parsePagination(req.query as Record<string, unknown>);
            const category = req.query.category as string | undefined;

            const where: Prisma.PostWhereInput = {};
            if (category && category !== 'all') {
                where.category = category;
            }

            const [posts, total] = await Promise.all([
                prisma.post.findMany({
                    where,
                    include: {
                        media: { orderBy: { id: 'asc' } },
                        author: {
                            select: { id: true, name: true, surname: true },
                        },
                        _count: {
                            select: { comments: true },
                        },
                    },
                    orderBy: postOrderBy,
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
                    likeCount: 0,
                    media: post.media.map(mapMedia),
                    author: post.author
                        ? `${post.author.name || ''} ${post.author.surname || ''}`.trim()
                        : 'Sistem',
                    publishedAt: post.publishedAt.toISOString(),
                    createdAt: post.createdAt.toISOString(),
                    updatedAt: post.updatedAt.toISOString(),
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
 */
adminPostsRouter.get(
    '/:id',
    validate(postIdSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id, 10);

            const post = await prisma.post.findUnique({
                where: { id },
                include: {
                    media: { orderBy: { id: 'asc' } },
                    author: {
                        select: { id: true, name: true, surname: true },
                    },
                },
            });

            if (!post) {
                throw createError('Gönderi bulunamadı', 404, 'NOT_FOUND');
            }

            res.json(mapAdminPost(post));
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /admin/posts
 */
adminPostsRouter.post(
    '/',
    requireModerator,
    validate(createPostSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const body = req.body as CreatePostInput;

            const post = await prisma.post.create({
                data: {
                    title: body.title,
                    content: body.content,
                    category: body.category,
                    isPinned: body.isPinned || false,
                    isImportant: body.isImportant || false,
                    source: 'admin',
                    authorId: req.user!.id,
                    publishedAt: new Date(),
                    searchText: buildSearchText(body.title, body.content),
                    ...extraFieldsData(body),
                    media: body.media.length > 0 ? { create: mediaCreateData(body.media) } : undefined,
                },
                include: {
                    media: { orderBy: { id: 'asc' } },
                },
            });

            invalidatePostCaches();
            void sendNewPostPush({
                postId: post.id,
                title: post.title,
                body: post.content,
                category: post.category,
            }).catch((err) => console.error('[Push]', err));
            res.status(201).json(mapAdminPost(post));
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PATCH /admin/posts/:id
 */
adminPostsRouter.patch(
    '/:id',
    requireModerator,
    validate(updatePostSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id, 10);
            const body = req.body as UpdatePostInput;

            const existing = await prisma.post.findUnique({ where: { id } });
            if (!existing) {
                throw createError('Gönderi bulunamadı', 404, 'NOT_FOUND');
            }

            // Cross-field rules on the values the post will have after the update.
            const pick = <T>(incoming: T | undefined, current: T) => (incoming === undefined ? current : incoming);
            const merged = {
                category: pick(body.category, existing.category),
                eventStartsAt: pick(body.eventStartsAt, existing.eventStartsAt?.toISOString() ?? null),
                eventEndsAt: pick(body.eventEndsAt, existing.eventEndsAt?.toISOString() ?? null),
                validFrom: pick(body.validFrom, existing.validFrom?.toISOString() ?? null),
                validUntil: pick(body.validUntil, existing.validUntil?.toISOString() ?? null),
                latitude: pick(body.latitude, existing.latitude),
                longitude: pick(body.longitude, existing.longitude),
            };
            const issues: Array<{ field: string; message: string }> = [];
            checkPostConsistency(merged, (field, message) => issues.push({ field: `body.${field}`, message }));
            if (issues.length > 0) {
                return res.status(400).json({
                    error: true,
                    message: 'Validation failed',
                    code: 'VALIDATION_ERROR',
                    errors: issues,
                });
            }

            const title = body.title ?? existing.title;
            const content = body.content ?? existing.content;
            const replaceMedia = body.media !== undefined && body.media !== null;

            const updated = await prisma.$transaction(async (tx) => {
                if (replaceMedia) {
                    await tx.postMedia.deleteMany({ where: { postId: id } });
                }
                return tx.post.update({
                    where: { id },
                    data: {
                        ...(body.title !== undefined && { title: body.title }),
                        ...(body.content !== undefined && { content: body.content }),
                        ...(body.category !== undefined && { category: body.category }),
                        ...(body.isPinned !== undefined && { isPinned: body.isPinned }),
                        ...(body.isImportant !== undefined && { isImportant: body.isImportant }),
                        searchText: buildSearchText(title, content),
                        ...extraFieldsData(body),
                        ...(replaceMedia && { media: { create: mediaCreateData(body.media!) } }),
                    },
                    include: {
                        media: { orderBy: { id: 'asc' } },
                    },
                });
            });

            invalidatePostCaches(id);
            res.json(mapAdminPost(updated));
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /admin/posts/:id
 */
adminPostsRouter.delete(
    '/:id',
    requireAdmin,
    validate(postIdSchema),
    async (req: AuthRequest, res: Response, next: NextFunction) => {
        try {
            const id = parseInt(req.params.id, 10);

            const result = await prisma.post.deleteMany({ where: { id } });
            if (result.count === 0) {
                throw createError('Gönderi bulunamadı', 404, 'NOT_FOUND');
            }

            invalidatePostCaches(id);
            res.status(204).send();
        } catch (error) {
            next(error);
        }
    }
);

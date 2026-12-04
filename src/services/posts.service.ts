/**
 * Shared post query and mapping logic for public routes.
 */
import prisma from '../lib/prisma.js';
import { appCache } from '../lib/cache.js';

export const FEED_CACHE_TTL = 60;
export const POST_CACHE_TTL = 300;

export interface ListPostsParams {
    page: number;
    limit: number;
    category?: string;
    search?: string;
}

export interface PostsListResult {
    data: ReturnType<typeof mapPostSummary>[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export function getCategoryName(category: string): string {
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

export function invalidatePostCaches(postId?: number): void {
    appCache.invalidatePattern(/^posts:/);
    appCache.invalidatePattern(/^haberler:/);
    if (postId !== undefined) {
        appCache.delete(`posts:detail:${postId}`);
        appCache.delete(`haberler:detail:${postId}`);
    }
}

function buildWhere(params: Pick<ListPostsParams, 'category' | 'search'>) {
    const where: Record<string, unknown> = {};
    if (params.category && params.category !== 'all') {
        where.category = params.category;
    }
    if (params.search) {
        where.OR = [
            { title: { contains: params.search, mode: 'insensitive' } },
            { content: { contains: params.search, mode: 'insensitive' } },
        ];
    }
    return where;
}

export function mapPostSummary(post: {
    id: number;
    title: string;
    content: string;
    category: string;
    isPinned: boolean;
    isImportant: boolean;
    viewCount: number;
    publishedAt: Date;
    media: Array<{ id: number; type: string; url: string; thumbnailUrl: string | null }>;
    author: { name: string | null; surname: string | null } | null;
    _count: { comments: number };
}) {
    return {
        id: post.id,
        title: post.title,
        content: post.content,
        category: post.category,
        isPinned: post.isPinned,
        isImportant: post.isImportant,
        viewCount: post.viewCount,
        commentCount: post._count.comments,
        media: post.media.map((m) => ({
            id: m.id,
            type: m.type,
            url: m.url,
            thumbnailUrl: m.thumbnailUrl,
        })),
        author: post.author
            ? `${post.author.name || ''} ${post.author.surname || ''}`.trim()
            : 'Oltu Belediyesi',
        publishedAt: post.publishedAt.toISOString(),
    };
}

export function mapPostDetail(post: {
    id: number;
    title: string;
    content: string;
    category: string;
    isPinned: boolean;
    isImportant: boolean;
    viewCount: number;
    publishedAt: Date;
    createdAt: Date;
    media: Array<{
        id: number;
        type: string;
        url: string;
        thumbnailUrl: string | null;
        width: number | null;
        height: number | null;
    }>;
    author: { name: string | null; surname: string | null } | null;
    _count: { comments: number };
}) {
    return {
        id: post.id,
        title: post.title,
        content: post.content,
        category: post.category,
        categoryName: getCategoryName(post.category),
        isPinned: post.isPinned,
        isImportant: post.isImportant,
        viewCount: post.viewCount,
        commentCount: post._count.comments,
        media: post.media.map((m) => ({
            id: m.id,
            type: m.type,
            url: m.url,
            thumbnailUrl: m.thumbnailUrl,
            width: m.width,
            height: m.height,
        })),
        author: post.author
            ? `${post.author.name || ''} ${post.author.surname || ''}`.trim()
            : 'Oltu Belediyesi',
        publishedAt: post.publishedAt.toISOString(),
        createdAt: post.createdAt.toISOString(),
    };
}

const postInclude = {
    media: true,
    author: {
        select: { name: true, surname: true },
    },
    _count: {
        select: { comments: true },
    },
} as const;

export async function fetchPostsList(params: ListPostsParams): Promise<PostsListResult> {
    const where = buildWhere(params);

    const [posts, total] = await Promise.all([
        prisma.post.findMany({
            where,
            include: postInclude,
            orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
            skip: (params.page - 1) * params.limit,
            take: params.limit,
        }),
        prisma.post.count({ where }),
    ]);

    return {
        data: posts.map(mapPostSummary),
        pagination: {
            page: params.page,
            limit: params.limit,
            total,
            totalPages: Math.ceil(total / params.limit),
        },
    };
}

export async function fetchPostById(postId: number) {
    return prisma.post.findUnique({
        where: { id: postId },
        include: postInclude,
    });
}

export function incrementViewCount(postId: number): void {
    prisma.post
        .update({
            where: { id: postId },
            data: { viewCount: { increment: 1 } },
        })
        .catch((err) => console.warn('[Posts] View count update failed:', err.message));
}

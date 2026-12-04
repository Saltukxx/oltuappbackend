/**
 * Shared post query and mapping logic for public routes.
 */
import type { Post, PostMedia, Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';
import { appCache } from '../lib/cache.js';
import { foldTurkish } from '../lib/turkish.js';
import { publicAssetUrl, postShareUrl } from '../lib/assets.js';

export const FEED_CACHE_TTL = 60;
export const POST_CACHE_TTL = 300;
export const EXCERPT_LENGTH = 200;

export interface ListPostsParams {
    page: number;
    limit: number;
    category?: string;
    search?: string;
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

function buildWhere(params: Pick<ListPostsParams, 'category' | 'search'>): Prisma.PostWhereInput {
    const where: Prisma.PostWhereInput = {};
    if (params.category && params.category !== 'all') {
        where.category = params.category;
    }
    const term = params.search ? foldTurkish(params.search) : '';
    if (term) {
        // Every word must appear (AND), each matched against the folded text.
        where.AND = term.split(' ').map((word) => ({ searchText: { contains: word } }));
    }
    return where;
}

/** Plain-text preview for list rows: whitespace collapsed, cut on a word boundary. */
export function makeExcerpt(content: string, maxLength: number = EXCERPT_LENGTH): string {
    const flat = content.replace(/\s+/g, ' ').trim();
    if (flat.length <= maxLength) return flat;
    const cut = flat.slice(0, maxLength - 1);
    const lastSpace = cut.lastIndexOf(' ');
    return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

type PostWithRelations = Post & {
    media: PostMedia[];
    author: { name: string | null; surname: string | null } | null;
    _count: { comments: number };
};

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

export function mapMedia(m: PostMedia) {
    return {
        id: m.id,
        type: m.type,
        url: publicAssetUrl(m.url),
        thumbnailUrl: publicAssetUrl(m.thumbnailUrl),
        width: m.width,
        height: m.height,
        duration: m.duration,
        caption: m.caption,
        altText: m.altText,
    };
}

/** Fields added for the iOS redesign. All nullable; older app builds ignore them. */
function mapContractExtras(post: Post) {
    return {
        categoryName: getCategoryName(post.category),
        updatedAt: post.updatedAt.toISOString(),
        shareUrl: postShareUrl(post.id),
        eventStartsAt: iso(post.eventStartsAt),
        eventEndsAt: iso(post.eventEndsAt),
        allDay: post.allDay,
        locationName: post.locationName,
        locationAddress: post.locationAddress,
        latitude: post.latitude,
        longitude: post.longitude,
        validFrom: iso(post.validFrom),
        validUntil: iso(post.validUntil),
        affectedAreas: post.affectedAreas ?? [],
        sourceName: post.sourceName,
        sourceUrl: post.sourceUrl,
    };
}

function authorName(post: PostWithRelations): string {
    return post.author
        ? `${post.author.name || ''} ${post.author.surname || ''}`.trim() || 'Oltu Belediyesi'
        : 'Oltu Belediyesi';
}

export function mapPostSummary(post: PostWithRelations) {
    return {
        id: post.id,
        title: post.title,
        // Full content is kept for app builds that render it in lists; new builds use `excerpt`.
        content: post.content,
        excerpt: makeExcerpt(post.content),
        category: post.category,
        isPinned: post.isPinned,
        isImportant: post.isImportant,
        viewCount: post.viewCount,
        commentCount: post._count.comments,
        media: post.media.map(mapMedia),
        author: authorName(post),
        publishedAt: post.publishedAt.toISOString(),
        ...mapContractExtras(post),
    };
}

export function mapPostDetail(post: PostWithRelations) {
    return {
        id: post.id,
        title: post.title,
        content: post.content,
        excerpt: makeExcerpt(post.content),
        category: post.category,
        isPinned: post.isPinned,
        isImportant: post.isImportant,
        viewCount: post.viewCount,
        commentCount: post._count.comments,
        media: post.media.map(mapMedia),
        author: authorName(post),
        publishedAt: post.publishedAt.toISOString(),
        createdAt: post.createdAt.toISOString(),
        ...mapContractExtras(post),
    };
}

export const postInclude = {
    media: { orderBy: { id: 'asc' } },
    author: {
        select: { name: true, surname: true },
    },
    _count: {
        select: { comments: true },
    },
} as const;

/** Stable order: pinned first, newest first, id as the unique tiebreaker. */
export const postOrderBy: Prisma.PostOrderByWithRelationInput[] = [
    { isPinned: 'desc' },
    { publishedAt: 'desc' },
    { id: 'desc' },
];

export async function fetchPostsList(params: ListPostsParams) {
    const where = buildWhere(params);

    const [posts, total] = await Promise.all([
        prisma.post.findMany({
            where,
            include: postInclude,
            orderBy: postOrderBy,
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

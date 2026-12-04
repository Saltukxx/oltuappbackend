/**
 * Post Validation Schemas
 */
import { z } from 'zod';
import { assetUrlSchema, httpsUrlSchema, isoDateTimeSchema, idParamSchema } from './common.js';

export const POST_CATEGORIES = ['duyuru', 'etkinlik', 'kesinti', 'acil', 'haber', 'proje', 'cevre'] as const;
const PostCategoryEnum = z.enum(POST_CATEGORIES);
const MediaTypeEnum = z.enum(['image', 'video']);

const mediaItemSchema = z.object({
    type: MediaTypeEnum.optional().default('image'),
    url: assetUrlSchema,
    thumbnailUrl: assetUrlSchema.nullish(),
    width: z.number().int().positive().nullish(),
    height: z.number().int().positive().nullish(),
    duration: z.number().int().positive().nullish(),
    caption: z.string().trim().max(500).nullish(),
    altText: z.string().trim().max(500).nullish(),
});

const titleSchema = z
    .string()
    .trim()
    .min(5, 'Başlık en az 5 karakter olmalıdır')
    .max(200, 'Başlık en fazla 200 karakter olabilir');

const contentSchema = z
    .string()
    .trim()
    .min(10, 'İçerik en az 10 karakter olmalıdır')
    .max(5000, 'İçerik en fazla 5000 karakter olabilir');

/** New, all optional and nullable (null clears the value on update). */
const extraFields = {
    eventStartsAt: isoDateTimeSchema.nullish(),
    eventEndsAt: isoDateTimeSchema.nullish(),
    allDay: z.boolean().optional(),
    locationName: z.string().trim().max(200).nullish(),
    locationAddress: z.string().trim().max(500).nullish(),
    latitude: z.number().min(-90).max(90).nullish(),
    longitude: z.number().min(-180).max(180).nullish(),
    validFrom: isoDateTimeSchema.nullish(),
    validUntil: isoDateTimeSchema.nullish(),
    affectedAreas: z.array(z.string().trim().min(1).max(200)).max(50).nullish(),
    sourceName: z.string().trim().max(200).nullish(),
    sourceUrl: httpsUrlSchema.nullish(),
};

type ExtraInput = {
    eventStartsAt?: string | null;
    eventEndsAt?: string | null;
    validFrom?: string | null;
    validUntil?: string | null;
    latitude?: number | null;
    longitude?: number | null;
};

/** Cross-field checks shared by create and update (on the merged values for update). */
export function checkPostConsistency(
    values: ExtraInput & { category?: string },
    addIssue: (path: string, message: string) => void
): void {
    if (values.category === 'etkinlik' && !values.eventStartsAt) {
        addIssue('eventStartsAt', 'Etkinlik için başlangıç zamanı (eventStartsAt) zorunludur');
    }
    if (values.eventStartsAt && values.eventEndsAt &&
        new Date(values.eventEndsAt).getTime() < new Date(values.eventStartsAt).getTime()) {
        addIssue('eventEndsAt', 'Bitiş zamanı başlangıçtan önce olamaz');
    }
    if (values.validFrom && values.validUntil &&
        new Date(values.validUntil).getTime() < new Date(values.validFrom).getTime()) {
        addIssue('validUntil', 'Geçerlilik bitişi başlangıçtan önce olamaz');
    }
    const hasLat = values.latitude !== undefined && values.latitude !== null;
    const hasLng = values.longitude !== undefined && values.longitude !== null;
    if (hasLat !== hasLng) {
        addIssue(hasLat ? 'longitude' : 'latitude', 'Enlem ve boylam birlikte verilmelidir');
    }
}

export const createPostSchema = z.object({
    body: z
        .object({
            title: titleSchema,
            content: contentSchema,
            category: PostCategoryEnum,
            isPinned: z.boolean().optional().default(false),
            isImportant: z.boolean().optional().default(false),
            media: z.array(mediaItemSchema).max(20).nullish().transform((m) => m ?? []),
            ...extraFields,
        })
        .superRefine((body, ctx) => {
            checkPostConsistency(body, (path, message) =>
                ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
            );
        }),
});

export const updatePostSchema = z.object({
    params: idParamSchema,
    body: z.object({
        title: titleSchema.optional(),
        content: contentSchema.optional(),
        category: PostCategoryEnum.optional(),
        isPinned: z.boolean().optional(),
        isImportant: z.boolean().optional(),
        media: z.array(mediaItemSchema).max(20).nullish(),
        ...extraFields,
    }),
});

const pageSchema = z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .refine((val) => val > 0 && val <= 10000, 'Sayfa numarası geçersiz')
    .optional()
    .default('1');

const limitSchema = z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .refine((val) => val > 0 && val <= 50, 'Limit 1-50 arasında olmalıdır')
    .optional()
    .default('20');

const searchSchema = z.string().max(100, 'Arama terimi en fazla 100 karakter olabilir').optional();

export const getPostsSchema = z.object({
    query: z.object({
        page: pageSchema,
        limit: limitSchema,
        category: z.union([PostCategoryEnum, z.literal('all')]).optional(),
        search: searchSchema,
    }),
});

export const getHaberlerSchema = z.object({
    query: z.object({
        page: pageSchema,
        limit: limitSchema,
        search: searchSchema,
    }),
});

export const getPaginationSchema = z.object({
    query: z.object({
        page: pageSchema,
        limit: limitSchema,
    }),
});

export const adminListPostsSchema = z.object({
    query: z.object({
        page: pageSchema,
        limit: limitSchema,
        category: z.union([PostCategoryEnum, z.literal('all')]).optional(),
    }),
});

export const postIdSchema = z.object({
    params: idParamSchema,
});

export const postCommentsSchema = z.object({
    params: idParamSchema,
    query: z.object({
        page: pageSchema,
        limit: limitSchema,
    }),
});

export type MediaItemInput = z.infer<typeof mediaItemSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>['body'];
export type UpdatePostInput = z.infer<typeof updatePostSchema>['body'];

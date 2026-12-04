/**
 * Post Validation Schemas
 */
import { z } from 'zod';

// String literal types for SQLite (no native enums)
const PostCategoryEnum = z.enum(['duyuru', 'etkinlik', 'kesinti', 'acil', 'haber', 'proje', 'cevre']);
const MediaTypeEnum = z.enum(['image', 'video']);

export const createPostSchema = z.object({
    body: z.object({
        title: z
            .string()
            .min(5, 'Başlık en az 5 karakter olmalıdır')
            .max(200, 'Başlık en fazla 200 karakter olabilir')
            .trim(),
        content: z
            .string()
            .min(10, 'İçerik en az 10 karakter olmalıdır')
            .max(5000, 'İçerik en fazla 5000 karakter olabilir')
            .trim(),
        category: PostCategoryEnum.refine(val => val !== undefined, {
            message: 'Geçersiz kategori',
        }),
        isPinned: z.boolean().optional().default(false),
        isImportant: z.boolean().optional().default(false),
        media: z
            .array(
                z.object({
                    type: MediaTypeEnum.refine(val => val !== undefined, {
                        message: 'Geçersiz medya tipi',
                    }),
                    url: z.string().url('Geçersiz URL formatı'),
                    thumbnailUrl: z.string().url('Geçersiz thumbnail URL').optional(),
                    width: z.number().int().positive().optional(),
                    height: z.number().int().positive().optional(),
                    duration: z.number().int().positive().optional(),
                })
            )
            .nullish()
            .optional()
            .default([]),
    }),
});

export const updatePostSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz ID formatı'),
    }),
    body: z.object({
        title: z
            .string()
            .min(5, 'Başlık en az 5 karakter olmalıdır')
            .max(200, 'Başlık en fazla 200 karakter olabilir')
            .trim()
            .optional(),
        content: z
            .string()
            .min(10, 'İçerik en az 10 karakter olmalıdır')
            .max(5000, 'İçerik en fazla 5000 karakter olabilir')
            .trim()
            .optional(),
        category: PostCategoryEnum.optional(),
        isPinned: z.boolean().optional(),
        isImportant: z.boolean().optional(),
        media: z
            .array(
                z.object({
                    type: MediaTypeEnum.refine(val => val !== undefined, {
                        message: 'Geçersiz medya tipi',
                    }),
                    url: z.string().url('Geçersiz URL formatı'),
                    thumbnailUrl: z.string().url('Geçersiz thumbnail URL').optional(),
                    width: z.number().int().positive().optional(),
                    height: z.number().int().positive().optional(),
                    duration: z.number().int().positive().optional(),
                })
            )
            .nullish()
            .optional(),
    }),
});

export const getPostsSchema = z.object({
    query: z.object({
        page: z
            .string()
            .regex(/^\d+$/)
            .transform(Number)
            .refine(val => val > 0, 'Sayfa numarası 0\'dan büyük olmalıdır')
            .optional()
            .default('1'),
        limit: z
            .string()
            .regex(/^\d+$/)
            .transform(Number)
            .refine(val => val > 0 && val <= 50, 'Limit 1-50 arasında olmalıdır')
            .optional()
            .default('20'),
        category: PostCategoryEnum.optional(),
        search: z
            .string()
            .max(100, 'Arama terimi en fazla 100 karakter olabilir')
            .optional(),
    }),
});

export const getHaberlerSchema = z.object({
    query: z.object({
        page: z
            .string()
            .regex(/^\d+$/)
            .transform(Number)
            .refine(val => val > 0, 'Sayfa numarası 0\'dan büyük olmalıdır')
            .optional()
            .default('1'),
        limit: z
            .string()
            .regex(/^\d+$/)
            .transform(Number)
            .refine(val => val > 0 && val <= 50, 'Limit 1-50 arasında olmalıdır')
            .optional()
            .default('20'),
        search: z
            .string()
            .max(100, 'Arama terimi en fazla 100 karakter olabilir')
            .optional(),
    }),
});

export const getPaginationSchema = z.object({
    query: z.object({
        page: z
            .string()
            .regex(/^\d+$/)
            .transform(Number)
            .refine(val => val > 0, 'Sayfa numarası 0\'dan büyük olmalıdır')
            .optional()
            .default('1'),
        limit: z
            .string()
            .regex(/^\d+$/)
            .transform(Number)
            .refine(val => val > 0 && val <= 50, 'Limit 1-50 arasında olmalıdır')
            .optional()
            .default('20'),
    }),
});

export const postIdSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz ID formatı'),
    }),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type GetPostsInput = z.infer<typeof getPostsSchema>;
export type PostIdInput = z.infer<typeof postIdSchema>;

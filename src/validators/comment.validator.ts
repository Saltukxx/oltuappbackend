/**
 * Comment Validation Schemas
 */
import { z } from 'zod';

export const createCommentSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz post ID formatı'),
    }),
    body: z.object({
        content: z
            .string()
            .min(1, 'Yorum içeriği boş olamaz')
            .max(1000, 'Yorum en fazla 1000 karakter olabilir')
            .trim()
            .refine(val => val.length > 0, 'Yorum içeriği gerekli'),
    }),
});

export const updateCommentSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz yorum ID formatı'),
    }),
    body: z.object({
        content: z
            .string()
            .min(1, 'Yorum içeriği boş olamaz')
            .max(1000, 'Yorum en fazla 1000 karakter olabilir')
            .trim()
            .refine(val => val.length > 0, 'Yorum içeriği gerekli'),
    }),
});

export const commentIdSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz yorum ID formatı'),
    }),
});

export const getCommentsSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz post ID formatı'),
    }),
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

export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type UpdateCommentInput = z.infer<typeof updateCommentSchema>;
export type CommentIdInput = z.infer<typeof commentIdSchema>;
export type GetCommentsInput = z.infer<typeof getCommentsSchema>;

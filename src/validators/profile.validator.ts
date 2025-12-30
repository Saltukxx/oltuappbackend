/**
 * Profile Validation Schemas
 */
import { z } from 'zod';

export const updateProfileSchema = z.object({
    body: z.object({
        name: z
            .string()
            .min(2, 'İsim en az 2 karakter olmalıdır')
            .max(50, 'İsim en fazla 50 karakter olabilir')
            .regex(/^[a-zA-ZğüşıöçĞÜŞİÖÇ\s]+$/, 'İsim sadece harflerden oluşmalıdır')
            .trim()
            .optional(),
        surname: z
            .string()
            .min(2, 'Soyisim en az 2 karakter olmalıdır')
            .max(50, 'Soyisim en fazla 50 karakter olabilir')
            .regex(/^[a-zA-ZğüşıöçĞÜŞİÖÇ\s]+$/, 'Soyisim sadece harflerden oluşmalıdır')
            .trim()
            .optional(),
    }).refine(
        data => data.name !== undefined || data.surname !== undefined,
        'En az bir alan güncellenmelidir'
    ),
});

export const paginationSchema = z.object({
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

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type PaginationInput = z.infer<typeof paginationSchema>;

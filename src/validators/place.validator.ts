/**
 * Touristic place validation schemas
 */
import { z } from 'zod';

const PlaceCategoryEnum = z.enum(['tarihi', 'dogal', 'kultural', 'dini']);

const jsonArraySchema = z.union([z.array(z.unknown()), z.string()]).optional();
const jsonObjectSchema = z.union([z.record(z.unknown()), z.string()]).optional();

export const createPlaceSchema = z.object({
    body: z.object({
        name: z.string().min(2).max(200).trim(),
        shortDescription: z.string().max(500).optional(),
        description: z.string().min(10).max(10000).trim(),
        category: PlaceCategoryEnum,
        imageUrl: z.string().url().optional().or(z.literal('')),
        gallery: jsonArraySchema,
        location: jsonObjectSchema,
        visitingHours: z.string().max(200).nullable().optional(),
        entranceFee: z.string().max(100).nullable().optional(),
        tips: jsonArraySchema,
    }),
});

export const updatePlaceSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz ID formatı'),
    }),
    body: z.object({
        name: z.string().min(2).max(200).trim().optional(),
        shortDescription: z.string().max(500).optional(),
        description: z.string().min(10).max(10000).trim().optional(),
        category: PlaceCategoryEnum.optional(),
        imageUrl: z.string().url().optional().or(z.literal('')),
        gallery: jsonArraySchema,
        location: jsonObjectSchema,
        visitingHours: z.string().max(200).nullable().optional(),
        entranceFee: z.string().max(100).nullable().optional(),
        tips: jsonArraySchema,
    }),
});

export const placeIdSchema = z.object({
    params: z.object({
        id: z.string().regex(/^\d+$/, 'Geçersiz ID formatı'),
    }),
});

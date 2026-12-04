/**
 * Touristic place validation schemas
 */
import { z } from 'zod';
import { assetUrlSchema, idParamSchema } from './common.js';

export const PLACE_CATEGORIES = ['tarihi', 'dogal', 'kultural', 'dini'] as const;
const PlaceCategoryEnum = z.enum(PLACE_CATEGORIES);

/** Older admin builds may send JSON-encoded strings; parse them before validating. */
function jsonString<T extends z.ZodTypeAny>(schema: T) {
    return z.preprocess((value) => {
        if (typeof value === 'string') {
            try {
                return JSON.parse(value);
            } catch {
                return value;
            }
        }
        return value;
    }, schema);
}

const gallerySchema = jsonString(z.array(assetUrlSchema).max(50));
const tipsSchema = jsonString(z.array(z.string().trim().min(1).max(500)).max(50));
const locationSchema = jsonString(
    z.object({
        latitude: z.number().min(-90).max(90).nullish(),
        longitude: z.number().min(-180).max(180).nullish(),
        address: z.string().trim().max(500).nullish(),
    })
);

// ---- Structured opening hours (Europe/Istanbul local times) ----
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, 'Saat HH:MM olmalı');
const timeRangeSchema = z
    .object({ open: hhmm, close: hhmm })
    .refine((r) => r.open < r.close, { message: 'Açılış kapanıştan önce olmalı' });
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const weeklySchema = z
    .object(Object.fromEntries(WEEKDAYS.map((d) => [d, z.array(timeRangeSchema).max(4).optional()])) as Record<
        (typeof WEEKDAYS)[number],
        z.ZodOptional<z.ZodArray<typeof timeRangeSchema>>
    >)
    .strict();
const monthDay = z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, 'Tarih MM-DD olmalı');

export const openingHoursSchema = z
    .object({
        timezone: z.literal('Europe/Istanbul').default('Europe/Istanbul'),
        /** Missing day = closed (or unknown when `weekly` itself is missing). */
        weekly: weeklySchema.optional(),
        /** Overrides `weekly` between from and to (inclusive, MM-DD, may wrap the year end). */
        seasons: z
            .array(z.object({ name: z.string().trim().max(100).optional(), from: monthDay, to: monthDay, weekly: weeklySchema }))
            .max(8)
            .optional(),
        alwaysOpen: z.boolean().optional(),
        notes: z.string().trim().max(500).optional(),
    })
    .strict();

export type OpeningHours = z.infer<typeof openingHoursSchema>;

const baseFields = {
    shortDescription: z.string().max(500).optional(),
    imageUrl: z.union([assetUrlSchema, z.literal('')]).optional(),
    gallery: gallerySchema.optional(),
    location: locationSchema.optional(),
    visitingHours: z.string().max(200).nullable().optional(),
    openingHours: openingHoursSchema.nullable().optional(),
    entranceFee: z.string().max(100).nullable().optional(),
    tips: tipsSchema.optional(),
};

export const createPlaceSchema = z.object({
    body: z.object({
        name: z.string().trim().min(2).max(200),
        description: z.string().trim().min(10).max(10000),
        category: PlaceCategoryEnum,
        ...baseFields,
    }),
});

export const updatePlaceSchema = z.object({
    params: idParamSchema,
    body: z.object({
        name: z.string().trim().min(2).max(200).optional(),
        description: z.string().trim().min(10).max(10000).optional(),
        category: PlaceCategoryEnum.optional(),
        ...baseFields,
    }),
});

export const placeIdSchema = z.object({
    params: idParamSchema,
});

export const listPlacesSchema = z.object({
    query: z.object({
        category: z.union([PlaceCategoryEnum, z.literal('all')]).optional(),
    }),
});

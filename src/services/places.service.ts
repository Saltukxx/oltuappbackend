/**
 * Shared touristic place helpers.
 */
import { Prisma, type TouristicPlace } from '@prisma/client';
import { appCache } from '../lib/cache.js';
import { publicAssetUrl, toStoredAssetUrl } from '../lib/assets.js';

export function serializeJsonField(value: unknown, fallback: unknown): string {
    if (value === undefined || value === null) {
        return JSON.stringify(fallback);
    }
    return JSON.stringify(value);
}

export function parseJsonField<T>(value: string, fallback: T): T {
    try {
        return JSON.parse(value) as T;
    } catch {
        return fallback;
    }
}

export function invalidatePlaceCaches(placeId?: number): void {
    appCache.invalidatePattern(/^places:/);
    if (placeId !== undefined) {
        appCache.delete(`places:detail:${placeId}`);
    }
}

/** Public JSON shape (also used by admin GETs). */
export function formatPlace(place: TouristicPlace) {
    const gallery = parseJsonField<unknown[]>(place.gallery, []);
    const tips = parseJsonField<unknown[]>(place.tips, []);
    const location = parseJsonField<Record<string, unknown>>(place.location, {});
    return {
        id: place.id,
        name: place.name,
        shortDescription: place.shortDescription,
        description: place.description,
        category: place.category,
        imageUrl: publicAssetUrl(place.imageUrl),
        gallery: Array.isArray(gallery)
            ? gallery.filter((g): g is string => typeof g === 'string').map((g) => publicAssetUrl(g))
            : [],
        location: location && typeof location === 'object' && !Array.isArray(location) ? location : {},
        visitingHours: place.visitingHours,
        openingHours: (place.openingHours ?? null) as Prisma.JsonValue,
        entranceFee: place.entranceFee,
        tips: Array.isArray(tips) ? tips.filter((t): t is string => typeof t === 'string') : [],
        createdAt: place.createdAt.toISOString(),
        updatedAt: place.updatedAt.toISOString(),
    };
}

type PlaceBody = Record<string, unknown>;

function storedGallery(value: unknown): string {
    const list = Array.isArray(value) ? (value as string[]).map((u) => toStoredAssetUrl(u)) : [];
    return JSON.stringify(list);
}

export function buildPlaceCreateData(body: PlaceBody): Prisma.TouristicPlaceCreateInput {
    return {
        name: body.name as string,
        shortDescription: (body.shortDescription as string) || '',
        description: body.description as string,
        category: body.category as string,
        imageUrl: toStoredAssetUrl((body.imageUrl as string) || ''),
        gallery: storedGallery(body.gallery),
        location: serializeJsonField(body.location, {}),
        visitingHours: (body.visitingHours as string | null) ?? null,
        openingHours: (body.openingHours as Prisma.InputJsonValue | undefined) ?? undefined,
        entranceFee: (body.entranceFee as string | null) ?? null,
        tips: serializeJsonField(body.tips, []),
    };
}

export function buildPlaceUpdateData(body: PlaceBody): Prisma.TouristicPlaceUpdateInput {
    const data: Prisma.TouristicPlaceUpdateInput = {};

    if (body.name !== undefined) data.name = body.name as string;
    if (body.shortDescription !== undefined) data.shortDescription = body.shortDescription as string;
    if (body.description !== undefined) data.description = body.description as string;
    if (body.category !== undefined) data.category = body.category as string;
    if (body.imageUrl !== undefined) data.imageUrl = toStoredAssetUrl(body.imageUrl as string);
    if (body.gallery !== undefined) data.gallery = storedGallery(body.gallery);
    if (body.location !== undefined) data.location = serializeJsonField(body.location, {});
    if (body.visitingHours !== undefined) data.visitingHours = body.visitingHours as string | null;
    if (body.openingHours !== undefined) {
        data.openingHours = body.openingHours === null
            ? Prisma.DbNull
            : (body.openingHours as Prisma.InputJsonValue);
    }
    if (body.entranceFee !== undefined) data.entranceFee = body.entranceFee as string | null;
    if (body.tips !== undefined) data.tips = serializeJsonField(body.tips, []);

    return data;
}

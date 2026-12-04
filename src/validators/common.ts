/**
 * Shared validation pieces.
 */
import { z } from 'zod';
import { isUploadPath } from '../lib/assets.js';

/** http(s) URL or one of our own "/uploads/..." paths. No javascript:, data:, etc. */
export const assetUrlSchema = z
    .string()
    .trim()
    .max(2000)
    .refine(
        (value) => {
            if (isUploadPath(value)) return true;
            try {
                const url = new URL(value);
                return url.protocol === 'https:' || url.protocol === 'http:';
            } catch {
                return false;
            }
        },
        { message: 'Geçersiz URL formatı (https veya /uploads/ yolu olmalı)' }
    );

export const httpsUrlSchema = z
    .string()
    .trim()
    .max(2000)
    .url('Geçersiz URL formatı')
    .refine((value) => value.startsWith('https://') || value.startsWith('http://'), {
        message: 'URL http(s) olmalı',
    });

/** ISO-8601 instant with timezone (e.g. 2026-12-24T19:00:00+03:00 or ...Z). */
export const isoDateTimeSchema = z
    .string()
    .datetime({ offset: true, message: 'Geçersiz tarih (ISO-8601, saat dilimi ile)' });

export const idParamSchema = z.object({
    id: z.string().regex(/^\d{1,9}$/, 'Geçersiz ID formatı'),
});

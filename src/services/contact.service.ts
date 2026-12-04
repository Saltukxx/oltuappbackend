/**
 * Municipal contact information, served from configuration only.
 *
 * Source (first that is set):
 *   1. CONTACT_JSON          — the JSON document inline in the environment
 *   2. CONTACT_CONFIG_FILE   — path to a JSON file (default: ./config/contact.json)
 * The file is re-read when its modification time changes, so edits need no restart.
 *
 * Nothing is invented here: when no valid configuration exists the endpoint returns
 * { "configured": false } and the app keeps its own fallback.
 */
import fs from 'fs';
import path from 'path';
import { z } from 'zod';

const phone = z
    .string()
    .trim()
    .regex(/^\+?[0-9][0-9 ()-]{2,24}$/, 'phone must contain digits only (spaces, +, -, () allowed)');
const email = z.string().trim().email();
const url = z.string().trim().url().refine((u) => u.startsWith('https://') || u.startsWith('http://'));
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

const entrySchema = z
    .object({
        name: z.string().trim().min(1).max(200),
        phone: phone.optional(),
        email: email.optional(),
        note: z.string().trim().max(300).optional(),
    })
    .strict();

export const contactConfigSchema = z
    .object({
        name: z.string().trim().max(200).optional(),
        switchboard: phone.optional(),
        whatsapp: phone.optional(),
        callCenter: phone.optional(),
        email: email.optional(),
        kepAddress: z.string().trim().max(200).optional(),
        website: url.optional(),
        address: z.string().trim().max(500).optional(),
        latitude: z.number().min(-90).max(90).optional(),
        longitude: z.number().min(-180).max(180).optional(),
        workingHours: z
            .object({
                timezone: z.literal('Europe/Istanbul').default('Europe/Istanbul'),
                weekdays: z.object({ open: hhmm, close: hhmm }).optional(),
                saturday: z.object({ open: hhmm, close: hhmm }).nullable().optional(),
                sunday: z.object({ open: hhmm, close: hhmm }).nullable().optional(),
                notes: z.string().trim().max(300).optional(),
            })
            .strict()
            .optional(),
        departments: z.array(entrySchema).max(100).optional(),
        emergency: z.array(entrySchema).max(50).optional(),
        social: z
            .object({
                instagram: url.optional(),
                x: url.optional(),
                facebook: url.optional(),
                youtube: url.optional(),
            })
            .strict()
            .optional(),
        updatedAt: z.string().datetime({ offset: true }).optional(),
    })
    .strict();

export type ContactConfig = z.infer<typeof contactConfigSchema>;
export type ContactResponse = { configured: false } | ({ configured: true } & ContactConfig);

let fileCache: { file: string; mtimeMs: number; value: ContactResponse } | null = null;

function parse(raw: string, origin: string): ContactResponse {
    try {
        const json = JSON.parse(raw);
        if (json && typeof json === 'object' && !Array.isArray(json)) {
            for (const key of Object.keys(json)) if (key.startsWith('_')) delete json[key]; // "_comment"
        }
        const parsed = contactConfigSchema.safeParse(json);
        if (!parsed.success) {
            console.error(
                `[Contact] Invalid contact configuration in ${origin}:`,
                parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ')
            );
            return { configured: false };
        }
        if (Object.keys(parsed.data).length === 0) return { configured: false };
        return { configured: true, ...parsed.data };
    } catch (error) {
        console.error(`[Contact] Could not parse ${origin}:`, error instanceof Error ? error.message : error);
        return { configured: false };
    }
}

export function getContactInfo(): ContactResponse {
    const inline = process.env.CONTACT_JSON;
    if (inline && inline.trim()) {
        return parse(inline, 'CONTACT_JSON');
    }

    const file = path.resolve(process.cwd(), process.env.CONTACT_CONFIG_FILE || 'config/contact.json');
    let stat: fs.Stats;
    try {
        stat = fs.statSync(file);
    } catch {
        return { configured: false };
    }
    if (fileCache && fileCache.file === file && fileCache.mtimeMs === stat.mtimeMs) {
        return fileCache.value;
    }
    const value = parse(fs.readFileSync(file, 'utf8'), file);
    fileCache = { file, mtimeMs: stat.mtimeMs, value };
    return value;
}

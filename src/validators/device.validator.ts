/**
 * Device token validation schemas
 */
import { z } from 'zod';

const deviceTokenSchema = z
    .string()
    .regex(/^[a-fA-F0-9]{32,200}$/, 'Geçersiz cihaz token formatı')
    .transform((t) => t.toLowerCase());

export const registerDeviceSchema = z.object({
    body: z.object({
        token: deviceTokenSchema,
        platform: z.enum(['ios']).optional().default('ios'),
    }),
});

export const unregisterDeviceSchema = z.object({
    body: z.object({
        token: deviceTokenSchema,
    }),
});

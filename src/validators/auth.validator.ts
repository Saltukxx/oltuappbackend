/**
 * Authentication Validation Schemas
 */
import { z } from 'zod';

// Turkish phone number regex: +90 5XX XXX XX XX or 05XXXXXXXXX
const phoneRegex = /^(\+90|0)?5\d{9}$/;

export const sendCodeSchema = z.object({
    body: z.object({
        phone: z
            .string()
            .min(1, 'Telefon numarası gerekli')
            .regex(phoneRegex, 'Geçersiz telefon numarası formatı (örn: 05XXXXXXXXX)')
            .transform(phone => {
                // Normalize phone number
                let normalized = phone.replace(/\s/g, '');
                if (normalized.startsWith('+90')) {
                    normalized = '0' + normalized.slice(3);
                } else if (normalized.startsWith('90')) {
                    normalized = '0' + normalized.slice(2);
                }
                return normalized;
            }),
    }),
});

export const verifyCodeSchema = z.object({
    body: z.object({
        phone: z
            .string()
            .min(1, 'Telefon numarası gerekli')
            .regex(phoneRegex, 'Geçersiz telefon numarası formatı'),
        code: z
            .string()
            .length(6, 'Kod 6 haneli olmalıdır')
            .regex(/^\d{6}$/, 'Kod sadece rakamlardan oluşmalıdır'),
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
    }),
});

export const refreshTokenSchema = z.object({
    body: z.object({
        refreshToken: z.string().min(1, 'Refresh token gerekli'),
    }),
});

export type SendCodeInput = z.infer<typeof sendCodeSchema>;
export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

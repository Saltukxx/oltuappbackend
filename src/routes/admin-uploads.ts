/**
 * Admin Media Upload Routes
 *
 * Accepts one image, checks its real type from the file's magic bytes (the
 * client-supplied Content-Type is not trusted), stores it under uploads/posts/
 * and returns its URL for use in post media.
 */
import { Router, Response, NextFunction } from 'express';
import multer from 'multer';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileTypeFromBuffer } from 'file-type';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireModerator } from '../middleware/admin.js';
import { createError } from '../middleware/errorHandler.js';
import { publicAssetUrl } from '../lib/assets.js';

const POSTS_SUBDIR = 'posts';
/** Keep in sync with `client_max_body_size` in nginx/oltu-ios-nginx-snippet.conf (12m). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Detected MIME → stored extension. */
const ALLOWED_TYPES: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
    'image/heif': '.heif',
};

function uploadsRoot(): string {
    return path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads', POSTS_SUBDIR);
}

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 },
});

export const adminUploadsRouter = Router();

adminUploadsRouter.use(authenticate, requireModerator);

/**
 * POST /admin/uploads
 * multipart/form-data with a single `file` field (image).
 * Returns { success, type, url, path }: `url` is absolute when PUBLIC_ASSET_BASE_URL is set.
 */
adminUploadsRouter.post('/', requireModerator, (req: AuthRequest, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, async (err: unknown) => {
        try {
            if (err) {
                if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
                    throw createError('Dosya çok büyük (en fazla 10 MB)', 413, 'FILE_TOO_LARGE');
                }
                throw createError('Dosya yüklenemedi', 400, 'UPLOAD_ERROR');
            }
            if (!req.file) {
                throw createError('Dosya bulunamadı', 400, 'NO_FILE');
            }

            const detected = await fileTypeFromBuffer(req.file.buffer);
            const ext = detected ? ALLOWED_TYPES[detected.mime] : undefined;
            if (!detected || !ext) {
                throw createError(
                    'Desteklenmeyen dosya türü (yalnızca JPEG, PNG, WebP, HEIC)',
                    415,
                    'UNSUPPORTED_MEDIA_TYPE'
                );
            }

            const dir = uploadsRoot();
            await fs.mkdir(dir, { recursive: true });
            const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
            await fs.writeFile(path.join(dir, filename), req.file.buffer, { flag: 'wx' });

            const relative = `/uploads/${POSTS_SUBDIR}/${filename}`;
            res.status(201).json({
                success: true,
                type: 'image',
                mimeType: detected.mime,
                url: publicAssetUrl(relative),
                path: relative,
            });
        } catch (error) {
            next(error);
        }
    });
});

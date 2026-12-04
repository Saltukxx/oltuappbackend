/**
 * Admin Media Upload Routes
 * Accepts image uploads from the admin panel and returns a public URL
 * that can be attached to posts as media.
 */
import { Router, Response, NextFunction } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { authenticate, AuthRequest } from '../middleware/auth.js';
import { requireModerator } from '../middleware/admin.js';
import { createError } from '../middleware/errorHandler.js';

const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';
const POSTS_SUBDIR = 'posts';
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_EXT: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/heic': '.heic',
    'image/heif': '.heif',
};

const uploadsRoot = path.join(process.cwd(), UPLOAD_DIR, POSTS_SUBDIR);
fs.mkdirSync(uploadsRoot, { recursive: true });

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        cb(null, uploadsRoot);
    },
    filename: (_req, file, cb) => {
        const ext = ALLOWED_MIME_EXT[file.mimetype] || '.jpg';
        const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
        cb(null, name);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIME_EXT[file.mimetype]) {
            cb(null, true);
        } else {
            cb(new Error('UNSUPPORTED_MEDIA_TYPE'));
        }
    },
});

function buildPublicUrl(filename: string): string {
    const base = (process.env.PUBLIC_ASSET_BASE_URL || '').replace(/\/$/, '');
    const relative = `uploads/${POSTS_SUBDIR}/${filename}`;
    return base ? `${base}/${relative}` : `/${relative}`;
}

export const adminUploadsRouter = Router();

adminUploadsRouter.use(authenticate);

/**
 * POST /admin/uploads
 * multipart/form-data with a single `file` field (image).
 * Returns { url, type } for use in post media.
 */
adminUploadsRouter.post(
    '/',
    requireModerator,
    (req: AuthRequest, res: Response, next: NextFunction) => {
        upload.single('file')(req, res, (err: unknown) => {
            if (err) {
                if (err instanceof multer.MulterError) {
                    if (err.code === 'LIMIT_FILE_SIZE') {
                        return next(createError('Dosya çok büyük (en fazla 10 MB)', 400, 'FILE_TOO_LARGE'));
                    }
                    return next(createError('Dosya yüklenemedi', 400, 'UPLOAD_ERROR'));
                }
                if (err instanceof Error && err.message === 'UNSUPPORTED_MEDIA_TYPE') {
                    return next(createError('Desteklenmeyen dosya türü (yalnızca görsel)', 400, 'UNSUPPORTED_MEDIA_TYPE'));
                }
                return next(createError('Dosya yüklenemedi', 400, 'UPLOAD_ERROR'));
            }

            if (!req.file) {
                return next(createError('Dosya bulunamadı', 400, 'NO_FILE'));
            }

            res.status(201).json({
                success: true,
                type: 'image',
                url: buildPublicUrl(req.file.filename),
            });
        });
    }
);

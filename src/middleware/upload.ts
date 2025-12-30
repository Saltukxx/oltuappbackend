/**
 * File Upload Middleware
 * Secure file upload handling with validation and sanitization
 */
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import { Request } from 'express';
import { createError } from './errorHandler.js';
import fs from 'fs/promises';

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '5242880'); // 5MB default

// Allowed MIME types for security
const ALLOWED_IMAGE_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
];

const ALLOWED_VIDEO_TYPES = [
    'video/mp4',
    'video/quicktime',
    'video/x-msvideo',
    'video/webm',
];

// Allowed filename characters (alphanumeric, dash, underscore, dot)
const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9_\-\.]+$/;

// Ensure upload directory exists
async function ensureUploadDir() {
    try {
        await fs.mkdir(UPLOAD_DIR, { recursive: true });
        await fs.mkdir(path.join(UPLOAD_DIR, 'images'), { recursive: true });
        await fs.mkdir(path.join(UPLOAD_DIR, 'videos'), { recursive: true });
        await fs.mkdir(path.join(UPLOAD_DIR, 'profiles'), { recursive: true });
    } catch (error) {
        console.error('Failed to create upload directories:', error);
    }
}

ensureUploadDir();

/**
 * Sanitize filename to prevent path traversal attacks
 * Only allows alphanumeric characters, dashes, underscores, and dots
 */
function sanitizeFilename(filename: string): string {
    // Get only the basename (removes any path components)
    const basename = path.basename(filename);

    // Remove any characters that aren't safe
    const sanitized = basename.replace(/[^a-zA-Z0-9_\-\.]/g, '_');

    // Prevent hidden files or double extensions
    const cleaned = sanitized.replace(/^\.+/, '').replace(/\.{2,}/g, '.');

    return cleaned || 'unnamed';
}

/**
 * Validate that a path is within the upload directory
 * Prevents path traversal attacks
 */
function isPathWithinUploadDir(filePath: string): boolean {
    const resolvedPath = path.resolve(UPLOAD_DIR, filePath);
    return resolvedPath.startsWith(UPLOAD_DIR + path.sep) || resolvedPath === UPLOAD_DIR;
}

/**
 * Safely join paths and validate result is within upload directory
 * Throws error if path traversal is detected
 */
function safeJoinPath(filePath: string): string {
    // Get only the basename to prevent directory traversal
    const basename = path.basename(filePath);
    const dirname = path.dirname(filePath);

    // Only allow known subdirectories
    const allowedDirs = ['', '.', 'images', 'videos', 'profiles'];
    const normalizedDir = dirname.replace(/\\/g, '/').replace(/^\.\//, '');

    if (!allowedDirs.includes(normalizedDir)) {
        throw createError('Geçersiz dosya yolu', 400, 'INVALID_PATH');
    }

    const fullPath = path.resolve(UPLOAD_DIR, normalizedDir, sanitizeFilename(basename));

    // Double-check the path is within upload directory
    if (!fullPath.startsWith(UPLOAD_DIR)) {
        throw createError('Dosya yolu güvenlik ihlali', 400, 'PATH_TRAVERSAL_BLOCKED');
    }

    return fullPath;
}

/**
 * Generate a unique filename with original extension
 */
function generateFilename(originalName: string): string {
    const ext = path.extname(originalName).toLowerCase();
    // Only allow common extensions
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp4', '.mov', '.avi', '.webm'];
    const safeExt = allowedExtensions.includes(ext) ? ext : '';
    const randomName = crypto.randomBytes(16).toString('hex');
    return `${randomName}${safeExt}`;
}

/**
 * Validate file type
 */
function fileFilter(
    req: Request,
    file: Express.Multer.File,
    cb: multer.FileFilterCallback
) {
    const allowedTypes = [...ALLOWED_IMAGE_TYPES, ...ALLOWED_VIDEO_TYPES];

    if (!allowedTypes.includes(file.mimetype)) {
        return cb(
            createError(
                'Geçersiz dosya tipi. Sadece resim ve video dosyaları yüklenebilir.',
                400,
                'INVALID_FILE_TYPE'
            )
        );
    }

    cb(null, true);
}

/**
 * Storage configuration
 */
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        let dest = UPLOAD_DIR;

        if (ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
            if (file.fieldname === 'profilePhoto') {
                dest = path.join(UPLOAD_DIR, 'profiles');
            } else {
                dest = path.join(UPLOAD_DIR, 'images');
            }
        } else if (ALLOWED_VIDEO_TYPES.includes(file.mimetype)) {
            dest = path.join(UPLOAD_DIR, 'videos');
        }

        cb(null, dest);
    },
    filename: (req, file, cb) => {
        const filename = generateFilename(file.originalname);
        cb(null, filename);
    },
});

/**
 * Multer upload instance
 */
const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE,
        files: 10, // Max 10 files per request
    },
});

/**
 * Middleware for single image upload
 */
export const uploadSingleImage = upload.single('image');

/**
 * Middleware for multiple image uploads
 */
export const uploadMultipleImages = upload.array('images', 10);

/**
 * Middleware for profile photo upload
 */
export const uploadProfilePhoto = upload.single('profilePhoto');

/**
 * Middleware for post media (images and videos)
 */
export const uploadPostMedia = upload.array('media', 10);

/**
 * Error handler for multer errors
 */
export function handleUploadError(error: any, req: Request, res: any, next: any) {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                error: true,
                message: `Dosya boyutu çok büyük. Maksimum ${MAX_FILE_SIZE / 1024 / 1024}MB`,
                code: 'FILE_TOO_LARGE',
            });
        }

        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                error: true,
                message: 'Çok fazla dosya. Maksimum 10 dosya yüklenebilir.',
                code: 'TOO_MANY_FILES',
            });
        }

        return res.status(400).json({
            error: true,
            message: error.message,
            code: 'UPLOAD_ERROR',
        });
    }

    next(error);
}

/**
 * Delete a file from the upload directory
 * SECURITY: Validates path to prevent path traversal attacks
 */
export async function deleteUploadedFile(filePath: string): Promise<void> {
    try {
        // Sanitize and validate the path
        const fullPath = safeJoinPath(filePath);

        // Additional check: file must exist
        const stats = await fs.stat(fullPath);
        if (!stats.isFile()) {
            console.warn('[Upload] Attempted to delete non-file:', filePath);
            return;
        }

        await fs.unlink(fullPath);
        console.log('[Upload] Deleted file:', fullPath);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            // File doesn't exist, that's okay
            return;
        }
        console.error('[Upload] Failed to delete file:', error);
        // Don't throw - file deletion failure is not critical
    }
}

/**
 * Get file URL from file path
 * SECURITY: Validates path to prevent path traversal attacks
 */
export function getFileUrl(req: Request, filePath: string): string {
    // Sanitize the file path
    const sanitizedPath = sanitizeFilename(path.basename(filePath));
    const dirname = path.dirname(filePath).replace(/\\/g, '/');

    // Only allow known directories
    const allowedDirs = ['', '.', 'images', 'videos', 'profiles'];
    const safeDirname = allowedDirs.includes(dirname) ? dirname : 'images';

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const safePath = safeDirname === '.' || safeDirname === ''
        ? sanitizedPath
        : `${safeDirname}/${sanitizedPath}`;

    return `${baseUrl}/uploads/${safePath}`;
}

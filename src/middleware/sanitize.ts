/**
 * Input Sanitization Middleware
 * Prevents XSS attacks by sanitizing user input
 */
import { Request, Response, NextFunction } from 'express';

/**
 * Sanitize a string to prevent XSS attacks
 * Escapes HTML special characters
 */
function sanitizeString(str: string): string {
    if (typeof str !== 'string') return str;

    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;')
        .replace(/\//g, '&#x2F;');
}

/**
 * Recursively sanitize an object
 */
function sanitizeObject(obj: any): any {
    if (obj === null || obj === undefined) return obj;

    if (typeof obj === 'string') {
        return sanitizeString(obj);
    }

    if (Array.isArray(obj)) {
        return obj.map(item => sanitizeObject(item));
    }

    if (typeof obj === 'object') {
        const sanitized: any = {};
        for (const key in obj) {
            if (obj.hasOwnProperty(key)) {
                sanitized[key] = sanitizeObject(obj[key]);
            }
        }
        return sanitized;
    }

    return obj;
}

/**
 * Middleware to sanitize request body, query, and params
 */
export function sanitizeInput(req: Request, res: Response, next: NextFunction) {
    if (req.body) {
        req.body = sanitizeObject(req.body);
    }

    if (req.query) {
        req.query = sanitizeObject(req.query);
    }

    if (req.params) {
        req.params = sanitizeObject(req.params);
    }

    next();
}

/**
 * Middleware to strip HTML tags (for user-generated content like comments)
 */
export function stripHtml(req: Request, res: Response, next: NextFunction) {
    const stripTags = (str: string): string => {
        if (typeof str !== 'string') return str;
        return str.replace(/<[^>]*>/g, '');
    };

    if (req.body) {
        for (const key in req.body) {
            if (typeof req.body[key] === 'string') {
                req.body[key] = stripTags(req.body[key]);
            }
        }
    }

    next();
}

import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
    statusCode?: number;
    status?: number;
    code?: string;
    type?: string;
}

const GENERIC_SERVER_MESSAGE = 'Bir hata oluştu. Lütfen daha sonra tekrar deneyin.';

export function errorHandler(
    err: AppError,
    req: Request,
    res: Response,
    _next: NextFunction
) {
    // body-parser errors carry `status` (400 bad JSON, 413 too large).
    const statusCode = err.statusCode || err.status || 500;
    const isProduction = process.env.NODE_ENV === 'production';

    if (statusCode >= 500) {
        console.error(`Error on ${req.method} ${req.originalUrl.split('?')[0]}:`, err);
    } else if (process.env.NODE_ENV !== 'test') {
        console.warn(`${statusCode} ${req.method} ${req.originalUrl.split('?')[0]}: ${err.code || err.type || ''} ${err.message}`);
    }

    const message =
        statusCode >= 500 && isProduction
            ? GENERIC_SERVER_MESSAGE
            : err.message || GENERIC_SERVER_MESSAGE;

    res.status(statusCode).json({
        error: true,
        message,
        code: err.code || (statusCode === 413 ? 'PAYLOAD_TOO_LARGE' : statusCode === 400 ? 'BAD_REQUEST' : undefined),
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    });
}

export function createError(message: string, statusCode: number, code?: string): AppError {
    const error: AppError = new Error(message);
    error.statusCode = statusCode;
    error.code = code;
    return error;
}

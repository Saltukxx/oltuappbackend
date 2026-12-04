import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
    statusCode?: number;
    code?: string;
}

const GENERIC_SERVER_MESSAGE = 'Bir hata oluştu. Lütfen daha sonra tekrar deneyin.';

export function errorHandler(
    err: AppError,
    req: Request,
    res: Response,
    _next: NextFunction
) {
    console.error('Error:', err);

    const statusCode = err.statusCode || 500;
    const isProduction = process.env.NODE_ENV === 'production';
    const message =
        statusCode >= 500 && isProduction
            ? GENERIC_SERVER_MESSAGE
            : err.message || GENERIC_SERVER_MESSAGE;

    res.status(statusCode).json({
        error: true,
        message,
        code: err.code,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    });
}

export function createError(message: string, statusCode: number, code?: string): AppError {
    const error: AppError = new Error(message);
    error.statusCode = statusCode;
    error.code = code;
    return error;
}

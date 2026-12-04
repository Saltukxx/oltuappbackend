import { Request, Response, NextFunction } from 'express';

export function requestLogger(req: Request, res: Response, next: NextFunction) {
    const start = Date.now();
    // Capture before routers rewrite req.url/req.path; drop the query string.
    const path = req.originalUrl.split('?')[0];

    res.on('finish', () => {
        const duration = Date.now() - start;
        console.log(`${req.method} ${path} ${res.statusCode} ${duration}ms`);
    });

    next();
}

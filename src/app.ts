/**
 * Express application factory (no listening, no timers) — used by the server and the tests.
 *
 * PUBLIC INFORMATION APP — read-only content for citizens + a small admin API.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import path from 'path';

import { postsRouter } from './routes/posts.public.js';
import { haberlerRouter } from './routes/haberler.public.js';
import { placesPublicRouter } from './routes/places.public.js';
import { createAdminAuthRouter } from './routes/admin-auth.js';
import { adminPostsRouter } from './routes/admin-posts.js';
import { adminUploadsRouter } from './routes/admin-uploads.js';
import { touristicPlacesRouter } from './routes/touristic-places.js';
import { devicesPublicRouter } from './routes/devices.public.js';
import { dutyPharmacyPublicRouter } from './routes/duty-pharmacy.public.js';
import { contactPublicRouter } from './routes/contact.public.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { createRateLimiters } from './middleware/rateLimiter.js';
import { checkDatabaseHealth } from './lib/prisma.js';
import { getTrustProxySetting } from './lib/config.js';

export function createApp() {
    const app = express();
    const uploadDir = process.env.UPLOAD_DIR || './uploads';
    const isDevelopment = process.env.NODE_ENV !== 'production';
    const limiters = createRateLimiters();

    app.disable('x-powered-by');
    app.set('trust proxy', getTrustProxySetting());

    app.use(compression({ level: 6, threshold: 1024 }));
    app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

    const corsOrigins = process.env.CORS_ORIGINS?.split(',').map((o) => o.trim()).filter(Boolean) || [];
    app.use(
        cors({
            // Disallowed origins get no CORS headers (browser blocks), not a 500.
            origin: (origin, callback) => {
                if (!origin || isDevelopment || corsOrigins.includes(origin)) return callback(null, true);
                callback(null, false);
            },
            credentials: false,
        })
    );

    if (process.env.NODE_ENV !== 'test' || process.env.LOG_REQUESTS === 'true') {
        app.use(requestLogger);
    }
    app.use(express.json({ limit: '1mb' }));
    app.use(express.urlencoded({ extended: true, limit: '1mb' }));

    app.use(
        '/uploads',
        express.static(path.resolve(process.cwd(), uploadDir), {
            maxAge: '1y',
            immutable: true,
            etag: true,
            lastModified: true,
            index: false,
            dotfiles: 'deny',
        })
    );

    app.get('/health', (_req, res) => {
        res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    app.get('/health/detailed', async (_req, res) => {
        const dbHealthy = await checkDatabaseHealth();
        res.status(dbHealthy ? 200 : 503).json({
            status: dbHealthy ? 'healthy' : 'unhealthy',
            timestamp: new Date().toISOString(),
            database: { connected: dbHealthy },
        });
    });

    // Admin: strict login limits, then a moderate budget for the rest of the admin API.
    app.use('/v1/admin-auth', createAdminAuthRouter([limiters.loginGlobal, limiters.loginPerIp]));
    app.use('/v1/admin', limiters.admin);
    app.use('/v1/admin/places', touristicPlacesRouter);
    app.use('/v1/admin/posts', adminPostsRouter);
    app.use('/v1/admin/uploads', adminUploadsRouter);

    // Public: generous per-IP budgets (carrier NAT), writes separately.
    app.use('/v1/devices', limiters.publicWrite, devicesPublicRouter);
    app.use('/v1', (req, res, next) => (req.method === 'GET' || req.method === 'HEAD' ? limiters.publicRead(req, res, next) : next()));
    app.use('/v1/posts', postsRouter);
    app.use('/v1/haberler', haberlerRouter);
    app.use('/v1/places', placesPublicRouter);
    app.use('/v1/duty-pharmacy', dutyPharmacyPublicRouter);
    app.use('/v1/contact', contactPublicRouter);

    app.use((req, res) => {
        res.status(404).json({
            error: true,
            message: 'Endpoint not found',
            code: 'NOT_FOUND',
            path: req.originalUrl.split('?')[0],
        });
    });

    app.use(errorHandler);

    return app;
}

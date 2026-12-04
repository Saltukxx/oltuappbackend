/**
 * Main Express Application Entry Point
 *
 * PUBLIC INFORMATION APP — read-only content for citizens.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
import path from 'path';

import { postsRouter } from './routes/posts.public.js';
import { haberlerRouter } from './routes/haberler.public.js';
import { placesPublicRouter } from './routes/places.public.js';
import { adminAuthRouter } from './routes/admin-auth.js';
import { adminPostsRouter } from './routes/admin-posts.js';
import { adminUploadsRouter } from './routes/admin-uploads.js';
import { touristicPlacesRouter } from './routes/touristic-places.js';
import { devicesPublicRouter } from './routes/devices.public.js';
import { dutyPharmacyPublicRouter } from './routes/duty-pharmacy.public.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { disconnectPrisma, checkDatabaseHealth } from './lib/prisma.js';
import { loadConfig } from './lib/config.js';
import { startCleanupJob } from './jobs/cleanup.js';
import { startDutyPharmacyJob } from './jobs/duty-pharmacy.js';
import { shutdownPushProvider } from './services/push.service.js';

dotenv.config();
loadConfig();

const app = express();
const PORT = process.env.PORT || 3001;
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

app.set('trust proxy', 1);

app.use(compression({
    level: 6,
    threshold: 1024,
}));

app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

const corsOrigins = process.env.CORS_ORIGINS?.split(',').map(o => o.trim()) || [];
const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (isDevelopment) return callback(null, true);
        if (corsOrigins.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error('Not allowed by CORS'));
    },
    credentials: false,
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(requestLogger);

app.use('/uploads', express.static(path.join(process.cwd(), UPLOAD_DIR), {
    maxAge: '1y',
    etag: true,
    lastModified: true,
}));

app.get('/health', (_req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
    });
});

app.get('/health/detailed', async (_req, res) => {
    const dbHealthy = await checkDatabaseHealth();

    if (isDevelopment) {
        const { appCache } = await import('./lib/cache.js');
        const cacheStats = appCache.getStats();
        return res.status(dbHealthy ? 200 : 503).json({
            status: dbHealthy ? 'healthy' : 'unhealthy',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            database: { connected: dbHealthy },
            cache: {
                size: cacheStats.size,
                hitRate: `${cacheStats.hitRate.toFixed(1)}%`,
            },
        });
    }

    res.status(dbHealthy ? 200 : 503).json({
        status: dbHealthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        database: { connected: dbHealthy },
    });
});

app.use('/v1', apiLimiter);

app.use('/v1/posts', postsRouter);
app.use('/v1/haberler', haberlerRouter);
app.use('/v1/places', placesPublicRouter);
app.use('/v1/devices', devicesPublicRouter);
app.use('/v1/duty-pharmacy', dutyPharmacyPublicRouter);
app.use('/v1/admin-auth', adminAuthRouter);
app.use('/v1/admin/places', touristicPlacesRouter);
app.use('/v1/admin/posts', adminPostsRouter);
app.use('/v1/admin/uploads', adminUploadsRouter);

app.use((req, res) => {
    res.status(404).json({
        error: true,
        message: 'Endpoint not found',
        code: 'NOT_FOUND',
        path: req.path,
    });
});

app.use(errorHandler);

let isShuttingDown = false;

async function gracefulShutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`\n${signal} received. Shutting down...`);
    await new Promise(resolve => setTimeout(resolve, 2000));
    shutdownPushProvider();
    await disconnectPrisma();
    console.log('Shutdown complete.');
    process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log(`🏛️  Oltu Belediyesi Public API`);
    console.log(`🚀 Running on http://localhost:${PORT}`);
    console.log(`📚 API: http://localhost:${PORT}/v1/posts`);
    console.log('='.repeat(50));

    startCleanupJob();
    startDutyPharmacyJob();
});

export default app;

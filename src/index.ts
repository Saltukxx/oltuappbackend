/**
 * Main Express Application Entry Point
 * 
 * PUBLIC INFORMATION APP - NO AUTHENTICATION REQUIRED
 * 
 * This is a public municipality information app.
 * All content is read-only for citizens.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import dotenv from 'dotenv';
import path from 'path';

import { postsRouter } from './routes/posts.public.js';
import { adminAuthRouter } from './routes/admin-auth.js';
import { adminPostsRouter } from './routes/admin-posts.js';
import { touristicPlacesRouter } from './routes/touristic-places.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { disconnectPrisma, checkDatabaseHealth } from './lib/prisma.js';
import { appCache } from './lib/cache.js';
import { startCleanupJob } from './jobs/cleanup.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

// ============ MIDDLEWARE ============

// Response compression
app.use(compression({
    level: 6,
    threshold: 1024,
}));

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
}));

// CORS - Configurable origins from environment
const corsOrigins = process.env.CORS_ORIGINS?.split(',').map(o => o.trim()) || [];
const isDevelopment = process.env.NODE_ENV !== 'production';

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (like mobile apps)
        if (!origin) return callback(null, true);

        // In development, allow all origins
        if (isDevelopment) return callback(null, true);

        // In production, check against whitelist
        if (corsOrigins.includes(origin)) {
            return callback(null, true);
        }

        callback(new Error('Not allowed by CORS'));
    },
    credentials: false,
}));

// Body parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Request logging
app.use(requestLogger);

// Static file serving for uploads
app.use('/uploads', express.static(path.join(process.cwd(), UPLOAD_DIR), {
    maxAge: '1y',
    etag: true,
    lastModified: true,
}));

// ============ HEALTH CHECKS ============

app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
    });
});

app.get('/health/detailed', async (req, res) => {
    const dbHealthy = await checkDatabaseHealth();
    const cacheStats = appCache.getStats();

    res.status(dbHealthy ? 200 : 503).json({
        status: dbHealthy ? 'healthy' : 'unhealthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        database: { connected: dbHealthy },
        cache: {
            size: cacheStats.size,
            hitRate: `${cacheStats.hitRate.toFixed(1)}%`,
        },
    });
});

// ============ PUBLIC API ROUTES ============

// Posts - Public read-only access
app.use('/v1/posts', postsRouter);

// ============ ADMIN API ROUTES ============

// Admin authentication
app.use('/v1/admin-auth', adminAuthRouter);

// Touristic places management (requires admin auth)
app.use('/v1/admin/places', touristicPlacesRouter);

// Posts management (requires admin auth)
app.use('/v1/admin/posts', adminPostsRouter);

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: true,
        message: 'Endpoint not found',
        code: 'NOT_FOUND',
        path: req.path,
    });
});

// Error handling
app.use(errorHandler);

// ============ GRACEFUL SHUTDOWN ============

let isShuttingDown = false;

async function gracefulShutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;

    console.log(`\n${signal} received. Shutting down...`);
    await new Promise(resolve => setTimeout(resolve, 2000));
    await disconnectPrisma();
    console.log('Shutdown complete.');
    process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// ============ START SERVER ============

app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log(`🏛️  Oltu Belediyesi Public API`);
    console.log(`🚀 Running on http://localhost:${PORT}`);
    console.log(`📚 API: http://localhost:${PORT}/v1/posts`);
    console.log('='.repeat(50));

    startCleanupJob();
});

export default app;

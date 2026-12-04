/**
 * Server entry point: config, listen, background jobs, graceful shutdown.
 */
import 'dotenv/config';
import type { Server } from 'http';
import { createApp } from './app.js';
import { loadConfig } from './lib/config.js';
import { disconnectPrisma } from './lib/prisma.js';
import { startCacheCleanup } from './lib/cache.js';
import { startDutyPharmacyJob } from './jobs/duty-pharmacy.js';
import { shutdownPushProvider } from './services/push.service.js';

loadConfig();

const PORT = parseInt(process.env.PORT || '3001', 10);
const HOST = process.env.HOST || '0.0.0.0';
const SHUTDOWN_TIMEOUT_MS = 10_000;

const app = createApp();
const stoppers: Array<() => void> = [];

const server: Server = app.listen(PORT, HOST, () => {
    console.log(`Oltu Belediyesi Public API listening on http://${HOST}:${PORT}`);
    stoppers.push(startCacheCleanup());
    if (process.env.DISABLE_BACKGROUND_JOBS !== 'true') {
        stoppers.push(startDutyPharmacyJob());
    }
});

// Keep-alive sockets from nginx must not hold the process open on shutdown.
server.keepAliveTimeout = 65_000;

let isShuttingDown = false;

async function gracefulShutdown(signal: string) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`${signal} received. Shutting down...`);

    const forceExit = setTimeout(() => {
        console.error('Shutdown timed out; exiting.');
        process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref();

    stoppers.forEach((stop) => stop());

    // Stop accepting connections; wait for in-flight requests to finish.
    await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeIdleConnections();
    });

    shutdownPushProvider();
    await disconnectPrisma();
    console.log('Shutdown complete.');
    process.exit(0);
}

process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => void gracefulShutdown('SIGINT'));

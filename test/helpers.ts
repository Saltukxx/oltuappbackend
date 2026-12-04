/**
 * Test helpers. The runner (scripts/test-with-db.mjs) provides DATABASE_URL,
 * JWT_SECRET, ADMIN_PASSWORD and NODE_ENV=test. Each test file runs in its own process.
 */
import type { Express } from 'express';
import request from 'supertest';

if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL missing: run the tests with `npm test`');
}

export async function loadApp(): Promise<Express> {
    const { createApp } = await import('../src/app.js');
    return createApp();
}

export async function getPrisma() {
    return (await import('../src/lib/prisma.js')).default;
}

export async function resetDb(): Promise<void> {
    const prisma = await getPrisma();
    await prisma.$executeRawUnsafe(
        'TRUNCATE TABLE post_media, comments, posts, touristic_places, push_devices, users RESTART IDENTITY CASCADE'
    );
    const { appCache } = await import('../src/lib/cache.js');
    appCache.clear();
    const { resetViewCounter } = await import('../src/services/view-counter.service.js');
    resetViewCounter();
}

export async function seedSample(): Promise<void> {
    const prisma = await getPrisma();
    const { runSeed } = await import('../src/seed/sample-data.js');
    await runSeed(prisma, { nodeEnv: 'development', optIn: true });
}

export async function adminToken(app: Express): Promise<string> {
    const res = await request(app)
        .post('/v1/admin-auth/login')
        .send({ password: process.env.ADMIN_PASSWORD });
    if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.token as string;
}

export async function disconnect(): Promise<void> {
    const prisma = await getPrisma();
    await prisma.$disconnect();
}

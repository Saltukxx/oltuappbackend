/**
 * Upgrade path: a database created by the old `prisma db push` (no migration
 * history) is baselined by scripts/migrate.sh and upgraded without losing rows.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'child_process';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const root = path.resolve(import.meta.dirname, '..');
const prisma = (bin: string, args: string[], env: NodeJS.ProcessEnv) =>
    spawnSync(bin, args, { cwd: root, env, encoding: 'utf8' });
const PRISMA = path.join(root, 'node_modules/.bin/prisma');

const admin = new PrismaClient();
const dbName = `upgrade_${Date.now()}`;
const url = new URL(process.env.DATABASE_URL!);
url.pathname = `/${dbName}`;
const upgradeUrl = url.toString();

after(async () => {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin.$disconnect();
});

test('db-push database is baselined and migrated, data kept and URLs made relative', async () => {
    await admin.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
    const env = { ...process.env, DATABASE_URL: upgradeUrl };

    // 1. Old world: schema from the baseline file, applied with db push (as production did).
    const push = prisma(PRISMA, ['db', 'push', '--skip-generate', '--schema', 'prisma/baseline/0_init.schema.prisma'], env);
    assert.equal(push.status, 0, push.stderr + push.stdout);

    const old = new PrismaClient({ datasources: { db: { url: upgradeUrl } } });
    await old.$executeRawUnsafe(`INSERT INTO users (phone, "updatedAt") VALUES ('+900', now())`);
    await old.$executeRawUnsafe(
        `INSERT INTO posts ("authorId", title, content, category, "updatedAt") VALUES (1, 'YILBAŞI KUTLAMASI', 'İçerik', 'duyuru', now())`
    );
    await old.$executeRawUnsafe(
        `INSERT INTO post_media ("postId", type, url) VALUES (1, 'image', 'https://gbsoftt.com/oltu-ios-api/uploads/posts/1.jpg'), (1, 'image', 'https://picsum.photos/1')`
    );
    await old.$disconnect();

    // 2. New entrypoint logic.
    const run = spawnSync(path.join(root, 'scripts/migrate.sh'), { cwd: root, env, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr + run.stdout);
    assert.match(run.stdout, /marking 0_init as applied/);

    const neu = new PrismaClient({ datasources: { db: { url: upgradeUrl } } });
    try {
        const post = await neu.post.findFirstOrThrow({ include: { media: { orderBy: { id: 'asc' } } } });
        assert.equal(post.title, 'YILBAŞI KUTLAMASI');
        assert.equal(post.searchText, 'yilbasi kutlamasi icerik');
        assert.equal(post.media[0].url, '/uploads/posts/1.jpg');
        assert.equal(post.media[1].url, 'https://picsum.photos/1');
        const tables = await neu.$queryRawUnsafe<Array<{ tablename: string }>>(
            `SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`
        );
        assert.deepEqual(
            tables.map((t) => t.tablename),
            ['_prisma_migrations', 'comments', 'post_media', 'posts', 'push_devices', 'touristic_places', 'users']
        );
    } finally {
        await neu.$disconnect();
    }

    // 3. Re-running is a no-op.
    const again = spawnSync(path.join(root, 'scripts/migrate.sh'), { cwd: root, env, encoding: 'utf8' });
    assert.equal(again.status, 0, again.stderr + again.stdout);

    // 4. Live schema now equals schema.prisma.
    const diff = prisma(PRISMA, ['migrate', 'diff', '--from-url', upgradeUrl, '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code'], env);
    assert.equal(diff.status, 0, diff.stdout);
});

test('a drifted db-push database is refused, not guessed', async () => {
    const drifted = `${dbName}_drift`;
    await admin.$executeRawUnsafe(`CREATE DATABASE "${drifted}"`);
    const u = new URL(process.env.DATABASE_URL!);
    u.pathname = `/${drifted}`;
    const env = { ...process.env, DATABASE_URL: u.toString() };
    try {
        assert.equal(prisma(PRISMA, ['db', 'push', '--skip-generate', '--schema', 'prisma/baseline/0_init.schema.prisma'], env).status, 0);
        const c = new PrismaClient({ datasources: { db: { url: u.toString() } } });
        await c.$executeRawUnsafe(`ALTER TABLE posts ADD COLUMN extra TEXT`);
        await c.$disconnect();
        const run = spawnSync(path.join(root, 'scripts/migrate.sh'), { cwd: root, env, encoding: 'utf8' });
        assert.notEqual(run.status, 0);
        assert.match(run.stderr, /REFUSING/);
    } finally {
        await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${drifted}" WITH (FORCE)`);
    }
});

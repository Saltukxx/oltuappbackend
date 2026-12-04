import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { resetDb, getPrisma, disconnect } from './helpers.js';
import { runSeed, SeedRefusedError } from '../src/seed/sample-data.js';

before(resetDb);
after(disconnect);

test('refuses in production, even on an empty database', async () => {
    const prisma = await getPrisma();
    await assert.rejects(runSeed(prisma, { nodeEnv: 'production', optIn: true }), SeedRefusedError);
    assert.equal(await prisma.post.count(), 0);
});

test('refuses without explicit opt-in', async () => {
    const prisma = await getPrisma();
    await assert.rejects(runSeed(prisma, { nodeEnv: 'development', optIn: false }), SeedRefusedError);
    assert.equal(await prisma.post.count(), 0);
});

test('seeds an empty dev database once; refuses (and deletes nothing) when data exists', async () => {
    const prisma = await getPrisma();
    const first = await runSeed(prisma, { nodeEnv: 'development', optIn: true });
    assert.ok(first.posts > 0);

    const author = await prisma.user.findFirstOrThrow();
    const real = await prisma.post.create({
        data: { authorId: author.id, title: 'Gerçek duyuru', content: 'Gerçek içerik', category: 'duyuru' },
    });
    const before = await prisma.post.count();

    await assert.rejects(runSeed(prisma, { nodeEnv: 'development', optIn: true }), /not empty/);
    assert.equal(await prisma.post.count(), before);
    assert.ok(await prisma.post.findUnique({ where: { id: real.id } }));
});

test('sample content is labelled and invents no people, statements or phone numbers', async () => {
    const prisma = await getPrisma();
    const posts = await prisma.post.findMany({ where: { source: 'seed' } });
    for (const p of posts) {
        assert.ok(p.title.startsWith('[Örnek]'), p.title);
        assert.doesNotMatch(`${p.title} ${p.content}`, /Başkan|ÇELEBİ|Adem|\b0\d{3}\s?\d{3}\s?\d{2}\s?\d{2}\b/);
    }
    assert.equal(await prisma.comment.count(), 0);
});

test('the source code of the seed contains no deleteMany and the entrypoint never seeds', () => {
    const root = path.resolve(import.meta.dirname, '..');
    const seedSrc = fs.readFileSync(path.join(root, 'src/seed/sample-data.ts'), 'utf8')
        + fs.readFileSync(path.join(root, 'src/seed.ts'), 'utf8');
    assert.doesNotMatch(seedSrc, /deleteMany|TRUNCATE|DELETE FROM/i);
    const entry = fs.readFileSync(path.join(root, 'scripts/docker-entrypoint.sh'), 'utf8');
    assert.doesNotMatch(entry.replace(/^#.*$/gm, ''), /seed/i);
    for (const f of ['docker-compose.yml', 'docker-compose.oltu-ios.yml', '.env.oltu-ios.example']) {
        assert.doesNotMatch(fs.readFileSync(path.join(root, f), 'utf8'), /SEED_ON_START/);
    }
});

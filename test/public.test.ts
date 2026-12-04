import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import type { Express } from 'express';
import { loadApp, resetDb, seedSample, getPrisma, disconnect } from './helpers.js';

let app: Express;

// Keys every shipped iOS build requires (PostSummary in OltuBelediyesi/Core/Models/Post.swift).
const LEGACY_SUMMARY_KEYS = [
    'id', 'title', 'content', 'category', 'isPinned', 'isImportant', 'viewCount',
    'commentCount', 'media', 'author', 'publishedAt',
];
const NEW_POST_KEYS = [
    'excerpt', 'categoryName', 'updatedAt', 'shareUrl', 'eventStartsAt', 'eventEndsAt', 'allDay',
    'locationName', 'locationAddress', 'latitude', 'longitude', 'validFrom', 'validUntil',
    'affectedAreas', 'sourceName', 'sourceUrl',
];

before(async () => {
    app = await loadApp();
    await resetDb();
    await seedSample();
});
after(disconnect);

describe('health and fallbacks', () => {
    test('GET /health', async () => {
        const res = await request(app).get('/health');
        assert.equal(res.status, 200);
        assert.equal(res.body.status, 'ok');
    });

    test('unknown endpoint → JSON 404 with the original path', async () => {
        const res = await request(app).get('/v1/nope?x=1');
        assert.equal(res.status, 404);
        assert.equal(res.body.code, 'NOT_FOUND');
        assert.equal(res.body.path, '/v1/nope');
    });

    test('disallowed CORS origin is not a 500', async () => {
        const res = await request(app).get('/health').set('Origin', 'https://evil.example');
        assert.equal(res.status, 200);
    });
});

describe('posts', () => {
    test('list keeps every legacy key and adds the new ones', async () => {
        const res = await request(app).get('/v1/posts');
        assert.equal(res.status, 200);
        assert.deepEqual(Object.keys(res.body).sort(), ['data', 'pagination']);
        assert.deepEqual(Object.keys(res.body.pagination).sort(), ['limit', 'page', 'total', 'totalPages']);
        assert.equal(res.body.data.length, 7);
        for (const post of res.body.data) {
            for (const key of [...LEGACY_SUMMARY_KEYS, ...NEW_POST_KEYS]) {
                assert.ok(key in post, `missing ${key}`);
            }
            assert.equal(typeof post.content, 'string');
            assert.equal(typeof post.author, 'string');
            assert.ok(Array.isArray(post.affectedAreas));
            assert.ok(post.excerpt.length <= 200);
            assert.equal(post.shareUrl, null); // PUBLIC_SHARE_BASE_URL not set
        }
        assert.equal(res.body.data[0].isPinned, true);
    });

    test('etkinlik detail carries event fields as ISO strings', async () => {
        const list = await request(app).get('/v1/posts?category=etkinlik');
        assert.equal(list.body.data.length, 1);
        const id = list.body.data[0].id;
        const res = await request(app).get(`/v1/posts/${id}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.categoryName, 'Etkinlik');
        assert.match(res.body.eventStartsAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
        assert.match(res.body.eventEndsAt, /Z$/);
        assert.equal(res.body.allDay, false);
        assert.equal(typeof res.body.locationName, 'string');
        assert.equal(typeof res.body.latitude, 'number');
        assert.equal(typeof res.body.longitude, 'number');
        assert.match(res.body.createdAt, /Z$/);
    });

    test('kesinti has validity window and affected areas', async () => {
        const res = await request(app).get('/v1/posts?category=kesinti');
        const post = res.body.data[0];
        assert.ok(post.validFrom && post.validUntil);
        assert.ok(new Date(post.validUntil) > new Date(post.validFrom));
        assert.deepEqual(post.affectedAreas, ['Örnek Mahallesi', 'Deneme Sokak']);
    });

    test('media carries caption, altText and dimensions in lists', async () => {
        const res = await request(app).get('/v1/posts?category=proje');
        const media = res.body.data[0].media[0];
        for (const key of ['id', 'type', 'url', 'thumbnailUrl', 'width', 'height', 'duration', 'caption', 'altText']) {
            assert.ok(key in media, `missing media.${key}`);
        }
        assert.equal(media.width, 1200);
        assert.equal(typeof media.caption, 'string');
    });

    test('category=all is accepted, bad category is a 400', async () => {
        assert.equal((await request(app).get('/v1/posts?category=all')).status, 200);
        assert.equal((await request(app).get('/v1/posts?category=xyz')).status, 400);
    });

    test('categories endpoint', async () => {
        const res = await request(app).get('/v1/posts/categories');
        assert.equal(res.status, 200);
        assert.ok(res.body.some((c: { id: string; name: string }) => c.id === 'cevre' && c.name === 'Çevre'));
    });

    test('comments endpoint keeps its shape (no fake comments)', async () => {
        const list = await request(app).get('/v1/posts');
        const res = await request(app).get(`/v1/posts/${list.body.data[0].id}/comments`);
        assert.equal(res.status, 200);
        assert.deepEqual(res.body.data, []);
        assert.equal(res.body.pagination.total, 0);
        assert.equal((await request(app).get('/v1/posts/abc/comments')).status, 400);
    });

    test('haberler list only has news; non-news id is 404 there', async () => {
        const res = await request(app).get('/v1/haberler');
        assert.equal(res.status, 200);
        assert.ok(res.body.data.length >= 1);
        assert.ok(res.body.data.every((p: { category: string }) => p.category === 'haber'));
        const detail = await request(app).get(`/v1/haberler/${res.body.data[0].id}`);
        assert.equal(detail.status, 200);
        const all = await request(app).get('/v1/posts?category=duyuru');
        assert.equal((await request(app).get(`/v1/haberler/${all.body.data[0].id}`)).status, 404);
    });
});

describe('Turkish search', () => {
    const count = async (q: string) => {
        const res = await request(app).get('/v1/posts').query({ search: q });
        assert.equal(res.status, 200);
        return res.body.data.length as number;
    };

    test('I/ı and İ/i fold together', async () => {
        const base = await count('yıl');
        assert.ok(base >= 1);
        assert.equal(await count('YIL'), base);
        assert.equal(await count('Yil'), base);
        assert.equal(await count('yil'), base);
    });

    test('upper-case phrases and missing diacritics match', async () => {
        const base = await count('kar yağışı');
        assert.ok(base >= 1);
        assert.equal(await count('KAR YAĞIŞI'), base);
        assert.equal(await count('kar yagisi'), base);
        assert.equal(await count('ÇELEBİ'), await count('celebi'));
        assert.ok((await count('celebi')) >= 1);
    });

    test('foldTurkish unit', async () => {
        const { foldTurkish } = await import('../src/lib/turkish.js');
        assert.equal(foldTurkish('  İSTANBUL  ışık  '), 'istanbul isik');
        assert.equal(foldTurkish('ÇĞIÖŞÜ'), 'cgiosu');
    });
});

describe('view count', () => {
    test('one client counts once; unknown ids are 404 and count nothing', async () => {
        const prisma = await getPrisma();
        const post = await prisma.post.findFirstOrThrow({ where: { category: 'duyuru' } });
        const before = post.viewCount;
        for (let i = 0; i < 3; i++) {
            const res = await request(app).get(`/v1/posts/${post.id}`).set('User-Agent', 'test-agent-A');
            assert.equal(res.status, 200);
        }
        await request(app).get(`/v1/posts/${post.id}`).set('User-Agent', 'test-agent-B');
        await new Promise((r) => setTimeout(r, 200));
        const afterRow = await prisma.post.findUniqueOrThrow({ where: { id: post.id } });
        assert.equal(afterRow.viewCount, before + 2);

        const missing = await request(app).get('/v1/posts/999999');
        assert.equal(missing.status, 404);
    });
});

describe('pagination', () => {
    test('stable order with identical publishedAt (id tiebreaker), no duplicates across pages', async () => {
        const prisma = await getPrisma();
        const author = await prisma.user.findFirstOrThrow();
        const when = new Date('2026-01-01T00:00:00Z');
        for (let i = 0; i < 9; i++) {
            await prisma.post.create({
                data: { authorId: author.id, title: `Sayfa testi ${i}`, content: 'Sayfalama testi içeriği', category: 'proje', publishedAt: when },
            });
        }
        const ids: number[] = [];
        for (let page = 1; page <= 4; page++) {
            const res = await request(app).get(`/v1/posts?category=proje&limit=3&page=${page}`);
            ids.push(...res.body.data.map((p: { id: number }) => p.id));
        }
        assert.equal(ids.length, 10);
        assert.equal(new Set(ids).size, 10);
    });
});

describe('asset and share URLs', () => {
    test('relative /uploads paths are served absolute with PUBLIC_ASSET_BASE_URL; shareUrl when configured', async () => {
        const prisma = await getPrisma();
        const author = await prisma.user.findFirstOrThrow();
        const post = await prisma.post.create({
            data: {
                authorId: author.id,
                title: 'Görsel testi gönderisi',
                content: 'Görsel testi içeriği',
                category: 'cevre',
                searchText: 'gorseltesti',
                media: { create: [{ type: 'image', url: '/uploads/posts/a.jpg' }] },
            },
        });
        process.env.PUBLIC_ASSET_BASE_URL = 'https://api.example.org/oltu-ios-api/';
        process.env.PUBLIC_SHARE_BASE_URL = 'https://www.example.org/duyuru/{id}';
        try {
            const res = await request(app).get('/v1/posts').query({ search: 'gorseltesti' });
            assert.equal(res.body.data[0].media[0].url, 'https://api.example.org/oltu-ios-api/uploads/posts/a.jpg');
            assert.equal(res.body.data[0].shareUrl, `https://www.example.org/duyuru/${post.id}`);
        } finally {
            process.env.PUBLIC_ASSET_BASE_URL = '';
            process.env.PUBLIC_SHARE_BASE_URL = '';
        }
    });
});

describe('places', () => {
    test('list and detail keep the iOS shape and add openingHours', async () => {
        const res = await request(app).get('/v1/places');
        assert.equal(res.status, 200);
        assert.ok(Array.isArray(res.body));
        const place = res.body[0];
        for (const key of ['id', 'name', 'shortDescription', 'description', 'category', 'imageUrl', 'gallery',
            'location', 'visitingHours', 'entranceFee', 'tips', 'createdAt', 'updatedAt', 'openingHours']) {
            assert.ok(key in place, `missing ${key}`);
        }
        assert.ok(place.gallery.every((g: unknown) => typeof g === 'string'));
        assert.equal(typeof place.location.latitude, 'number');
        assert.equal(place.openingHours.timezone, 'Europe/Istanbul');
        assert.deepEqual(place.openingHours.weekly.mon, [{ open: '09:00', close: '17:00' }]);

        const detail = await request(app).get(`/v1/places/${place.id}`);
        assert.equal(detail.status, 200);
        assert.equal(detail.body.name, place.name);
        assert.equal((await request(app).get('/v1/places?category=nope')).status, 400);
        assert.equal((await request(app).get('/v1/places/999999')).status, 404);
    });
});

describe('contact', () => {
    test('not configured → {configured:false}, nothing invented', async () => {
        const res = await request(app).get('/v1/contact');
        assert.equal(res.status, 200);
        assert.deepEqual(res.body, { configured: false });
    });

    test('served from a JSON file; invalid placeholder config is ignored', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oltu-contact-'));
        const file = path.join(dir, 'contact.json');
        const previous = process.env.CONTACT_CONFIG_FILE;
        process.env.CONTACT_CONFIG_FILE = file;
        try {
            fs.writeFileSync(file, JSON.stringify({ switchboard: '0XXX XXX XX XX' }));
            assert.deepEqual((await request(app).get('/v1/contact')).body, { configured: false });

            fs.writeFileSync(file, JSON.stringify({
                name: 'Test Belediyesi',
                switchboard: '+90 000 000 00 00',
                email: 'test@example.org',
                departments: [{ name: 'Test Birimi', phone: '000 000 00 01' }],
            }));
            const later = new Date(Date.now() + 5000);
            fs.utimesSync(file, later, later);
            const res = await request(app).get('/v1/contact');
            assert.equal(res.body.configured, true);
            assert.equal(res.body.switchboard, '+90 000 000 00 00');
            assert.equal(res.body.departments[0].name, 'Test Birimi');
        } finally {
            process.env.CONTACT_CONFIG_FILE = previous;
            fs.rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('devices', () => {
    test('register / unregister', async () => {
        const token = 'ab'.repeat(32);
        const reg = await request(app).post('/v1/devices/register').send({ token, platform: 'ios' });
        assert.equal(reg.status, 200);
        assert.deepEqual(reg.body, { success: true });
        const unreg = await request(app).post('/v1/devices/unregister').send({ token });
        assert.deepEqual(unreg.body, { success: true });
        assert.equal((await request(app).post('/v1/devices/register').send({ token: 'zz' })).status, 400);
    });
});

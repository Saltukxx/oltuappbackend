import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { loadApp, resetDb, adminToken, getPrisma, disconnect } from './helpers.js';

let app: Express;
let token: string;

before(async () => {
    app = await loadApp();
    await resetDb();
    token = await adminToken(app);
});
after(disconnect);

const ADMIN_ROUTES: Array<[method: 'get' | 'post' | 'patch' | 'delete', path: string]> = [
    ['get', '/v1/admin/posts'],
    ['get', '/v1/admin/posts/1'],
    ['post', '/v1/admin/posts'],
    ['patch', '/v1/admin/posts/1'],
    ['delete', '/v1/admin/posts/1'],
    ['get', '/v1/admin/places'],
    ['get', '/v1/admin/places/1'],
    ['post', '/v1/admin/places'],
    ['patch', '/v1/admin/places/1'],
    ['delete', '/v1/admin/places/1'],
    ['post', '/v1/admin/uploads'],
];

describe('admin auth is required on every admin route', () => {
    test('no token → 401', async () => {
        for (const [method, path] of ADMIN_ROUTES) {
            const res = await request(app)[method](path).send({});
            assert.equal(res.status, 401, `${method.toUpperCase()} ${path} → ${res.status}`);
        }
    });

    test('forged / wrong-secret token → 401', async () => {
        const forged = jwt.sign({ userId: 1, role: 'admin' }, 'x'.repeat(40));
        for (const [method, path] of ADMIN_ROUTES) {
            const res = await request(app)[method](path).set('Authorization', `Bearer ${forged}`).send({});
            assert.equal(res.status, 401, `${method.toUpperCase()} ${path} → ${res.status}`);
        }
    });

    test('valid token of a non-staff user → 403', async () => {
        const prisma = await getPrisma();
        const user = await prisma.user.create({ data: { phone: '+900000000001', role: 'user' } });
        const userToken = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, { algorithm: 'HS256' });
        for (const [method, path] of ADMIN_ROUTES) {
            const res = await request(app)[method](path).set('Authorization', `Bearer ${userToken}`).send({});
            assert.equal(res.status, 403, `${method.toUpperCase()} ${path} → ${res.status}`);
        }
    });

    test('alg=none token is rejected', async () => {
        const none = jwt.sign({ userId: 1 }, '', { algorithm: 'none' });
        const res = await request(app).get('/v1/admin/posts').set('Authorization', `Bearer ${none}`);
        assert.equal(res.status, 401);
    });

    test('wrong password → 401; hash-password endpoint is gone', async () => {
        const res = await request(app).post('/v1/admin-auth/login').send({ password: 'definitely-wrong' });
        assert.equal(res.status, 401);
        const hp = await request(app).post('/v1/admin-auth/hash-password').send({ password: 'abcdefghijkl' });
        assert.equal(hp.status, 404);
    });

    test('verify accepts the admin token', async () => {
        const res = await request(app).get('/v1/admin-auth/verify').set('Authorization', `Bearer ${token}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.valid, true);
        assert.equal(res.body.user.role, 'admin');
    });
});

describe('admin posts with the new fields', () => {
    const auth = () => ({ Authorization: `Bearer ${token}` });

    test('etkinlik requires eventStartsAt', async () => {
        const res = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Etkinlik başlığı', content: 'Etkinlik içeriği uzun metin', category: 'etkinlik',
        });
        assert.equal(res.status, 400);
        assert.ok(res.body.errors.some((e: { field: string }) => e.field === 'body.eventStartsAt'));
    });

    test('create etkinlik with all event fields; public detail returns them', async () => {
        const res = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Konser duyurusu',
            content: 'Konser içeriği uzun metin',
            category: 'etkinlik',
            eventStartsAt: '2026-12-24T19:00:00+03:00',
            eventEndsAt: '2026-12-24T22:00:00+03:00',
            allDay: false,
            locationName: 'Kültür Merkezi',
            locationAddress: 'Merkez, Oltu',
            latitude: 40.5,
            longitude: 42.0,
            sourceName: 'Belediye',
            sourceUrl: 'https://example.org/konser',
            media: [{ type: 'image', url: 'https://example.org/a.jpg', caption: 'Afiş', altText: 'Konser afişi', width: 800, height: 600 }],
        });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        assert.equal(res.body.searchText, undefined);
        const detail = await request(app).get(`/v1/posts/${res.body.id}`);
        assert.equal(detail.body.eventStartsAt, '2026-12-24T16:00:00.000Z');
        assert.equal(detail.body.eventEndsAt, '2026-12-24T19:00:00.000Z');
        assert.equal(detail.body.locationName, 'Kültür Merkezi');
        assert.equal(detail.body.sourceUrl, 'https://example.org/konser');
        assert.equal(detail.body.media[0].caption, 'Afiş');
        assert.equal(detail.body.media[0].altText, 'Konser afişi');
    });

    test('old-style create (current iOS admin payload) still works', async () => {
        const res = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Eski istemci duyurusu', content: 'Eski istemci içeriği', category: 'duyuru',
            isPinned: false, isImportant: false,
            media: [{ type: 'image', url: 'https://example.org/b.jpg', thumbnailUrl: null, width: null, height: null }],
        });
        assert.equal(res.status, 201, JSON.stringify(res.body));
    });

    test('kesinti validity and affected areas; inverted window rejected', async () => {
        const bad = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Su kesintisi', content: 'Su kesintisi içeriği', category: 'kesinti',
            validFrom: '2026-12-10T10:00:00Z', validUntil: '2026-12-10T08:00:00Z',
        });
        assert.equal(bad.status, 400);
        const ok = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Su kesintisi', content: 'Su kesintisi içeriği', category: 'kesinti',
            validFrom: '2026-12-10T08:00:00Z', validUntil: '2026-12-10T10:00:00Z',
            affectedAreas: ['Merkez', 'Çarşı'],
        });
        assert.equal(ok.status, 201);
        const list = await request(app).get('/v1/posts?category=kesinti');
        assert.deepEqual(list.body.data[0].affectedAreas, ['Merkez', 'Çarşı']);
        assert.equal(list.body.data[0].validUntil, '2026-12-10T10:00:00.000Z');
    });

    test('unsafe URL schemes are rejected', async () => {
        const res = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Zararlı bağlantı', content: 'Zararlı bağlantı içeriği', category: 'duyuru',
            media: [{ type: 'image', url: 'javascript:alert(1)' }],
        });
        assert.equal(res.status, 400);
    });

    test('PATCH: partial update, cross-field check on merged values, media replace in a transaction', async () => {
        const created = await request(app).post('/v1/admin/posts').set(auth()).send({
            title: 'Güncellenecek gönderi', content: 'Güncellenecek içerik metni', category: 'duyuru',
            media: [{ url: 'https://example.org/c.jpg' }],
        });
        const id = created.body.id;
        const toEvent = await request(app).patch(`/v1/admin/posts/${id}`).set(auth()).send({ category: 'etkinlik' });
        assert.equal(toEvent.status, 400);
        const patched = await request(app).patch(`/v1/admin/posts/${id}`).set(auth()).send({
            category: 'etkinlik', eventStartsAt: '2026-12-31T20:00:00+03:00', allDay: true,
            media: [{ url: 'https://example.org/d.jpg', caption: 'Yeni' }],
        });
        assert.equal(patched.status, 200, JSON.stringify(patched.body));
        assert.equal(patched.body.media.length, 1);
        assert.equal(patched.body.media[0].caption, 'Yeni');
        const cleared = await request(app).patch(`/v1/admin/posts/${id}`).set(auth()).send({ locationName: null, title: 'Yeni başlık metni' });
        assert.equal(cleared.status, 200);
        const detail = await request(app).get(`/v1/posts/${id}`);
        assert.equal(detail.body.title, 'Yeni başlık metni');
        assert.equal(detail.body.allDay, true);
        // search index follows the edit
        const found = await request(app).get('/v1/posts').query({ search: 'YENİ BAŞLIK' });
        assert.ok(found.body.data.some((p: { id: number }) => p.id === id));
    });

    test('our own absolute upload URLs are stored relative', async () => {
        process.env.PUBLIC_ASSET_BASE_URL = 'https://api.example.org/base';
        try {
            const res = await request(app).post('/v1/admin/posts').set(auth()).send({
                title: 'Yüklenen görsel', content: 'Yüklenen görsel içeriği', category: 'proje',
                media: [{ url: 'https://api.example.org/base/uploads/posts/x.jpg' }],
            });
            assert.equal(res.status, 201);
            const prisma = await getPrisma();
            const row = await prisma.postMedia.findFirstOrThrow({ where: { postId: res.body.id } });
            assert.equal(row.url, '/uploads/posts/x.jpg');
            assert.equal(res.body.media[0].url, 'https://api.example.org/base/uploads/posts/x.jpg');
        } finally {
            process.env.PUBLIC_ASSET_BASE_URL = '';
        }
    });

    test('admin list and delete', async () => {
        const list = await request(app).get('/v1/admin/posts?limit=50').set(auth());
        assert.equal(list.status, 200);
        assert.ok(list.body.data.length >= 4);
        const id = list.body.data[0].id;
        assert.equal((await request(app).delete(`/v1/admin/posts/${id}`).set(auth())).status, 204);
        assert.equal((await request(app).delete(`/v1/admin/posts/${id}`).set(auth())).status, 404);
    });
});

describe('admin places with openingHours', () => {
    const auth = () => ({ Authorization: `Bearer ${token}` });

    test('create with structured hours (current iOS payload + openingHours)', async () => {
        const res = await request(app).post('/v1/admin/places').set(auth()).send({
            name: 'Test Kalesi', shortDescription: 'Kısa', description: 'Uzun açıklama metni burada',
            category: 'tarihi', imageUrl: '', gallery: ['https://example.org/g.jpg'],
            location: { latitude: 40.5, longitude: 42.0, address: 'Oltu' },
            visitingHours: '09:00-17:00', entranceFee: null, tips: ['İpucu'],
            openingHours: { timezone: 'Europe/Istanbul', weekly: { mon: [{ open: '09:00', close: '17:00' }] } },
        });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        assert.deepEqual(res.body.gallery, ['https://example.org/g.jpg']);
        const pub = await request(app).get(`/v1/places/${res.body.id}`);
        assert.equal(pub.body.openingHours.weekly.mon[0].close, '17:00');

        const cleared = await request(app).patch(`/v1/admin/places/${res.body.id}`).set(auth()).send({ openingHours: null });
        assert.equal(cleared.status, 200);
        assert.equal(cleared.body.openingHours, null);
    });

    test('invalid hours / gallery are rejected', async () => {
        const base = { name: 'Test Yeri', description: 'Uzun açıklama metni burada', category: 'dogal' };
        const badHours = await request(app).post('/v1/admin/places').set(auth()).send({
            ...base, openingHours: { weekly: { mon: [{ open: '18:00', close: '09:00' }] } },
        });
        assert.equal(badHours.status, 400);
        const badTz = await request(app).post('/v1/admin/places').set(auth()).send({
            ...base, openingHours: { timezone: 'UTC' },
        });
        assert.equal(badTz.status, 400);
        const badGallery = await request(app).post('/v1/admin/places').set(auth()).send({ ...base, gallery: [1, 2] });
        assert.equal(badGallery.status, 400);
    });
});

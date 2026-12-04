import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import type { Express } from 'express';

const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oltu-uploads-'));
process.env.UPLOAD_DIR = uploadDir;

const { loadApp, resetDb, adminToken, disconnect } = await import('./helpers.js');

let app: Express;
let token: string;

// 1x1 PNG
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
);
// Minimal JPEG header (SOI + APP0 JFIF)
const JPEG = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
    Buffer.alloc(64),
]);

const storedFiles = () => (fs.existsSync(path.join(uploadDir, 'posts')) ? fs.readdirSync(path.join(uploadDir, 'posts')) : []);

before(async () => {
    app = await loadApp();
    await resetDb();
    token = await adminToken(app);
});
after(async () => {
    await disconnect();
    fs.rmSync(uploadDir, { recursive: true, force: true });
});

test('real PNG is accepted even with a wrong client Content-Type, and is served', async () => {
    const res = await request(app)
        .post('/v1/admin/uploads')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', PNG, { filename: 'photo.txt', contentType: 'text/plain' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.mimeType, 'image/png');
    assert.match(res.body.path, /^\/uploads\/posts\/\d+-[0-9a-f]{16}\.png$/);
    assert.equal(res.body.url, res.body.path); // no PUBLIC_ASSET_BASE_URL in tests

    const served = await request(app).get(res.body.path);
    assert.equal(served.status, 200);
    assert.equal(served.headers['content-type'], 'image/png');
});

test('JPEG gets a .jpg name', async () => {
    const res = await request(app)
        .post('/v1/admin/uploads')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', JPEG, { filename: 'a.jpeg', contentType: 'image/jpeg' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.path, /\.jpg$/);
});

test('HTML disguised as image/jpeg is rejected and nothing is written', async () => {
    const before = storedFiles().length;
    const res = await request(app)
        .post('/v1/admin/uploads')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), { filename: 'x.jpg', contentType: 'image/jpeg' });
    assert.equal(res.status, 415);
    assert.equal(res.body.code, 'UNSUPPORTED_MEDIA_TYPE');
    assert.equal(storedFiles().length, before);
});

test('files over 10 MB are rejected with 413', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024)]);
    const res = await request(app)
        .post('/v1/admin/uploads')
        .set('Authorization', `Bearer ${token}`)
        .attach('file', big, { filename: 'big.png', contentType: 'image/png' });
    assert.equal(res.status, 413);
    assert.equal(res.body.code, 'FILE_TOO_LARGE');
});

test('missing file → 400; no auth → 401', async () => {
    const res = await request(app).post('/v1/admin/uploads').set('Authorization', `Bearer ${token}`).field('x', 'y');
    assert.equal(res.status, 400);
    const anon = await request(app).post('/v1/admin/uploads').attach('file', PNG, 'a.png');
    assert.equal(anon.status, 401);
});

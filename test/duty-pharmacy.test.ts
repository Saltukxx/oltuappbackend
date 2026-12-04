import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import type { AddressInfo } from 'net';
import request from 'supertest';
import { istanbulDate } from '../src/lib/time.js';

let html = '';
let statusCode = 200;
let hits = 0;
let delayMs = 0;

const server = http.createServer((_req, res) => {
    hits++;
    setTimeout(() => {
        res.writeHead(statusCode, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
    }, delayMs);
});

const card = (name: string, district: string) => `
<h4 class="tred"><strong>${name}</strong> - ${district}</h4>
<p><i class="fa fa-home"></i> Cumhuriyet Cad. No:1 &amp; Merkez<br>
<i class="fa fa-phone"></i> <a href="tel:04420000000">0442 000 00 00</a>
<i class="fa fa-map-marker"></i> <a href="https://maps.google.com/maps?q=40.54,41.99">Harita</a></p>
<hr>`;

let svc: typeof import('../src/services/duty-pharmacy.service.js');

before(async () => {
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    process.env.DUTY_PHARMACY_SOURCE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
    svc = await import('../src/services/duty-pharmacy.service.js');
});
after(async () => {
    await new Promise((r) => server.close(r));
    const prisma = (await import('../src/lib/prisma.js')).default;
    await prisma.$disconnect();
});
beforeEach(() => {
    svc.resetDutyPharmacyState();
    html = '';
    statusCode = 200;
    hits = 0;
    delayMs = 0;
});

describe('istanbulDate', () => {
    test('uses Europe/Istanbul (UTC+3), not the UTC date', () => {
        assert.equal(istanbulDate(new Date('2026-12-02T20:59:59Z')), '2026-12-02');
        assert.equal(istanbulDate(new Date('2026-12-02T21:00:00Z')), '2026-12-03');
        assert.equal(istanbulDate(new Date('2026-12-02T22:30:00Z')), '2026-12-03');
        assert.equal(istanbulDate(new Date('2026-12-31T23:30:00Z')), '2027-01-01');
    });
});

describe('duty pharmacy service', () => {
    test('ok: Oltu pharmacy, Istanbul date just after local midnight, metadata', async () => {
        html = card('DENEME ECZANESİ', 'OLTU') + card('BAŞKA ECZANESİ', 'YAKUTİYE');
        svc.setDutyPharmacyClock(() => new Date('2026-12-02T22:30:00Z')); // 01:30 in Istanbul
        const r = await svc.getDutyPharmacies();
        assert.equal(r.status, 'ok');
        assert.equal(r.date, '2026-12-03');
        assert.equal(r.isStale, false);
        assert.equal(r.fetchedAt, '2026-12-02T22:30:00.000Z');
        assert.equal(r.sourceName, 'Erzurum Eczacı Odası');
        assert.equal(r.pharmacies.length, 1);
        assert.deepEqual(r.pharmacies[0], {
            name: 'DENEME ECZANESİ',
            district: 'OLTU',
            address: 'Cumhuriyet Cad. No:1 & Merkez',
            phone: '04420000000',
            latitude: 40.54,
            longitude: 41.99,
        });
    });

    test('none: page parsed but no Oltu entry → status "none", not an error', async () => {
        html = card('BAŞKA ECZANESİ', 'YAKUTİYE');
        const r = await svc.getDutyPharmacies();
        assert.equal(r.status, 'none');
        assert.deepEqual(r.pharmacies, []);
        assert.ok(r.fetchedAt);
    });

    test('unavailable: source down and nothing cached', async () => {
        statusCode = 503;
        const r = await svc.getDutyPharmacies();
        assert.equal(r.status, 'unavailable');
        assert.deepEqual(r.pharmacies, []);
        assert.equal(r.fetchedAt, null);
    });

    test('unavailable: page without any cards (layout changed) is a failure, not "none"', async () => {
        html = '<html><body>Bakım çalışması</body></html>';
        const r = await svc.getDutyPharmacies();
        assert.equal(r.status, 'unavailable');
    });

    test('stale: refresh fails after a good fetch → last good result with isStale', async () => {
        html = card('DENEME ECZANESİ', 'OLTU');
        await svc.refreshDutyPharmacies();
        statusCode = 500;
        const r = await svc.refreshDutyPharmacies();
        assert.equal(r.status, 'ok');
        assert.equal(r.isStale, true);
        assert.equal(r.pharmacies.length, 1);
    });

    test('concurrent requests share one fetch', async () => {
        html = card('DENEME ECZANESİ', 'OLTU');
        delayMs = 100;
        await Promise.all(Array.from({ length: 10 }, () => svc.getDutyPharmacies()));
        assert.equal(hits, 1);
    });

    test('HTTP endpoint shape stays compatible', async () => {
        html = card('DENEME ECZANESİ', 'OLTU');
        const { createApp } = await import('../src/app.js');
        const res = await request(createApp()).get('/v1/duty-pharmacy');
        assert.equal(res.status, 200);
        for (const key of ['district', 'date', 'pharmacies', 'status', 'fetchedAt', 'isStale', 'sourceName', 'sourceUrl']) {
            assert.ok(key in res.body, `missing ${key}`);
        }
        assert.match(res.body.date, /^\d{4}-\d{2}-\d{2}$/);
        assert.equal(res.body.date, istanbulDate());
    });
});

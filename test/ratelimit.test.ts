import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import type { Express } from 'express';
import { resetDb, disconnect } from './helpers.js';

async function appWith(env: Record<string, string | undefined>): Promise<Express> {
    const saved: Record<string, string | undefined> = {};
    for (const [k, v] of Object.entries(env)) {
        saved[k] = process.env[k];
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
    }
    try {
        const { createApp } = await import('../src/app.js');
        return createApp();
    } finally {
        for (const [k, v] of Object.entries(saved)) {
            if (v === undefined) delete process.env[k];
            else process.env[k] = v;
        }
    }
}

const wrongLogin = (app: Express, xff?: string) => {
    const req = request(app).post('/v1/admin-auth/login').send({ password: 'wrong-password' });
    return xff ? req.set('X-Forwarded-For', xff) : req;
};

before(resetDb);
after(disconnect);

describe('trust proxy', () => {
    test('a hop count or "true" is refused at boot', async () => {
        await assert.rejects(appWith({ TRUST_PROXY: '1' }));
        await assert.rejects(appWith({ TRUST_PROXY: 'true' }));
    });

    test('direct (untrusted) client cannot dodge the login limit by rotating X-Forwarded-For', async () => {
        // Loopback is NOT trusted here, like an internet client hitting the port directly.
        const app = await appWith({ TRUST_PROXY: '10.255.255.1', RATE_LIMIT_LOGIN_PER_IP: '3' });
        const statuses: number[] = [];
        for (let i = 0; i < 5; i++) {
            statuses.push((await wrongLogin(app, `203.0.113.${i + 1}`)).status);
        }
        assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
    });

    test('behind the trusted proxy the client address is the one nginx appended (rightmost)', async () => {
        const app = await appWith({ TRUST_PROXY: 'loopback', RATE_LIMIT_LOGIN_PER_IP: '3' });
        // Spoofed left-most entries change, the address nginx appended stays → still limited.
        const spoofed: number[] = [];
        for (let i = 0; i < 4; i++) {
            spoofed.push((await wrongLogin(app, `198.51.100.${i}, 203.0.113.50`)).status);
        }
        assert.deepEqual(spoofed, [401, 401, 401, 429]);
        // A different real client (different appended address) has its own budget.
        assert.equal((await wrongLogin(app, '203.0.113.51')).status, 401);
    });

    test('global login limit stops distributed guessing', async () => {
        const app = await appWith({ TRUST_PROXY: 'loopback', RATE_LIMIT_LOGIN_PER_IP: '100', RATE_LIMIT_LOGIN_GLOBAL: '4' });
        const statuses: number[] = [];
        for (let i = 0; i < 6; i++) {
            statuses.push((await wrongLogin(app, `192.0.2.${i + 1}`)).status);
        }
        assert.deepEqual(statuses, [401, 401, 401, 401, 429, 429]);
    });
});

describe('public budgets are generous', () => {
    test('public GET limit is at least 1000 per 15 min per IP, device writes separate', async () => {
        const app = await appWith({ RATE_LIMIT_PUBLIC_READ: undefined, RATE_LIMIT_PUBLIC_WRITE: undefined });
        const res = await request(app).get('/v1/contact');
        assert.equal(res.status, 200);
        const limit = Number(res.headers['ratelimit-limit']);
        assert.ok(limit >= 1000, `public read limit ${limit}`);
        const reg = await request(app).post('/v1/devices/register').send({ token: 'cd'.repeat(32) });
        assert.equal(reg.status, 200);
        assert.ok(Number(reg.headers['ratelimit-limit']) >= 100);
    });

    test('public GETs are not throttled by failed admin logins', async () => {
        const app = await appWith({ TRUST_PROXY: 'loopback', RATE_LIMIT_LOGIN_PER_IP: '1' });
        await wrongLogin(app);
        assert.equal((await wrongLogin(app)).status, 429);
        assert.equal((await request(app).get('/v1/contact')).status, 200);
    });
});

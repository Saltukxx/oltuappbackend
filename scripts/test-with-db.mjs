#!/usr/bin/env node
/**
 * Runs the test suite against a throwaway Postgres container:
 *   docker run postgres:16-alpine on 127.0.0.1:<random port> → prisma migrate deploy →
 *   node --test → container removed (also on failure / Ctrl-C).
 * Requires Docker. Usage: npm test   (extra args are passed to node --test)
 */
import { spawnSync, spawn } from 'child_process';
import crypto from 'crypto';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const image = process.env.TEST_PG_IMAGE || 'postgres:16-alpine';
const name = `oltu-test-pg-${crypto.randomBytes(4).toString('hex')}`;

function freePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.listen(0, '127.0.0.1', () => {
            const { port } = srv.address();
            srv.close(() => resolve(port));
        });
        srv.on('error', reject);
    });
}

function docker(args, opts = {}) {
    return spawnSync('docker', args, { encoding: 'utf8', ...opts });
}

let removed = false;
function cleanup() {
    if (removed) return;
    removed = true;
    docker(['rm', '-f', name]);
}
process.on('SIGINT', () => { cleanup(); process.exit(130); });
process.on('SIGTERM', () => { cleanup(); process.exit(143); });

async function main() {
    const port = await freePort();
    const password = crypto.randomBytes(12).toString('hex');
    const run = docker([
        'run', '-d', '--rm', '--name', name,
        '-e', 'POSTGRES_USER=oltu_test',
        '-e', `POSTGRES_PASSWORD=${password}`,
        '-e', 'POSTGRES_DB=oltu_test',
        '-p', `127.0.0.1:${port}:5432`,
        image,
    ]);
    if (run.status !== 0) {
        console.error('Could not start Postgres container:', run.stderr);
        process.exit(1);
    }
    console.log(`[test] Postgres ${image} as ${name} on 127.0.0.1:${port}`);

    const databaseUrl = `postgresql://oltu_test:${password}@127.0.0.1:${port}/oltu_test?schema=public`;

    // Wait until the server accepts connections (initdb restarts the server once).
    let ready = false;
    for (let i = 0; i < 60 && !ready; i++) {
        const r = docker(['exec', name, 'pg_isready', '-U', 'oltu_test', '-d', 'oltu_test', '-h', '127.0.0.1']);
        if (r.status === 0) {
            const q = docker(['exec', name, 'psql', '-U', 'oltu_test', '-d', 'oltu_test', '-h', '127.0.0.1', '-c', 'select 1']);
            ready = q.status === 0;
        }
        if (!ready) await new Promise((r) => setTimeout(r, 500));
    }
    if (!ready) throw new Error('Postgres did not become ready');

    const env = {
        ...process.env,
        DATABASE_URL: databaseUrl,
        TEST_PG_CONTAINER: name,
        NODE_ENV: 'test',
        JWT_SECRET: crypto.randomBytes(32).toString('hex'),
        ADMIN_PASSWORD: crypto.randomBytes(12).toString('hex'),
        PUBLIC_ASSET_BASE_URL: '',
        PUBLIC_SHARE_BASE_URL: '',
        CONTACT_JSON: '',
        CONTACT_CONFIG_FILE: path.join(root, 'test', 'fixtures', 'no-such-contact.json'),
        DISABLE_BACKGROUND_JOBS: 'true',
    };

    const migrate = spawnSync(path.join(root, 'scripts', 'migrate.sh'), { cwd: root, env, stdio: 'inherit' });
    if (migrate.status !== 0) throw new Error('migrations failed');

    const extra = process.argv.slice(2);
    const files = extra.length > 0 ? extra : ['test/*.test.ts'];
    const code = await new Promise((resolve) => {
        const child = spawn(
            process.execPath,
            ['--import', 'tsx', '--test', '--test-concurrency=1', ...files],
            { cwd: root, env, stdio: 'inherit', shell: false }
        );
        child.on('exit', (c) => resolve(c ?? 1));
    });
    return code;
}

main()
    .then((code) => { cleanup(); process.exit(code); })
    .catch((err) => { console.error(err); cleanup(); process.exit(1); });

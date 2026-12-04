# Deploying the Oltu iOS backend

One topology: an isolated Docker Compose stack in `/opt/oltu-ios` on the shared VPS,
behind the existing containerised platform nginx.

```
iPhone ──HTTPS──▶ oltu-platform-nginx-1  location /oltu-ios-api/  (limit_req, 12 MB bodies)
                     │ proxy_pass http://172.17.0.1:3010/
                     ▼
               oltu-ios-api (container :3001, published as 172.17.0.1:3010 only)
                     │
               oltu-ios-db  (postgres:16, volume oltu_ios_pg, not published)
```

Files: `docker-compose.oltu-ios.yml`, `.env` (from `.env.oltu-ios.example`),
`nginx/oltu-ios-nginx-snippet.conf`, `scripts/*.sh`, `config/contact.json` (optional).

## Network

- The API port is never published on `0.0.0.0`. `API_BIND_ADDR` chooses the host
  address: default `127.0.0.1`; **production uses `172.17.0.1`** (docker0) because the
  platform nginx is itself a container and reaches the API through that gateway. That
  address is not routable from the internet. If nginx ever runs on the host, use `127.0.0.1`.
- `TRUST_PROXY` lists the addresses whose `X-Forwarded-For` is believed (default
  `loopback, uniquelocal` = the nginx container on a Docker bridge). A hop count is
  refused at start-up, because it lets a direct client spoof its IP and dodge the
  login rate limit. Narrow it to the nginx container subnet once known
  (`docker network inspect <nginx network>`).
- Also recommended on the host: `iptables -I DOCKER-USER -p tcp --dport 3010 ! -s 172.16.0.0/12 -j DROP`.
- nginx: `client_max_body_size 12m;` in `location /oltu-ios-api/` (the backend allows 10 MB
  uploads). `scripts/patch-oltu-ios-nginx.py` adds it idempotently.

## Environment (`/opt/oltu-ios/.env`, mode 600)

| Variable | Required | Notes |
|---|---|---|
| `POSTGRES_PASSWORD` | yes | |
| `JWT_SECRET` | yes | ≥32 chars, `openssl rand -base64 48` |
| `ADMIN_PASSWORD_HASH` or `ADMIN_PASSWORD` | yes | prefer the hash: `npm run hash-password` |
| `API_BIND_ADDR` | prod: `172.17.0.1` | see Network |
| `TRUST_PROXY` | no | default `loopback, uniquelocal` |
| `PUBLIC_ASSET_BASE_URL` | yes | `https://gbsoftt.com/oltu-ios-api`; stored image paths are relative |
| `PUBLIC_SHARE_BASE_URL` | no | e.g. `https://oltu.bel.tr/duyuru/{id}`; omit → `shareUrl: null` |
| `CORS_ORIGINS` | no | only matters for browsers |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID`, `APNS_PRODUCTION` | for push | `.p8` in `secrets/AuthKey.p8` (mounted read-only) |
| `RATE_LIMIT_*` | no | see API.md |

Removed: `SEED_ON_START`, `JWT_REFRESH_SECRET`, `SMS_PROVIDER` (delete them from old `.env` files).

Contact data: copy `config/contact.example.json` to `config/contact.json` **with
confirmed numbers only**. Placeholders fail validation on purpose; an invalid or
missing file makes `/v1/contact` return `{ "configured": false }`. No restart needed.

## Database schema: Prisma migrations

- Migrations live in `prisma/migrations/`. On every container start
  `scripts/docker-entrypoint.sh` → `scripts/migrate.sh` → `prisma migrate deploy`.
  `db push` and `--accept-data-loss` are no longer used.
- **First deploy after this change (one time):** the production DB was created with
  `db push` and has no migration history. `migrate.sh` compares the live schema with
  `prisma/baseline/0_init.schema.prisma`; if identical it marks `0_init` as applied and
  runs the rest. If anything differs it **refuses to start** and prints the SQL difference
  — reconcile by hand (after a backup), then `docker compose run --rm api npx prisma migrate resolve --applied 0_init`.
- The migration `20261203000200_drop_dead_tables` drops `verification_codes`,
  `refresh_tokens`, `post_likes`, `comment_likes`, `notifications` (unused since the
  SMS/likes features were removed). The pre-deploy backup keeps their contents.
- Developing a schema change: edit `prisma/schema.prisma`, run
  `npm run db:migrate -- --name <change>` against a local DB, commit the new folder.
- Sample data is **never** loaded by the server. `npm run db:seed` only works with
  `NODE_ENV≠production`, explicit opt-in and an empty database; it never deletes.

## Deploy

From the Mac (host key must already be in `~/.ssh/known_hosts`; verify the
fingerprint against the provider console the first time):

```bash
DEPLOY_HOST=<server ip> scripts/deploy-oltu-ios.sh
```

It refuses to run without a server `.env`, takes a backup first, copies only code
(allow-list; `--delete` only inside `src/` and `prisma/`), never touches `uploads/`,
`backups/`, `secrets/`, `config/contact.json` or `.env`, rebuilds and health-checks.

Alternative (tarball): build a tarball **without** `uploads backups secrets .env* *.local.txt`,
copy to `/tmp/oltu-ios-deploy.tgz`, run `scripts/redeploy-oltu-ios-remote.sh` on the server
(it rejects tarballs that contain data or secrets). First install: `scripts/remote-install-oltu-ios.sh`.

Rollback: redeploy the previous code. Migrations are additive except the dead-table drop;
to undo data changes restore the pre-deploy dump (below).

## BACKUP

`scripts/backup-oltu-ios.sh` (runs on the host):

- `backups/db/oltu_ios_<UTC>.dump` — `pg_dump --format=custom` from `oltu-ios-db`,
  verified with `pg_restore --list` before it is kept.
- `backups/uploads/uploads_<UTC>.tar.gz` — the `uploads/` directory.
- Retention: `BACKUP_RETENTION_DAYS` (default 14), only its own file names are deleted.
- Off-site: set `BACKUP_OFFSITE_TARGET` (rsync destination, e.g. a storage box) in the
  cron environment or `/etc/cron.d/oltu-ios-backup`. Without it the script warns: a
  copy on the same disk does not survive a disk or server loss.

Install nightly (02:30 UTC): `sudo /opt/oltu-ios/scripts/backup-oltu-ios.sh --install-cron`.
Run once now: `sudo /opt/oltu-ios/scripts/backup-oltu-ios.sh`. Deploy scripts also run it
before every deploy. Log: `/var/log/oltu-ios-backup.log`.

### Restore (test this once a quarter)

```bash
cd /opt/oltu-ios
docker compose -f docker-compose.oltu-ios.yml stop api
# database
docker exec -i oltu-ios-db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' \
  < backups/db/oltu_ios_<UTC>.dump
# uploads
tar -xzf backups/uploads/uploads_<UTC>.tar.gz -C /opt/oltu-ios
docker compose -f docker-compose.oltu-ios.yml start api
```
Restore drill without touching production: `docker run --rm -d --name restore-test -e POSTGRES_PASSWORD=x postgres:16-alpine`,
`docker exec -i restore-test pg_restore -U postgres -d postgres --no-owner < <dump>`, count rows, remove the container.

## Checks after a deploy

```bash
curl -s http://172.17.0.1:3010/health
curl -s https://gbsoftt.com/oltu-ios-api/v1/posts?limit=1 | head -c 400
curl -s https://gbsoftt.com/oltu-ios-api/v1/duty-pharmacy        # status ok|none|unavailable
curl -s https://gbsoftt.com/oltu-ios-api/v1/contact
docker logs --tail 50 oltu-ios-api                                 # "migrate deploy" output
ss -ltnp | grep 3010                                               # must NOT show 0.0.0.0:3010
```

# Shared VPS Deployment (128.140.12.74)

## Server audit summary (2026-06-28)

| Service | Container prefix | Host ports | Status |
|---------|------------------|------------|--------|
| **oltu-platform** (GBSoft web + API) | `oltu-platform-*` | **80, 443** | Running — DO NOT TOUCH |
| **yakutiye-platform** | `yakutiye-platform-*` | **8002** | Running — DO NOT TOUCH |
| **oltu-new** (old mobile backend) | `oltu-new-*` | **3001** (intended) | API **stopped** → `/oltu-api/` returns **502** |

### Critical: do NOT use `docker-compose.vps.yml`

That file starts its own nginx on port **80**, which would **conflict** with `oltu-platform-nginx-1`.

### Safe slot for mobile API

Nginx on the main stack already has this block (no nginx changes needed):

```
location /oltu-api/ {
    proxy_pass http://172.17.0.1:3001/;
}
```

Public URL: `https://gbsoftt.com/oltu-api/v1/...`

---

## Pre-deploy checklist

Run on the server as root:

```bash
# 1. Confirm nothing else uses 3001
ss -tlnp | grep 3001

# 2. List running stacks (don't stop these)
docker ps --format "table {{.Names}}\t{{.Ports}}\t{{.Status}}"

# 3. Stop OLD mobile stack only (frees name/port, keeps platform intact)
cd /opt/oltu-new && docker compose down
# Optional: rename backup
mv /opt/oltu-new /opt/oltu-new.backup.$(date +%F)
```

---

## Deploy mobile backend (oltuappbackend)

```bash
mkdir -p /opt/oltu-mobile-api
cd /opt/oltu-mobile-api

# Upload project files (from your Mac):
# scp -r oltuappbackend/* root@128.140.12.74:/opt/oltu-mobile-api/

cp .env.server.example .env
nano .env   # set passwords; SEED_ON_START=true first time

docker compose -f docker-compose.server.yml up -d --build
```

Verify:

```bash
curl http://127.0.0.1:3001/health
curl http://127.0.0.1:3001/v1/haberler?limit=1
curl -k https://gbsoftt.com/oltu-api/v1/haberler?limit=1
```

After seed succeeds, set `SEED_ON_START=false` in `.env`.

---

## iOS app production URL

Update release base URL in `AppConfiguration.swift`:

```swift
URL(string: "https://gbsoftt.com/oltu-api/v1")!
```

(or `https://api.oltubelediyesi.gov.tr/oltu-api/v1` if you add a DNS record later)

---

## What we must NOT do

- Bind ports 80, 443, 8002
- Run `docker compose -f docker-compose.vps.yml` on this host
- Restart `oltu-platform-*` unless coordinated
- Share PostgreSQL with `oltu-platform-postgres-1` (separate DB volume)

---

## Rollback

```bash
cd /opt/oltu-mobile-api
docker compose -f docker-compose.server.yml down

# Restore old stack if needed
cd /opt/oltu-new.backup.*
docker compose up -d
```

---

## Security note

If root credentials were shared in chat, **rotate the root password** and prefer SSH keys:

```bash
ssh-keygen -t ed25519
ssh-copy-id root@128.140.12.74
passwd   # set new root password
```

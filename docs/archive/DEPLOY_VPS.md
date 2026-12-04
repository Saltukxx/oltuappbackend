# VPS Deployment — Oltu Belediyesi Backend

## Gereksinimler (sunucu)

- Ubuntu 22.04+ veya Debian 12+
- Docker Engine + Docker Compose v2
- Minimum 2 GB RAM (önerilen 4 GB)
- Port 80 (ve 443 SSL için) açık

```bash
# Docker kurulumu (Ubuntu)
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# Oturumu kapatıp açın, sonra:
docker compose version
```

## 1. Projeyi sunucuya alın

```bash
git clone <repo-url> oltu-backend
cd oltu-backend/oltuappbackend
```

veya `scp`/rsync ile `oltuappbackend/` klasörünü yükleyin.

## 2. Ortam değişkenlerini ayarlayın

```bash
cp .env.vps.example .env
nano .env
```

Mutlaka değiştirin:

| Değişken | Açıklama |
|----------|----------|
| `POSTGRES_PASSWORD` | Güçlü veritabanı şifresi |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `JWT_REFRESH_SECRET` | Farklı bir secret |
| `ADMIN_PASSWORD` | Admin panel şifresi |

İlk kurulumda örnek veri için: `SEED_ON_START=true`  
Veri yüklendikten sonra `.env` içinde `SEED_ON_START=false` yapın.

## 3. Stack'i başlatın

```bash
docker compose -f docker-compose.vps.yml up -d --build
```

Kontrol:

```bash
curl http://localhost/health
curl http://localhost/v1/haberler?limit=3
docker compose -f docker-compose.vps.yml ps
docker compose -f docker-compose.vps.yml logs -f api
```

## 4. iOS uygulamasını production API'ye bağlama

Release build'de hedef URL zaten tanımlı:

`https://api.oltubelediyesi.gov.tr/v1`

VPS'te farklı domain kullanacaksanız `OltuBelediyesi/App/AppConfiguration.swift` içindeki release URL'yi güncelleyin ve DNS'i sunucu IP'sine yönlendirin.

## 5. SSL (Let's Encrypt) — önerilir

```bash
sudo apt install certbot
# nginx'i geçici durdurun veya webroot kullanın
sudo certbot certonly --standalone -d api.oltubelediyesi.gov.tr
```

Sertifikaları `nginx/ssl/` altına kopyalayıp `nginx/nginx.conf` içindeki HTTPS bloğunu açın; veya `nginx.vps.conf`'a 443 ekleyin.

## 6. Yedekleme

```bash
docker compose -f docker-compose.vps.yml exec db \
  pg_dump -U oltu oltu_belediyesi > backups/backup-$(date +%F).sql
```

## 7. Güncelleme

```bash
git pull   # veya yeni dosyaları kopyalayın
docker compose -f docker-compose.vps.yml up -d --build
```

## Yerel Docker testi (Mac)

Proje klasöründe:

```bash
cd oltuappbackend
docker compose up -d --build
curl http://localhost:3001/health
curl http://localhost:3001/v1/haberler?limit=3
```

API doğrudan **3001** portunda (nginx yok). Simülatör bu URL'yi zaten kullanıyor.

Durdurmak: `docker compose down`  
Veritabanını da silmek: `docker compose down -v`

## Dosya özeti

| Dosya | Amaç |
|-------|------|
| `docker-compose.yml` | Yerel geliştirme (db + api, port 3001) |
| `docker-compose.vps.yml` | VPS production (db + api + nginx, port 80) |
| `docker-compose.production.yml` | Yüksek trafik (3 API + Redis + nginx) |
| `.env.vps.example` | VPS `.env` şablonu |
